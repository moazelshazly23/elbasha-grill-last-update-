/**
 * EL BASHA GRILL - Central Cloud Backend API v1 Client
 * Handles JWT Access + Refresh Token rotation, WebSocket realtime stream,
 * POS Heartbeat, Owner Command Center endpoints, and Offline Outbox Sync.
 */

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  meta?: { page: number; limit: number; total: number; totalPages: number };
  error?: { code: string; message: string; details?: any };
  timestamp?: string;
}

const STORAGE_KEYS = {
  ACCESS_TOKEN: 'elbasha_v1_access_token',
  REFRESH_TOKEN: 'elbasha_v1_refresh_token',
  USER: 'elbasha_v1_user',
  DEVICE_ID: 'elbasha_v1_device_id',
  API_BASE: 'elbasha_v1_api_base',
};

function getOrCreateDeviceId(): string {
  try {
    let existing = localStorage.getItem(STORAGE_KEYS.DEVICE_ID);
    if (!existing) {
      const rand = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Date.now().toString(36);
      existing = `pos-desktop-${rand}`;
      localStorage.setItem(STORAGE_KEYS.DEVICE_ID, existing);
    }
    return existing;
  } catch {
    return 'pos-desktop-main';
  }
}

class CentralApiClient {
  private refreshPromise: Promise<boolean> | null = null;
  private ws: WebSocket | null = null;
  private wsListeners: Set<(event: string, data: any) => void> = new Set();
  private heartbeatTimer: number | null = null;

  public getApiBase(): string {
    try {
      const custom = localStorage.getItem(STORAGE_KEYS.API_BASE);
      if (custom && custom.trim()) return custom.replace(/\/$/, '');
    } catch {
      // ignore
    }
    return '/api/v1';
  }

  public setApiBase(url: string): void {
    try {
      if (url.trim()) localStorage.setItem(STORAGE_KEYS.API_BASE, url.trim().replace(/\/$/, ''));
      else localStorage.removeItem(STORAGE_KEYS.API_BASE);
    } catch {
      // ignore
    }
  }

  public getDeviceId(): string {
    return getOrCreateDeviceId();
  }

