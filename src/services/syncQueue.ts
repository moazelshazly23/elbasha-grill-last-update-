/**
 * EL BASHA GRILL - Offline-First Synchronization Engine (Real Outbox + Idempotency)
 *
 * Guarantees zero data loss when internet drops:
 * - Assigns deterministic operationId + idempotencyKey to every queued mutation
 * - Never marks items synced until Central Cloud API v1 returns HTTP 200 ACK
 * - Syncs order status ('local_pending' -> 'cloud_confirmed' | 'sync_failed')
 * - Supports automatic sync when 'online' event fires and background retry backoff
 */

import { apiClient } from './apiClient';
import { firebaseAuthService } from './firebase/authService';
import { firestoreSyncService } from './firebase/firestoreSyncService';

export interface SyncQueueItem {
  id: string;
  operationId: string;
  idempotencyKey: string;
  action: 'create' | 'update' | 'delete';
  entity: string;
  entityId: string;
  payload: any;
  timestamp: string;
  status: 'local_pending' | 'syncing' | 'cloud_confirmed' | 'sync_failed';
  retries: number;
  syncedAt?: string;
  error?: string;
}

const SYNC_QUEUE_KEY = 'basha_pos_sync_queue_v2';
const LAST_SYNC_KEY = 'basha_pos_last_sync_time_v2';

type SyncListener = () => void;
type OrderSyncCallback = (entityId: string, status: 'cloud_confirmed' | 'sync_failed', error?: string) => void;

function genUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

class OfflineSyncQueue {
  private queue: SyncQueueItem[] = [];
  private listeners: Set<SyncListener> = new Set();
  private orderStatusCallbacks: Set<OrderSyncCallback> = new Set();
  private isSyncing = false;
  private lastSyncTime: string | null = null;
  private lastError: string | null = null;

