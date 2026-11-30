import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { useClub, useMembership, useClubPosts, usePostComments } from '../../hooks/useClubs';
import { joinClub, leaveClub, toggleClubPostLike, addPostComment, type ClubPost } from '../../api/clubs';
import { isSuccess } from '../../lib/result';
import { Breadcrumbs } from '../../components/layout/Breadcrumbs';
import { Button } from '../../components/forms/Button';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { EmptyState } from '../../components/feedback/EmptyState';

export function ClubDetailPage() {
  const { clubId = '' } = useParams();
  const { data: club, loading, error, reload } = useClub(clubId);
  const { data: membership, reload: reloadMembership } = useMembership(clubId);
  const { data: posts, loading: postsLoading } = useClubPosts(clubId);
  const [joining, setJoining] = useState(false);

  async function handleJoin() {
    if (!club) return;
    setJoining(true);
    await joinClub(club);
    setJoining(false);
    reloadMembership();
  }

  async function handleLeave() {
    setJoining(true);
    await leaveClub(clubId);
    setJoining(false);
    reloadMembership();
  }

  if (loading) return <LoadingSkeleton className="h-64 w-full" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!club) return null;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <Breadcrumbs items={[{ label: 'Clubs', to: '/clubs' }, { label: club.name }]} />

      {club.banner_url && (
        <img src={club.banner_url} alt="" className="h-40 w-full rounded-2xl object-cover" />
      )}

      <div className="flex items-start justify-between gap-4">
        <div>
          <span className="text-3xl">{club.emoji}</span>
          <h1 className="mt-1 font-display text-[23px] font-extrabold text-txt">{club.name}</h1>
          {club.description && <p className="mt-1 font-body text-[14px] text-txt-2">{club.description}</p>}
          <p className="mt-2 font-body text-[11.5px] font-medium text-muted">
            {club.member_count} members · {club.category}
          </p>
        </div>
        {membership ? (
          <Button variant="outline" onClick={handleLeave} disabled={joining}>
            Leave
          </Button>
        ) : (
          <Button onClick={handleJoin} disabled={joining}>
            {club.requires_approval ? 'Request to join' : 'Join'}
          </Button>
        )}
      </div>

      <section className="border-t border-border pt-6">
        <h2 className="mb-3 font-display text-[15px] font-bold text-txt">Posts</h2>
        {postsLoading && <LoadingSkeleton className="h-24 w-full" count={2} />}
        {posts && posts.length === 0 && <EmptyState title="No posts yet" />}
        <div className="flex flex-col gap-4">
          {posts?.map((post) => (
            <ClubPostItem key={post.id} post={post} />
          ))}
        </div>
      </section>
    </div>
  );
}

function ClubPostItem({ post }: { post: ClubPost }) {
  const [liked, setLiked] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const { data: comments, reload: reloadComments } = usePostComments(post.id, showComments);

  async function handleLike() {
    const result = await toggleClubPostLike(post.id);
    if (isSuccess(result)) setLiked(result.value);
  }

  async function handleComment(e: FormEvent) {
    e.preventDefault();
    if (!commentBody.trim()) return;
    const result = await addPostComment(post.id, commentBody.trim());
    if (isSuccess(result)) {
      setCommentBody('');
      reloadComments();
    }
  }

  return (
    <article className="rounded-2xl border border-border bg-surf p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-bg font-display text-[12px] font-bold text-primary">
          {post.author_name[0]?.toUpperCase()}
        </div>
        <div>
          <p className="font-body text-[13px] font-semibold text-txt">{post.author_name}</p>
          {post.is_announcement && (
            <span className="rounded-full bg-gold-bg px-2 py-0.5 font-body text-[10px] font-bold uppercase tracking-wide text-gold">
              Announcement
            </span>
          )}
        </div>
      </div>
      {post.title && <p className="mb-1 font-display text-[15px] font-bold text-txt">{post.title}</p>}
      <p className="font-body text-[13.5px] text-txt-2">{post.body}</p>
      {post.image_url && (
        <img src={post.image_url} alt="" className="mt-3 max-h-64 w-full rounded-xl object-cover" />
      )}
      <div className="mt-3 flex gap-4 font-body text-[12px] font-semibold text-muted">
        <button onClick={handleLike} className={liked ? 'text-primary' : ''}>
          ♥ {post.like_count + (liked ? 1 : 0)}
        </button>
        <button onClick={() => setShowComments((s) => !s)}>💬 {post.comment_count}</button>
      </div>
      {showComments && (
        <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
          {comments?.map((comment) => (
            <div key={comment.id} className="font-body text-[12.5px]">
              <span className="font-semibold text-txt">{comment.author_name}</span>{' '}
              <span className="text-txt-2">{comment.body}</span>
            </div>
          ))}
          <form onSubmit={handleComment} className="flex gap-2">
            <input
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="Comment…"
              className="flex-1 rounded-lg border border-border bg-surf-3 px-3 py-1.5 font-body text-[12.5px] outline-none focus:border-primary"
            />
            <button type="submit" className="font-body text-[12.5px] font-bold text-primary">
              Post
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
