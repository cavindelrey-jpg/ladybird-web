import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppIcon } from "../components/icons/NavIcons";
import { BRAND } from "../config/brand";
import { UserAvatar } from "../components/common/UserAvatar";
import { FilePreviewModal } from "../components/library/FilePreviewModal";
import { WeeklyTimetableGrid } from "../components/timetable/WeeklyTimetableGrid";
import {
  ArticleEditorModal,
  type ArticleEditorValues,
} from "../components/magazine/ArticleEditorModal";
import { useAuth } from "../context/AuthContext";
import { usePortalLocale } from "../lib/i18n";
import {
  acceptConversationRequest,
  createClub,
  createClubPost,
  createPersonalStudySlot,
  declineConversationRequest,
  deleteDirectMessage,
  deletePersonalStudySlot,
  fetchAllBookmarks,
  fetchClubMessages,
  fetchClubPosts,
  fetchClubs,
  fetchConversations,
  fetchDirectMessages,
  fetchMagazineArticles,
  fetchPersonalStudySlots,
  joinClubRpc,
  leaveClubRpc,
  loadAcademiaDictionary,
  pingConversationActive,
  publishMagazineArticle,
  searchPeople,
  sendClubMessage,
  sendDirectMessage,
  startDirectConversation,
  toggleDirectMessageReaction,
  updatePersonalStudySlot,
  uploadChatAttachment,
  type ClubMessageRecord,
  type ClubPostRecord,
  type ClubRecord,
  type ConversationRecord,
  type DictionaryWord,
  type DirectMessageRecord,
  type MagazineArticle,
  type PersonalStudySlot,
  type PublicUserHit,
} from "../api/communityApi";
import { supabase } from "../lib/supabase";
import { estimateReadingTimeMinutes } from "../lib/articleContent";
import { toggleSaveContent } from "../api/libraryApi";
import { CONTENT_TYPE_LABELS, type AcademicContent } from "../types/models";

// ═══════════════════════════════════════════════════════════════════════════
// 1. MAGAZINE PAGE (Real Supabase `magazine_articles`, full-page reader links)
// ═══════════════════════════════════════════════════════════════════════════