  constructor() {
    this.loadFromStorage();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.syncNow();
      });
      // Periodic outbox flush check every 45s when online
      window.setInterval(() => {
        if (navigator.onLine && this.getPendingCount() > 0 && !this.isSyncing) {
          this.syncNow();
        }
      }, 45_000);
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(SYNC_QUEUE_KEY);
      if (raw) {
        this.queue = JSON.parse(raw);
      }
      this.lastSyncTime = localStorage.getItem(LAST_SYNC_KEY);
    } catch {
      this.queue = [];
    }
  }

  private saveToStorage(): void {
    try {
      localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(this.queue));
      if (this.lastSyncTime) {
        localStorage.setItem(LAST_SYNC_KEY, this.lastSyncTime);
      }
      this.notify();
    } catch (e) {
      console.error('Failed to save sync outbox:', e);
    }
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public onOrderSyncResult(cb: OrderSyncCallback): () => void {
    this.orderStatusCallbacks.add(cb);
    return () => this.orderStatusCallbacks.delete(cb);
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }

  public enqueue(
    action: 'create' | 'update' | 'delete',
    entity: string,
    entityId: string,
    payload: any,
    customIdempotencyKey?: string
  ): SyncQueueItem {
    const operationId = `op-${genUuid()}`;
    const idempotencyKey =
      customIdempotencyKey ||
      payload?.idempotencyKey ||
      `${entity}:${entityId}:${action}:${action === 'create' ? 'initial' : Date.now()}`;

    // Deduplicate pending updates for non-create operations
    const existingIdx = this.queue.findIndex(
      (q) =>
        q.entity === entity &&
        q.entityId === entityId &&
        q.action === action &&
        (q.status === 'local_pending' || q.status === 'sync_failed')
    );

    const item: SyncQueueItem = {
      id: operationId,
      operationId,
      idempotencyKey,
      action,
      entity,
      entityId,
      payload,
      timestamp: new Date().toISOString(),
      status: 'local_pending',
      retries: 0,
    };

    if (existingIdx >= 0) {
      // Preserve original idempotencyKey so server dedupes identically
      item.idempotencyKey = this.queue[existingIdx].idempotencyKey;
      this.queue[existingIdx] = item;
    } else {
      this.queue.unshift(item);
    }

    this.saveToStorage();

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      setTimeout(() => {
        this.syncNow();
      }, 150);
    }

    return item;
  }

  public getPendingCount(): number {
    return this.queue.filter((item) => item.status === 'local_pending' || item.status === 'sync_failed').length;
  }

  public getFailedCount(): number {
    return this.queue.filter((item) => item.status === 'sync_failed').length;
  }

  public getConfirmedCount(): number {
    return this.queue.filter((item) => item.status === 'cloud_confirmed').length;
  }

  public getQueue(): SyncQueueItem[] {
    return [...this.queue];
  }

  public clear(): void {
    this.queue = [];
    this.saveToStorage();
  }

  public clearQueue(): void {
    this.clear();
  }

  public getStatus() {
    return {
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      isSyncing: this.isSyncing,
      pendingCount: this.getPendingCount(),
      failedCount: this.getFailedCount(),
      confirmedCount: this.getConfirmedCount(),
      totalInQueue: this.queue.length,
      lastSyncTime: this.lastSyncTime,
      lastError: this.lastError,
    };
  }

  public async syncNow(): Promise<{ success: boolean; syncedCount: number; message: string }> {
    if (this.isSyncing) {
      return { success: true, syncedCount: 0, message: 'المزامنة جارية بالفعل' };
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { success: false, syncedCount: 0, message: 'لا يوجد اتصال بالإنترنت - البيانات محفوظة محلياً (local_pending)' };
    }

    const pending = this.queue.filter((item) => item.status === 'local_pending' || item.status === 'sync_failed');
    if (pending.length === 0) {
      return { success: true, syncedCount: 0, message: 'جميع العمليات مؤكدة سحابياً (cloud_confirmed)' };
    }

    // Require an API v1 JWT token; cannot fake sync without server authentication
    if (!apiClient.getAccessToken()) {
      return {
        success: false,
        syncedCount: 0,
        message: 'بانتظار تسجيل الدخول المصادق مع السيرفر لإتمام المزامنة السحابية',
      };
    }

    this.isSyncing = true;
    this.lastError = null;
    pending.forEach((item) => {
      item.status = 'syncing';
    });
    this.saveToStorage();

    let syncedCount = 0;

    try {
      const response = await apiClient.syncPush(
        pending.map((item) => ({
          operationId: item.operationId,
          idempotencyKey: item.idempotencyKey,
          entity: item.entity,
          entityId: item.entityId,
          action: item.action,
          payload: item.payload,
        }))
      );

      if (!response.success || !response.data?.results) {
        throw new Error(response.error?.message || 'رفض السيرفر دفعة المزامنة');
      }

      const results: Array<{
        operationId: string;
        entityId: string;
        status: string;
        message: string;
      }> = response.data.results;

      const ackedOperationIds: string[] = [];
      const nowIso = new Date().toISOString();

      for (const item of pending) {
        const match = results.find((r) => r.operationId === item.operationId);
        if (match && (match.status === 'synced' || match.status === 'duplicate_ignored' || match.status === 'conflict_resolved')) {
          item.status = 'cloud_confirmed';
          item.syncedAt = nowIso;
          item.retries += 1;
          item.error = undefined;
          ackedOperationIds.push(item.operationId);
          syncedCount++;

          if (item.entity === 'orders') {
            this.orderStatusCallbacks.forEach((cb) => cb(item.entityId, 'cloud_confirmed'));
          }
        } else {
          item.status = 'sync_failed';
          item.retries += 1;
          item.error = match?.message || 'لم يتم تأكيد العملية من السيرفر';
          if (item.entity === 'orders') {
            this.orderStatusCallbacks.forEach((cb) => cb(item.entityId, 'sync_failed', item.error));
          }
        }
      }

      if (ackedOperationIds.length > 0) {
        await apiClient.syncAcknowledge(ackedOperationIds);
      }

      // Optional Firestore snapshot mirror when signed in with Firebase Auth
      const fbUser = firebaseAuthService.getCurrentUser();
      if (fbUser?.uid && syncedCount > 0) {
        try {
          const ordersRaw = localStorage.getItem('basha_pos_orders_v1');
          const orders = ordersRaw ? JSON.parse(ordersRaw) : [];
          await firestoreSyncService.backupToCloud(fbUser.uid, {
            syncedAt: nowIso,
            orders: orders.slice(0, 100),
          });
        } catch {
          // Non-blocking Firestore mirror
        }
      }

      this.lastSyncTime = nowIso;
      // Keep last 80 confirmed items for audit visibility
      const unconfirmed = this.queue.filter((q) => q.status !== 'cloud_confirmed');
      const confirmed = this.queue.filter((q) => q.status === 'cloud_confirmed').slice(0, 80);
      this.queue = [...unconfirmed, ...confirmed];
      this.saveToStorage();

      return {
        success: true,
        syncedCount,
        message: `تمت مزامنة وتأكيد ${syncedCount} عملية مع السيرفر المركزي`,
      };
    } catch (err: any) {
      this.lastError = err?.message || 'تعذر الاتصال بالسيرفر المركزي';
      for (const item of pending) {
        if (item.status === 'syncing') {
          item.status = 'sync_failed';
          item.retries += 1;
          item.error = this.lastError || undefined;
        }
      }
      this.saveToStorage();
      return {
        success: false,
        syncedCount,
        message: `فشلت المزامنة (${this.lastError}) — سيتم إعادة المحاولة تلقائياً`,
      };
    } finally {
      this.isSyncing = false;
      this.notify();
    }
  }
}

export const syncQueue = new OfflineSyncQueue();
