import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, Send, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { ConversationDTO, MessageDTO } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function MessagesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [activeId, setActiveId] = useState<string | null>(searchParams.get('conversationId'));
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);

  const loadConversations = () => {
    if (!user) return;
    setLoading(true);
    setInboxError(null);
    apiRequest<{ conversations: ConversationDTO[] }>('/api/v1/conversations')
      .then((res) => {
        setConversations(res.conversations);
        if (!activeId && res.conversations.length > 0) {
          setActiveId(res.conversations[0].id);
        }
      })
      .catch((err) => {
        setInboxError(err instanceof Error ? err.message : 'Unable to load inbox.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadConversations();
  }, [user?.id]);

  useEffect(() => {
    if (!activeId || !user) return;
    setMessagesLoading(true);
    apiRequest<{ messages: MessageDTO[] }>(`/api/v1/conversations/${activeId}/messages`)
      .then((res) => {
        setMessages(res.messages);
        setConversations((prev) =>
          prev.map((c) => (c.id === activeId ? { ...c, unreadCount: 0 } : c))
        );
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Unable to load conversation messages.', 'error');
      })
      .finally(() => setMessagesLoading(false));
  }, [activeId, user?.id]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    try {
      const res = await apiRequest<{ message: MessageDTO }>(
        `/api/conversations/${activeId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ text: draft.trim() }),
        }
      );
      setMessages((prev) => [...prev, res.message]);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeId
            ? { ...c, lastMessage: res.message.text, lastMessageAt: res.message.createdAt }
            : c
        )
      );
      setDraft('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Message failed to send.', 'error');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-semibold text-stone-900">Sign in to read your messages.</p>
        <Link
          to="/login?redirect=/messages"
          className="mt-4 inline-block rounded-xl bg-[#FF385C] px-6 py-2.5 text-sm font-semibold text-white"
        >
          Log in
        </Link>
      </div>
    );
  }

  const activeConv = conversations.find((c) => c.id === activeId) || null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-extrabold text-stone-900 mb-6">Messages</h1>

      <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-stone-200 bg-white lg:grid-cols-12 min-h-[560px]">
        {/* Left Thread List */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-stone-200 overflow-y-auto">
          {loading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-16 rounded-xl bg-stone-100 animate-pulse" />
              ))}
            </div>
          ) : inboxError ? (
            <div className="p-6 text-center space-y-2">
              <AlertCircle className="mx-auto h-6 w-6 text-rose-500" />
              <p className="text-xs font-semibold text-stone-800">{inboxError}</p>
              <button
                type="button"
                onClick={loadConversations}
                className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Retry
              </button>
            </div>
          ) : conversations.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-500">
              No conversations yet. Click "Message Host" on any listing to start chatting.
            </div>
          ) : (
            conversations.map((conv) => {
              const other =
                conv.participants.find((p) => p.id !== user.id) || conv.participants[0];
              const isSelected = conv.id === activeId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setActiveId(conv.id)}
                  className={`w-full text-left p-4 border-b border-stone-100 transition-colors ${
                    isSelected ? 'bg-stone-100/90' : 'hover:bg-stone-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-stone-900 truncate">
                      {other?.name}
                      {other?.verified && (
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      )}
                    </span>
                    {conv.unreadCount > 0 && (
                      <span className="rounded-md bg-[#FF385C] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>
                  {conv.listingTitle && (
                    <p className="mt-0.5 text-xs font-medium text-stone-600 truncate">
                      {conv.listingTitle}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-stone-500 truncate">{conv.lastMessage}</p>
                </button>
              );
            })
          )}
        </div>

        {/* Right Chat Area */}
        <div className="lg:col-span-8 flex flex-col">
          {activeConv ? (
            <>
              <div className="border-b border-stone-200 px-5 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-stone-900">
                    {activeConv.participants.find((p) => p.id !== user.id)?.name}
                  </h2>
                  {activeConv.listingTitle && (
                    <Link
                      to={`/listing/${activeConv.listingId}`}
                      className="text-xs text-[#FF385C] hover:underline truncate block"
                    >
                      {activeConv.listingTitle}
                    </Link>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#FAFAF9]">
                {messagesLoading ? (
                  <div className="space-y-3">
                    <div className="h-12 w-2/3 rounded-2xl bg-stone-200/70 animate-pulse" />
                    <div className="ml-auto h-12 w-1/2 rounded-2xl bg-stone-200/70 animate-pulse" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center text-xs text-stone-500 py-8">
                    No messages yet. Say hello to start coordinating handover details.
                  </div>
                ) : (
                  messages.map((m) => {
                  const mine = m.senderId === user.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          mine
                            ? 'bg-stone-900 text-white'
                            : 'bg-white border border-stone-200 text-stone-800'
                        }`}
                      >
                        <p>{m.text}</p>
                        <p
                          className={`mt-1 text-[10px] ${
                            mine ? 'text-stone-400 text-right' : 'text-stone-400'
                          }`}
                        >
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                    </div>
                  );
                })
                )}
              </div>

              <form
                onSubmit={handleSend}
                className="border-t border-stone-200 p-4 flex items-center gap-2.5 bg-white"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message about availability or handover..."
                  aria-label="Message text"
                  className="flex-1 rounded-xl border border-stone-300 px-4 py-2.5 text-sm focus:border-stone-900 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF385C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#E31C5F]"
                >
                  <Send className="h-4 w-4" />
                  Send
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-10 text-sm text-stone-500">
              Select a conversation to view messages.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
