import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import { auth, db } from './config';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return errInfo;
}

export interface CloudChatMessage {
  id: string;
  userId: string;
  role: 'user' | 'model' | 'system';
  content: string;
  modelUsed: string;
  timestamp: string;
}

export class FirestoreSyncService {
  private static instance: FirestoreSyncService;

  public static getInstance(): FirestoreSyncService {
    if (!FirestoreSyncService.instance) {
      FirestoreSyncService.instance = new FirestoreSyncService();
    }
    return FirestoreSyncService.instance;
  }

  public async backupToCloud(
    userId: string,
    data: Record<string, any> | string
  ): Promise<{ success: boolean; error?: string }> {
    const path = `users/${userId}/cloud_sync/latest_backup`;
    try {
      const payloadJson = typeof data === 'string' ? data : JSON.stringify(data);
      const parsed = typeof data === 'string' ? JSON.parse(data) : data;
      const syncRef = doc(db, 'users', userId, 'cloud_sync', 'latest_backup');
      await setDoc(syncRef, {
        userId,
        updatedAt: new Date().toISOString(),
        ordersCount: Array.isArray(parsed?.orders) ? parsed.orders.length : 0,
        payloadJson,
      });
      return { success: true };
    } catch (e: any) {
      const info = handleFirestoreError(e, OperationType.WRITE, path);
      return { success: false, error: info.error || 'فشل الحفظ السحابي' };
    }
  }

  public async loadFromCloud(
    userId: string
  ): Promise<{ success: boolean; data?: Record<string, any>; error?: string }> {
    const path = `users/${userId}/cloud_sync/latest_backup`;
    try {
      const syncRef = doc(db, 'users', userId, 'cloud_sync', 'latest_backup');
      const snap = await getDoc(syncRef);
      if (snap.exists() && snap.data().payloadJson) {
        const parsed = JSON.parse(snap.data().payloadJson);
        return { success: true, data: parsed };
      }
      return { success: false, error: 'لا توجد بيانات سحابية محفوظة مسبقاً' };
    } catch (e: any) {
      const info = handleFirestoreError(e, OperationType.GET, path);
      return { success: false, error: info.error || 'فشل استرجاع البيانات السحابية' };
    }
  }

  public async saveChatMessage(
    userId: string,
    message: Omit<CloudChatMessage, 'userId'>
  ): Promise<void> {
    const path = `users/${userId}/chat_history/${message.id}`;
    try {
      const msgRef = doc(db, 'users', userId, 'chat_history', message.id);
      await setDoc(msgRef, { ...message, userId });
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  public async loadChatHistory(userId: string): Promise<CloudChatMessage[]> {
    const path = `users/${userId}/chat_history`;
    try {
      const chatCol = collection(db, 'users', userId, 'chat_history');
      const q = query(chatCol, orderBy('timestamp', 'asc'), limit(50));
      const snaps = await getDocs(q);
      const messages: CloudChatMessage[] = [];
      snaps.forEach((docSnap) => {
        messages.push(docSnap.data() as CloudChatMessage);
      });
      return messages;
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
      return [];
    }
  }
}

export const firestoreSyncService = FirestoreSyncService.getInstance();
