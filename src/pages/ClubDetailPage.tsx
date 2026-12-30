import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AppIcon } from "../components/icons/NavIcons";
import { UserAvatar } from "../components/common/UserAvatar";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import {
  addClubDiscussionReply,
  createClubDiscussion,
  createClubEvent,
  createClubPost,
  createClubResource,
  fetchClubById,
  fetchClubDiscussionReplies,
  fetchClubDiscussions,
  fetchClubEvents,
  fetchClubMembers,
  fetchClubMessages,
  fetchClubPosts,
  fetchClubResources,
  joinClubRpc,
  leaveClubRpc,
  sendClubMessage,
  toggleClubEventRsvp,
  uploadChatAttachment,
  type ClubDiscussionRecord,
  type ClubDiscussionReplyRecord,
  type ClubEventRecord,
  type ClubMemberRecord,
  type ClubMessageRecord,
  type ClubPostRecord,
  type ClubRecord,
  type ClubResourceRecord,
} from "../api/communityApi";

type ClubTab =
  | "feed"
  | "members"
  | "discussions"
  | "chat"
  | "resources"
  | "events";

const TABS: Array<{ id: ClubTab; label: string }> = [
  { id: "feed", label: "Feed" },
  { id: "members", label: "Members" },
  { id: "discussions", label: "Discussions" },
  { id: "chat", label: "Chat" },
  { id: "resources", label: "Resources" },
  { id: "events", label: "Events" },
];

