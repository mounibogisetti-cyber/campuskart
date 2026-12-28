import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { useApp } from '@/src/context/AppContext';
import { formatRelativeDate } from '@/src/lib/constants';
import { getReadableErrorMessage } from '@/src/lib/firebase';
import {
  markConversationRead,
  sendMessage,
  subscribeToMessages,
} from '@/src/services/chatService';
import type { Conversation, Message } from '@/src/types';

export function MessagesPanel({
  conversations,
  selectedConvId,
  onSelectConv,
}: {
  conversations: Conversation[];
  selectedConvId: string;
  onSelectConv: (id: string) => void;
}) {
  const { user, publicProfile, showToast } = useApp();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeConv = conversations.find((c) => c.id === selectedConvId) || conversations[0] || null;

  useEffect(() => {
    if (!activeConv || !user) {
      setMessages([]);
      return;
    }
    if (activeConv.unreadBy?.includes(user.uid)) {
      markConversationRead(activeConv.id, user.uid, activeConv.unreadBy).catch(() => undefined);
    }
    const unsub = subscribeToMessages(
      activeConv.id,
      (list) => {
        setMessages(list);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      },
      (err) => {
        showToast(getReadableErrorMessage(err), 'error');
      }
    );
    return unsub;
  }, [activeConv?.id, user?.uid, showToast]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeConv || !user || !draft.trim()) return;
    const otherId = activeConv.participantIds.find((id) => id !== user.uid);
    if (!otherId) return;
    setSending(true);
    try {
      await sendMessage(
        activeConv.id,
        user.uid,
        publicProfile?.displayName || user.displayName || 'Student',
        otherId,
        draft,
        activeConv.listingTitle || ''
      );
      setDraft('');
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  if (conversations.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <h3 className="font-display text-lg font-semibold text-slate-900">
          No messages yet
        </h3>
        <p className="mt-1.5 text-sm text-slate-600">
          Open any listing and select &ldquo;Message seller&rdquo; to start a private conversation.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden min-h-[480px]">
      {/* Thread list */}
      <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
        {conversations.map((conv) => {
          const otherId = conv.participantIds.find((id) => id !== user?.uid) || '';
          const otherName = conv.participantNames?.[otherId] || 'Student';
          const isUnread = Boolean(user && conv.unreadBy?.includes(user.uid));
          const isActive = activeConv?.id === conv.id;
          return (
            <button
              key={conv.id}
              type="button"
              onClick={() => onSelectConv(conv.id)}
              className={`w-full text-left p-4 transition-colors cursor-pointer ${
                isActive ? 'bg-[#ECFDF5]' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-sm truncate ${isUnread ? 'font-bold text-slate-900' : 'font-medium text-slate-800'}`}>
                  {otherName}
                </span>
                <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                  {formatRelativeDate(conv.updatedAt?.toDate?.() || null)}
                </span>
              </div>
              {conv.listingTitle && (
                <p className="mt-0.5 text-xs text-[#166534] truncate">{conv.listingTitle}</p>
              )}
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className={`text-xs truncate ${isUnread ? 'text-slate-900 font-medium' : 'text-slate-500'}`}>
                  {conv.lastMessage || 'Conversation started'}
                </p>
                {isUnread && (
                  <span className="text-[11px] font-semibold text-[#14532D] shrink-0">
                    New
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </aside>

      {/* Active thread */}
      <section className="lg:col-span-8 flex flex-col max-h-[540px]">
        {activeConv && (
          <>
            <header className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAF9]">
              <p className="font-display text-base font-semibold text-slate-900">
                {activeConv.participantNames?.[
                  activeConv.participantIds.find((id) => id !== user?.uid) || ''
                ] || 'Student'}
              </p>
              {activeConv.listingTitle && (
                <p className="text-xs text-slate-600 truncate">About: {activeConv.listingTitle}</p>
              )}
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-white">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-10">
                  Send the first message to coordinate details or campus pickup.
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === user?.uid;
                  return (
                    <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[80%] rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                          mine
                            ? 'bg-[#14532D] text-white'
                            : 'bg-slate-100 text-slate-900'
                        }`}
                      >
                        {m.text}
                      </div>
                      <span className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {formatRelativeDate(m.createdAt?.toDate?.() || null)}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            <form onSubmit={handleSend} className="p-3.5 border-t border-slate-200 flex gap-2 bg-white">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={1200}
                placeholder="Write a message..."
                aria-label="Message text"
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
