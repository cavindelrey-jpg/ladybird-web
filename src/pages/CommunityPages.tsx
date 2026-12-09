import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppIcon } from "../components/icons/NavIcons";
import { BRAND } from "../config/brand";
import { UserAvatar } from "../components/common/UserAvatar";
import { FilePreviewModal } from "../components/library/FilePreviewModal";
import {
  ArticleEditorModal,
  type ArticleEditorValues,
} from "../components/magazine/ArticleEditorModal";
import { useAuth } from "../context/AuthContext";
import {
  createClub,
  createClubPost,
  createPersonalStudySlot,
  deletePersonalStudySlot,
  fetchAllBookmarks,
  fetchClubPosts,
  fetchClubs,
  fetchConversations,
  fetchDirectMessages,
  fetchMagazineArticles,
  fetchPersonalStudySlots,
  joinClubRpc,
  leaveClubRpc,
  loadAcademiaDictionary,
  publishMagazineArticle,
  searchPeople,
  sendDirectMessage,
  startDirectConversation,
  updatePersonalStudySlot,
  type ClubPostRecord,
  type ClubRecord,
  type ConversationRecord,
  type DictionaryWord,
  type DirectMessageRecord,
  type MagazineArticle,
  type PersonalStudySlot,
  type PublicUserHit,
} from "../api/communityApi";
import { estimateReadingTimeMinutes } from "../lib/articleContent";
import { toggleSaveContent } from "../api/libraryApi";
import { CONTENT_TYPE_LABELS, type AcademicContent } from "../types/models";

// ═══════════════════════════════════════════════════════════════════════════
// 1. MAGAZINE PAGE (Real Supabase `magazine_articles`, full-page reader links)
// ═══════════════════════════════════════════════════════════════════════════

