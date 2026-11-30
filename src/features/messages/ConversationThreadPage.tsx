import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useMessages, useConversation } from '../../hooks/useMessaging';
import { sendMessage, markConversationRead } from '../../api/messaging';
import { Breadcrumbs } from '../../components/layout/Breadcrumbs';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';

export function ConversationThreadPage() {
  const { conversationId = '' } = useParams();
  const { appUser } = useAuth();
  const { data: conversation } = useConversation(conversationId);
  const { data: messages, loading, error } = useMessages(conversationId);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (conversationId) markConversationRead(conversationId);
  }, [conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages?.length]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    setSending(true);
    await sendMessage(conversationId, draft.trim());
    setSending(false);
    setDraft('');
  }

  const otherName =
    appUser && conversation
      ? conversation.participant_names[conversation.participant_ids.find((id) => id !== appUser.id) ?? '']
      : null;

  return (
    <div className="mx-auto flex h-[calc(100vh-140px)] max-w-2xl flex-col gap-4 md:h-[calc(100vh-100px)]">
      <Breadcrumbs items={[{ label: 'Messages', to: '/messages' }, { label: otherName ?? '…' }]} />

      <div className="flex flex-1 flex-col gap-2 overflow-y-auto rounded-2xl border border-border bg-surf p-4">
        {loading && <LoadingSkeleton className="h-10 w-2/3" count={3} />}
        {error && <ErrorState message={error} />}
        {messages?.map((message) => {
          const mine = message.sender_id === appUser?.id;
          return (
            <div key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[75%] rounded-2xl px-4 py-2.5 font-body text-[13.5px] ${
                  mine ? 'bg-primary text-white' : 'bg-surf-3 text-txt'
                }`}
              >
                {message.body}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSend} className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message…"
          className="flex-1 rounded-xl border border-border bg-surf-3 px-3.5 py-3 font-body text-[13.5px] text-txt outline-none focus:border-primary"
        />
        <button
          type="submit"
          disabled={sending}
          className="rounded-xl bg-primary px-5 py-3 font-display text-[13.5px] font-bold text-white disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </div>
  );
}
