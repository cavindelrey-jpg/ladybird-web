import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useConversations } from '../../hooks/useMessaging';
import { searchUsers, startConversation, type PublicProfile } from '../../api/messaging';
import { isSuccess } from '../../lib/result';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Button } from '../../components/forms/Button';

export function ConversationsListPage() {
  const { appUser } = useAuth();
  const navigate = useNavigate();
  const { data: conversations, loading, error, reload } = useConversations();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicProfile[] | null>(null);
  const [searching, setSearching] = useState(false);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    const result = await searchUsers(query.trim());
    setSearching(false);
    if (isSuccess(result)) setResults(result.value.filter((p) => p.id !== appUser?.id));
  }

  async function handleStart(profile: PublicProfile) {
    const result = await startConversation(profile.id, profile.name, profile.photo_url);
    if (isSuccess(result)) navigate(`/messages/${result.value.id}`);
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-[23px] font-extrabold text-txt">Messages</h1>

      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find someone to message…"
          className="flex-1 rounded-xl border border-border bg-surf-3 px-3.5 py-2.5 font-body text-[13.5px] text-txt outline-none focus:border-primary"
        />
        <Button type="submit" disabled={searching}>
          Search
        </Button>
      </form>

      {results && results.length > 0 && (
        <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surf p-2">
          {results.map((profile) => (
            <button
              key={profile.id}
              onClick={() => handleStart(profile)}
              className="flex items-center gap-3 rounded-xl p-2.5 text-left hover:bg-surf-3"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-bg font-display text-[13px] font-bold text-primary">
                {profile.name[0]?.toUpperCase()}
              </div>
              <div>
                <p className="font-body text-[13.5px] font-semibold text-txt">{profile.name}</p>
                <p className="font-body text-[11.5px] text-muted">{profile.role_name ?? profile.role}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {loading && <LoadingSkeleton className="h-16 w-full" count={4} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {conversations && conversations.length === 0 && (
        <EmptyState title="No conversations yet" description="Search for someone above to start one." />
      )}
      {conversations && conversations.length > 0 && appUser && (
        <div className="flex flex-col gap-2">
          {conversations.map((conversation) => {
            const otherId = conversation.participant_ids.find((id) => id !== appUser.id) ?? '';
            const name = conversation.participant_names[otherId] ?? 'Unknown';
            const photo = conversation.participant_photos[otherId];
            const unread = conversation.unread_count[appUser.id] ?? 0;
            return (
              <Link
                key={conversation.id}
                to={`/messages/${conversation.id}`}
                className="flex items-center gap-3 rounded-xl border border-border bg-surf px-4 py-3 shadow-sm hover:shadow-md"
              >
                {photo ? (
                  <img src={photo} alt="" className="h-10 w-10 rounded-full object-cover" />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-bg font-display text-[13px] font-bold text-primary">
                    {name[0]?.toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[13.5px] font-bold text-txt">{name}</p>
                  <p className="truncate font-body text-[12px] text-muted">
                    {conversation.last_message_text ?? 'No messages yet'}
                  </p>
                </div>
                {unread > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 font-body text-[10.5px] font-bold text-white">
                    {unread}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