export function MagazinePage() {
  const { isAuthenticated, user, profile, openSignInModal } = useAuth();
  const navigate = useNavigate();
  const [articles, setArticles] = useState<MagazineArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("All");

  // Composer modal
  const [composerOpen, setComposerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    const res = await fetchMagazineArticles();
    if (res.error) setError(res.error);
    setArticles(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadArticles();
  }, [loadArticles, isAuthenticated]);

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    for (const a of articles) if (a.category) set.add(a.category);
    return Array.from(set);
  }, [articles]);

  const visible = useMemo(
    () =>
      categoryFilter === "All"
        ? articles
        : articles.filter((a) => a.category === categoryFilter),
    [articles, categoryFilter],
  );

  const handlePublish = async (values: ArticleEditorValues) => {
    if (!user) {
      openSignInModal();
      return;
    }
    setSaving(true);
    setMsg(null);
    const res = await publishMagazineArticle({
      authorId: user.id,
      authorPhotoUrl: profile?.photo_url ?? null,
      title: values.title,
      description: values.description,
      body: values.body,
      category: values.category,
      thumbnailUrl: values.thumbnailUrl || null,
      tags: values.tags,
    });
    setSaving(false);
    if (res.error) {
      setMsg(res.error);
      return;
    }
    setComposerOpen(false);
    if (res.id) {
      navigate(`/magazine/${res.id}`);
    } else {
      await loadArticles();
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-5 px-4 py-5 sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className="rounded-full border px-3.5 py-1.5 text-[12px] font-bold"
              style={
                categoryFilter === cat
                  ? {
                      backgroundColor: "var(--color-btn-primary)",
                      borderColor: "var(--color-btn-primary)",
                      color: "var(--color-btn-primary-ink)",
                    }
                  : {
                      backgroundColor: "var(--color-surf)",
                      borderColor: "var(--color-border)",
                      color: "var(--color-txt-2)",
                    }
              }
            >
              {cat}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              openSignInModal();
              return;
            }
            setMsg(null);
            setComposerOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-[12px] font-bold"
          style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
        >
          <AppIcon name="plus" size={14} />
          <span>Write Article</span>
        </button>
      </div>

      {error && (
        <div className="rounded-[12px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-4 py-3 text-[12.5px] font-semibold text-[var(--color-red)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Loading magazine articles…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary)]">
            <AppIcon name="magazine" size={22} />
          </span>
          <h2 className="mt-3 text-[15px] font-bold text-[var(--color-txt)]">
            No magazine articles published yet
          </h2>
          <p className="mt-1 text-[12.5px] text-[var(--color-txt-2)]">
            Be the first to write an article for the {BRAND.appName} campus magazine.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((art) => (
            <Link
              key={art.id}
              to={`/magazine/${art.id}`}
              className="group flex flex-col overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] no-underline shadow-[var(--shadow-md)] transition-colors hover:border-[var(--color-primary)]/40"
            >
              <div
                className="flex h-[144px] items-end justify-between p-4 text-white"
                style={
                  art.thumbnail_url
                    ? {
                        background: `linear-gradient(to top, rgba(8,22,48,0.82), rgba(8,22,48,0.16)), url(${art.thumbnail_url}) center/cover`,
                      }
                    : { backgroundColor: "var(--color-brand-bar)" }
                }
              >
                <span className="rounded-[6px] bg-white/15 px-2.5 py-0.5 text-[11px] font-medium">
                  {art.category}
                </span>
                <span className="rounded-[6px] bg-black/30 px-2 py-0.5 font-mono-num text-[11px] font-normal">
                  {estimateReadingTimeMinutes(art.body_text)} min read
                </span>
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h2 className="font-editorial text-[19px] font-medium leading-snug text-[var(--color-txt)] group-hover:text-[var(--color-primary)]">
                  {art.title}
                </h2>
                <p className="mt-2 line-clamp-3 text-[12.5px] leading-relaxed text-[var(--color-txt-2)]">
                  {art.description || art.body_text}
                </p>
                <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-[11px] text-[var(--color-muted)]">
                  <span className="truncate">
                    {art.author_name} •{" "}
                    {new Date(art.created_at).toLocaleDateString()}
                  </span>
                  <span className="shrink-0 font-bold text-[var(--color-primary)]">
                    Read →
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Write Article Modal */}
      {composerOpen && (
        <ArticleEditorModal
          mode="create"
          saving={saving}
          error={msg}
          onClose={() => setComposerOpen(false)}
          onSubmit={handlePublish}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. CLUBS & GROUPS PAGE (Real Supabase `clubs`, `club_members`, `club_posts`)
// ═══════════════════════════════════════════════════════════════════════════

export function ClubsPage() {
  const { isAuthenticated, user, profile, effectiveSchoolId, openSignInModal } =
    useAuth();
  const [clubs, setClubs] = useState<ClubRecord[]>([]);
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All Groups");

  // Active club feed modal
  const [activeClub, setActiveClub] = useState<ClubRecord | null>(null);
  const [posts, setPosts] = useState<ClubPostRecord[]>([]);
  const [postBody, setPostBody] = useState("");
  const [postBusy, setPostBusy] = useState(false);

  // Create club modal
  const [createOpen, setCreateOpen] = useState(false);
  const [clubName, setClubName] = useState("");
  const [clubEmoji, setClubEmoji] = useState(BRAND.voucherPrefix);
  const [clubCategory, setClubCategory] = useState("Academic");
  const [clubDesc, setClubDesc] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);

  const loadClubs = useCallback(async () => {
    setLoading(true);
    const res = await fetchClubs(user?.id ?? null);
    if (res.error) setError(res.error);
    setClubs(res.clubs);
    setJoinedIds(res.joinedIds);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void loadClubs();
  }, [loadClubs, isAuthenticated]);

  const categories = useMemo(() => {
    const set = new Set<string>(["All Groups"]);
    for (const c of clubs) if (c.category) set.add(c.category);
    return Array.from(set);
  }, [clubs]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clubs.filter((c) => {
      if (categoryFilter !== "All Groups" && c.category !== categoryFilter)
        return false;
      if (!q) return true;
      return [c.name, c.category, c.description]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [clubs, categoryFilter, search]);

  const handleToggleJoin = async (club: ClubRecord) => {
    if (!isAuthenticated || !profile) {
      openSignInModal();
      return;
    }
    const isMember = joinedIds.has(club.id);
    const res = isMember
      ? await leaveClubRpc(club.id)
      : await joinClubRpc(club.id, profile.name, profile.photo_url);
    if (res.error) {
      setError(res.error);
      return;
    }
    await loadClubs();
  };

  const openClub = async (club: ClubRecord) => {
    setActiveClub(club);
    const list = await fetchClubPosts(club.id);
    setPosts(list);
  };

  const handleCreateClub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      openSignInModal();
      return;
    }
    setCreateBusy(true);
    setCreateErr(null);
    const res = await createClub({
      name: clubName,
      emoji: clubEmoji,
      category: clubCategory,
      description: clubDesc,
      institutionId: effectiveSchoolId,
      creatorName: profile.name,
      creatorPhoto: profile.photo_url,
    });
    setCreateBusy(false);
    if (res.error) {
      setCreateErr(res.error);
      return;
    }
    setCreateOpen(false);
    setClubName("");
    setClubDesc("");
    await loadClubs();
  };

  const handlePostToClub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClub || !postBody.trim()) return;
    if (!user || !profile) {
      openSignInModal();
      return;
    }
    setPostBusy(true);
    await createClubPost({
      clubId: activeClub.id,
      authorId: user.id,
      authorName: profile.name,
      authorPhotoUrl: profile.photo_url,
      body: postBody,
    });
    setPostBody("");
    setPosts(await fetchClubPosts(activeClub.id));
    setPostBusy(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-5 px-4 py-5 sm:px-7">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-[240px] flex-1 items-center gap-2.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3.5 py-2.5 focus-within:border-[var(--color-primary)]">
          <AppIcon
            name="search"
            size={17}
            className="text-[var(--color-muted)]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search groups by name, interest or subject…"
            className="w-full bg-transparent text-[13px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)]"
          />
        </div>
        <button
          type="button"
          onClick={() =>
            isAuthenticated ? setCreateOpen(true) : openSignInModal()
          }
          className="inline-flex items-center gap-1.5 rounded-[12px] px-4 py-2.5 text-[12.5px] font-bold"
          style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
        >
          <AppIcon name="plus" size={15} />
          <span>Create Group</span>
        </button>
      </div>

      {categories.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setCategoryFilter(chip)}
              className="rounded-full border px-3.5 py-1.5 text-[11.5px] font-semibold"
              style={
                categoryFilter === chip
                  ? {
                      backgroundColor: "var(--color-btn-primary)",
                      borderColor: "var(--color-btn-primary)",
                      color: "var(--color-btn-primary-ink)",
                    }
                  : {
                      backgroundColor: "var(--color-surf)",
                      borderColor: "var(--color-border)",
                      color: "var(--color-txt-2)",
                    }
              }
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-[12px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-4 py-2.5 text-[12.5px] font-semibold text-[var(--color-red)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Loading clubs &amp; study groups…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary)]">
            <AppIcon name="clubs" size={22} />
          </span>
          <h2 className="mt-3 text-[15px] font-bold text-[var(--color-txt)]">
            No clubs or study groups yet
          </h2>
          <p className="mt-1 text-[12.5px] text-[var(--color-txt-2)]">
            Click &ldquo;Create Group&rdquo; to start a real {BRAND.appName} club or class
            study circle.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visible.map((club) => {
            const isMember = joinedIds.has(club.id);
            return (
              <article
                key={club.id}
                className="flex flex-col rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-md)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void openClub(club)}
                    className="flex min-w-0 items-center gap-3 text-left"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[var(--color-brand-bar)] text-[18px] text-white">
                      {club.emoji || club.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-[14px] font-bold text-[var(--color-txt)]">
                        {club.name}
                      </h2>
                      <p className="text-[11px] font-medium text-[var(--color-txt-2)]">
                        {club.category} • {club.member_count} member
                        {club.member_count === 1 ? "" : "s"}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleJoin(club)}
                    className="rounded-[8px] px-3 py-1.5 text-[11.5px] font-bold"
                    style={
                      isMember
                        ? {
                            backgroundColor: "var(--color-green-bg)",
                            color: "var(--color-green)",
                          }
                        : {
                            backgroundColor: "var(--color-primary-bg)",
                            color: "var(--color-primary)",
                          }
                    }
                  >
                    {isMember ? "Joined" : "Join"}
                  </button>
                </div>
                {club.description && (
                  <p className="mt-3 text-[12px] leading-relaxed text-[var(--color-txt-2)]">
                    {club.description}
                  </p>
                )}
                <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border)] pt-3">
                  <button
                    type="button"
                    onClick={() => void openClub(club)}
                    className="text-[11.5px] font-bold text-[var(--color-primary)] hover:underline"
                  >
                    Open Club Feed →
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Club Feed Modal */}
      {activeClub && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActiveClub(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl"
          >
            <div className="flex items-center justify-between bg-[var(--color-brand-bar)] px-5 py-3.5 text-white">
              <div>
                <h3 className="text-[15px] font-semibold">
                  {activeClub.emoji} {activeClub.name}
                </h3>
                <p className="text-[11px] text-white/75">
                  {activeClub.category} • {activeClub.member_count} members
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveClub(null)}
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"
              >
                <AppIcon name="x" size={18} />
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {posts.length === 0 ? (
                <p className="py-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
                  No posts in this group yet. Start the discussion below.
                </p>
              ) : (
                posts.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <UserAvatar
                        name={p.author_name}
                        photoUrl={p.author_photo_url}
                        size={26}
                      />
                      <span className="text-[12px] font-bold text-[var(--color-txt)]">
                        {p.author_name}
                      </span>
                      <span className="text-[10.5px] text-[var(--color-muted)]">
                        {new Date(p.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-[12.5px] text-[var(--color-txt)]">
                      {p.body}
                    </p>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => void handlePostToClub(e)}
              className="flex gap-2 border-t border-[var(--color-border)] bg-[var(--color-surf-2)] p-3"
            >
              <input
                value={postBody}
                onChange={(e) => setPostBody(e.target.value)}
                placeholder="Share a note or question with this club…"
                className="flex-1 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <button
                type="submit"
                disabled={postBusy}
                className="rounded-[10px] px-4 py-2 text-[12px] font-bold"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                Post
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create Club Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={(e) => void handleCreateClub(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] space-y-3 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-2xl"
          >
            <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
              Create Campus Club / Study Group
            </h3>
            {createErr && (
              <div className="rounded-lg bg-[var(--color-red-bg)] px-3 py-2 text-[12px] font-semibold text-[var(--color-red)]">
                {createErr}
              </div>
            )}
            <div className="flex gap-2">
              <input
                value={clubEmoji}
                onChange={(e) => setClubEmoji(e.target.value)}
                className="w-16 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-2 text-center text-[18px]"
              />
              <input
                required
                placeholder="Group Name *"
                value={clubName}
                onChange={(e) => setClubName(e.target.value)}
                className="flex-1 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <input
              placeholder="Category (e.g. Academic, Vocational, STEM)"
              value={clubCategory}
              onChange={(e) => setClubCategory(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <textarea
              rows={3}
              placeholder="Group description…"
              value={clubDesc}
              onChange={(e) => setClubDesc(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createBusy}
                className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                {createBusy ? "Creating…" : "Create Group"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 3. MESSAGES PAGE (Real Supabase `conversations` & `direct_messages`)
// ═══════════════════════════════════════════════════════════════════════════

export function MessagesPage() {
  const { isAuthenticated, user, profile, openSignInModal } = useAuth();
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessageRecord[]>([]);
  const [filter, setFilter] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);

  // Find people modal
  const [findOpen, setFindOpen] = useState(false);
  const [peopleQuery, setPeopleQuery] = useState("");
  const [peopleHits, setPeopleHits] = useState<PublicUserHit[]>([]);
  const [msgError, setMsgError] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    if (!user?.id) {
      setConversations([]);
      return;
    }
    setLoading(true);
    const res = await fetchConversations(user.id);
    if (res.error) setMsgError(res.error);
    setConversations(res.data);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    let active = true;
    void fetchDirectMessages(activeId).then((rows) => {
      if (active) setMessages(rows);
    });
    return () => {
      active = false;
    };
  }, [activeId]);

  useEffect(() => {
    if (!findOpen || peopleQuery.trim().length < 2) {
      setPeopleHits([]);
      return;
    }
    let active = true;
    const t = window.setTimeout(() => {
      void searchPeople(peopleQuery).then((rows) => {
        if (active) setPeopleHits(rows.filter((r) => r.id !== user?.id));
      });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [findOpen, peopleQuery, user?.id]);

  const getPeer = (c: ConversationRecord) => {
    const peerId =
      c.participant_ids.find((id) => id !== user?.id) ??
      c.participant_ids[0] ??
      "";
    return {
      id: peerId,
      name: c.participant_names?.[peerId] || `${BRAND.appName} Member`,
      photo: c.participant_photos?.[peerId] ?? null,
    };
  };

  const filteredConversations = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const peer = getPeer(c);
      return (
        peer.name.toLowerCase().includes(q) ||
        (c.last_message_text ?? "").toLowerCase().includes(q)
      );
    });
  }, [conversations, filter, user?.id]);

  const activeConv = conversations.find((c) => c.id === activeId) ?? null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !draft.trim() || !user || !profile) return;
    setSending(true);
    setMsgError(null);
    const { error } = await sendDirectMessage({
      conversationId: activeId,
      senderId: user.id,
      senderName: profile.name,
      body: draft,
    });
    setSending(false);
    if (error) {
      setMsgError(error);
      return;
    }
    setDraft("");
    setMessages(await fetchDirectMessages(activeId));
    await loadConversations();
  };

  const handlePickPerson = async (person: PublicUserHit) => {
    if (!user || !profile) return;
    const res = await startDirectConversation({
      myId: user.id,
      myName: profile.name,
      myPhoto: profile.photo_url,
      other: person,
    });
    if (res.error || !res.conversationId) {
      setMsgError(res.error ?? "Could not open conversation.");
      return;
    }
    setFindOpen(false);
    setPeopleQuery("");
    await loadConversations();
    setActiveId(res.conversationId);
  };

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-4 px-4 py-5 sm:px-7">
      {msgError && (
        <div className="rounded-[12px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-4 py-2.5 text-[12px] font-semibold text-[var(--color-red)]">
          {msgError}
        </div>
      )}

      <div className="flex items-center gap-2.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3.5 py-2.5 focus-within:border-[var(--color-primary)]">
        <AppIcon
          name="search"
          size={17}
          className="text-[var(--color-muted)]"
        />
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter your conversations…"
          className="w-full bg-transparent text-[13px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)]"
        />
      </div>

      <div className="grid min-h-[460px] grid-cols-1 overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-md)] md:grid-cols-12">
        <div className="flex flex-col border-b border-[var(--color-border)] p-4 md:col-span-5 md:border-r md:border-b-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-[var(--color-txt)]">
              Conversations ({filteredConversations.length})
            </h2>
            <button
              type="button"
              onClick={() =>
                isAuthenticated ? setFindOpen(true) : openSignInModal()
              }
              className="rounded-lg bg-[var(--color-primary-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-primary)]"
            >
              Find People
            </button>
          </div>

          {!isAuthenticated ? (
            <div className="my-auto text-center text-[12px] text-[var(--color-txt-2)]">
              Sign in to see your real conversations.
            </div>
          ) : loading ? (
            <div className="py-6 text-center text-[12px] text-[var(--color-txt-2)]">
              Loading conversations…
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="my-auto py-6 text-center text-[12px] text-[var(--color-txt-2)]">
              No conversations yet. Click &ldquo;Find People&rdquo; to message a
              classmate or teacher.
            </div>
          ) : (
            <div className="space-y-2 overflow-y-auto">
              {filteredConversations.map((c) => {
                const peer = getPeer(c);
                const selected = c.id === activeId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveId(c.id)}
                    className="flex w-full items-center gap-3 rounded-[12px] p-2.5 text-left transition-colors"
                    style={
                      selected
                        ? { backgroundColor: "var(--color-primary-bg)" }
                        : { backgroundColor: "var(--color-surf-2)" }
                    }
                  >
                    <UserAvatar
                      name={peer.name}
                      photoUrl={peer.photo}
                      size={36}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-bold text-[var(--color-txt)]">
                        {peer.name}
                      </div>
                      <div className="truncate text-[11px] text-[var(--color-txt-2)]">
                        {c.last_message_text || "No messages yet"}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col md:col-span-7">
          {!isAuthenticated ? (
            <div className="my-auto flex flex-col items-center justify-center p-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary)]">
                <AppIcon name="messages" size={22} />
              </span>
              <h3 className="mt-3 text-[14px] font-bold text-[var(--color-txt)]">
                Sign in to send direct messages
              </h3>
              <button
                type="button"
                onClick={openSignInModal}
                className="mt-3 rounded-[10px] px-4 py-2 text-[12px] font-bold"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                Sign In
              </button>
            </div>
          ) : !activeConv ? (
            <div className="my-auto p-6 text-center text-[12.5px] text-[var(--color-txt-2)]">
              Select a conversation on the left or click &ldquo;Find
              People&rdquo; to start chatting.
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2.5 border-b border-[var(--color-border)] px-4 py-3">
                <UserAvatar
                  name={getPeer(activeConv).name}
                  photoUrl={getPeer(activeConv).photo}
                  size={32}
                />
                <div className="text-[13.5px] font-semibold text-[var(--color-txt)]">
                  {getPeer(activeConv).name}
                </div>
              </div>
              <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                {messages.length === 0 ? (
                  <p className="py-8 text-center text-[12px] text-[var(--color-txt-2)]">
                    Say hello to start this conversation!
                  </p>
                ) : (
                  messages.map((m) => {
                    const mine = m.sender_id === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex ${mine ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className="max-w-[78%] rounded-[14px] px-3.5 py-2 text-[12.5px]"
                          style={
                            mine
                              ? { backgroundColor: "var(--color-btn-primary)", color: "var(--color-btn-primary-ink)" }
                              : {
                                  backgroundColor: "var(--color-surf-2)",
                                  color: "var(--color-txt)",
                                }
                          }
                        >
                          <div className="whitespace-pre-wrap">
                            {m.deleted ? "[Message deleted]" : m.body}
                          </div>
                          <div className="mt-1 text-[9.5px] opacity-65">
                            {new Date(m.sent_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <form
                onSubmit={(e) => void handleSend(e)}
                className="flex gap-2 border-t border-[var(--color-border)] bg-[var(--color-surf-2)] p-3"
              >
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Type a message…"
                  className="flex-1 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="rounded-[10px] px-4 py-2 text-[12px] font-bold disabled:opacity-45"
                  style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
                >
                  Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Find People Modal */}
      {findOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setFindOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] space-y-3 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-2xl"
          >
            <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
              Find People to Message
            </h3>
            <input
              autoFocus
              value={peopleQuery}
              onChange={(e) => setPeopleQuery(e.target.value)}
              placeholder="Type a name (min 2 letters)…"
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none"
            />
            <div className="max-h-[260px] space-y-1.5 overflow-y-auto">
              {peopleHits.length === 0 ? (
                <p className="py-4 text-center text-[12px] text-[var(--color-txt-2)]">
                  {peopleQuery.trim().length < 2
                    ? "Enter a classmate or lecturer name."
                    : "No matching users found."}
                </p>
              ) : (
                peopleHits.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void handlePickPerson(p)}
                    className="flex w-full items-center gap-3 rounded-[10px] bg-[var(--color-surf-2)] px-3 py-2 text-left hover:bg-[var(--color-primary-bg)]"
                  >
                    <UserAvatar
                      name={p.name}
                      photoUrl={p.photo_url}
                      size={32}
                    />
                    <div>
                      <div className="text-[12.5px] font-bold text-[var(--color-txt)]">
                        {p.name}
                      </div>
                      <div className="text-[10.5px] text-[var(--color-txt-2)]">
                        {p.role}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 4. ACADEMIA DICTIONARY PAGE (Real 10,009-entry `academia_dictionary.json`)
// ═══════════════════════════════════════════════════════════════════════════

export function DictionaryPage() {
  const [entries, setEntries] = useState<DictionaryWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState("All");
  const [letter, setLetter] = useState<string>("");
  const [limit, setLimit] = useState(30);
  const [expandedWord, setExpandedWord] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadAcademiaDictionary()
      .then((rows) => {
        if (active) {
          setEntries(rows);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load dictionary.",
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: DictionaryWord[] = [];
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (
        difficulty !== "All" &&
        (e.difficulty || "").toLowerCase() !== difficulty.toLowerCase()
      ) {
        continue;
      }
      if (letter && !e.word.toUpperCase().startsWith(letter)) continue;
      if (q) {
        const w = e.word.toLowerCase();
        const d = (e.definition || "").toLowerCase();
        if (!w.includes(q) && !d.includes(q)) continue;
      }
      out.push(e);
    }
    if (q) {
      out.sort((a, b) => {
        const aStarts = a.word.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.word.toLowerCase().startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.word.localeCompare(b.word);
      });
    }
    return out;
  }, [entries, query, difficulty, letter]);

  const displayed = filtered.slice(0, limit);

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-4 px-4 py-5 sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-semibold text-[var(--color-txt)]">
            Academia Academic Dictionary
          </h2>
          <p className="text-[11.5px] text-[var(--color-txt-2)]">
            {loading
              ? "Loading complete lexicon…"
              : `${entries.length.toLocaleString()} real academic terms & definitions • Showing ${filtered.length.toLocaleString()} matches`}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["All", "Beginner", "Intermediate", "Advanced"].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => {
                setDifficulty(d);
                setLimit(30);
              }}
              className="rounded-full border px-3 py-1 text-[11.5px] font-semibold"
              style={
                difficulty === d
                  ? {
                      backgroundColor: "var(--color-btn-primary)",
                      borderColor: "var(--color-btn-primary)",
                      color: "var(--color-btn-primary-ink)",
                    }
                  : {
                      backgroundColor: "var(--color-surf)",
                      borderColor: "var(--color-border)",
                      color: "var(--color-txt-2)",
                    }
              }
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3.5 py-2.5 focus-within:border-[var(--color-primary)]">
        <AppIcon
          name="search"
          size={17}
          className="text-[var(--color-muted)]"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(30);
          }}
          placeholder="Search 10,000+ academic words and definitions..."
          className="w-full bg-transparent text-[13px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)]"
        />
      </div>

      {/* A-Z Quick Filter */}
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => {
            setLetter("");
            setLimit(30);
          }}
          className="rounded px-2 py-1 text-[11px] font-bold"
          style={
            letter === ""
              ? { backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }
              : {
                  backgroundColor: "var(--color-surf)",
                  color: "var(--color-txt-2)",
                }
          }
        >
          All
        </button>
        {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((ch) => (
          <button
            key={ch}
            type="button"
            onClick={() => {
              setLetter(letter === ch ? "" : ch);
              setLimit(30);
            }}
            className="rounded px-2 py-1 text-[11px] font-bold"
            style={
              letter === ch
                ? { backgroundColor: "var(--color-btn-primary)", color: "var(--color-btn-primary-ink)" }
                : {
                    backgroundColor: "var(--color-surf)",
                    color: "var(--color-txt-2)",
                  }
            }
          >
            {ch}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-[12px] bg-[var(--color-red-bg)] px-4 py-3 text-[12.5px] font-semibold text-[var(--color-red)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[13px] text-[var(--color-txt-2)]">
          Loading Academia Dictionary…
        </div>
      ) : displayed.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          No dictionary entries match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {displayed.map((entry) => {
            const expanded = expandedWord === entry.word;
            return (
              <article
                key={entry.word}
                className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
                    {entry.word}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    {entry.partOfSpeech && (
                      <span className="rounded-full bg-[var(--color-primary-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
                        {entry.partOfSpeech}
                      </span>
                    )}
                    {entry.difficulty && (
                      <span className="rounded-full bg-[var(--color-surf-2)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--color-txt-2)]">
                        {entry.difficulty}
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--color-txt)]">
                  {entry.definition}
                </p>
                {entry.explanation && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedWord(expanded ? null : entry.word)
                      }
                      className="text-[11.5px] font-bold text-[var(--color-primary)] hover:underline"
                    >
                      {expanded
                        ? "Hide full explanation"
                        : "Read full explanation"}
                    </button>
                    {expanded && (
                      <p className="mt-2 whitespace-pre-wrap rounded-[10px] bg-[var(--color-surf-2)] p-3 text-[12px] leading-relaxed text-[var(--color-txt-2)]">
                        {entry.explanation}
                      </p>
                    )}
                  </div>
                )}
              </article>
            );
          })}
          {filtered.length > limit && (
            <button
              type="button"
              onClick={() => setLimit((l) => l + 40)}
              className="mx-auto rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-5 py-2 text-[12.5px] font-bold text-[var(--color-primary)]"
            >
              Load More ({filtered.length - limit} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 5. SAVED & BOOKMARKS PAGE (Real `content_saves`, `article_bookmarks`, `course_learners`)
// ═══════════════════════════════════════════════════════════════════════════

export function BookmarksPage() {
  const { isAuthenticated, user, openSignInModal } = useAuth();
  const [tab, setTab] = useState<"library" | "articles" | "courses">("library");
  const [libraryItems, setLibraryItems] = useState<AcademicContent[]>([]);
  const [articles, setArticles] = useState<MagazineArticle[]>([]);
  const [courses, setCourses] = useState<
    Array<{ id: string; title: string; level: string; category: string }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [previewItem, setPreviewItem] = useState<AcademicContent | null>(null);

  const load = useCallback(async () => {
    if (!user?.id) {
      setLibraryItems([]);
      setArticles([]);
      setCourses([]);
      return;
    }
    setLoading(true);
    const res = await fetchAllBookmarks(user.id);
    setLibraryItems(res.libraryItems);
    setArticles(res.articles);
    setCourses(res.courses);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUnsaveLibrary = async (item: AcademicContent) => {
    if (!user?.id) return;
    await toggleSaveContent(item.id, user.id, true);
    setLibraryItems((prev) => prev.filter((i) => i.id !== item.id));
  };

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-5 px-4 py-5 sm:px-7">
      <div className="inline-flex w-fit rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-1">
        {[
          {
            key: "library" as const,
            label: `Library Files (${libraryItems.length})`,
          },
          {
            key: "articles" as const,
            label: `Saved Articles (${articles.length})`,
          },
          {
            key: "courses" as const,
            label: `Enrolled Courses (${courses.length})`,
          },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className="rounded-[8px] px-4 py-1.5 text-[12px] font-bold"
            style={
              tab === t.key
                ? { backgroundColor: "var(--color-btn-primary)", color: "var(--color-btn-primary-ink)" }
                : { color: "var(--color-txt-2)" }
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {!isAuthenticated ? (
        <div className="rounded-[16px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
          <h2 className="text-[15px] font-bold text-[var(--color-txt)]">
            Sign in to access your saved bookmarks
          </h2>
          <button
            type="button"
            onClick={openSignInModal}
            className="mt-3 rounded-[10px] px-4 py-2 text-[12px] font-bold"
            style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
          >
            Sign In
          </button>
        </div>
      ) : loading ? (
        <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Loading saved bookmarks…
        </div>
      ) : tab === "library" ? (
        libraryItems.length === 0 ? (
          <div className="rounded-[16px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
            No saved library files yet. Open any document in{" "}
            <Link
              to="/library"
              className="font-bold text-[var(--color-primary)]"
            >
              Library
            </Link>{" "}
            and click Bookmark.
          </div>
        ) : (
          <div className="space-y-2.5">
            {libraryItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4"
              >
                <div className="min-w-0">
                  <span className="rounded bg-[var(--color-primary-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-primary)]">
                    {CONTENT_TYPE_LABELS[item.content_type]}
                  </span>
                  <div className="mt-1 truncate text-[13.5px] font-bold text-[var(--color-txt)]">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-[var(--color-txt-2)]">
                    {[item.subject, item.level, item.year]
                      .filter(Boolean)
                      .join(" • ")}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="rounded-[9px] bg-[var(--color-btn-primary)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-btn-primary-ink)]"
                  >
                    Read
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUnsaveLibrary(item)}
                    className="rounded-[9px] border border-[var(--color-border)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-red)]"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === "articles" ? (
        articles.length === 0 ? (
          <div className="rounded-[16px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
            No bookmarked articles yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {articles.map((art) => (
              <div
                key={art.id}
                className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4"
              >
                <div className="min-w-0">
                  <div className="text-[13.5px] font-bold text-[var(--color-txt)]">
                    {art.title}
                  </div>
                  <div className="text-[11.5px] text-[var(--color-txt-2)]">
                    {art.category}
                  </div>
                </div>
                <Link
                  to={`/magazine/${art.id}`}
                  className="rounded-[9px] bg-[var(--color-primary-bg)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-primary)] no-underline"
                >
                  Read Article
                </Link>
              </div>
            ))}
          </div>
        )
      ) : courses.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
          No enrolled courses yet. Open any course in{" "}
          <Link to="/courses" className="font-bold text-[var(--color-primary)]">
            Courses
          </Link>
          .
        </div>
      ) : (
        <div className="space-y-2.5">
          {courses.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4"
            >
              <div>
                <div className="text-[13.5px] font-bold text-[var(--color-txt)]">
                  {c.title}
                </div>
                <div className="text-[11.5px] text-[var(--color-txt-2)]">
                  {c.level} • {c.category}
                </div>
              </div>
              <Link
                to="/courses"
                className="rounded-[9px] bg-[var(--color-primary-bg)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-primary)] no-underline"
              >
                Continue
              </Link>
            </div>
          ))}
        </div>
      )}

      <FilePreviewModal
        key={previewItem?.id ?? "bm-closed"}
        item={previewItem}
        isSaved
        onToggleSave={(it) => void handleUnsaveLibrary(it)}
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 6. STUDY PLANNER PAGE (Full Read+Write CRUD on `personal_study_slots`)
// ═══════════════════════════════════════════════════════════════════════════

const WEEK_DAYS = [
  { num: 1, short: "Mon", full: "Monday" },
  { num: 2, short: "Tue", full: "Tuesday" },
  { num: 3, short: "Wed", full: "Wednesday" },
  { num: 4, short: "Thu", full: "Thursday" },
  { num: 5, short: "Fri", full: "Friday" },
  { num: 6, short: "Sat", full: "Saturday" },
  { num: 7, short: "Sun", full: "Sunday" },
];

export function StudyPlanPage() {
  const { isAuthenticated, user, openSignInModal } = useAuth();
  const [slots, setSlots] = useState<PersonalStudySlot[]>([]);
  const [selectedDay, setSelectedDay] = useState<number>(() => {
    const d = new Date().getDay();
    return d === 0 ? 7 : d;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<PersonalStudySlot | null>(
    null,
  );
  const [dayDraft, setDayDraft] = useState(1);
  const [startDraft, setStartDraft] = useState("17:00");
  const [endDraft, setEndDraft] = useState("18:30");
  const [activityDraft, setActivityDraft] = useState("");
  const [subjectDraft, setSubjectDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const loadSlots = useCallback(async () => {
    if (!user?.id) {
      setSlots([]);
      return;
    }
    setLoading(true);
    const res = await fetchPersonalStudySlots(user.id);
    if (res.error) setError(res.error);
    setSlots(res.data);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  const openAdd = () => {
    if (!isAuthenticated) {
      openSignInModal();
      return;
    }
    setEditingSlot(null);
    setDayDraft(selectedDay);
    setStartDraft("17:00");
    setEndDraft("18:30");
    setActivityDraft("");
    setSubjectDraft("");
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (slot: PersonalStudySlot) => {
    setEditingSlot(slot);
    setDayDraft(slot.day_of_week);
    setStartDraft(slot.start_time);
    setEndDraft(slot.end_time);
    setActivityDraft(slot.activity);
    setSubjectDraft(slot.subject ?? "");
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !activityDraft.trim()) return;
    if (startDraft >= endDraft) {
      setError("End time must be later than start time.");
      return;
    }
    setSaving(true);
    setError(null);
    if (editingSlot) {
      const res = await updatePersonalStudySlot(editingSlot.id, {
        day_of_week: dayDraft,
        start_time: startDraft,
        end_time: endDraft,
        activity: activityDraft.trim(),
        subject: subjectDraft.trim() || null,
      });
      setSaving(false);
      if (res.error) {
        setError(res.error);
        return;
      }
    } else {
      const res = await createPersonalStudySlot({
        userId: user.id,
        dayOfWeek: dayDraft,
        startTime: startDraft,
        endTime: endDraft,
        activity: activityDraft,
        subject: subjectDraft,
      });
      setSaving(false);
      if (res.error) {
        setError(res.error);
        return;
      }
    }
    setModalOpen(false);
    setSelectedDay(dayDraft);
    await loadSlots();
  };

  const handleDelete = async (id: string) => {
    const res = await deletePersonalStudySlot(id);
    if (res.error) {
      setError(res.error);
      return;
    }
    setSlots((prev) => prev.filter((s) => s.id !== id));
  };

  const daySlots = useMemo(
    () => slots.filter((s) => s.day_of_week === selectedDay),
    [slots, selectedDay],
  );

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-5 px-4 py-5 sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {WEEK_DAYS.map((day) => {
            const count = slots.filter((s) => s.day_of_week === day.num).length;
            const active = selectedDay === day.num;
            return (
              <button
                key={day.num}
                type="button"
                onClick={() => setSelectedDay(day.num)}
                className="rounded-[10px] border px-3.5 py-1.5 text-[12px] font-bold"
                style={
                  active
                    ? {
                        backgroundColor: "var(--color-shell-accent)",
                        borderColor: "var(--color-shell-accent)",
                        color: "var(--color-shell-accent-ink)",
                      }
                    : {
                        backgroundColor: "var(--color-surf)",
                        borderColor: "var(--color-border)",
                        color: "var(--color-txt-2)",
                      }
                }
              >
                {day.short}
                {count > 0 ? ` (${count})` : ""}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-[12px] font-bold text-white"
          style={{ backgroundColor: "var(--color-brand-bar)" }}
        >
          <AppIcon name="plus" size={15} />
          <span>Add Study Block</span>
        </button>
      </div>

      {error && (
        <div className="rounded-[12px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-4 py-2.5 text-[12px] font-semibold text-[var(--color-red)]">
          {error}
        </div>
      )}

      {!isAuthenticated ? (
        <div className="rounded-[16px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
          <h2 className="text-[15px] font-bold text-[var(--color-txt)]">
            Sign in to create your Personal Study Timetable
          </h2>
          <p className="mt-1 text-[12.5px] text-[var(--color-txt-2)]">
            Your personal study blocks sync directly with your {BRAND.appName} account
            across web and mobile.
          </p>
          <button
            type="button"
            onClick={openSignInModal}
            className="mt-3 rounded-[10px] px-4 py-2 text-[12px] font-bold"
            style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
          >
            Sign In
          </button>
        </div>
      ) : loading ? (
        <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Loading your study timetable…
        </div>
      ) : daySlots.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
          <h2 className="text-[15px] font-bold text-[var(--color-txt)]">
            No study blocks on{" "}
            {WEEK_DAYS.find((d) => d.num === selectedDay)?.full}
          </h2>
          <p className="mt-1 text-[12.5px] text-[var(--color-txt-2)]">
            Click &ldquo;Add Study Block&rdquo; to schedule revision sessions.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {daySlots.map((slot) => (
            <div
              key={slot.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]"
            >
              <div className="flex items-center gap-3">
                <span
                  className="h-10 w-1 rounded-full"
                  style={{ backgroundColor: "var(--color-green)" }}
                />
                <div>
                  <div className="text-[11px] font-bold text-[var(--color-primary)]">
                    {slot.start_time} – {slot.end_time}
                  </div>
                  <div className="text-[14px] font-bold text-[var(--color-txt)]">
                    {slot.activity}
                  </div>
                  {slot.subject && (
                    <div className="text-[11.5px] text-[var(--color-txt-2)]">
                      Subject: {slot.subject}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(slot)}
                  className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(slot.id)}
                  className="rounded-[8px] bg-[var(--color-red-bg)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-red)]"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Personal Study Slot Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={(e) => void handleSave(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] space-y-3 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-2xl"
          >
            <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
              {editingSlot ? "Edit Study Block" : "Add Study Block"}
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                  Day
                </label>
                <select
                  value={dayDraft}
                  onChange={(e) => setDayDraft(Number(e.target.value))}
                  className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
                >
                  {WEEK_DAYS.map((d) => (
                    <option key={d.num} value={d.num}>
                      {d.full}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                  Start Time
                </label>
                <input
                  type="time"
                  required
                  value={startDraft}
                  onChange={(e) => setStartDraft(e.target.value)}
                  className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                  End Time
                </label>
                <input
                  type="time"
                  required
                  value={endDraft}
                  onChange={(e) => setEndDraft(e.target.value)}
                  className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                Activity / Revision Focus *
              </label>
              <input
                required
                placeholder="e.g. Past Paper Practice — Mechanics"
                value={activityDraft}
                onChange={(e) => setActivityDraft(e.target.value)}
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                Subject (optional)
              </label>
              <input
                placeholder="e.g. Physics, Mathematics, Electrotechnics"
                value={subjectDraft}
                onChange={(e) => setSubjectDraft(e.target.value)}
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                {saving
                  ? "Saving…"
                  : editingSlot
                    ? "Save Changes"
                    : "Save Block"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