  public getAccessToken(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    } catch {
      return null;
    }
  }

  public getRefreshToken(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
    } catch {
      return null;
    }
  }

  public setTokens(accessToken: string, refreshToken: string, user?: any): void {
    try {
      localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
      localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
      if (user) localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    } catch {
      // ignore
    }
  }

  public clearTokens(): void {
    try {
      localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER);
    } catch {
      // ignore
    }
  }

  public async login(payload: {
    username?: string;
    password?: string;
    pin?: string;
    deviceName?: string;
    deviceType?: 'desktop_pos' | 'android_owner' | 'admin_web';
  }): Promise<ApiResponse<{ accessToken: string; refreshToken: string; user: any }>> {
    try {
      const res = await fetch(`${this.getApiBase()}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          deviceId: this.getDeviceId(),
          deviceName: payload.deviceName || 'EL BASHA POS Terminal',
          deviceType: payload.deviceType || 'desktop_pos',
        }),
      });
      const json: ApiResponse<any> = await res.json();
      if (json.success && json.data?.accessToken) {
        this.setTokens(json.data.accessToken, json.data.refreshToken, json.data.user);
      }
      return json;
    } catch (err: any) {
      return {
        success: false,
        error: { code: 'NETWORK_ERROR', message: err?.message || 'Unable to reach central server' },
      };
    }
  }

  public async logout(): Promise<void> {
    const token = this.getAccessToken();
    const refreshToken = this.getRefreshToken();
    this.stopHeartbeat();
    this.disconnectWebSocket();
    try {
      if (token) {
        await fetch(`${this.getApiBase()}/auth/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ refreshToken }),
        });
      }
    } catch {
      // ignore network error on logout
    } finally {
      this.clearTokens();
    }
  }

  private async tryRefreshToken(): Promise<boolean> {
    if (this.refreshPromise) return this.refreshPromise;
    const rt = this.getRefreshToken();
    if (!rt) return false;

    this.refreshPromise = (async () => {
      try {
        const res = await fetch(`${this.getApiBase()}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: rt }),
        });
        if (!res.ok) return false;
        const json: ApiResponse<any> = await res.json();
        if (json.success && json.data?.accessToken) {
          this.setTokens(json.data.accessToken, json.data.refreshToken, json.data.user);
          return true;
        }
        return false;
      } catch {
        return false;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  public async request<T = any>(
    endpoint: string,
    options: RequestInit = {},
    retryAuth = true
  ): Promise<ApiResponse<T>> {
    const token = this.getAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Device-Id': this.getDeviceId(),
      ...(options.headers as Record<string, string> | undefined),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    try {
      const res = await fetch(`${this.getApiBase()}${endpoint}`, { ...options, headers });
      if (res.status === 401 && retryAuth && this.getRefreshToken()) {
        const refreshed = await this.tryRefreshToken();
        if (refreshed) {
          return this.request<T>(endpoint, options, false);
        }
      }
      const data = await res.json();
      return data as ApiResponse<T>;
    } catch (err: any) {
      return {
        success: false,
        error: { code: 'NETWORK_ERROR', message: err?.message || 'Network unavailable' },
      };
    }
  }

  // --- Owner Command Center Endpoints ---
  public getOwnerDashboard(branchId?: string) {
    const q = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
    return this.request(`/owner/dashboard${q}`);
  }

  public getOwnerReport(period: 'daily' | 'weekly' | 'monthly' | 'custom', startDate?: string, endDate?: string) {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    const qs = params.toString();
    return this.request(`/owner/reports/${period}${qs ? `?${qs}` : ''}`);
  }

  public getOwnerOrders(status?: string, q?: string, page = 1) {
    const params = new URLSearchParams({ page: String(page), limit: '50' });
    if (status && status !== 'all') params.set('status', status);
    if (q) params.set('q', q);
    return this.request(`/owner/orders?${params.toString()}`);
  }

  public getOwnerInventory() {
    return this.request('/owner/inventory');
  }

  public getOwnerEmployees() {
    return this.request('/owner/employees');
  }

  public getOwnerExpenses(page = 1) {
    return this.request(`/owner/expenses?page=${page}&limit=50`);
  }

  public getOwnerNotifications() {
    return this.request('/owner/notifications');
  }

  public markNotificationRead(id: string) {
    return this.request(`/owner/notifications/${id}/read`, { method: 'PATCH' });
  }

  public getDevicesStatus() {
    return this.request('/owner/devices/status');
  }

  public adjustInventory(payload: {
    ingredientId: string;
    quantityDelta: number;
    movementType: 'adjustment' | 'wastage' | 'purchase_in';
    notes?: string;
  }) {
    return this.request('/inventory/adjust', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Sync Engine ---
  public syncPush(operations: any[]) {
    return this.request('/sync/push', {
      method: 'POST',
      body: JSON.stringify({
        deviceId: this.getDeviceId(),
        operations,
      }),
    });
  }

  public syncAcknowledge(operationIds: string[]) {
    return this.request('/sync/acknowledge', {
      method: 'POST',
      body: JSON.stringify({
        deviceId: this.getDeviceId(),
        operationIds,
      }),
    });
  }

  public syncPull(since?: string) {
    const q = since ? `?since=${encodeURIComponent(since)}` : '';
    return this.request(`/sync/pull${q}`);
  }

  public syncStatus() {
    return this.request('/sync/status');
  }

  public pushPrinterLog(payload: { job?: any; log?: any }) {
    return this.request('/printers/logs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Heartbeat & WebSocket Real-time ---
  public startHeartbeat(getPendingCount: () => number): void {
    this.stopHeartbeat();
    const beat = async () => {
      if (!this.getAccessToken() || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      await this.request('/owner/devices/heartbeat', {
        method: 'POST',
        body: JSON.stringify({
          deviceId: this.getDeviceId(),
          pendingOutboxCount: getPendingCount(),
        }),
      });
    };
    beat();
    if (typeof window !== 'undefined') {
      this.heartbeatTimer = window.setInterval(beat, 30_000);
    }
  }

  public stopHeartbeat(): void {
    if (this.heartbeatTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  public subscribeRealtime(listener: (event: string, data: any) => void): () => void {
    this.wsListeners.add(listener);
    this.ensureWebSocket();
    return () => {
      this.wsListeners.delete(listener);
    };
  }

  private ensureWebSocket(): void {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/v1/stream`;
      const socket = new WebSocket(wsUrl);
      socket.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          if (parsed?.event) {
            this.wsListeners.forEach((cb) => cb(parsed.event, parsed.data));
          }
        } catch {
          // ignore non-json frames
        }
      };
      socket.onclose = () => {
        this.ws = null;
      };
      socket.onerror = () => {
        // silent fallback
      };
      this.ws = socket;
    } catch {
      // ignore ws init failure
    }
  }

  public disconnectWebSocket(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}

export const apiClient = new CentralApiClient();
