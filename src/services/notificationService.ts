import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  ALLOWED_NOTIFICATION_TYPES,
  isValidInternalLink,
  validateNotificationFields,
} from '@/src/lib/domainRules';
import { db, handleFirestoreError } from '@/src/lib/firebase';
import {
  OperationType,
  type NotificationItem,
  type NotificationType,
} from '@/src/types';

export { ALLOWED_NOTIFICATION_TYPES, isValidInternalLink };

export function buildNotificationId(type: NotificationType, sourceId: string): string {
  return `${type}_${sourceId}`;
}

/**
 * Pure payload builder for atomic transactions and writeBatches.
 * Standalone fire-and-forget notification creation is intentionally disallowed:
 * Firestore rules require notifications to be written atomically with their source event.
 */
export function buildNotificationPayload(payload: {
  recipientId: string;
  actorId: string;
  type: NotificationType;
  sourceId: string;
  conversationId?: string;
  title: string;
  body: string;
  link: string;
}): { id: string; data: Record<string, unknown> } {
  validateNotificationFields(payload);

  const data: Record<string, unknown> = {
    recipientId: payload.recipientId,
    actorId: payload.actorId,
    type: payload.type,
    sourceId: payload.sourceId,
    title: payload.title.trim().slice(0, 100),
    body: payload.body.trim().slice(0, 240),
    link: payload.link.slice(0, 200),
    read: false,
    createdAt: serverTimestamp(),
  };
  if (payload.conversationId) {
    data.conversationId = payload.conversationId;
  }

  return {
    id: buildNotificationId(payload.type, payload.sourceId),
    data,
  };
}

export function subscribeToNotifications(
  userId: string,
  onData: (items: NotificationItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'notifications';
  const q = query(
    collection(db, path),
    where('recipientId', '==', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NotificationItem, 'id'>),
        }))
        .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(items: NotificationItem[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, 'notifications', n.id), { read: true });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteNotification(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'notifications', notificationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