export function MagazinePage() {
  const { isAuthenticated, user, profile, openSignInModal } = useAuth();
  const { tr } = usePortalLocale();
  const navigate = useNavigate();
  const [articles, setArticles] = useState<MagazineArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [trendingIndex, setTrendingIndex] = useState(0);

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

  const trendingArticles = useMemo(() => {
    return [...articles]
      .sort((a, b) => b.read_count - a.read_count || b.like_count - a.like_count)
      .slice(0, 5);
  }, [articles]);

  useEffect(() => {
    if (trendingArticles.length <= 1) return;
    const timer = window.setInterval(() => {
      setTrendingIndex((prev) => (prev + 1) % trendingArticles.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [trendingArticles.length]);

  const activeTrending =
    trendingArticles.length > 0
      ? trendingArticles[trendingIndex % trendingArticles.length]
      : null;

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
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      {/* Auto-sliding Trending Articles Banner */}
      {!loading && activeTrending && (
        <section
          aria-label={tr("Trending Articles", "Articles Tendances")}
          className="relative overflow-hidden rounded-[12px] border border-[var(--color-border)] shadow-[var(--shadow-sm)]"
          style={
            activeTrending.thumbnail_url
              ? {
                  background: `linear-gradient(105deg, rgba(20,19,17,0.92) 0%, rgba(20,19,17,0.72) 55%, rgba(20,19,17,0.38) 100%), url(${activeTrending.thumbnail_url}) center/cover`,
                }
              : { backgroundColor: "var(--color-brand-bar)" }
          }
        >
          <div className="flex flex-col justify-between gap-4 p-5 text-white sm:min-h-[210px] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wide uppercase backdrop-blur-sm">
                <AppIcon name="trendingUp" size={13} />
                <span>{tr("Trending Articles", "Articles Tendances")}</span>
              </span>
              <div className="flex items-center gap-2 text-[11px] text-white/80">
                <span className="rounded-[6px] bg-black/30 px-2 py-0.5 font-mono-num">
                  {activeTrending.read_count} {tr("views", "vues")}
                </span>
                <span className="rounded-[6px] bg-black/30 px-2 py-0.5 font-mono-num">
                  {estimateReadingTimeMinutes(activeTrending.body_text)} min
                </span>
              </div>
            </div>

            <Link
              to={`/magazine/${activeTrending.id}`}
              className="group block max-w-[700px] no-underline"
            >
              <h2 className="font-editorial text-[22px] font-semibold leading-snug text-white group-hover:underline sm:text-[26px]">
                {activeTrending.title}
              </h2>
              <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-white/85">
                {activeTrending.description || activeTrending.body_text}
              </p>
            </Link>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-[11.5px] text-white/80">
                <span className="font-semibold text-white">
                  {activeTrending.author_name}
                </span>
                <span>•</span>
                <span>{activeTrending.category}</span>
              </div>
              <div className="flex items-center gap-2">
                {trendingArticles.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label={tr("Previous trending article", "Article précédent")}
                      onClick={() =>
                        setTrendingIndex(
                          (prev) =>
                            (prev - 1 + trendingArticles.length) %
                            trendingArticles.length,
                        )
                      }
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                    >
                      <AppIcon name="chevronLeft" size={14} />
                    </button>
                    <div className="flex items-center gap-1.5">
                      {trendingArticles.map((art, idx) => (
                        <button
                          key={art.id}
                          type="button"
                          aria-label={`Slide ${idx + 1}`}
                          onClick={() => setTrendingIndex(idx)}
                          className="h-1.5 rounded-full transition-all"
                          style={{
                            width:
                              idx === trendingIndex % trendingArticles.length
                                ? "18px"
                                : "6px",
                            backgroundColor:
                              idx === trendingIndex % trendingArticles.length
                                ? "#ffffff"
                                : "rgba(255,255,255,0.4)",
                          }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label={tr("Next trending article", "Article suivant")}
                      onClick={() =>
                        setTrendingIndex(
                          (prev) => (prev + 1) % trendingArticles.length,
                        )
                      }
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                    >
                      <AppIcon name="chevronRight" size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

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
              {cat === "All" ? tr("All", "Tout") : cat}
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
          <span>{tr("Write Article", "Écrire un article")}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-[12px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-4 py-3 text-[12.5px] font-semibold text-[var(--color-red)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Loading magazine articles…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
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
              className="group flex flex-col overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] no-underline shadow-[var(--shadow-sm)] transition-colors hover:border-[var(--color-primary)]/40"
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
  const { tr } = usePortalLocale();
  const [clubs, setClubs] = useState<ClubRecord[]>([]);
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());
  const [groupTab, setGroupTab] = useState<"mine" | "discover">(
    isAuthenticated ? "mine" : "discover",
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All Groups");

  // Active club modal (Feed + Live Chat)
  const [activeClub, setActiveClub] = useState<ClubRecord | null>(null);
  const [modalTab, setModalTab] = useState<"chat" | "feed">("chat");
  const [posts, setPosts] = useState<ClubPostRecord[]>([]);
  const [clubMessages, setClubMessages] = useState<ClubMessageRecord[]>([]);
  const [postBody, setPostBody] = useState("");
  const [postBusy, setPostBusy] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [clubLightboxUrl, setClubLightboxUrl] = useState<string | null>(null);
  const clubFileRef = useRef<HTMLInputElement | null>(null);
  const clubChatEndRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!isAuthenticated && groupTab === "mine") {
      setGroupTab("discover");
    }
  }, [isAuthenticated, groupTab]);

  useEffect(() => {
    if (!activeClub) return;
    let mounted = true;
    const channel = supabase
      .channel(`club-modal-chat-${activeClub.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "club_messages",
          filter: `club_id=eq.${activeClub.id}`,
        },
        () => {
          if (mounted) {
            void fetchClubMessages(activeClub.id).then((rows) => {
              if (mounted) {
                setClubMessages((prev) => {
                  const failed = prev.filter((m) => m.failed);
                  return [...rows, ...failed];
                });
              }
            });
          }
        },
      )
      .subscribe();
    return () => {
      mounted = false;
      void supabase.removeChannel(channel);
    };
  }, [activeClub]);

  useEffect(() => {
    if (modalTab === "chat" && activeClub) {
      clubChatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [clubMessages.length, modalTab, activeClub]);

  const categories = useMemo(() => {
    const set = new Set<string>(["All Groups"]);
    for (const c of clubs) if (c.category) set.add(c.category);
    return Array.from(set);
  }, [clubs]);

  const myGroupsCount = useMemo(
    () => clubs.filter((c) => joinedIds.has(c.id)).length,
    [clubs, joinedIds],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clubs.filter((c) => {
      if (groupTab === "mine" && !joinedIds.has(c.id)) return false;
      if (categoryFilter !== "All Groups" && c.category !== categoryFilter)
        return false;
      if (!q) return true;
      return [c.name, c.category, c.description]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [clubs, joinedIds, groupTab, categoryFilter, search]);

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
    setModalTab("chat");
    const [list, msgs] = await Promise.all([
      fetchClubPosts(club.id),
      fetchClubMessages(club.id),
    ]);
    setPosts(list);
    setClubMessages(msgs);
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
    const body = postBody.trim();
    const optimisticPost: ClubPostRecord = {
      id: `temp-${Date.now()}`,
      club_id: activeClub.id,
      author_id: user.id,
      author_name: profile.name,
      author_photo_url: profile.photo_url,
      title: null,
      body,
      like_count: 0,
      comment_count: 0,
      created_at: new Date().toISOString(),
    };
    setPostBody("");
    setPosts((prev) => [optimisticPost, ...prev]);
    setPostBusy(true);
    const { error: postErr } = await createClubPost({
      clubId: activeClub.id,
      authorId: user.id,
      authorName: profile.name,
      authorPhotoUrl: profile.photo_url,
      body,
    });
    setPostBusy(false);
    if (postErr) {
      setError(postErr);
      setPosts((prev) => prev.filter((p) => p.id !== optimisticPost.id));
      return;
    }
    setPosts(await fetchClubPosts(activeClub.id));
  };

  const handleSendClubChat = async (
    bodyText: string,
    attachmentFile?: File | null,
    retryId?: string,
  ) => {
    if (!activeClub || !user || !profile) {
      openSignInModal();
      return;
    }
    const clean = bodyText.trim();
    if (!clean && !attachmentFile) return;

    const tempId = retryId ?? `temp-club-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const localPreviewUrl = attachmentFile ? URL.createObjectURL(attachmentFile) : null;
    const isImg = Boolean(attachmentFile?.type.startsWith("image/"));
    const isVid = Boolean(attachmentFile?.type.startsWith("video/"));

    const optimistic: ClubMessageRecord = {
      id: tempId,
      club_id: activeClub.id,
      sender_id: user.id,
      sender_name: profile.name,
      sender_photo_url: profile.photo_url,
      body: clean,
      image_url: isImg ? localPreviewUrl : null,
      video_url: isVid ? localPreviewUrl : null,
      file_url: !isImg && !isVid && attachmentFile ? localPreviewUrl : null,
      file_name: attachmentFile ? attachmentFile.name : null,
      created_at: new Date().toISOString(),
      pending: true,
      failed: false,
    };

    if (!retryId) {
      setChatDraft("");
      setClubMessages((prev) => [...prev, optimistic]);
    } else {
      setClubMessages((prev) =>
        prev.map((m) => (m.id === retryId ? { ...m, pending: true, failed: false } : m)),
      );
    }

    let imageUrl: string | null = null;
    let videoUrl: string | null = null;
    let fileUrl: string | null = null;
    const fileName: string | null = attachmentFile ? attachmentFile.name : null;

    if (attachmentFile) {
      const up = await uploadChatAttachment(`club_${activeClub.id}`, attachmentFile);
      if (up.error || !up.url) {
        setClubMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m)),
        );
        setError(up.error ?? "Upload failed.");
        return;
      }
      if (up.kind === "image") imageUrl = up.url;
      else if (up.kind === "video") videoUrl = up.url;
      else fileUrl = up.url;
    }

    const { error: sendErr } = await sendClubMessage({
      clubId: activeClub.id,
      senderId: user.id,
      senderName: profile.name,
      senderPhotoUrl: profile.photo_url,
      body: clean,
      imageUrl,
      videoUrl,
      fileUrl,
      fileName,
    });

    if (sendErr) {
      setClubMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m)),
      );
      setError(sendErr);
      return;
    }

    const refreshed = await fetchClubMessages(activeClub.id);
    setClubMessages((prev) => {
      const stillFailed = prev.filter((m) => m.failed && m.id !== tempId);
      return [...refreshed, ...stillFailed];
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[11px] border border-[var(--color-border)] bg-[var(--color-surf)] p-1">
          <button
            type="button"
            onClick={() =>
              isAuthenticated ? setGroupTab("mine") : openSignInModal()
            }
            className="rounded-[8px] px-3.5 py-1.5 text-[12px] font-bold transition-colors"
            style={
              groupTab === "mine"
                ? {
                    backgroundColor: "var(--color-btn-primary)",
                    color: "var(--color-btn-primary-ink)",
                  }
                : { color: "var(--color-txt-2)" }
            }
          >
            {tr("My Groups", "Mes Groupes")} ({myGroupsCount})
          </button>
          <button
            type="button"
            onClick={() => setGroupTab("discover")}
            className="rounded-[8px] px-3.5 py-1.5 text-[12px] font-bold transition-colors"
            style={
              groupTab === "discover"
                ? {
                    backgroundColor: "var(--color-btn-primary)",
                    color: "var(--color-btn-primary-ink)",
                  }
                : { color: "var(--color-txt-2)" }
            }
          >
            {tr("Discover", "Découvrir")} ({clubs.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            isAuthenticated ? setCreateOpen(true) : openSignInModal()
          }
          className="inline-flex items-center gap-1.5 rounded-[12px] px-4 py-2 text-[12.5px] font-bold"
          style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
        >
          <AppIcon name="plus" size={15} />
          <span>{tr("Create Group", "Créer un groupe")}</span>
        </button>
      </div>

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
            placeholder={tr(
              "Search groups by name, interest or subject…",
              "Rechercher un groupe par nom ou matière…",
            )}
            className="w-full bg-transparent text-[13px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)]"
          />
        </div>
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
              {chip === "All Groups" ? tr("All Groups", "Tous les groupes") : chip}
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
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
          {tr("Loading clubs & study groups…", "Chargement des groupes…")}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary)]">
            <AppIcon name="clubs" size={22} />
          </span>
          <h2 className="mt-3 text-[15px] font-bold text-[var(--color-txt)]">
            {groupTab === "mine"
              ? tr("You haven't joined any groups yet", "Vous n'avez rejoint aucun groupe")
              : tr("No clubs or study groups yet", "Aucun groupe pour le moment")}
          </h2>
          <p className="mt-1 text-[12.5px] text-[var(--color-txt-2)]">
            {groupTab === "mine"
              ? tr(
                  "Switch to Discover to join existing groups or create your own.",
                  "Passez à Découvrir pour rejoindre un groupe ou créez le vôtre.",
                )
              : tr(
                  `Click "Create Group" to start a real ${BRAND.appName} club or class study circle.`,
                  `Cliquez sur « Créer un groupe » pour démarrer un cercle d'étude ${BRAND.appName}.`,
                )}
          </p>
          {groupTab === "mine" && (
            <button
              type="button"
              onClick={() => setGroupTab("discover")}
              className="mt-3 rounded-[10px] px-4 py-2 text-[12px] font-bold"
              style={{
                backgroundColor: "var(--color-btn-primary)",
                color: "var(--color-btn-primary-ink)",
              }}
            >
              {tr("Explore Groups", "Explorer les groupes")}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visible.map((club) => {
            const isMember = joinedIds.has(club.id);
            return (
              <article
                key={club.id}
                className="flex flex-col rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]"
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
                        {club.category} • {club.member_count}{" "}
                        {club.member_count === 1
                          ? tr("member", "membre")
                          : tr("members", "membres")}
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
                    {isMember ? tr("Joined", "Membre") : tr("Join", "Rejoindre")}
                  </button>
                </div>
                {club.description && (
                  <p className="mt-3 text-[12px] leading-relaxed text-[var(--color-txt-2)]">
                    {club.description}
                  </p>
                )}
                <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border)] pt-3">
                  <Link
                    to={`/clubs/${club.id}`}
                    className="text-[11.5px] font-bold text-[var(--color-primary)] no-underline hover:underline"
                  >
                    {tr("Open Group Page →", "Ouvrir la page →")}
                  </Link>
                  <button
                    type="button"
                    onClick={() => void openClub(club)}
                    className="text-[11px] font-semibold text-[var(--color-txt-2)] hover:underline"
                  >
                    {tr("Quick Chat & Feed", "Chat & Fil rapide")}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Club Chat & Feed Modal */}
      {activeClub && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActiveClub(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-[82vh] max-h-[680px] w-full max-w-[720px] flex-col overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-center justify-between bg-[var(--color-brand-bar)] px-5 py-3 text-white">
              <div>
                <h3 className="text-[15px] font-semibold">
                  {activeClub.emoji} {activeClub.name}
                </h3>
                <p className="text-[11px] text-white/75">
                  {activeClub.category} • {activeClub.member_count}{" "}
                  {tr("members", "membres")}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex rounded-[8px] bg-white/10 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setModalTab("chat")}
                    className={`rounded-[6px] px-2.5 py-1 ${modalTab === "chat" ? "bg-white text-slate-900" : "text-white/85"}`}
                  >
                    {tr("Chat", "Chat")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalTab("feed")}
                    className={`rounded-[6px] px-2.5 py-1 ${modalTab === "feed" ? "bg-white text-slate-900" : "text-white/85"}`}
                  >
                    {tr("Feed", "Fil")}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveClub(null)}
                  className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"
                >
                  <AppIcon name="x" size={18} />
                </button>
              </div>
            </div>

            {modalTab === "chat" ? (
              <>
                <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                  {clubMessages.length === 0 ? (
                    <p className="py-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
                      {tr(
                        "No group messages yet. Send a message or photo below!",
                        "Aucun message pour le moment. Envoyez un message ou une photo !",
                      )}
                    </p>
                  ) : (
                    clubMessages.map((m) => {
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
                                ? {
                                    backgroundColor: "var(--color-btn-primary)",
                                    color: "var(--color-btn-primary-ink)",
                                  }
                                : {
                                    backgroundColor: "var(--color-surf-2)",
                                    color: "var(--color-txt)",
                                  }
                            }
                          >
                            {!mine && (
                              <div className="mb-0.5 text-[11px] font-bold opacity-80">
                                {m.sender_name}
                              </div>
                            )}
                            {m.image_url && (
                              <button
                                type="button"
                                onClick={() => setClubLightboxUrl(m.image_url)}
                                className="mb-1.5 block overflow-hidden rounded-[10px]"
                              >
                                <img
                                  src={m.image_url}
                                  alt={m.file_name || "Photo"}
                                  className="max-h-[240px] w-full rounded-[10px] object-cover"
                                />
                              </button>
                            )}
                            {m.video_url && (
                              <video
                                src={m.video_url}
                                controls
                                className="mb-1.5 max-h-[240px] w-full rounded-[10px]"
                              />
                            )}
                            {m.file_url && (
                              <a
                                href={m.file_url}
                                target="_blank"
                                rel="noreferrer"
                                className="mb-1.5 inline-flex items-center gap-1.5 rounded-[8px] bg-black/15 px-2.5 py-1.5 text-[11.5px] font-semibold underline"
                              >
                                <AppIcon name="fileText" size={14} />
                                <span>{m.file_name || tr("Attachment", "Pièce jointe")}</span>
                              </a>
                            )}
                            {m.body && <div className="whitespace-pre-wrap">{m.body}</div>}
                            <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] opacity-75">
                              <span>
                                {new Date(m.created_at).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                              {mine && m.pending && (
                                <span title={tr("Sending…", "Envoi…")}>◷</span>
                              )}
                              {mine && !m.pending && !m.failed && (
                                <span title={tr("Sent", "Envoyé")}>✓✓</span>
                              )}
                              {mine && m.failed && (
                                <button
                                  type="button"
                                  onClick={() => void handleSendClubChat(m.body, null, m.id)}
                                  className="font-bold text-red-200 underline"
                                >
                                  {tr("Retry", "Réessayer")}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={clubChatEndRef} />
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendClubChat(chatDraft);
                  }}
                  className="flex items-center gap-2 border-t border-[var(--color-border)] bg-[var(--color-surf-2)] p-3"
                >
                  <input
                    ref={clubFileRef}
                    type="file"
                    accept="image/*,video/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void handleSendClubChat(chatDraft, f);
                    }}
                  />
                  <button
                    type="button"
                    title={tr("Attach photo, video or file", "Joindre photo, vidéo ou fichier")}
                    onClick={() => clubFileRef.current?.click()}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] text-[var(--color-txt-2)] hover:text-[var(--color-primary)]"
                  >
                    <AppIcon name="upload" size={16} />
                  </button>
                  <input
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder={tr("Message this group…", "Écrire au groupe…")}
                    className="flex-1 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!chatDraft.trim()}
                    className="rounded-[10px] px-4 py-2 text-[12px] font-bold disabled:opacity-45"
                    style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
                  >
                    {tr("Send", "Envoyer")}
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {posts.length === 0 ? (
                    <p className="py-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
                      {tr(
                        "No posts in this group yet. Start the discussion below.",
                        "Aucune publication dans ce groupe pour le moment.",
                      )}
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
                          <span className="text-[11px] text-[var(--color-muted)]">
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
                    placeholder={tr(
                      "Share a note or question with this club…",
                      "Partager une note avec ce groupe…",
                    )}
                    className="flex-1 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={postBusy || !postBody.trim()}
                    className="rounded-[10px] px-4 py-2 text-[12px] font-bold disabled:opacity-45"
                    style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
                  >
                    {tr("Post", "Publier")}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {clubLightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setClubLightboxUrl(null)}
        >
          <img
            src={clubLightboxUrl}
            alt="Preview"
            className="max-h-[90vh] max-w-[90vw] rounded-[12px] object-contain"
          />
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
            className="w-full max-w-[480px] space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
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
  const { tr } = usePortalLocale();
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [boxTab, setBoxTab] = useState<"chats" | "requests">("chats");
  const [listFilter, setListFilter] = useState<"all" | "unread" | "groups">("all");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessageRecord[]>([]);
  const [filter, setFilter] = useState("");
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatQuery, setInChatQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState<DirectMessageRecord | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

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
    setReplyTarget(null);
    setInChatSearchOpen(false);
    setInChatQuery("");
    void fetchDirectMessages(activeId).then((rows) => {
      if (active) setMessages(rows);
    });
    if (user?.id) {
      void pingConversationActive(activeId, user.id);
    }

    const channel = supabase
      .channel(`dm-${activeId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "direct_messages",
          filter: `conversation_id=eq.${activeId}`,
        },
        () => {
          if (active) {
            void fetchDirectMessages(activeId).then((rows) => {
              if (active) {
                setMessages((prev) => {
                  const failed = prev.filter((m) => m.failed);
                  return [...rows, ...failed];
                });
              }
            });
            void loadConversations();
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [activeId, user?.id, loadConversations]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeId]);

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`convs-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations" },
        () => {
          void loadConversations();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user?.id, loadConversations]);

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

  const getPeer = useCallback(
    (c: ConversationRecord) => {
      if (c.is_group) {
        return {
          id: c.id,
          name: c.title || tr("Study Group", "Groupe d'étude"),
          photo: null as string | null,
          online: false,
        };
      }
      const peerId =
        c.participant_ids.find((id) => id !== user?.id) ??
        c.participant_ids[0] ??
        "";
      const lastActive = c.active_at?.[peerId];
      const online = Boolean(
        lastActive && Date.now() - new Date(lastActive).getTime() < 3 * 60 * 1000,
      );
      return {
        id: peerId,
        name: c.participant_names?.[peerId] || `${BRAND.appName} Member`,
        photo: c.participant_photos?.[peerId] ?? null,
        online,
      };
    },
    [user?.id, tr],
  );

  const pendingRequests = useMemo(
    () => conversations.filter((c) => c.status === "pending"),
    [conversations],
  );

  const filteredConversations = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return conversations.filter((c) => {
      if (c.status === "declined") return false;
      if (boxTab === "requests" && c.status !== "pending") return false;
      if (boxTab === "chats" && c.status === "pending") return false;
      const unread = user?.id ? Number(c.unread_count?.[user.id] ?? 0) : 0;
      if (boxTab === "chats" && listFilter === "unread" && unread <= 0) return false;
      if (boxTab === "chats" && listFilter === "groups" && !c.is_group) return false;
      if (!q) return true;
      const peer = getPeer(c);
      return (
        peer.name.toLowerCase().includes(q) ||
        (c.last_message_text ?? "").toLowerCase().includes(q)
      );
    });
  }, [conversations, boxTab, listFilter, filter, user?.id, getPeer]);

  const activeConv = conversations.find((c) => c.id === activeId) ?? null;
  const isIncomingPending = Boolean(
    activeConv &&
      activeConv.status === "pending" &&
      activeConv.requested_by &&
      activeConv.requested_by !== user?.id,
  );
  const isOutgoingPending = Boolean(
    activeConv &&
      activeConv.status === "pending" &&
      activeConv.requested_by === user?.id,
  );

  const visibleMessages = useMemo(() => {
    const q = inChatQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.body.toLowerCase().includes(q) ||
        (m.file_name ?? "").toLowerCase().includes(q),
    );
  }, [messages, inChatQuery]);

  const formatDateHeader = (iso: string) => {
    const d = new Date(iso);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return tr("Today", "Aujourd'hui");
    if (d.toDateString() === yesterday.toDateString()) return tr("Yesterday", "Hier");
    return d.toLocaleDateString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const sendOptimisticMessage = async (
    bodyText: string,
    attachmentFile?: File | null,
    retryMsg?: DirectMessageRecord,
  ) => {
    if (!activeId || !user || !profile) return;
    const clean = bodyText.trim();
    if (!clean && !attachmentFile) return;

    setMsgError(null);
    const clientMsgId =
      retryMsg?.client_message_id ??
      `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const tempId = retryMsg?.id ?? `temp-${clientMsgId}`;
    const localUrl = attachmentFile ? URL.createObjectURL(attachmentFile) : null;
    const isImg = Boolean(attachmentFile?.type.startsWith("image/"));
    const isVid = Boolean(attachmentFile?.type.startsWith("video/"));
    const replySnapshot = replyTarget
      ? {
          sender_name: replyTarget.sender_name,
          text:
            replyTarget.body ||
            (replyTarget.image_url
              ? "📷 Photo"
              : replyTarget.file_name || "Attachment"),
        }
      : (retryMsg?.reply_preview ?? null);
    const replyToId = replyTarget?.id ?? retryMsg?.reply_to_id ?? null;

    if (!retryMsg) {
      const optimistic: DirectMessageRecord = {
        id: tempId,
        conversation_id: activeId,
        sender_id: user.id,
        sender_name: profile.name,
        body: clean,
        deleted: false,
        sent_at: new Date().toISOString(),
        image_url: isImg ? localUrl : null,
        video_url: isVid ? localUrl : null,
        file_url: !isImg && !isVid && attachmentFile ? localUrl : null,
        file_name: attachmentFile ? attachmentFile.name : null,
        client_message_id: clientMsgId,
        reply_to_id: replyToId,
        reply_preview: replySnapshot,
        reactions: {},
        read_by: [user.id],
        pending: true,
        failed: false,
      };
      setDraft("");
      setReplyTarget(null);
      setMessages((prev) => [...prev, optimistic]);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeId
            ? {
                ...c,
                last_message_text:
                  clean ||
                  (isImg
                    ? "📷 Photo"
                    : isVid
                      ? "🎥 Video"
                      : `📎 ${attachmentFile?.name ?? "File"}`),
                last_message_at: optimistic.sent_at,
                last_message_sender_id: user.id,
              }
            : c,
        ),
      );
    } else {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === retryMsg.id ? { ...m, pending: true, failed: false } : m,
        ),
      );
    }

    let imageUrl: string | null = null;
    let videoUrl: string | null = null;
    let fileUrl: string | null = null;
    const fileName: string | null = attachmentFile ? attachmentFile.name : null;

    if (attachmentFile) {
      const up = await uploadChatAttachment(activeId, attachmentFile);
      if (up.error || !up.url) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId ? { ...m, pending: false, failed: true } : m,
          ),
        );
        setMsgError(up.error ?? tr("Attachment upload failed.", "Échec de l'envoi du fichier."));
        return;
      }
      if (up.kind === "image") imageUrl = up.url;
      else if (up.kind === "video") videoUrl = up.url;
      else fileUrl = up.url;
    }

    const { error } = await sendDirectMessage({
      conversationId: activeId,
      senderId: user.id,
      senderName: profile.name,
      body: clean,
      imageUrl,
      videoUrl,
      fileUrl,
      fileName,
      clientMessageId: clientMsgId,
      replyToId,
      replyPreview: replySnapshot,
    });

    if (error) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempId ? { ...m, pending: false, failed: true } : m,
        ),
      );
      setMsgError(error);
      return;
    }

    const refreshed = await fetchDirectMessages(activeId);
    setMessages((prev) => {
      const stillFailed = prev.filter((m) => m.failed && m.id !== tempId);
      return [...refreshed, ...stillFailed];
    });
    void loadConversations();
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    void sendOptimisticMessage(draft);
  };

  const handleDeleteMsg = async (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, deleted: true, body: "" } : m)),
    );
    const { error } = await deleteDirectMessage(msgId);
    if (error) setMsgError(error);
  };

  const handleReactMsg = async (msg: DirectMessageRecord, emoji: string) => {
    if (!user?.id || msg.pending) return;
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msg.id) return m;
        const current = m.reactions?.[emoji] ?? [];
        const has = current.includes(user.id);
        const nextList = has
          ? current.filter((id) => id !== user.id)
          : [...current, user.id];
        return {
          ...m,
          reactions: { ...m.reactions, [emoji]: nextList },
        };
      }),
    );
    await toggleDirectMessageReaction(msg.id, emoji);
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
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6">
      {msgError && (
        <div className="flex items-center justify-between rounded-[12px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-4 py-2.5 text-[12px] font-semibold text-[var(--color-red)]">
          <span>{msgError}</span>
          <button type="button" onClick={() => setMsgError(null)} className="ml-2 font-bold">
            ×
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex min-w-[220px] flex-1 items-center gap-2.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3.5 py-2 focus-within:border-[var(--color-primary)]">
          <AppIcon
            name="search"
            size={16}
            className="text-[var(--color-muted)]"
          />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={tr("Filter your conversations…", "Filtrer les conversations…")}
            className="w-full bg-transparent text-[13px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)]"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: "all", label: tr("All", "Tous") },
              { id: "unread", label: tr("Unread", "Non lus") },
              { id: "groups", label: tr("Groups", "Groupes") },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setListFilter(pill.id)}
              className="rounded-full border px-3 py-1.5 text-[11.5px] font-bold"
              style={
                listFilter === pill.id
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
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid min-h-[520px] max-h-[72vh] grid-cols-1 overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-sm)] md:grid-cols-12">
        <div className="flex flex-col border-b border-[var(--color-border)] p-4 md:col-span-5 md:border-r md:border-b-0">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex rounded-[8px] bg-[var(--color-surf-2)] p-0.5">
              <button
                type="button"
                onClick={() => setBoxTab("chats")}
                className="rounded-[6px] px-2.5 py-1 text-[11.5px] font-bold"
                style={
                  boxTab === "chats"
                    ? {
                        backgroundColor: "var(--color-btn-primary)",
                        color: "var(--color-btn-primary-ink)",
                      }
                    : { color: "var(--color-txt-2)" }
                }
              >
                {tr("Chats", "Discussions")}
              </button>
              <button
                type="button"
                onClick={() => setBoxTab("requests")}
                className="rounded-[6px] px-2.5 py-1 text-[11.5px] font-bold"
                style={
                  boxTab === "requests"
                    ? {
                        backgroundColor: "var(--color-btn-primary)",
                        color: "var(--color-btn-primary-ink)",
                      }
                    : { color: "var(--color-txt-2)" }
                }
              >
                {tr("Requests", "Demandes")} ({pendingRequests.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                isAuthenticated ? setFindOpen(true) : openSignInModal()
              }
              className="rounded-lg bg-[var(--color-primary-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-primary)]"
            >
              {tr("Find People", "Trouver")}
            </button>
          </div>

          {!isAuthenticated ? (
            <div className="my-auto text-center text-[12px] text-[var(--color-txt-2)]">
              {tr(
                "Sign in to see your real conversations.",
                "Connectez-vous pour voir vos conversations.",
              )}
            </div>
          ) : loading ? (
            <div className="py-6 text-center text-[12px] text-[var(--color-txt-2)]">
              {tr("Loading conversations…", "Chargement…")}
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="my-auto py-6 text-center text-[12px] text-[var(--color-txt-2)]">
              {tr(
                'No conversations yet. Click "Find People" to message a classmate or teacher.',
                'Aucune conversation. Cliquez sur « Trouver » pour démarrer une discussion.',
              )}
            </div>
          ) : (
            <div className="space-y-1.5 overflow-y-auto">
              {filteredConversations.map((c) => {
                const peer = getPeer(c);
                const selected = c.id === activeId;
                const unread = user?.id ? Number(c.unread_count?.[user.id] ?? 0) : 0;
                const sentByMe = c.last_message_sender_id === user?.id;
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
                    <div className="relative shrink-0">
                      <UserAvatar
                        name={peer.name}
                        photoUrl={peer.photo}
                        size={36}
                      />
                      {peer.online && (
                        <span
                          title={tr("Online", "En ligne")}
                          className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--color-surf)] bg-emerald-500"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[12.5px] font-bold text-[var(--color-txt)]">
                          {peer.name}
                        </span>
                        {c.last_message_at && (
                          <span className="shrink-0 text-[11px] text-[var(--color-muted)]">
                            {new Date(c.last_message_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] text-[var(--color-txt-2)]">
                          {sentByMe && (
                            <span className="mr-1 text-[var(--color-primary)]">✓✓</span>
                          )}
                          {c.last_message_text || tr("No messages yet", "Aucun message")}
                        </span>
                        {unread > 0 && (
                          <span className="flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] px-1 text-[11px] font-bold text-white">
                            {unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex min-h-[420px] flex-col md:col-span-7">
          {!isAuthenticated ? (
            <div className="my-auto flex flex-col items-center justify-center p-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary)]">
                <AppIcon name="messages" size={22} />
              </span>
              <h3 className="mt-3 text-[14px] font-bold text-[var(--color-txt)]">
                {tr("Sign in to send direct messages", "Connectez-vous pour envoyer des messages")}
              </h3>
              <button
                type="button"
                onClick={openSignInModal}
                className="mt-3 rounded-[10px] px-4 py-2 text-[12px] font-bold"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                {tr("Sign In", "Se connecter")}
              </button>
            </div>
          ) : !activeConv ? (
            <div className="my-auto p-6 text-center text-[12.5px] text-[var(--color-txt-2)]">
              {tr(
                'Select a conversation on the left or click "Find People" to start chatting.',
                'Sélectionnez une conversation ou cliquez sur « Trouver ».',
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2.5 border-b border-[var(--color-border)] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <div className="relative">
                    <UserAvatar
                      name={getPeer(activeConv).name}
                      photoUrl={getPeer(activeConv).photo}
                      size={32}
                    />
                    {getPeer(activeConv).online && (
                      <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--color-surf)] bg-emerald-500" />
                    )}
                  </div>
                  <div>
                    <div className="text-[13.5px] font-semibold text-[var(--color-txt)]">
                      {getPeer(activeConv).name}
                    </div>
                    {getPeer(activeConv).online && (
                      <div className="text-[11px] font-medium text-emerald-600">
                        {tr("Online", "En ligne")}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInChatSearchOpen((prev) => !prev);
                    setInChatQuery("");
                  }}
                  title={tr("Search in conversation", "Rechercher dans la conversation")}
                  className="rounded-lg p-1.5 text-[var(--color-txt-2)] hover:bg-[var(--color-surf-2)]"
                >
                  <AppIcon name="search" size={16} />
                </button>
              </div>

              {inChatSearchOpen && (
                <div className="flex items-center gap-2 border-b border-[var(--color-border)] bg-[var(--color-surf-2)] px-4 py-2">
                  <input
                    autoFocus
                    value={inChatQuery}
                    onChange={(e) => setInChatQuery(e.target.value)}
                    placeholder={tr("Search messages…", "Rechercher des messages…")}
                    className="flex-1 bg-transparent text-[12.5px] text-[var(--color-txt)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setInChatSearchOpen(false);
                      setInChatQuery("");
                    }}
                    className="text-[var(--color-muted)] hover:text-[var(--color-txt)]"
                  >
                    <AppIcon name="x" size={14} />
                  </button>
                </div>
              )}

              {isIncomingPending && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-gold-bg)] px-4 py-2.5 text-[12px]">
                  <span className="font-semibold text-[var(--color-txt)]">
                    {getPeer(activeConv).name} wants to message you.
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const { error } = await acceptConversationRequest(
                          activeConv.id,
                        );
                        if (error) setMsgError(error);
                        else {
                          setBoxTab("chats");
                          await loadConversations();
                        }
                      }}
                      className="rounded-lg bg-[var(--color-green)] px-3 py-1 text-[11.5px] font-bold text-white"
                    >
                      {tr("Accept", "Accepter")}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const { error } = await declineConversationRequest(
                          activeConv.id,
                        );
                        if (error) setMsgError(error);
                        else {
                          setActiveId(null);
                          await loadConversations();
                        }
                      }}
                      className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1 text-[11.5px] font-bold text-[var(--color-red)]"
                    >
                      {tr("Decline", "Refuser")}
                    </button>
                  </div>
                </div>
              )}
              {isOutgoingPending && (
                <div className="border-b border-[var(--color-border)] bg-[var(--color-surf-2)] px-4 py-2 text-[11.5px] text-[var(--color-txt-2)]">
                  Message request sent — you can chat freely once{" "}
                  {getPeer(activeConv).name} accepts.
                </div>
              )}

              <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                {visibleMessages.length === 0 ? (
                  <p className="py-8 text-center text-[12px] text-[var(--color-txt-2)]">
                    {inChatQuery
                      ? tr("No matching messages.", "Aucun message correspondant.")
                      : tr("Say hello to start this conversation!", "Dites bonjour pour démarrer !")}
                  </p>
                ) : (
                  visibleMessages.map((m, idx) => {
                    const mine = m.sender_id === user?.id;
                    const dayLabel = formatDateHeader(m.sent_at);
                    const prevDayLabel =
                      idx > 0
                        ? formatDateHeader(visibleMessages[idx - 1].sent_at)
                        : null;
                    const showDateDivider = dayLabel !== prevDayLabel;
                    const reactionEntries = Object.entries(m.reactions ?? {}).filter(
                      ([, ids]) => Array.isArray(ids) && ids.length > 0,
                    );
                    return (
                      <div key={m.id} className="space-y-2">
                        {showDateDivider && (
                          <div className="my-2 flex items-center justify-center">
                            <span className="rounded-full bg-[var(--color-surf-2)] px-3 py-0.5 text-[11px] font-semibold text-[var(--color-muted)]">
                              {dayLabel}
                            </span>
                          </div>
                        )}
                        <div
                          className={`group flex items-end gap-1.5 ${mine ? "justify-end" : "justify-start"}`}
                        >
                          {mine && !m.deleted && !m.pending && (
                            <div className="hidden items-center gap-1 group-hover:flex">
                              <button
                                type="button"
                                onClick={() => setReplyTarget(m)}
                                title={tr("Reply", "Répondre")}
                                className="rounded p-1 text-[11px] text-[var(--color-muted)] hover:bg-[var(--color-surf-2)]"
                              >
                                ↩
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteMsg(m.id)}
                                title={tr("Delete", "Supprimer")}
                                className="rounded p-1 text-[var(--color-muted)] hover:bg-[var(--color-surf-2)] hover:text-[var(--color-red)]"
                              >
                                <AppIcon name="trash" size={13} />
                              </button>
                            </div>
                          )}

                          <div className="max-w-[78%]">
                            <div
                              className="rounded-[14px] px-3.5 py-2 text-[12.5px]"
                              style={
                                mine
                                  ? {
                                      backgroundColor: "var(--color-btn-primary)",
                                      color: "var(--color-btn-primary-ink)",
                                    }
                                  : {
                                      backgroundColor: "var(--color-surf-2)",
                                      color: "var(--color-txt)",
                                    }
                              }
                            >
                              {m.reply_preview && !m.deleted && (
                                <div className="mb-1.5 rounded-[8px] border border-current/25 bg-black/10 px-2.5 py-1 text-[11px] opacity-90">
                                  <div className="font-bold">
                                    {m.reply_preview.sender_name || tr("Reply", "Réponse")}
                                  </div>
                                  <div className="truncate">{m.reply_preview.text}</div>
                                </div>
                              )}
                              {!m.deleted && m.image_url && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxUrl(m.image_url)}
                                  className="mb-1.5 block overflow-hidden rounded-[10px]"
                                >
                                  <img
                                    src={m.image_url}
                                    alt={m.file_name || "Photo"}
                                    className="max-h-[240px] w-full rounded-[10px] object-cover"
                                  />
                                </button>
                              )}
                              {!m.deleted && m.video_url && (
                                <video
                                  src={m.video_url}
                                  controls
                                  className="mb-1.5 max-h-[240px] w-full rounded-[10px]"
                                />
                              )}
                              {!m.deleted && m.file_url && (
                                <a
                                  href={m.file_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mb-1.5 inline-flex items-center gap-1.5 rounded-[8px] bg-black/15 px-2.5 py-1.5 text-[11.5px] font-semibold underline"
                                >
                                  <AppIcon name="fileText" size={14} />
                                  <span>{m.file_name || tr("Attachment", "Pièce jointe")}</span>
                                </a>
                              )}
                              {(m.deleted || m.body) && (
                                <div className="whitespace-pre-wrap">
                                  {m.deleted
                                    ? tr("[Message deleted]", "[Message supprimé]")
                                    : m.body}
                                </div>
                              )}
                              <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] opacity-75">
                                <span>
                                  {new Date(m.sent_at).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                                {mine && m.pending && (
                                  <span title={tr("Sending…", "Envoi…")}>◷</span>
                                )}
                                {mine && !m.pending && !m.failed && (
                                  <span title={tr("Sent", "Envoyé")}>✓✓</span>
                                )}
                                {mine && m.failed && (
                                  <button
                                    type="button"
                                    onClick={() => void sendOptimisticMessage(m.body, null, m)}
                                    className="font-bold text-red-200 underline"
                                  >
                                    {tr("Retry", "Réessayer")}
                                  </button>
                                )}
                              </div>
                            </div>
                            {reactionEntries.length > 0 && (
                              <div
                                className={`mt-1 flex flex-wrap gap-1 ${mine ? "justify-end" : "justify-start"}`}
                              >
                                {reactionEntries.map(([emoji, ids]) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => void handleReactMsg(m, emoji)}
                                    className="rounded-full border border-[var(--color-border)] bg-[var(--color-surf)] px-1.5 py-0.5 text-[11px]"
                                  >
                                    {emoji} {ids.length}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {!mine && !m.deleted && (
                            <div className="hidden items-center gap-1 group-hover:flex">
                              <button
                                type="button"
                                onClick={() => setReplyTarget(m)}
                                title={tr("Reply", "Répondre")}
                                className="rounded p-1 text-[11px] text-[var(--color-muted)] hover:bg-[var(--color-surf-2)]"
                              >
                                ↩
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleReactMsg(m, "❤️")}
                                title={tr("React", "Réagir")}
                                className="rounded p-1 text-[11px] hover:bg-[var(--color-surf-2)]"
                              >
                                ❤️
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={threadEndRef} />
              </div>

              {replyTarget && (
                <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border)] bg-[var(--color-surf-2)] px-4 py-1.5 text-[11.5px]">
                  <div className="min-w-0 flex-1 rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1">
                    <div className="font-bold text-[var(--color-primary)]">
                      {tr("Replying to", "Réponse à")} {replyTarget.sender_name}
                    </div>
                    <div className="truncate text-[var(--color-txt-2)]">
                      {replyTarget.body || replyTarget.file_name || "Photo"}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    className="text-[var(--color-muted)] hover:text-[var(--color-txt)]"
                  >
                    <AppIcon name="x" size={14} />
                  </button>
                </div>
              )}

              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-[var(--color-border)] bg-[var(--color-surf-2)] p-3"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void sendOptimisticMessage(draft, f);
                  }}
                />
                <button
                  type="button"
                  title={tr("Attach photo, video or file", "Joindre photo, vidéo ou fichier")}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] text-[var(--color-txt-2)] hover:text-[var(--color-primary)]"
                >
                  <AppIcon name="upload" size={16} />
                </button>
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={tr("Type a message…", "Écrire un message…")}
                  className="flex-1 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="rounded-[10px] px-4 py-2 text-[12px] font-bold disabled:opacity-45"
                  style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
                >
                  {tr("Send", "Envoyer")}
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <img
            src={lightboxUrl}
            alt="Preview"
            className="max-h-[90vh] max-w-[90vw] rounded-[12px] object-contain"
          />
        </div>
      )}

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
            className="w-full max-w-[440px] space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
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
                      <div className="text-[11px] text-[var(--color-txt-2)]">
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
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6">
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
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[13px] text-[var(--color-txt-2)]">
          Loading Academia Dictionary…
        </div>
      ) : displayed.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          No dictionary entries match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {displayed.map((entry) => {
            const expanded = expandedWord === entry.word;
            return (
              <article
                key={entry.word}
                className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]"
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
                      <span className="rounded-full bg-[var(--color-surf-2)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-txt-2)]">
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
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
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
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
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
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Loading saved bookmarks…
        </div>
      ) : tab === "library" ? (
        libraryItems.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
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
                  <span className="rounded bg-[var(--color-primary-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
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
          <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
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
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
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
  const [editMode, setEditMode] = useState(false);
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

  const openAddAt = (dayNum = 1, startTime = "17:00") => {
    if (!isAuthenticated) {
      openSignInModal();
      return;
    }
    const [hStr] = startTime.split(":");
    const endHour = Math.min(23, (Number(hStr) || 17) + 1);
    setEditingSlot(null);
    setDayDraft(dayNum);
    setStartDraft(startTime);
    setEndDraft(`${String(endHour).padStart(2, "0")}:00`);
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

  const calendarSlots = useMemo(
    () =>
      slots.map((s) => ({
        id: s.id,
        day_of_week: s.day_of_week,
        start_time: s.start_time,
        end_time: s.end_time,
        title: s.activity,
        subtitle: s.subject,
      })),
    [slots],
  );

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-5 sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-bold text-[var(--color-txt)]">
            Weekly Study Timetable
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => setEditMode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-[12px] font-bold"
              style={
                editMode
                  ? {
                      backgroundColor: "var(--color-shell-accent)",
                      color: "var(--color-shell-accent-ink)",
                    }
                  : {
                      backgroundColor: "var(--color-brand-bar)",
                      color: "#FFFFFF",
                    }
              }
            >
              <AppIcon name="edit" size={14} />
              <span>{editMode ? "Done Editing" : "Edit Timetable"}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-[12px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-4 py-2.5 text-[12px] font-semibold text-[var(--color-red)]">
          {error}
        </div>
      )}

      {!isAuthenticated ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
          <h2 className="text-[15px] font-bold text-[var(--color-txt)]">
            Sign in to view and edit your Weekly Study Timetable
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
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Loading your study timetable…
        </div>
      ) : (
        <WeeklyTimetableGrid
          slots={calendarSlots}
          editMode={editMode}
          daysCount={7}
          onSelectSlot={(calSlot) => {
            const match = slots.find((s) => s.id === calSlot.id);
            if (match) openEdit(match);
          }}
          onDeleteSlot={(id) => void handleDelete(id)}
          onClickEmptyCell={(dayNum, startTime) => openAddAt(dayNum, startTime)}
        />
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
            className="w-full max-w-[460px] space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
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
