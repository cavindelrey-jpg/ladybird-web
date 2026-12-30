import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AppIcon } from "../components/icons/NavIcons";
import { UserAvatar } from "../components/common/UserAvatar";
import {
  ArticleEditorModal,
  type ArticleEditorValues,
} from "../components/magazine/ArticleEditorModal";
import { useAuth } from "../context/AuthContext";
import {
  deleteMagazineArticle,
  fetchArticleComments,
  fetchMagazineArticleById,
  fetchMagazineArticles,
  postArticleComment,
  recordArticleRead,
  toggleArticleBookmark,
  toggleArticleLike,
  updateMagazineArticle,
  type ArticleComment,
  type MagazineArticle,
} from "../api/communityApi";
import {
  deltaToEditableMarkdown,
  estimateReadingTimeMinutes,
  parseArticleContent,
  type ArticleBlock,
  type InlineRun,
} from "../lib/articleContent";

function renderInlineRuns(runs: InlineRun[], keyPrefix: string) {
  return runs.map((run, idx) => {
    const key = `${keyPrefix}-${idx}`;
    let node: React.ReactNode = run.text;

    if (run.code) {
      node = (
        <code
          key={`${key}-code`}
          className="rounded bg-[var(--color-surf-2)] px-1.5 py-0.5 font-mono text-[0.9em] text-[var(--color-primary)]"
        >
          {node}
        </code>
      );
    }
    if (run.bold)
      node = (
        <strong key={`${key}-b`} className="font-bold text-[var(--color-txt)]">
          {node}
        </strong>
      );
    if (run.italic)
      node = (
        <em key={`${key}-i`} className="italic">
          {node}
        </em>
      );
    if (run.underline) node = <u key={`${key}-u`}>{node}</u>;
    if (run.strike) node = <s key={`${key}-s`}>{node}</s>;
    if (run.link) {
      node = (
        <a
          key={`${key}-a`}
          href={run.link}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[var(--color-primary)] underline decoration-[var(--color-primary)]/40 underline-offset-4 hover:decoration-[var(--color-primary)]"
        >
          {node}
        </a>
      );
    }

    return <span key={key}>{node}</span>;
  });
}

function ArticleBodyRenderer({ blocks }: { blocks: ArticleBlock[] }) {
  return (
    <div className="space-y-6 text-[16.5px] leading-[1.82] text-[var(--color-txt)] sm:text-[18px] sm:leading-[1.85]">
      {blocks.map((block, idx) => {
        const key = `blk-${idx}`;
        switch (block.type) {
          case "heading": {
            if (block.level === 1) {
              return (
                <h2
                  key={key}
                  className="font-editorial pt-4 text-[26px] font-medium leading-[1.2] tracking-[-0.015em] text-[var(--color-txt)] sm:text-[30px]"
                >
                  {renderInlineRuns(block.runs, key)}
                </h2>
              );
            }
            if (block.level === 2) {
              return (
                <h2
                  key={key}
                  className="font-editorial pt-3 text-[22px] font-medium leading-[1.25] tracking-[-0.01em] text-[var(--color-txt)] sm:text-[26px]"
                >
                  {renderInlineRuns(block.runs, key)}
                </h2>
              );
            }
            return (
              <h3
                key={key}
                className="pt-2 text-[18px] font-semibold leading-[1.35] text-[var(--color-txt)] sm:text-[20px]"
              >
                {renderInlineRuns(block.runs, key)}
              </h3>
            );
          }

          case "blockquote":
            return (
              <blockquote
                key={key}
                className="my-7 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/70 px-5 py-4 text-[16.5px] leading-[1.75] text-[var(--color-txt-2)] sm:text-[18px]"
              >
                {renderInlineRuns(block.runs, key)}
              </blockquote>
            );

          case "list": {
            const ListTag = block.ordered ? "ol" : "ul";
            return (
              <ListTag
                key={key}
                className={`space-y-2.5 pl-6 text-[var(--color-txt)] ${
                  block.ordered ? "list-decimal" : "list-disc"
                }`}
              >
                {block.items.map((itemRuns, itemIdx) => (
                  <li
                    key={`${key}-li-${itemIdx}`}
                    className="pl-1 leading-[1.78]"
                  >
                    {renderInlineRuns(itemRuns, `${key}-li-${itemIdx}`)}
                  </li>
                ))}
              </ListTag>
            );
          }

          case "code":
            return (
              <pre
                key={key}
                className="overflow-x-auto rounded-[12px] border border-[var(--color-border)] bg-[var(--color-shell)] p-4 font-mono text-[13.5px] leading-relaxed text-[var(--color-shell-text)]"
              >
                <code>{block.code}</code>
              </pre>
            );

          case "image":
            return (
              <figure key={key} className="my-8">
                <img
                  src={block.url}
                  alt={block.caption ?? "Article illustration"}
                  loading="lazy"
                  className="w-full rounded-[12px] border border-[var(--color-border)] object-cover shadow-[var(--shadow-sm)]"
                />
                {block.caption && (
                  <figcaption className="mt-2.5 text-center text-[13px] text-[var(--color-muted)]">
                    {block.caption}
                  </figcaption>
                )}
              </figure>
            );

          case "divider":
            return (
              <hr
                key={key}
                className="my-8 border-t border-[var(--color-border)]"
              />
            );

          case "paragraph":
          default:
            return (
              <p key={key} className="break-words text-[var(--color-txt)]">
                {renderInlineRuns(block.runs, key)}
              </p>
            );
        }
      })}
    </div>
  );
}