export function ClubDetailPage() {
  const { clubId } = useParams<{ clubId: string }>();
  const { isAuthenticated, user, profile, canTeach, openSignInModal } = useAuth();

  const [club, setClub] = useState<ClubRecord | null>(null);
  const [tab, setTab] = useState<ClubTab>("feed");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ tone: "ok" | "err"; text: string } | null>(
    null,
  );

  const [posts, setPosts] = useState<ClubPostRecord[]>([]);
  const [members, setMembers] = useState<ClubMemberRecord[]>([]);
  const [discussions, setDiscussions] = useState<ClubDiscussionRecord[]>([]);
  const [activeDiscussion, setActiveDiscussion] =
    useState<ClubDiscussionRecord | null>(null);
  const [discussionReplies, setDiscussionReplies] = useState<
    ClubDiscussionReplyRecord[]
  >([]);
  const [chatMessages, setChatMessages] = useState<ClubMessageRecord[]>([]);
  const [resources, setResources] = useState<ClubResourceRecord[]>([]);
  const [events, setEvents] = useState<ClubEventRecord[]>([]);

  // Composer drafts
  const [postBody, setPostBody] = useState("");
  const [discTitle, setDiscTitle] = useState("");
  const [discBody, setDiscBody] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [chatDraft, setChatDraft] = useState("");
  const [chatLightboxUrl, setChatLightboxUrl] = useState<string | null>(null);
  const chatFileRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const [resTitle, setResTitle] = useState("");
  const [resDesc, setResDesc] = useState("");
  const [resUrl, setResUrl] = useState("");
  const [resFile, setResFile] = useState<File | null>(null);
  const [evTitle, setEvTitle] = useState("");
  const [evDate, setEvDate] = useState(() =>
    new Date().toISOString().slice(0, 16),
  );
  const [evLocation, setEvLocation] = useState("");
  const [evDesc, setEvDesc] = useState("");
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    if (!clubId) return;
    setLoading(true);
    const [c, p, m, d, msg, res, ev] = await Promise.all([
      fetchClubById(clubId),
      fetchClubPosts(clubId),
      fetchClubMembers(clubId),
      fetchClubDiscussions(clubId),
      fetchClubMessages(clubId),
      fetchClubResources(clubId),
      fetchClubEvents(clubId),
    ]);
    setClub(c);
    setPosts(p);
    setMembers(m);
    setDiscussions(d);
    setChatMessages(msg);
    setResources(res);
    setEvents(ev);
    setLoading(false);
  }, [clubId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Real-time Club Chat listener
  useEffect(() => {
    if (!clubId) return;
    const channel = supabase
      .channel(`club-chat-${clubId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "club_messages",
          filter: `club_id=eq.${clubId}`,
        },
        () => {
          void fetchClubMessages(clubId).then(setChatMessages);
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [clubId]);

  // Load continuous conversation stream when a discussion is opened
  useEffect(() => {
    if (!activeDiscussion) {
      setDiscussionReplies([]);
      return;
    }
    void fetchClubDiscussionReplies(activeDiscussion.id).then(
      setDiscussionReplies,
    );
  }, [activeDiscussion]);

  const isMember = Boolean(
    user?.id && members.some((m) => m.user_id === user.id),
  );

  const handleToggleMembership = async () => {
    if (!club) return;
    if (!user || !profile) {
      openSignInModal();
      return;
    }
    const { error } = isMember
      ? await leaveClubRpc(club.id)
      : await joinClubRpc(club.id, profile.name, profile.photo_url);
    if (error) {
      setToast({ tone: "err", text: error });
      return;
    }
    await loadAll();
  };

  const handleSendGroupChat = async (
    bodyText: string,
    attachmentFile?: File | null,
    retryId?: string,
  ) => {
    if (!club || !user || !profile) {
      openSignInModal();
      return;
    }
    const clean = bodyText.trim();
    if (!clean && !attachmentFile) return;

    const tempId =
      retryId ?? `temp-gc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const localUrl = attachmentFile ? URL.createObjectURL(attachmentFile) : null;
    const isImg = Boolean(attachmentFile?.type.startsWith("image/"));
    const isVid = Boolean(attachmentFile?.type.startsWith("video/"));

    if (!retryId) {
      setChatDraft("");
      setChatMessages((prev) => [
        ...prev,
        {
          id: tempId,
          club_id: club.id,
          sender_id: user.id,
          sender_name: profile.name,
          sender_photo_url: profile.photo_url,
          body: clean,
          image_url: isImg ? localUrl : null,
          video_url: isVid ? localUrl : null,
          file_url: !isImg && !isVid && attachmentFile ? localUrl : null,
          file_name: attachmentFile ? attachmentFile.name : null,
          created_at: new Date().toISOString(),
          pending: true,
          failed: false,
        },
      ]);
      window.setTimeout(
        () => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }),
        30,
      );
    } else {
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === retryId ? { ...m, pending: true, failed: false } : m,
        ),
      );
    }

    let imageUrl: string | null = null;
    let videoUrl: string | null = null;
    let fileUrl: string | null = null;
    const fileName: string | null = attachmentFile ? attachmentFile.name : null;

    if (attachmentFile) {
      const up = await uploadChatAttachment(`club_${club.id}`, attachmentFile);
      if (up.error || !up.url) {
        setChatMessages((prev) =>
          prev.map((m) =>
            m.id === tempId ? { ...m, pending: false, failed: true } : m,
          ),
        );
        setToast({ tone: "err", text: up.error ?? "Upload failed." });
        return;
      }
      if (up.kind === "image") imageUrl = up.url;
      else if (up.kind === "video") videoUrl = up.url;
      else fileUrl = up.url;
    }

    const { error } = await sendClubMessage({
      clubId: club.id,
      senderId: user.id,
      senderName: profile.name,
      senderPhotoUrl: profile.photo_url,
      body: clean,
      imageUrl,
      videoUrl,
      fileUrl,
      fileName,
    });
    if (error) {
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === tempId ? { ...m, pending: false, failed: true } : m,
        ),
      );
      setToast({ tone: "err", text: error });
      return;
    }
    const refreshed = await fetchClubMessages(club.id);
    setChatMessages((prev) => {
      const stillFailed = prev.filter((m) => m.failed && m.id !== tempId);
      return [...refreshed, ...stillFailed];
    });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl p-8 text-center text-[13px] text-[var(--color-txt-2)]">
        Loading group workspace…
      </div>
    );
  }

  if (!club) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center">
        <h2 className="text-lg font-bold text-[var(--color-txt)]">
          Group Not Found
        </h2>
        <Link
          to="/clubs"
          className="mt-4 inline-flex rounded-lg px-4 py-2 text-[13px] font-semibold text-white no-underline"
          style={{ backgroundColor: "var(--color-btn-primary)" }}
        >
          Back to Clubs &amp; Groups
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-7">
      {toast && (
        <div
          className="flex items-center justify-between rounded-[12px] border px-4 py-2.5 text-[12.5px] font-semibold"
          style={
            toast.tone === "ok"
              ? {
                  backgroundColor: "var(--color-green-bg)",
                  borderColor: "var(--color-green)",
                  color: "var(--color-green)",
                }
              : {
                  backgroundColor: "var(--color-red-bg)",
                  borderColor: "var(--color-red)",
                  color: "var(--color-red)",
                }
          }
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 font-bold"
          >
            ×
          </button>
        </div>
      )}

      {/* Scholar's Press Group Header */}
      <header className="press-double-rule pb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Link
              to="/clubs"
              className="flex h-9 w-9 items-center justify-center border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-txt)] no-underline hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
              aria-label="Back to Clubs & Groups"
            >
              <AppIcon name="chevronLeft" size={16} />
            </Link>
            <div className="flex h-11 w-11 items-center justify-center border border-[var(--color-border)] bg-[var(--color-bg)] font-mono-num text-[15px] font-semibold text-[var(--color-primary)]">
              {club.emoji || club.name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h2 className="font-display text-[22px] font-semibold leading-tight text-[var(--color-txt)]">
                {club.name}
              </h2>
              <div className="mt-0.5 font-mono-num text-[11.5px] text-[var(--color-muted)]">
                {club.category} · {club.member_count} member
                {club.member_count === 1 ? "" : "s"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleMembership()}
            className="rounded-[10px] px-4 py-2 text-[12.5px] font-bold"
            style={
              isMember
                ? {
                    backgroundColor: "var(--color-surf-2)",
                    color: "var(--color-txt)",
                    border: "1px solid var(--color-border)",
                  }
                : {
                    backgroundColor: "var(--color-shell-accent)",
                    color: "var(--color-shell-accent-ink)",
                  }
            }
          >
            {isMember ? "Joined (Leave)" : "Join Group"}
          </button>
        </div>
        {club.description && (
          <p className="mt-3 text-[13px] text-[var(--color-txt-2)]">
            {club.description}
          </p>
        )}

        {/* 6 Dedicated Club Tabs */}
        <nav
          aria-label="Club sections"
          className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--color-border)] pt-3"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className="rounded-[9px] px-3.5 py-1.5 text-[12.5px] font-bold transition-colors"
              style={
                tab === t.id
                  ? {
                      backgroundColor: "var(--color-btn-primary)",
                      color: "var(--color-btn-primary-ink)",
                    }
                  : {
                      backgroundColor: "var(--color-surf-2)",
                      color: "var(--color-txt-2)",
                    }
              }
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {/* TAB 1: FEED */}
      {tab === "feed" && (
        <section className="space-y-4">
          {isAuthenticated && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!user || !profile || !postBody.trim()) return;
                setBusy(true);
                const { error } = await createClubPost({
                  clubId: club.id,
                  authorId: user.id,
                  authorName: profile.name,
                  authorPhotoUrl: profile.photo_url,
                  body: postBody,
                });
                setBusy(false);
                if (error) {
                  setToast({ tone: "err", text: error });
                  return;
                }
                setPostBody("");
                setPosts(await fetchClubPosts(club.id));
              }}
              className="flex gap-2 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-3.5"
            >
              <input
                value={postBody}
                onChange={(e) => setPostBody(e.target.value)}
                placeholder="Share an update, note, or announcement with the group…"
                className="flex-1 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none"
              />
              <button
                type="submit"
                disabled={busy || !postBody.trim()}
                className="rounded-[9px] px-4 py-2 text-[12.5px] font-bold disabled:opacity-45"
                style={{
                  backgroundColor: "var(--color-shell-accent)",
                  color: "var(--color-shell-accent-ink)",
                }}
              >
                Post
              </button>
            </form>
          )}

          {posts.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[13px] text-[var(--color-txt-2)]">
              No feed posts yet.
            </div>
          ) : (
            <div className="space-y-3">
              {posts.map((p) => (
                <article
                  key={p.id}
                  className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4"
                >
                  <div className="flex items-center gap-2.5">
                    <UserAvatar
                      name={p.author_name}
                      photoUrl={p.author_photo_url}
                      size={30}
                    />
                    <div>
                      <div className="text-[13px] font-bold text-[var(--color-txt)]">
                        {p.author_name}
                      </div>
                      <div className="text-[11px] text-[var(--color-muted)]">
                        {new Date(p.created_at).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <p className="mt-2.5 whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--color-txt)]">
                    {p.body}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: MEMBERS */}
      {tab === "members" && (
        <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5">
          <h3 className="mb-3 text-[14px] font-bold text-[var(--color-txt)]">
            Group Members ({members.length})
          </h3>
          {members.length === 0 ? (
            <p className="text-[12.5px] text-[var(--color-txt-2)]">
              No members listed yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
              {members.map((m) => (
                <div
                  key={m.user_id}
                  className="flex items-center gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3"
                >
                  <UserAvatar name={m.name} photoUrl={m.photo_url} size={34} />
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-bold text-[var(--color-txt)]">
                      {m.name}
                    </div>
                    <div className="text-[11px] capitalize text-[var(--color-muted)]">
                      {m.role}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: DISCUSSIONS (Continuous chronological conversation stream) */}
      {tab === "discussions" && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 md:col-span-5">
            <h3 className="text-[14px] font-bold text-[var(--color-txt)]">
              Topics ({discussions.length})
            </h3>
            {isAuthenticated && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!user || !profile || !discTitle.trim()) return;
                  const { error } = await createClubDiscussion({
                    clubId: club.id,
                    authorId: user.id,
                    authorName: profile.name,
                    authorPhotoUrl: profile.photo_url,
                    title: discTitle,
                    body: discBody,
                  });
                  if (error) {
                    setToast({ tone: "err", text: error });
                    return;
                  }
                  setDiscTitle("");
                  setDiscBody("");
                  const next = await fetchClubDiscussions(club.id);
                  setDiscussions(next);
                  if (next[0]) setActiveDiscussion(next[0]);
                }}
                className="space-y-2 rounded-[12px] bg-[var(--color-surf-2)] p-3"
              >
                <input
                  required
                  value={discTitle}
                  onChange={(e) => setDiscTitle(e.target.value)}
                  placeholder="Start a new discussion topic *"
                  className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1.5 text-[12.5px] text-[var(--color-txt)] outline-none"
                />
                <input
                  value={discBody}
                  onChange={(e) => setDiscBody(e.target.value)}
                  placeholder="Opening message…"
                  className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1.5 text-[12.5px] text-[var(--color-txt)] outline-none"
                />
                <button
                  type="submit"
                  className="w-full rounded-[8px] py-1.5 text-[12px] font-bold"
                  style={{
                    backgroundColor: "var(--color-btn-primary)",
                    color: "var(--color-btn-primary-ink)",
                  }}
                >
                  Start Topic
                </button>
              </form>
            )}

            <div className="space-y-2">
              {discussions.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setActiveDiscussion(d)}
                  className="w-full rounded-[10px] border border-[var(--color-border)] p-3 text-left transition-colors"
                  style={
                    activeDiscussion?.id === d.id
                      ? { backgroundColor: "var(--color-primary-bg)" }
                      : { backgroundColor: "var(--color-surf-2)" }
                  }
                >
                  <div className="text-[13px] font-bold text-[var(--color-txt)]">
                    {d.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                    {d.author_name} • {d.reply_count} messages
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex min-h-[420px] flex-col rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] md:col-span-7">
            {!activeDiscussion ? (
              <div className="my-auto p-8 text-center text-[13px] text-[var(--color-txt-2)]">
                Select a discussion topic on the left to join the live conversation.
              </div>
            ) : (
              <>
                <div className="border-b border-[var(--color-border)] px-4 py-3">
                  <h4 className="text-[14.5px] font-bold text-[var(--color-txt)]">
                    {activeDiscussion.title}
                  </h4>
                  <p className="mt-1 text-[12.5px] text-[var(--color-txt-2)]">
                    {activeDiscussion.body}
                  </p>
                </div>
                <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                  {discussionReplies.length === 0 ? (
                    <p className="py-8 text-center text-[12px] text-[var(--color-muted)]">
                      No replies yet. Continue the conversation below.
                    </p>
                  ) : (
                    discussionReplies.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-start gap-2.5 rounded-[10px] bg-[var(--color-surf-2)] px-3 py-2.5"
                      >
                        <UserAvatar
                          name={r.author_name}
                          photoUrl={r.author_photo_url}
                          size={26}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2">
                            <span className="text-[12px] font-bold text-[var(--color-txt)]">
                              {r.author_name}
                            </span>
                            <span className="text-[11px] text-[var(--color-muted)]">
                              {new Date(r.created_at).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                          <p className="mt-0.5 whitespace-pre-wrap text-[12.5px] text-[var(--color-txt)]">
                            {r.body}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                {isAuthenticated && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!profile || !replyBody.trim()) return;
                      const { error } = await addClubDiscussionReply({
                        discussionId: activeDiscussion.id,
                        authorName: profile.name,
                        authorPhotoUrl: profile.photo_url,
                        isStaff: canTeach,
                        body: replyBody,
                      });
                      if (error) {
                        setToast({ tone: "err", text: error });
                        return;
                      }
                      setReplyBody("");
                      setDiscussionReplies(
                        await fetchClubDiscussionReplies(activeDiscussion.id),
                      );
                    }}
                    className="flex gap-2 border-t border-[var(--color-border)] bg-[var(--color-surf-2)] p-3"
                  >
                    <input
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder="Write a message in this discussion…"
                      className="flex-1 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!replyBody.trim()}
                      className="rounded-[9px] px-4 py-2 text-[12px] font-bold disabled:opacity-45"
                      style={{
                        backgroundColor: "var(--color-shell-accent)",
                        color: "var(--color-shell-accent-ink)",
                      }}
                    >
                      Send
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {/* TAB 4: LIVE CHAT */}
      {tab === "chat" && (
        <section className="flex h-[500px] flex-col overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)]">
          <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
            {chatMessages.length === 0 ? (
              <p className="py-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
                No group chat messages yet. Say hello or share a photo!
              </p>
            ) : (
              chatMessages.map((m) => {
                const mine = m.sender_id === user?.id;
                return (
                  <div
                    key={m.id}
                    className={`flex ${mine ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className="max-w-[75%] rounded-[12px] px-3.5 py-2 text-[12.5px]"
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
                          onClick={() => setChatLightboxUrl(m.image_url)}
                          className="mb-1.5 block overflow-hidden rounded-[9px]"
                        >
                          <img
                            src={m.image_url}
                            alt={m.file_name || "Photo"}
                            className="max-h-[240px] w-full rounded-[9px] object-cover"
                          />
                        </button>
                      )}
                      {m.video_url && (
                        <video
                          src={m.video_url}
                          controls
                          className="mb-1.5 max-h-[240px] w-full rounded-[9px]"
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
                          <span>{m.file_name || "Attachment"}</span>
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
                        {mine && m.pending && <span title="Sending…">◷</span>}
                        {mine && !m.pending && !m.failed && (
                          <span title="Sent">✓✓</span>
                        )}
                        {mine && m.failed && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleSendGroupChat(m.body, null, m.id)
                            }
                            className="font-bold text-red-200 underline"
                          >
                            Retry
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>
          {isAuthenticated && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendGroupChat(chatDraft);
              }}
              className="flex items-center gap-2 border-t border-[var(--color-border)] bg-[var(--color-surf-2)] p-3"
            >
              <input
                ref={chatFileRef}
                type="file"
                accept="image/*,video/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void handleSendGroupChat(chatDraft, f);
                }}
              />
              <button
                type="button"
                title="Attach photo, video or file"
                onClick={() => chatFileRef.current?.click()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] text-[var(--color-txt-2)] hover:text-[var(--color-primary)]"
              >
                <AppIcon name="upload" size={16} />
              </button>
              <input
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="Message group chat…"
                className="flex-1 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <button
                type="submit"
                disabled={!chatDraft.trim()}
                className="rounded-[9px] px-4 py-2 text-[12px] font-bold disabled:opacity-45"
                style={{
                  backgroundColor: "var(--color-shell-accent)",
                  color: "var(--color-shell-accent-ink)",
                }}
              >
                Send
              </button>
            </form>
          )}
          {chatLightboxUrl && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4"
              onClick={() => setChatLightboxUrl(null)}
            >
              <img
                src={chatLightboxUrl}
                alt="Preview"
                className="max-h-[90vh] max-w-[90vw] rounded-[12px] object-contain"
              />
            </div>
          )}
        </section>
      )}

      {/* TAB 5: RESOURCES */}
      {tab === "resources" && (
        <section className="space-y-4">
          {isAuthenticated && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!user || !profile) return;
                setBusy(true);
                const { error } = await createClubResource({
                  clubId: club.id,
                  title: resTitle,
                  description: resDesc,
                  file: resFile,
                  url: resUrl,
                  uploaderId: user.id,
                  uploaderName: profile.name,
                  uploaderPhotoUrl: profile.photo_url,
                });
                setBusy(false);
                if (error) {
                  setToast({ tone: "err", text: error });
                  return;
                }
                setResTitle("");
                setResDesc("");
                setResUrl("");
                setResFile(null);
                setResources(await fetchClubResources(club.id));
              }}
              className="grid grid-cols-1 gap-2.5 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 sm:grid-cols-2"
            >
              <input
                required
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                placeholder="Resource Title *"
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                value={resUrl}
                onChange={(e) => setResUrl(e.target.value)}
                placeholder="External Link URL (or attach file below)"
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                value={resDesc}
                onChange={(e) => setResDesc(e.target.value)}
                placeholder="Short description (optional)"
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  onChange={(e) => setResFile(e.target.files?.[0] ?? null)}
                  className="flex-1 text-[11.5px] text-[var(--color-txt)]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                  style={{
                    backgroundColor: "var(--color-shell-accent)",
                    color: "var(--color-shell-accent-ink)",
                  }}
                >
                  {busy ? "Sharing…" : "Share"}
                </button>
              </div>
            </form>
          )}

          {resources.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[13px] text-[var(--color-txt-2)]">
              No resources shared in this group yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {resources.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-bold text-[var(--color-txt)]">
                      {r.title}
                    </div>
                    <div className="text-[11.5px] text-[var(--color-txt-2)]">
                      Shared by {r.uploader_name}
                    </div>
                  </div>
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 rounded-[8px] bg-[var(--color-primary-bg)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-primary)] no-underline"
                  >
                    Open
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 6: EVENTS */}
      {tab === "events" && (
        <section className="space-y-4">
          {isAuthenticated && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!user || !profile || !evTitle.trim()) return;
                const { error } = await createClubEvent({
                  clubId: club.id,
                  title: evTitle,
                  description: evDesc,
                  startAt: new Date(evDate).toISOString(),
                  location: evLocation,
                  creatorId: user.id,
                  creatorName: profile.name,
                });
                if (error) {
                  setToast({ tone: "err", text: error });
                  return;
                }
                setEvTitle("");
                setEvLocation("");
                setEvDesc("");
                setEvents(await fetchClubEvents(club.id));
              }}
              className="grid grid-cols-1 gap-2.5 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 sm:grid-cols-2"
            >
              <input
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="Event Title *"
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                type="datetime-local"
                required
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                value={evLocation}
                onChange={(e) => setEvLocation(e.target.value)}
                placeholder="Location (e.g. Lab 2)"
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <div className="flex gap-2">
                <input
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  placeholder="Description…"
                  className="flex-1 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
                />
                <button
                  type="submit"
                  className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                  style={{
                    backgroundColor: "var(--color-shell-accent)",
                    color: "var(--color-shell-accent-ink)",
                  }}
                >
                  Create Event
                </button>
              </div>
            </form>
          )}

          {events.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[13px] text-[var(--color-txt-2)]">
              No events scheduled yet.
            </div>
          ) : (
            <div className="space-y-3">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4"
                >
                  <div>
                    <div className="text-[11.5px] font-bold text-[var(--color-primary)]">
                      {new Date(ev.start_at).toLocaleString()}
                      {ev.location ? ` • ${ev.location}` : ""}
                    </div>
                    <h4 className="text-[14.5px] font-bold text-[var(--color-txt)]">
                      {ev.title}
                    </h4>
                    {ev.description && (
                      <p className="mt-1 text-[12.5px] text-[var(--color-txt-2)]">
                        {ev.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const { error } = await toggleClubEventRsvp(ev.id, true);
                      if (error) setToast({ tone: "err", text: error });
                      else setEvents(await fetchClubEvents(club.id));
                    }}
                    className="rounded-[9px] bg-[var(--color-primary-bg)] px-3.5 py-1.5 text-[12px] font-bold text-[var(--color-primary)]"
                  >
                    Going ({ev.rsvp_count})
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
