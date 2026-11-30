import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { useArticle, useArticleComments } from '../../hooks/useMagazine';
import { recordArticleRead, toggleArticleLike, toggleArticleBookmark, postComment } from '../../api/magazine';
import { isSuccess } from '../../lib/result';
import { Breadcrumbs } from '../../components/layout/Breadcrumbs';
import { LessonTextBody } from '../../components/lesson/LessonTextBody';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { Button } from '../../components/forms/Button';

export function ArticleDetailPage() {
  const { articleId = '' } = useParams();
  const { data: article, loading, error, reload } = useArticle(articleId);
  const { data: comments, reload: reloadComments } = useArticleComments(articleId);
  const [liked, setLiked] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const readRef = useRef<string | null>(null);

  useEffect(() => {
    if (article && readRef.current !== article.id) {
      readRef.current = article.id;
      recordArticleRead(article.id);
    }
  }, [article]);

  async function handleLike() {
    const result = await toggleArticleLike(articleId);
    if (isSuccess(result)) setLiked(result.value);
  }

  async function handleBookmark() {
    const result = await toggleArticleBookmark(articleId);
    if (isSuccess(result)) setBookmarked(result.value);
  }

  async function handleComment(e: FormEvent) {
    e.preventDefault();
    if (!commentBody.trim()) return;
    const result = await postComment(articleId, commentBody.trim());
    if (isSuccess(result)) {
      setCommentBody('');
      reloadComments();
    }
  }

  if (loading) return <LoadingSkeleton className="h-64 w-full" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!article) return null;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <Breadcrumbs items={[{ label: 'Magazine', to: '/magazine' }, { label: article.title }]} />

      {article.thumbnail_url && (
        <img src={article.thumbnail_url} alt="" className="h-56 w-full rounded-2xl object-cover" />
      )}

      <div>
        <span className="mb-2 inline-block rounded-full bg-gold-bg px-2.5 py-0.5 font-body text-[10.5px] font-bold uppercase tracking-wide text-gold">
          {article.category}
        </span>
        <h1 className="font-display text-[23px] font-extrabold text-txt">{article.title}</h1>
        {article.description && (
          <p className="mt-2 font-body text-[15px] text-txt-2">{article.description}</p>
        )}
      </div>

      <div className="flex gap-3">
        <Button variant={liked ? 'primary' : 'outline'} onClick={handleLike}>
          ♥ {liked ? 'Liked' : 'Like'}
        </Button>
        <Button variant={bookmarked ? 'primary' : 'outline'} onClick={handleBookmark}>
          🔖 {bookmarked ? 'Saved' : 'Save'}
        </Button>
      </div>

      <LessonTextBody delta={article.body_delta} />

      <section className="border-t border-border pt-6">
        <h2 className="mb-3 font-display text-[15px] font-bold text-txt">
          Comments {comments ? `(${comments.length})` : ''}
        </h2>
        <form onSubmit={handleComment} className="mb-4 flex gap-2">
          <input
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            placeholder="Add a comment…"
            className="flex-1 rounded-xl border border-border bg-surf-3 px-3.5 py-2.5 font-body text-[13.5px] text-txt outline-none focus:border-primary"
          />
          <Button type="submit">Post</Button>
        </form>
        <div className="flex flex-col gap-3">
          {comments?.map((comment) => (
            <div key={comment.id} className="flex gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-bg font-display text-[12px] font-bold text-primary">
                {comment.author_name[0]?.toUpperCase()}
              </div>
              <div>
                <p className="font-body text-[13px] font-semibold text-txt">{comment.author_name}</p>
                <p className="font-body text-[13.5px] text-txt-2">{comment.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
