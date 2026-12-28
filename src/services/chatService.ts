import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { VALIDATION_LIMITS } from '@/src/lib/constants';
import { db, handleFirestoreError } from '@/src/lib/firebase';
import { buildNotificationPayload } from '@/src/services/notificationService';
import { OperationType, type Conversation, type Message } from '@/src/types';

export function buildConversationId(uidA: string, uidB: string, listingId = ''): string {
  const pair = [uidA, uidB].sort().join('_');
  const suffix = listingId ? `_${listingId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}` : '';
  return `${pair}${suffix}`.slice(0, 128);
}

export async function startOrOpenConversation(params: {
  currentUserId: string;
  currentUserName: string;
  otherUserId: string;
  otherUserName: string;
  listingId?: string;
  listingTitle?: string;
}): Promise<string> {
  const convId = buildConversationId(
    params.currentUserId,
    params.otherUserId,
    params.listingId || ''
  );
  const convRef = doc(db, 'conversations', convId);
  try {
    const snap = await getDoc(convRef);
    if (snap.exists()) return convId;
    await setDoc(convRef, {
      participantIds: [params.currentUserId, params.otherUserId].sort(),
      participantNames: {
        [params.currentUserId]: params.currentUserName.slice(0, 80) || 'Student',
        [params.otherUserId]: params.otherUserName.slice(0, 80) || 'Student',
      },
      listingId: (params.listingId || '').slice(0, 128),
      listingTitle: (params.listingTitle || '').slice(0, 120),
      lastMessage: '',
      lastSenderId: params.currentUserId,
      unreadBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return convId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
  }
}

export function subscribeToConversations(
  userId: string,
  onData: (conversations: Conversation[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'conversations';
  const q = query(
    collection(db, path),
    where('participantIds', 'array-contains', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Conversation, 'id'>) }))
        .sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToMessages(
  conversationId: string,
  onData: (messages: Message[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `conversations/${conversationId}/messages`;
  const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Message, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/**
 * Atomically writes the message, updates conversation metadata, and emits an event-bound
 * notification tied strictly to the newly created message ID.
 */
export async function sendMessage(
  conversationId: string,
  senderId: string,
  senderName: string,
  otherUserId: string,
  text: string,
  listingTitle = ''
): Promise<void> {
  const trimmed = text.trim().slice(0, VALIDATION_LIMITS.MESSAGE_MAX);
  if (!trimmed) return;
  const msgPath = `conversations/${conversationId}/messages`;
  try {
    const msgRef = doc(collection(db, msgPath));
    const batch = writeBatch(db);
    batch.set(msgRef, {
      conversationId,
      senderId,
      text: trimmed,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'conversations', conversationId), {
      lastMessage: trimmed.slice(0, 300),
      lastSenderId: senderId,
      unreadBy: [otherUserId],
      updatedAt: serverTimestamp(),
    });
    const notif = buildNotificationPayload({
      recipientId: otherUserId,
      actorId: senderId,
      type: 'message',
      sourceId: msgRef.id,
      conversationId,
      title: `New message from ${senderName}`,
      body: listingTitle ? `${listingTitle}: ${trimmed.slice(0, 120)}` : trimmed.slice(0, 160),
      link: `/dashboard?tab=messages&conv=${encodeURIComponent(conversationId)}`,
    });
    batch.set(doc(db, 'notifications', notif.id), notif.data);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, msgPath);
  }
}

export async function markConversationRead(
  conversationId: string,
  userId: string,
  currentUnreadBy: string[]
): Promise<void> {
  if (!currentUnreadBy.includes(userId)) return;
  const convPath = `conversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      unreadBy: currentUnreadBy.filter((id) => id !== userId),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, convPath);
  }
}