export function ArticleReaderPage() {
  const { articleId } = useParams<{ articleId: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, user, profile, isSuperAdmin, openSignInModal } =
    useAuth();

  const [article, setArticle] = useState<MagazineArticle | null>(null);
  const [related, setRelated] = useState<MagazineArticle[]>([]);
  const [comments, setComments] = useState<ArticleComment[]>([]);
  const [liked, setLiked] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  // Comment composer
  const [commentDraft, setCommentDraft] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);

  // Edit & delete
  const [editOpen, setEditOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadArticle = useCallback(async () => {
    if (!articleId) return;
    setLoading(true);
    setError(null);
    const [detailRes, commentsList, allRes] = await Promise.all([
      fetchMagazineArticleById(articleId, user?.id ?? null),
      fetchArticleComments(articleId),
      fetchMagazineArticles(),
    ]);

    if (detailRes.error || !detailRes.article) {
      setError(detailRes.error ?? "Article not found.");
      setArticle(null);
    } else {
      setArticle(detailRes.article);
      setLiked(detailRes.liked);
      setBookmarked(detailRes.bookmarked);
    }
    setComments(commentsList);
    setRelated(allRes.data.filter((a) => a.id !== articleId).slice(0, 3));
    setLoading(false);
  }, [articleId, user?.id]);

  useEffect(() => {
    void loadArticle();
  }, [loadArticle]);

  // Record unique read for signed-in readers
  useEffect(() => {
    if (article?.id && user?.id) {
      void recordArticleRead(article.id, user.id);
    }
  }, [article?.id, user?.id]);

  // Scroll workspace back to top when switching articles
  useEffect(() => {
    const mainEl = document.getElementById("main-workspace");
    if (mainEl) mainEl.scrollTo({ top: 0, behavior: "smooth" });
  }, [articleId]);

  const blocks = useMemo(() => {
    if (!article) return [];
    return parseArticleContent(article.body_delta, article.body_text);
  }, [article]);

  const readingMinutes = useMemo(
    () => (article ? estimateReadingTimeMinutes(article.body_text) : 1),
    [article],
  );

  const canEdit = Boolean(article && user && user.id === article.author_id);
  const canModerate = Boolean(
    article && ((user && user.id === article.author_id) || isSuperAdmin),
  );

  const handleToggleLike = async () => {
    if (!article) return;
    if (!isAuthenticated) {
      openSignInModal();
      return;
    }
    setFeedback(null);
    const res = await toggleArticleLike(article.id);
    if (res.error) {
      setFeedback({ kind: "error", text: res.error });
      return;
    }
    const nextLiked = Boolean(res.liked);
    setLiked(nextLiked);
    setArticle((prev) =>
      prev
        ? {
            ...prev,
            like_count: Math.max(0, prev.like_count + (nextLiked ? 1 : -1)),
          }
        : prev,
    );
  };

  const handleToggleBookmark = async () => {
    if (!article) return;
    if (!isAuthenticated) {
      openSignInModal();
      return;
    }
    setFeedback(null);
    const res = await toggleArticleBookmark(article.id);
    if (res.error) {
      setFeedback({ kind: "error", text: res.error });
      return;
    }
    const nextSaved = Boolean(res.bookmarked);
    setBookmarked(nextSaved);
    setFeedback({
      kind: "success",
      text: nextSaved
        ? "Article saved to your Bookmarks."
        : "Article removed from your Bookmarks.",
    });
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2200);
      }
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!article || !commentDraft.trim()) return;
    if (!user || !profile) {
      openSignInModal();
      return;
    }
    setCommentBusy(true);
    setFeedback(null);
    const res = await postArticleComment({
      articleId: article.id,
      authorId: user.id,
      authorName: profile.name,
      authorPhotoUrl: profile.photo_url,
      body: commentDraft,
    });
    setCommentBusy(false);
    if (res.error) {
      setFeedback({ kind: "error", text: res.error });
      return;
    }
    setCommentDraft("");
    const list = await fetchArticleComments(article.id);
    setComments(list);
    setArticle((prev) =>
      prev ? { ...prev, comment_count: list.length } : prev,
    );
  };

  const handleReplySubmit = async (
    e: React.FormEvent,
    parentCommentId: string,
  ) => {
    e.preventDefault();
    if (!article || !replyDraft.trim()) return;
    if (!user || !profile) {
      openSignInModal();
      return;
    }
    setReplyBusy(true);
    setFeedback(null);
    const res = await postArticleComment({
      articleId: article.id,
      authorId: user.id,
      authorName: profile.name,
      authorPhotoUrl: profile.photo_url,
      body: replyDraft,
      parentCommentId,
    });
    setReplyBusy(false);
    if (res.error) {
      setFeedback({ kind: "error", text: res.error });
      return;
    }
    setReplyDraft("");
    setReplyingTo(null);
    const list = await fetchArticleComments(article.id);
    setComments(list);
    setArticle((prev) =>
      prev ? { ...prev, comment_count: list.length } : prev,
    );
  };

  const handleEditSubmit = async (values: ArticleEditorValues) => {
    if (!article) return;
    setEditSaving(true);
    setEditError(null);
    const res = await updateMagazineArticle(article.id, {
      title: values.title,
      description: values.description,
      body: values.body,
      category: values.category,
      thumbnailUrl: values.thumbnailUrl || null,
      tags: values.tags,
    });
    setEditSaving(false);
    if (res.error) {
      setEditError(res.error);
      return;
    }
    setEditOpen(false);
    setFeedback({
      kind: "success",
      text: "Article changes saved permanently.",
    });
    await loadArticle();
  };

  const handleDeleteArticle = async () => {
    if (!article) return;
    setDeleting(true);
    setFeedback(null);
    const res = await deleteMagazineArticle(article.id);
    setDeleting(false);
    if (res.error) {
      setFeedback({ kind: "error", text: res.error });
      setConfirmDelete(false);
      return;
    }
    navigate("/magazine", { replace: true });
  };

  if (loading) {
    return (
      <div className="min-h-full bg-[var(--color-surf)]">
        <div className="mx-auto max-w-[760px] px-5 py-12 sm:px-8">
          <Link
            to="/magazine"
            className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--color-primary)] no-underline hover:underline"
          >
            <AppIcon name="chevronLeft" size={16} />
            <span>Back to Magazine</span>
          </Link>
          <div className="mt-8 space-y-4">
            <div className="h-4 w-28 rounded-[6px] bg-[var(--color-surf-2)]" />
            <div className="h-10 w-5/6 rounded-[8px] bg-[var(--color-surf-2)]" />
            <div className="h-6 w-2/3 rounded-[8px] bg-[var(--color-surf-2)]" />
            <div className="mt-8 h-64 w-full rounded-[12px] bg-[var(--color-surf-2)]" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !article) {
    return (
      <div className="mx-auto max-w-[680px] px-5 py-14 text-center sm:px-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-red-bg)] text-[var(--color-red)]">
          <AppIcon name="alertCircle" size={26} />
        </span>
        <h1 className="mt-4 text-[20px] font-semibold text-[var(--color-txt)]">
          Unable to open article
        </h1>
        <p className="mt-2 text-[14px] text-[var(--color-txt-2)]">
          {error ??
            "This article may have been removed or is no longer published."}
        </p>
        <Link
          to="/magazine"
          className="mt-6 inline-flex items-center gap-2 rounded-[10px] bg-[var(--color-btn-primary)] px-5 py-2.5 text-[13px] font-bold text-[var(--color-btn-primary-ink)] no-underline hover:opacity-90"
        >
          <AppIcon name="chevronLeft" size={16} />
          <span>Back to Magazine</span>
        </Link>
      </div>
    );
  }

  const formattedDate = article.created_at
    ? new Date(article.created_at).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "";

  return (
    <div className="min-h-full bg-[var(--color-surf)]">
      {/* Dedicated Reading Navigation Strip */}
      <div className="sticky top-0 z-20 border-b border-[var(--color-border)] bg-[var(--color-surf)]/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[1040px] items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link
            to="/magazine"
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[12.5px] font-bold text-[var(--color-txt)] no-underline transition-colors hover:border-[var(--color-primary)]/40 hover:text-[var(--color-primary)]"
          >
            <AppIcon name="chevronLeft" size={15} />
            <span>Back to Magazine</span>
          </Link>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 text-[12px] font-semibold text-[var(--color-muted)] sm:inline-flex">
              <AppIcon name="clock" size={13} />
              <span>{readingMinutes} min read</span>
            </span>

            <button
              type="button"
              onClick={() => void handleToggleBookmark()}
              className="inline-flex items-center gap-1.5 rounded-[9px] border px-3 py-1.5 text-[12px] font-bold transition-colors"
              style={
                bookmarked
                  ? {
                      backgroundColor: "var(--color-shell-accent)",
                      borderColor: "var(--color-shell-accent)",
                      color: "var(--color-shell-accent-ink)",
                    }
                  : {
                      backgroundColor: "var(--color-surf-2)",
                      borderColor: "var(--color-border)",
                      color: "var(--color-txt)",
                    }
              }
            >
              <AppIcon name="bookmarks" size={13} />
              <span>{bookmarked ? "Saved" : "Save"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)] transition-colors hover:border-[var(--color-primary)]/40"
            >
              <AppIcon name={copiedLink ? "check" : "copy"} size={13} />
              <span>{copiedLink ? "Link Copied" : "Share"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Editorial Canvas */}
      <article
        aria-label={article.title}
        className="mx-auto w-full max-w-[1040px] px-5 pb-16 pt-8 sm:px-8 sm:pt-12"
      >
        {feedback && (
          <div
            role="status"
            className="mx-auto mb-6 flex max-w-[740px] items-center justify-between gap-2 rounded-[12px] border px-4 py-2.5 text-[12.5px] font-semibold"
            style={
              feedback.kind === "error"
                ? {
                    backgroundColor: "var(--color-red-bg)",
                    borderColor: "var(--color-red)",
                    color: "var(--color-red)",
                  }
                : {
                    backgroundColor: "var(--color-green-bg)",
                    borderColor: "var(--color-green)",
                    color: "var(--color-green)",
                  }
            }
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-[11px] font-bold opacity-75 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Editorial Header */}
        <header className="mx-auto max-w-[740px]">
          <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
            <span className="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--color-txt)]">
              {article.category}
            </span>
            <span className="font-mono-num text-[12px] text-[var(--color-muted)]">
              {readingMinutes} min read
            </span>
            {article.read_count > 0 && (
              <>
                <span className="text-[var(--color-muted)]">·</span>
                <span className="font-mono-num text-[12px] text-[var(--color-muted)]">
                  {article.read_count}{" "}
                  {article.read_count === 1 ? "read" : "reads"}
                </span>
              </>
            )}
          </div>

          <h1 className="font-editorial mt-4 text-[32px] font-medium leading-[1.12] tracking-[-0.02em] text-[var(--color-txt)] sm:text-[42px] lg:text-[46px]">
            {article.title}
          </h1>

          {article.description && (
            <p className="mt-4 text-[17px] leading-[1.6] text-[var(--color-txt-2)] sm:text-[19.5px]">
              {article.description}
            </p>
          )}

          {/* Author Byline */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-[var(--color-border)] py-4">
            <div className="flex items-center gap-3">
              <UserAvatar
                name={article.author_name}
                photoUrl={article.author_photo_url}
                size={42}
              />
              <div>
                <div className="text-[14px] font-bold text-[var(--color-txt)]">
                  {article.author_name}
                </div>
                <div className="text-[12px] text-[var(--color-muted)]">
                  Published {formattedDate}
                </div>
              </div>
            </div>

            {(canEdit || canModerate) && (
              <div className="flex items-center gap-2">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditError(null);
                      setEditOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]/40"
                  >
                    <AppIcon name="edit" size={13} />
                    <span>Edit Article</span>
                  </button>
                )}
                {canModerate && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--color-red-bg)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-red)]"
                  >
                    <AppIcon name="trash" size={13} />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Full-Width Hero Cover Image */}
        {article.thumbnail_url && (
          <figure className="mx-auto my-8 max-w-[920px] sm:my-10">
            <img
              src={article.thumbnail_url}
              alt={article.title}
              className="max-h-[500px] w-full rounded-[12px] border border-[var(--color-border)] object-cover shadow-[var(--shadow-sm)]"
            />
          </figure>
        )}

        {/* Rich-Text Publication Body */}
        <div className="mx-auto mt-8 max-w-[740px]">
          <ArticleBodyRenderer blocks={blocks} />
        </div>

        {/* Tags */}
        {article.tags.length > 0 && (
          <div className="mx-auto mt-10 flex max-w-[740px] flex-wrap items-center gap-2">
            {article.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1 text-[12px] font-semibold text-[var(--color-txt-2)]"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Engagement Footer Bar */}
        <div className="mx-auto mt-10 flex max-w-[740px] flex-wrap items-center justify-between gap-3 border-y border-[var(--color-border)] py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleToggleLike()}
              className="inline-flex items-center gap-1.5 rounded-[10px] border px-4 py-2 text-[12.5px] font-bold transition-colors"
              style={
                liked
                  ? {
                      backgroundColor: "var(--color-btn-primary)",
                      borderColor: "var(--color-btn-primary)",
                      color: "var(--color-btn-primary-ink)",
                    }
                  : {
                      backgroundColor: "var(--color-surf-2)",
                      borderColor: "var(--color-border)",
                      color: "var(--color-txt)",
                    }
              }
            >
              <AppIcon name="star" size={14} />
              <span>
                {liked ? "Liked" : "Like"} ({article.like_count})
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleBookmark()}
              className="inline-flex items-center gap-1.5 rounded-[10px] border px-4 py-2 text-[12.5px] font-bold transition-colors"
              style={
                bookmarked
                  ? {
                      backgroundColor: "var(--color-shell-accent)",
                      borderColor: "var(--color-shell-accent)",
                      color: "var(--color-shell-accent-ink)",
                    }
                  : {
                      backgroundColor: "var(--color-surf-2)",
                      borderColor: "var(--color-border)",
                      color: "var(--color-txt)",
                    }
              }
            >
              <AppIcon name="bookmarks" size={14} />
              <span>{bookmarked ? "Bookmarked" : "Bookmark"}</span>
            </button>
          </div>

          <Link
            to="/magazine"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--color-primary)] no-underline hover:underline"
          >
            <AppIcon name="chevronLeft" size={14} />
            <span>All Magazine Articles</span>
          </Link>
        </div>

        {/* Reader Discussion / Comments */}
        <section
          aria-label="Article comments"
          className="mx-auto mt-10 max-w-[740px] space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold text-[var(--color-txt)]">
              Discussion ({comments.length})
            </h2>
          </div>

          <form
            onSubmit={(e) => void handleCommentSubmit(e)}
            className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/60 p-4"
          >
            <label htmlFor="article-comment-input" className="sr-only">
              Add a comment
            </label>
            <textarea
              id="article-comment-input"
              rows={3}
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              placeholder={
                isAuthenticated
                  ? "Share your thoughts, questions, or takeaways from this article…"
                  : "Sign in to join the discussion…"
              }
              className="w-full resize-none rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
            />
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-[11.5px] text-[var(--color-muted)]">
                {isAuthenticated
                  ? `Commenting as ${profile?.name ?? user?.email}`
                  : "You must be signed in to post a comment."}
              </span>
              <button
                type="submit"
                disabled={commentBusy || !commentDraft.trim()}
                className="rounded-[9px] px-4 py-2 text-[12.5px] font-bold disabled:opacity-50"
                style={{
                  backgroundColor: "var(--color-btn-primary)",
                  color: "var(--color-btn-primary-ink)",
                }}
              >
                {commentBusy ? "Posting…" : "Post Comment"}
              </button>
            </div>
          </form>

          {comments.length === 0 ? (
            <p className="py-4 text-center text-[13px] text-[var(--color-muted)]">
              No comments yet. Be the first to share your thoughts on this
              article.
            </p>
          ) : (
            <div className="space-y-3">
              {comments
                .filter((c) => !c.parent_comment_id)
                .map((c) => {
                  const replies = comments.filter(
                    (r) => r.parent_comment_id === c.id,
                  );
                  return (
                    <div
                      key={c.id}
                      className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4"
                    >
                      <div className="flex gap-3">
                        <UserAvatar
                          name={c.author_name}
                          photoUrl={c.author_photo_url}
                          size={36}
                          className="shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[13px] font-bold text-[var(--color-txt)]">
                                {c.author_name}
                              </span>
                              <span className="text-[11.5px] text-[var(--color-muted)]">
                                {c.created_at
                                  ? new Date(c.created_at).toLocaleDateString()
                                  : ""}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (!user) {
                                  openSignInModal();
                                  return;
                                }
                                setReplyingTo((prev) =>
                                  prev === c.id ? null : c.id,
                                );
                                setReplyDraft("");
                              }}
                              className="text-[11.5px] font-semibold text-[var(--color-primary)] hover:underline"
                            >
                              {replyingTo === c.id ? "Cancel" : "Reply"}
                            </button>
                          </div>
                          <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[var(--color-txt-2)]">
                            {c.body}
                          </p>

                          {replyingTo === c.id && (
                            <form
                              onSubmit={(e) => handleReplySubmit(e, c.id)}
                              className="mt-3 flex flex-col gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3"
                            >
                              <textarea
                                value={replyDraft}
                                onChange={(e) => setReplyDraft(e.target.value)}
                                rows={2}
                                placeholder={`Reply to ${c.author_name}...`}
                                className="w-full resize-none rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setReplyingTo(null)}
                                  className="rounded-[8px] px-3 py-1.5 text-[12px] font-semibold text-[var(--color-muted)] hover:text-[var(--color-txt)]"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  disabled={replyBusy || !replyDraft.trim()}
                                  className="rounded-[8px] bg-[var(--color-primary)] px-3.5 py-1.5 text-[12px] font-bold text-white disabled:opacity-50"
                                >
                                  {replyBusy ? "Posting..." : "Post Reply"}
                                </button>
                              </div>
                            </form>
                          )}

                          {replies.length > 0 && (
                            <div className="mt-3 space-y-2.5 border-l-2 border-[var(--color-border)] pl-4">
                              {replies.map((reply) => (
                                <div
                                  key={reply.id}
                                  className="flex gap-2.5 rounded-[10px] bg-[var(--color-surf-2)] p-3"
                                >
                                  <UserAvatar
                                    name={reply.author_name}
                                    photoUrl={reply.author_photo_url}
                                    size={28}
                                    className="shrink-0"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-[12.5px] font-bold text-[var(--color-txt)]">
                                        {reply.author_name}
                                      </span>
                                      <span className="text-[11px] text-[var(--color-muted)]">
                                        {reply.created_at
                                          ? new Date(
                                              reply.created_at,
                                            ).toLocaleDateString()
                                          : ""}
                                      </span>
                                    </div>
                                    <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--color-txt-2)]">
                                      {reply.body}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </section>

        {/* Related Articles */}
        {related.length > 0 && (
          <section
            aria-label="More from Magazine"
            className="mx-auto mt-14 max-w-[920px] border-t border-[var(--color-border)] pt-10"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-semibold text-[var(--color-txt)]">
                More from Magazine
              </h2>
              <Link
                to="/magazine"
                className="text-[12.5px] font-bold text-[var(--color-primary)] no-underline hover:underline"
              >
                View all →
              </Link>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              {related.map((item) => (
                <Link
                  key={item.id}
                  to={`/magazine/${item.id}`}
                  className="group flex flex-col overflow-hidden rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] no-underline transition-colors hover:border-[var(--color-primary)]/40"
                >
                  <div
                    className="flex h-[112px] items-end p-4 text-white"
                    style={
                      item.thumbnail_url
                        ? {
                            background: `linear-gradient(to top, rgba(8,22,48,0.82), rgba(8,22,48,0.16)), url(${item.thumbnail_url}) center/cover`,
                          }
                        : { backgroundColor: "var(--color-brand-bar)" }
                    }
                  >
                    <span className="rounded-[6px] bg-white/15 px-2 py-0.5 text-[11px] font-medium">
                      {item.category}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="font-editorial line-clamp-2 text-[17px] font-medium leading-snug text-[var(--color-txt)] group-hover:text-[var(--color-primary)]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-[var(--color-txt-2)]">
                      {item.description || item.body_text}
                    </p>
                    <div className="mt-auto pt-3 text-[11px] font-semibold text-[var(--color-muted)]">
                      {estimateReadingTimeMinutes(item.body_text)} min read •{" "}
                      {new Date(item.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </article>

      {/* Edit Article Modal */}
      {editOpen && (
        <ArticleEditorModal
          mode="edit"
          initialValues={{
            title: article.title,
            description: article.description,
            category: article.category,
            thumbnailUrl: article.thumbnail_url ?? "",
            tags: article.tags,
            body: deltaToEditableMarkdown(
              article.body_delta,
              article.body_text,
            ),
          }}
          saving={editSaving}
          error={editError}
          onClose={() => setEditOpen(false)}
          onSubmit={handleEditSubmit}
        />
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setConfirmDelete(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
          >
            <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
              Delete this article permanently?
            </h3>
            <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--color-txt-2)]">
              &ldquo;{article.title}&rdquo; and its comments will be permanently
              removed from Magazine.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteArticle()}
                className="rounded-[9px] bg-[var(--color-red)] px-4 py-2 text-[12px] font-bold text-white disabled:opacity-60"
              >
                {deleting ? "Deleting…" : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
