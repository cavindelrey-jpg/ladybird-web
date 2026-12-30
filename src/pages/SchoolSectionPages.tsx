import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AppIcon } from "../components/icons/NavIcons";
import { BRAND } from "../config/brand";
import { useAuth } from "../context/AuthContext";
import { canRecordMarksForClassAndSubject } from "../lib/permissions";
import { supabase } from "../lib/supabase";
import {
  deleteAnnouncement,
  fetchAnnouncements,
  publishAnnouncement,
  updateAnnouncement,
} from "../api/adminApi";
import { uploadStorageFile } from "../api/libraryApi";
import {
  addClassroomResource,
  createClassroomSession,
  createFeeEntriesBatch,
  createHomeworkBatch,
  createTimetableSlotsBatch,
  deleteClassroomSession,
  deleteFeeEntry,
  deleteHomeworkRecord,
  deleteSchoolMark,
  deleteTimetableSlot,
  fetchAttendanceRecords,
  fetchClassroomResources,
  fetchClassroomSessions,
  fetchFeeLedger,
  fetchHomeworkList,
  fetchSchoolClasses,
  fetchSchoolMarks,
  fetchSchoolStudents,
  fetchSchoolTimetable,
  updateClassroomResourceVisibility,
  updateClassroomSession,
  updateFeeEntry,
  updateHomeworkRecord,
  updateSchoolMark,
  updateTimetableSlot,
  upsertAttendanceBatch,
  upsertSchoolMarksBatch,
  type AttendanceRecord,
  type AttendanceStatus,
  type ClassroomResourceRecord,
  type ClassroomSessionRecord,
  type FeeLedgerEntry,
  type HomeworkRecord,
  type SchoolClassRecord,
  type SchoolMarkRecord,
  type SchoolTimetableSlot,
  type StudentRosterRecord,
} from "../api/schoolApi";
import {
  downloadExcelWorkbook,
  normalizeHeaderKey,
  parseSpreadsheetFile,
} from "../lib/excelUtils";
import { CANONICAL_SEQUENCES, normalizeSequenceKey } from "../lib/academicAnalytics";
import type { AnnouncementRecord } from "../types/models";

const SEQUENCES = CANONICAL_SEQUENCES.map((s) => ({
  key: s.key,
  label: s.label,
}));

const SCHOOL_DAYS = [
  { num: 1, name: "Monday" },
  { num: 2, name: "Tuesday" },
  { num: 3, name: "Wednesday" },
  { num: 4, name: "Thursday" },
  { num: 5, name: "Friday" },
  { num: 6, name: "Saturday" },
];

function parseDayNumber(raw: string): number | null {
  const s = raw.trim().toLowerCase();
  const n = Number(s);
  if (Number.isInteger(n) && n >= 1 && n <= 6) return n;
  if (s.startsWith("mon")) return 1;
  if (s.startsWith("tue")) return 2;
  if (s.startsWith("wed")) return 3;
  if (s.startsWith("thu")) return 4;
  if (s.startsWith("fri")) return 5;
  if (s.startsWith("sat")) return 6;
  return null;
}

function normalizeTimeStr(raw: string): string | null {
  const clean = raw.trim().replace(/\s+/g, "");
  const m = clean.match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function ToastBanner({
  toast,
  onClear,
}: {
  toast: { tone: "ok" | "err"; text: string } | null;
  onClear: () => void;
}) {
  if (!toast) return null;
  return (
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
      <button type="button" onClick={onClear} className="ml-2 font-bold">
        ×
      </button>
    </div>
  );
}

function ParentChildBanner() {
  const { isParent, linkedChildren, activeChild, setActiveChildId } = useAuth();
  if (!isParent) return null;
  if (linkedChildren.length === 0) {
    return (
      <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-3 text-[12.5px] text-[var(--color-txt-2)]">
        <strong className="text-[var(--color-txt)]">
          Parent Portal (Read-Only):
        </strong>{" "}
        No student account is linked to your parent profile yet. Please ask your
        school administrator to link your child&apos;s account.
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-3">
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <span className="rounded-full bg-[var(--color-primary-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
          Read-Only Parent View
        </span>
        <span className="font-semibold text-[var(--color-txt)]">
          Viewing: {activeChild?.student_name}
          {activeChild?.class_level ? ` (${activeChild.class_level})` : ""}
        </span>
      </div>
      {linkedChildren.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {linkedChildren.map((child) => (
            <button
              key={child.student_id}
              type="button"
              onClick={() => setActiveChildId(child.student_id)}
              aria-pressed={activeChild?.student_id === child.student_id}
              className={`rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                activeChild?.student_id === child.student_id
                  ? "border-[var(--color-primary)] bg-[var(--color-primary-bg)] text-[var(--color-primary)]"
                  : "border-[var(--color-border)] bg-[var(--color-surf-2)] text-[var(--color-txt-2)]"
              }`}
            >
              {child.student_name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SchoolRequiredNotice({
  effectiveSchoolId,
  isAuthenticated,
}: {
  effectiveSchoolId: string;
  isAuthenticated: boolean;
}) {
  if (!isAuthenticated || effectiveSchoolId) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-gold-bg)] px-4 py-3 text-[12.5px] text-[var(--color-txt)]">
      <span>
        Select your active school workspace before creating or editing school
        records.
      </span>
      <Link
        to="/school-connect"
        className="rounded-[8px] px-3 py-1.5 text-[12px] font-medium no-underline"
        style={{
          backgroundColor: "var(--color-btn-primary)",
          color: "var(--color-btn-primary-ink)",
        }}
      >
        Choose School →
      </Link>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 1. LIVE CLASSROOM PAGE (Real `classroom_sessions` & `classroom_resources`)
// ═══════════════════════════════════════════════════════════════════════════

export function ClassroomPage() {
  const {
    isAuthenticated,
    user,
    profile,
    canTeach,
    effectiveSchoolId,
    openSignInModal,
  } = useAuth();

  const [sessions, setSessions] = useState<ClassroomSessionRecord[]>([]);
  const [classes, setClasses] = useState<SchoolClassRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  // Active live viewer / presenter
  const [activeSession, setActiveSession] =
    useState<ClassroomSessionRecord | null>(null);
  const [resources, setResources] = useState<ClassroomResourceRecord[]>([]);
  const resFileRef = useRef<HTMLInputElement>(null);

  // Create session modal
  const [createOpen, setCreateOpen] = useState(false);
  const [clsDraft, setClsDraft] = useState("");
  const [subDraft, setSubDraft] = useState("");
  const [topicDraft, setTopicDraft] = useState("");
  const [slideFiles, setSlideFiles] = useState<File[]>([]);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [sRes, cList] = await Promise.all([
      fetchClassroomSessions(effectiveSchoolId),
      fetchSchoolClasses(effectiveSchoolId),
    ]);
    if (sRes.error) setToast({ tone: "err", text: sRes.error });
    setSessions(sRes.data);
    setClasses(cList);
    setLoading(false);
  }, [effectiveSchoolId]);

  useEffect(() => {
    void load();
  }, [load, isAuthenticated]);

  // Realtime subscription when viewing/presenting an active session
  useEffect(() => {
    if (!activeSession) return;
    let active = true;
    void fetchClassroomResources(activeSession.id).then((r) => {
      if (active) setResources(r);
    });

    const channel = supabase
      .channel(`classroom-${activeSession.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "classroom_sessions",
          filter: `id=eq.${activeSession.id}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          setActiveSession((prev) =>
            prev
              ? {
                  ...prev,
                  status: (row.status ||
                    prev.status) as ClassroomSessionRecord["status"],
                  current_slide: Number(
                    row.current_slide ?? prev.current_slide,
                  ),
                  slide_urls: Array.isArray(row.slide_urls)
                    ? row.slide_urls.map(String)
                    : prev.slide_urls,
                }
              : prev,
          );
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [activeSession?.id]);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) {
      openSignInModal();
      return;
    }
    setCreating(true);
    const res = await createClassroomSession({
      schoolId: effectiveSchoolId,
      classLevel: clsDraft || classes[0]?.name || "General",
      subject: subDraft,
      topic: topicDraft,
      teacherId: user.id,
      teacherName: profile.name,
      slideFiles,
    });
    setCreating(false);
    if (res.error || !res.data) {
      setToast({ tone: "err", text: res.error ?? "Could not create session." });
      return;
    }
    setCreateOpen(false);
    setTopicDraft("");
    setSubDraft("");
    setSlideFiles([]);
    setToast({ tone: "ok", text: "Classroom session created." });
    await load();
    setActiveSession(res.data);
  };

  const handleChangeSlide = async (delta: number) => {
    if (!activeSession) return;
    const maxIdx = Math.max(0, activeSession.slide_urls.length - 1);
    const nextIdx = Math.max(
      0,
      Math.min(maxIdx, activeSession.current_slide + delta),
    );
    setActiveSession({ ...activeSession, current_slide: nextIdx });
    await updateClassroomSession(activeSession.id, { current_slide: nextIdx });
  };

  const handleSetStatus = async (status: ClassroomSessionRecord["status"]) => {
    if (!activeSession) return;
    const { error } = await updateClassroomSession(activeSession.id, {
      status,
    });
    if (error) {
      setToast({ tone: "err", text: error });
      return;
    }
    setActiveSession({ ...activeSession, status });
    await load();
  };

  const handleAttachResource = async (file: File | undefined) => {
    if (!file || !activeSession) return;
    const { error } = await addClassroomResource({
      sessionId: activeSession.id,
      schoolId: effectiveSchoolId,
      title: file.name,
      file,
      visibility: "released",
    });
    if (error) {
      setToast({ tone: "err", text: error });
      return;
    }
    setResources(await fetchClassroomResources(activeSession.id));
    setToast({ tone: "ok", text: `Attached "${file.name}" to session.` });
  };

  const visibleResources = canTeach
    ? resources
    : resources.filter(
        (r) =>
          r.visibility === "released" ||
          (r.visibility === "after_class" && activeSession?.status === "ended"),
      );

  if (activeSession) {
    const activeSlideUrl =
      activeSession.slide_urls[activeSession.current_slide] ?? null;
    const isSlideImage = activeSlideUrl
      ? /\.(png|jpe?g|webp|gif|svg)$/i.test(activeSlideUrl.split("?")[0])
      : false;

    return (
      <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6">
        <ToastBanner toast={toast} onClear={() => setToast(null)} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveSession(null)}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
          >
            <AppIcon name="chevronLeft" size={14} />
            <span>All Sessions</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full px-3 py-1 text-[11px] font-semibold uppercase"
              style={
                activeSession.status === "live"
                  ? {
                      backgroundColor: "var(--color-green-bg)",
                      color: "var(--color-green)",
                    }
                  : {
                      backgroundColor: "var(--color-surf-2)",
                      color: "var(--color-txt-2)",
                    }
              }
            >
              {activeSession.status}
            </span>
            {canTeach && activeSession.status !== "live" && (
              <button
                type="button"
                onClick={() => void handleSetStatus("live")}
                className="rounded-[9px] px-3.5 py-1.5 text-[12px] font-bold"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                Go Live
              </button>
            )}
            {canTeach && activeSession.status === "live" && (
              <button
                type="button"
                onClick={() => void handleSetStatus("ended")}
                className="rounded-[9px] bg-[var(--color-red-bg)] px-3.5 py-1.5 text-[12px] font-bold text-[var(--color-red)]"
              >
                End Session
              </button>
            )}
          </div>
        </div>

        <section
          className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-brand-bar)] text-white shadow-[var(--shadow-sm)] select-none"
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3">
            <div>
              <div className="text-[11px] font-bold text-[var(--color-brand-bar-accent)]">
                {activeSession.class_level} • {activeSession.subject} •{" "}
                {activeSession.teacher_name}
              </div>
              <h2 className="text-[16px] font-semibold">
                {activeSession.topic}
              </h2>
            </div>
            {activeSession.slide_urls.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-bold text-white/80">
                  Slide {activeSession.current_slide + 1} /{" "}
                  {activeSession.slide_urls.length}
                </span>
                {canTeach && (
                  <>
                    <button
                      type="button"
                      disabled={activeSession.current_slide <= 0}
                      onClick={() => void handleChangeSlide(-1)}
                      className="rounded-lg bg-white/15 px-2.5 py-1 text-[12px] font-bold disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={
                        activeSession.current_slide >=
                        activeSession.slide_urls.length - 1
                      }
                      onClick={() => void handleChangeSlide(1)}
                      className="rounded-lg bg-[var(--color-shell-accent)] px-2.5 py-1 text-[12px] font-bold text-[var(--color-shell-accent-ink)] disabled:opacity-40"
                    >
                      Next
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex min-h-[340px] items-center justify-center bg-[var(--color-shell)] p-4">
            {!activeSlideUrl ? (
              <div className="text-center text-[13px] text-white/70">
                No slide deck uploaded for this session yet.
              </div>
            ) : isSlideImage ? (
              <img
                src={activeSlideUrl}
                alt={`Slide ${activeSession.current_slide + 1}`}
                draggable={false}
                className="pointer-events-none max-h-[60vh] max-w-full rounded-lg object-contain"
              />
            ) : (
              <div className="text-center">
                <p className="text-[13px] font-semibold text-white">
                  Slide file attached ({activeSlideUrl.split("/").pop()})
                </p>
                <p className="mt-1 text-[11.5px] text-white/70">
                  Tip: Upload PNG/JPG slide images for live synchronized slide
                  stepping.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Session Resources */}
        <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[14px] font-semibold text-[var(--color-txt)]">
              Session Resources ({visibleResources.length})
            </h3>
            {canTeach && (
              <>
                <input
                  ref={resFileRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    void handleAttachResource(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => resFileRef.current?.click()}
                  className="rounded-[9px] bg-[var(--color-primary-bg)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-primary)]"
                >
                  + Attach Resource
                </button>
              </>
            )}
          </div>
          {visibleResources.length === 0 ? (
            <p className="text-[12px] text-[var(--color-txt-2)]">
              No resources released for this session yet.
            </p>
          ) : (
            <div className="space-y-2">
              {visibleResources.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[var(--color-surf-2)] px-3 py-2.5"
                >
                  <div>
                    <div className="text-[12.5px] font-bold text-[var(--color-txt)]">
                      {r.title}
                    </div>
                    <div className="text-[11px] uppercase text-[var(--color-txt-2)]">
                      {r.kind} • {r.visibility}
                    </div>
                  </div>
                  {canTeach && (
                    <select
                      value={r.visibility}
                      onChange={(e) => {
                        const vis = e.target
                          .value as ClassroomResourceRecord["visibility"];
                        void updateClassroomResourceVisibility(r.id, vis).then(
                          () =>
                            fetchClassroomResources(activeSession.id).then(
                              setResources,
                            ),
                        );
                      }}
                      className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surf)] px-2 py-1 text-[11px] font-bold text-[var(--color-txt)]"
                    >
                      <option value="teacher_only">Teacher Only</option>
                      <option value="hidden">Hidden (Preload)</option>
                      <option value="released">Released to Class</option>
                      <option value="after_class">After Class</option>
                    </select>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  const liveSessions = sessions.filter((s) => s.status === "live");

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      <ToastBanner toast={toast} onClear={() => setToast(null)} />
      <ParentChildBanner />
      <SchoolRequiredNotice
        effectiveSchoolId={effectiveSchoolId}
        isAuthenticated={isAuthenticated}
      />

      <div className="relative overflow-hidden rounded-[12px] border border-white/10 bg-[var(--color-brand-bar)] p-6 text-white">
        <span
          aria-hidden="true"
          className="absolute top-6 bottom-6 left-0 w-[2px] bg-[var(--color-brand-bar-accent)]"
        />
        <div className="pl-2">
          <span className="inline-flex items-center gap-2 font-mono-num text-[12px] text-white/75">
            <AppIcon name="classroom" size={15} className="text-[var(--color-brand-bar-accent)]" />
            Live classroom · {liveSessions.length} active
          </span>
          <h2 className="mt-2 text-[20px] font-medium text-white">
            Interactive presentations &amp; live slide sync
          </h2>
          <p className="mt-1.5 max-w-[580px] text-[13.5px] leading-relaxed text-white/75">
            Join active lecturer sessions in real time or launch a new
            presentation with slide decks and controlled resource release.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {liveSessions.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveSession(liveSessions[0])}
                className="h-9 rounded-[8px] px-4 text-[13px] font-medium transition-opacity hover:opacity-90"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                Join Live Session ({liveSessions[0].subject})
              </button>
            )}
            {canTeach && (
              <button
                type="button"
                onClick={() =>
                  isAuthenticated ? setCreateOpen(true) : openSignInModal()
                }
                className="h-9 rounded-[8px] border border-white/15 bg-white/6 px-4 text-[13px] font-medium text-white transition-colors hover:bg-white/12"
              >
                New Classroom Session
              </button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Loading classroom sessions…
        </div>
      ) : sessions.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
          <h3 className="text-[14.5px] font-bold text-[var(--color-txt)]">
            No classroom sessions yet
          </h3>
          <p className="mt-1 text-[12px] text-[var(--color-txt-2)]">
            {canTeach
              ? 'Click "New Classroom Session" above to upload slides and go live.'
              : "When your lecturer starts a live classroom session, it will appear here automatically."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex flex-col justify-between rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[var(--color-secondary)]">
                    {s.class_level} • {s.subject}
                  </span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase"
                    style={
                      s.status === "live"
                        ? {
                            backgroundColor: "var(--color-green-bg)",
                            color: "var(--color-green)",
                          }
                        : {
                            backgroundColor: "var(--color-surf-2)",
                            color: "var(--color-txt-2)",
                          }
                    }
                  >
                    {s.status}
                  </span>
                </div>
                <h3 className="mt-1.5 text-[14.5px] font-bold text-[var(--color-txt)]">
                  {s.topic}
                </h3>
                <p className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
                  Lecturer: {s.teacher_name} • {s.slide_urls.length} slide
                  {s.slide_urls.length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border)] pt-3">
                <button
                  type="button"
                  onClick={() => setActiveSession(s)}
                  className="rounded-[9px] bg-[var(--color-btn-primary)] px-3.5 py-1.5 text-[12px] font-bold text-[var(--color-btn-primary-ink)]"
                >
                  {s.status === "live" ? "Join Live" : "Open Session"}
                </button>
                {canTeach && (
                  <button
                    type="button"
                    onClick={() =>
                      void deleteClassroomSession(s.id).then((res) => {
                        if (res.error) {
                          setToast({ tone: "err", text: res.error });
                        } else {
                          setToast({
                            tone: "ok",
                            text: `Deleted classroom session "${s.topic}".`,
                          });
                          void load();
                        }
                      })
                    }
                    className="text-[11.5px] font-bold text-[var(--color-red)]"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={(e) => void handleCreateSession(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
          >
            <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
              Create Live Classroom Session
            </h3>
            <input
              required
              list="cls-classroom-list"
              placeholder="Class Level (e.g. Form 5) *"
              value={clsDraft}
              onChange={(e) => setClsDraft(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <datalist id="cls-classroom-list">
              {classes.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
            <input
              required
              placeholder="Subject *"
              value={subDraft}
              onChange={(e) => setSubDraft(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <input
              required
              placeholder="Lesson Topic *"
              value={topicDraft}
              onChange={(e) => setTopicDraft(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                Upload Slides (PNG / JPG / PDF, multiple allowed)
              </label>
              <input
                type="file"
                multiple
                accept="image/*,.pdf,.pptx"
                onChange={(e) =>
                  setSlideFiles(Array.from(e.target.files ?? []))
                }
                className="w-full text-[12px] text-[var(--color-txt)]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                {creating ? "Creating…" : "Create Session"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. MARKS & GRADES PAGE (Read+Write Grid + Excel Format Export & Upload)
// ═══════════════════════════════════════════════════════════════════════════

const MARKS_HEADERS = [
  "studentName",
  "classLevel",
  "subject",
  "sequence",
  "academicYear",
  "score",
  "maxScore",
];

export function MarksPage() {
  const {
    isAuthenticated,
    loading: authLoading,
    user,
    profile,
    isParent,
    activeChild,
    authorizedClasses,
    can,
    effectiveSchoolId,
    openSignInModal,
  } = useAuth();
  const canRecordMarks = can("record_marks");

  const currentYear = String(new Date().getFullYear());
  const [classes, setClasses] = useState<SchoolClassRecord[]>([]);
  const [students, setStudents] = useState<StudentRosterRecord[]>([]);
  const [marks, setMarks] = useState<SchoolMarkRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("Mathematics");
  const [selectedSeq, setSelectedSeq] = useState("t1s1");
  const [academicYear, setAcademicYear] = useState(currentYear);
  const [maxScore, setMaxScore] = useState("20");

  // Staff inline grid scores: studentId -> string score
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [savingGrid, setSavingGrid] = useState(false);
  const [editingMark, setEditingMark] = useState<SchoolMarkRecord | null>(null);
  const [editMarkScore, setEditMarkScore] = useState("");
  const [editMarkMax, setEditMarkMax] = useState("20");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async () => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    if (isParent && !activeChild) {
      setMarks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const [clsListRaw, stuRes] = await Promise.all([
      fetchSchoolClasses(effectiveSchoolId),
      canRecordMarks
        ? fetchSchoolStudents(effectiveSchoolId)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const allowedSet =
      authorizedClasses !== null
        ? new Set(authorizedClasses.map((c) => c.toLowerCase()))
        : null;
    const clsList = allowedSet
      ? clsListRaw.filter((c) => allowedSet.has(c.name.toLowerCase()))
      : clsListRaw;
    const stuList = allowedSet
      ? stuRes.data.filter((s) => allowedSet.has(s.class_level.toLowerCase()))
      : stuRes.data;
    setClasses(clsList);
    setStudents(stuList);
    if (stuRes.error) setToast({ tone: "err", text: stuRes.error });

    const effClass =
      selectedClass ||
      clsList[0]?.name ||
      stuList[0]?.class_level ||
      (isParent ? activeChild?.class_level : profile?.class_level) ||
      "";
    if (!selectedClass && effClass) setSelectedClass(effClass);

    const targetStudentId = canRecordMarks
      ? undefined
      : isParent
        ? activeChild?.student_id
        : user?.id;

    const marksRes = await fetchSchoolMarks({
      schoolId: effectiveSchoolId,
      studentId: targetStudentId,
      classLevel: canRecordMarks && effClass ? effClass : undefined,
      sequence: selectedSeq,
      academicYear,
    });
    if (marksRes.error) setToast({ tone: "err", text: marksRes.error });
    setMarks(marksRes.data);
    setLoading(false);
  }, [
    authLoading,
    isAuthenticated,
    effectiveSchoolId,
    canRecordMarks,
    isParent,
    activeChild,
    authorizedClasses,
    selectedClass,
    selectedSeq,
    academicYear,
    user?.id,
    profile?.class_level,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Populate inline score grid whenever selected class/subject/marks change
  const classStudents = useMemo(
    () =>
      selectedClass
        ? students.filter(
            (s) => s.class_level.toLowerCase() === selectedClass.toLowerCase(),
          )
        : students,
    [students, selectedClass],
  );

  useEffect(() => {
    if (!canRecordMarks) return;
    const next: Record<string, string> = {};
    for (const m of marks) {
      if (m.subject.toLowerCase() === selectedSubject.trim().toLowerCase()) {
        next[m.student_id] = String(m.score);
      }
    }
    setScoreDrafts(next);
  }, [marks, selectedSubject, canRecordMarks]);

  const handleSaveGrid = async () => {
    if (!user || !profile) return;
    const maxVal = Number(maxScore) || 20;
    const sub = selectedSubject.trim();
    if (!selectedClass.trim() || !sub) {
      setToast({
        tone: "err",
        text: "Enter both a Class and Subject before saving.",
      });
      return;
    }
    if (!canRecordMarksForClassAndSubject(profile, selectedClass, sub)) {
      setToast({
        tone: "err",
        text: `You are not assigned to record marks for ${sub} in ${selectedClass}.`,
      });
      return;
    }
    const rows = classStudents
      .map((stu) => {
        const raw = (scoreDrafts[stu.id] ?? "").trim().replace(",", ".");
        if (!raw) return null;
        const val = Number(raw);
        if (!Number.isFinite(val) || val < 0 || val > maxVal) return null;
        return {
          school_id: effectiveSchoolId,
          student_id: stu.id,
          class_level: selectedClass,
          subject: sub,
          teacher_name: profile.name,
          sequence: selectedSeq,
          academic_year: academicYear,
          score: val,
          max_score: maxVal,
          graded_by: user.id,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (rows.length === 0) {
      setToast({
        tone: "err",
        text: "Enter at least one valid score to save.",
      });
      return;
    }
    setSavingGrid(true);
    const res = await upsertSchoolMarksBatch(rows);
    setSavingGrid(false);
    if (res.error) {
      setToast({ tone: "err", text: res.error });
      return;
    }
    setToast({
      tone: "ok",
      text: `Saved ${res.count} mark${res.count === 1 ? "" : "s"} for ${selectedClass} — ${sub}.`,
    });
    await loadData();
  };

  const handleDownloadTemplate = () => {
    const cls = selectedClass || classes[0]?.name || "Form 5";
    const sub = selectedSubject.trim() || "Mathematics";
    const rows =
      classStudents.length > 0
        ? classStudents.map((s) => [
            s.student_name,
            cls,
            sub,
            selectedSeq,
            academicYear,
            scoreDrafts[s.id] ?? "",
            maxScore || "20",
          ])
        : [
            ["Brice Ngono", cls, sub, selectedSeq, academicYear, "15.5", "20"],
            ["Marie Claire", cls, sub, selectedSeq, academicYear, "18", "20"],
          ];
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Marks_Format_${cls.replace(/\s+/g, "_")}_${sub.replace(/\s+/g, "_")}.xlsx`,
      "Marks",
      MARKS_HEADERS,
      rows,
    );
    setToast({
      tone: "ok",
      text: `Downloaded Excel format (${rows.length} rows). Fill scores and click Upload Excel / CSV.`,
    });
  };

  const handleExportMarks = () => {
    const nameById = new Map(students.map((s) => [s.id, s.student_name]));
    const rows = marks.map((m) => [
      nameById.get(m.student_id) || m.student_id,
      m.class_level,
      m.subject,
      m.sequence,
      m.academic_year,
      m.score,
      m.max_score,
    ]);
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Marks_Export_${selectedSeq}_${academicYear}.xlsx`,
      "Marks",
      MARKS_HEADERS,
      rows,
    );
    setToast({
      tone: "ok",
      text: `Exported ${rows.length} marks to Excel (.xlsx).`,
    });
  };

  const handleUploadExcel = async (file: File | undefined) => {
    if (!file || !user || !profile) return;
    try {
      const table = await parseSpreadsheetFile(file);
      if (table.length < 2) {
        setToast({ tone: "err", text: "Uploaded spreadsheet is empty." });
        return;
      }
      const header = table[0].map(normalizeHeaderKey);
      const col = (aliases: string[]) =>
        header.findIndex((h) => aliases.includes(h));
      const stuIdx = col(["studentname", "student", "name", "fullname"]);
      const clsIdx = col(["classlevel", "class", "form"]);
      const subIdx = col(["subject", "course"]);
      const seqIdx = col(["sequence", "seq", "term"]);
      const yrIdx = col(["academicyear", "year"]);
      const scIdx = col(["score", "mark", "grade"]);
      const mxIdx = col(["maxscore", "max", "outof"]);

      if (stuIdx < 0 || clsIdx < 0 || subIdx < 0 || scIdx < 0) {
        setToast({
          tone: "err",
          text: "Missing required columns (studentName, classLevel, subject, score). Use Download Excel Format first.",
        });
        return;
      }

      const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
      const toUpsert: Parameters<typeof upsertSchoolMarksBatch>[0] = [];
      const errors: string[] = [];

      for (let i = 1; i < table.length; i++) {
        const r = table[i];
        const sName = (r[stuIdx] ?? "").trim();
        const cLvl = (r[clsIdx] ?? "").trim() || selectedClass;
        const subj = (r[subIdx] ?? "").trim() || selectedSubject;
        const seq =
          (seqIdx >= 0 ? (r[seqIdx] ?? "").trim() : "") || selectedSeq;
        const yr = (yrIdx >= 0 ? (r[yrIdx] ?? "").trim() : "") || academicYear;
        const rawScore = (r[scIdx] ?? "").trim().replace(",", ".");
        const rawMax =
          (mxIdx >= 0 ? (r[mxIdx] ?? "").trim().replace(",", ".") : "") || "20";

        if (!sName || !rawScore) continue;
        const sc = Number(rawScore);
        const mx = Number(rawMax) || 20;
        if (!Number.isFinite(sc) || sc < 0 || sc > mx) {
          errors.push(
            `Row ${i + 1} (${sName}): invalid score "${rawScore}" (0..${mx})`,
          );
          continue;
        }
        const match = students.find(
          (st) =>
            norm(st.student_name) === norm(sName) &&
            norm(st.class_level) === norm(cLvl),
        );
        if (!match) {
          errors.push(
            `Row ${i + 1}: "${sName}" not found in ${cLvl} roster (add students in School Connect → Manage Classes & Roster first).`,
          );
          continue;
        }
        if (!canRecordMarksForClassAndSubject(profile, cLvl, subj)) {
          errors.push(
            `Row ${i + 1}: Not authorized to record marks for ${subj} in ${cLvl}.`,
          );
          continue;
        }
        toUpsert.push({
          school_id: effectiveSchoolId,
          student_id: match.id,
          class_level: cLvl,
          subject: subj,
          teacher_name: profile.name,
          sequence: normalizeSequenceKey(seq) ?? seq,
          academic_year: yr,
          score: sc,
          max_score: mx,
          graded_by: user.id,
        });
      }

      if (toUpsert.length === 0) {
        setToast({
          tone: "err",
          text: errors[0] || "No valid rows found in spreadsheet.",
        });
        return;
      }
      const res = await upsertSchoolMarksBatch(toUpsert);
      if (res.error) {
        setToast({ tone: "err", text: res.error });
        return;
      }
      setToast({
        tone: "ok",
        text: `Uploaded ${res.count} mark${res.count === 1 ? "" : "s"} from Excel.${
          errors.length > 0
            ? ` (${errors.length} row(s) skipped: ${errors[0]})`
            : ""
        }`,
      });
      await loadData();
    } catch (err) {
      setToast({
        tone: "err",
        text:
          err instanceof Error ? err.message : "Failed to parse Excel file.",
      });
    }
  };

  const nameById = useMemo(
    () => new Map(students.map((s) => [s.id, s.student_name])),
    [students],
  );

  const avgOutOf20 = useMemo(() => {
    if (marks.length === 0) return null;
    const sum = marks.reduce(
      (acc, m) => acc + (m.max_score > 0 ? (m.score / m.max_score) * 20 : 0),
      0,
    );
    return (sum / marks.length).toFixed(2);
  }, [marks]);

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      <ToastBanner toast={toast} onClear={() => setToast(null)} />
      <ParentChildBanner />
      <SchoolRequiredNotice
        effectiveSchoolId={effectiveSchoolId}
        isAuthenticated={isAuthenticated}
      />

      {/* Filters & Excel Toolbar */}
      <div className="space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
              Class
            </label>
            <input
              list="marks-class-list"
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              placeholder="e.g. Form 5"
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] font-semibold text-[var(--color-txt)] outline-none"
            />
            <datalist id="marks-class-list">
              {classes.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
              Subject (for Entry / Template)
            </label>
            <input
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              placeholder="e.g. Mathematics"
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] font-semibold text-[var(--color-txt)] outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
              Sequence
            </label>
            <select
              value={selectedSeq}
              onChange={(e) => setSelectedSeq(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] font-semibold text-[var(--color-txt)] outline-none"
            >
              {SEQUENCES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
              Academic Year
            </label>
            <input
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] font-semibold text-[var(--color-txt)] outline-none"
            />
          </div>
        </div>

        {canRecordMarks && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] pt-3">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
            >
              Download Excel Format (.xlsx)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv"
              className="hidden"
              onChange={(e) => {
                void handleUploadExcel(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-[9px] px-3.5 py-1.5 text-[12px] font-bold text-white"
              style={{ backgroundColor: "var(--color-btn-primary)", color: "var(--color-btn-primary-ink)" }}
            >
              Upload Excel / CSV
            </button>
            <button
              type="button"
              onClick={handleExportMarks}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
            >
              Export Marks (.xlsx)
            </button>
            <div className="ml-auto flex items-center gap-1.5 text-[11.5px]">
              <span className="font-bold text-[var(--color-txt-2)]">Max:</span>
              <input
                type="number"
                min={1}
                max={100}
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
                className="w-16 rounded-lg border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-center font-bold text-[var(--color-txt)]"
              />
            </div>
          </div>
        )}
      </div>

      {!isAuthenticated ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center">
          <h2 className="text-[15px] font-bold text-[var(--color-txt)]">
            Sign in to access Marks &amp; Grades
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
          Loading marks…
        </div>
      ) : (
        <>
          {/* Staff Direct Marks Entry Grid */}
          {canRecordMarks && (
            <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--color-txt)]">
                    Enter Marks — {selectedClass || "Select Class"} •{" "}
                    {selectedSubject}
                  </h3>
                  <p className="text-[11px] text-[var(--color-txt-2)]">
                    Type scores directly below or upload an Excel file using the
                    format button above.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingGrid || classStudents.length === 0}
                  onClick={() => void handleSaveGrid()}
                  className="rounded-[10px] px-4 py-2 text-[12px] font-bold disabled:opacity-45"
                  style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
                >
                  {savingGrid ? "Saving…" : "Save All Marks"}
                </button>
              </div>

              {classStudents.length === 0 ? (
                <p className="rounded-xl bg-[var(--color-surf-2)] p-4 text-[12px] text-[var(--color-txt-2)]">
                  No students in {selectedClass || "this class"} yet. Add or
                  upload your student roster under{" "}
                  <strong>School Connect → Manage Classes &amp; Roster</strong>.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-[10px] border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-left text-[12.5px]">
                    <thead className="bg-[var(--color-surf-2)] text-[11px] font-bold text-[var(--color-txt-2)]">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Student</th>
                        <th className="px-3 py-2">Matricule</th>
                        <th className="px-3 py-2 text-right">
                          Score (/ {maxScore})
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {classStudents.map((stu, idx) => (
                        <tr key={stu.id}>
                          <td className="px-3 py-2 text-[var(--color-muted)]">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2 font-semibold text-[var(--color-txt)]">
                            {stu.student_name}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-[var(--color-txt-2)]">
                            {stu.matricule || "—"}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="—"
                              value={scoreDrafts[stu.id] ?? ""}
                              onChange={(e) =>
                                setScoreDrafts((prev) => ({
                                  ...prev,
                                  [stu.id]: e.target.value,
                                }))
                              }
                              className="w-24 rounded-lg border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1 text-right font-bold text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Recorded Marks / Report Card Table */}
          <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-semibold text-[var(--color-txt)]">
                {canRecordMarks
                  ? `Recorded Marks (${marks.length})`
                  : `Report Card & Marks (${marks.length})`}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {avgOutOf20 && (
                  <span className="rounded-full bg-[var(--color-primary-bg)] px-3 py-1 text-[11.5px] font-semibold text-[var(--color-primary)]">
                    Average: {avgOutOf20} / 20
                  </span>
                )}
                {!canRecordMarks && marks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1 text-[11.5px] font-semibold text-[var(--color-txt)]"
                  >
                    Print Report Card
                  </button>
                )}
              </div>
            </div>

            {marks.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-[var(--color-txt-2)]">
                No marks recorded for this sequence yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-[10px] border border-[var(--color-border)]">
                <table className="w-full border-collapse text-left text-[12.5px]">
                  <thead className="bg-[var(--color-surf-2)] text-[11px] font-bold text-[var(--color-txt-2)]">
                    <tr>
                      {canRecordMarks && <th className="px-3 py-2">Student</th>}
                      <th className="px-3 py-2">Subject</th>
                      <th className="px-3 py-2">Class</th>
                      <th className="px-3 py-2">Score</th>
                      <th className="px-3 py-2">Teacher</th>
                      {canRecordMarks && (
                        <th className="px-3 py-2 text-right">Action</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {marks.map((m) => (
                      <tr key={m.id}>
                        {canRecordMarks && (
                          <td className="px-3 py-2 font-semibold text-[var(--color-txt)]">
                            {nameById.get(m.student_id) || m.student_id}
                          </td>
                        )}
                        <td className="px-3 py-2 font-bold text-[var(--color-txt)]">
                          {m.subject}
                        </td>
                        <td className="px-3 py-2 text-[var(--color-txt-2)]">
                          {m.class_level}
                        </td>
                        <td className="px-3 py-2 font-semibold text-[var(--color-primary)]">
                          {m.score} / {m.max_score}
                        </td>
                        <td className="px-3 py-2 text-[var(--color-txt-2)]">
                          {m.teacher_name || "—"}
                        </td>
                        {canRecordMarks && (
                          <td className="px-3 py-2 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMark(m);
                                  setEditMarkScore(String(m.score));
                                  setEditMarkMax(String(m.max_score));
                                }}
                                className="text-[11px] font-bold text-[var(--color-primary)] hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void deleteSchoolMark(m.id).then((r) => {
                                    if (r.error)
                                      setToast({ tone: "err", text: r.error });
                                    else void loadData();
                                  })
                                }
                                className="text-[11px] font-bold text-[var(--color-red)] hover:underline"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {editingMark && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
              onClick={() => setEditingMark(null)}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const sc = Number(editMarkScore.replace(",", "."));
                  const mx = Number(editMarkMax.replace(",", ".")) || 20;
                  if (!Number.isFinite(sc) || sc < 0 || sc > mx) {
                    setToast({
                      tone: "err",
                      text: `Score must be between 0 and ${mx}.`,
                    });
                    return;
                  }
                  void updateSchoolMark(editingMark.id, {
                    score: sc,
                    max_score: mx,
                  }).then((res) => {
                    if (res.error) setToast({ tone: "err", text: res.error });
                    else {
                      setEditingMark(null);
                      setToast({
                        tone: "ok",
                        text: "Updated mark permanently in database.",
                      });
                      void loadData();
                    }
                  });
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[400px] space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
              >
                <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
                  Edit Mark —{" "}
                  {nameById.get(editingMark.student_id) ||
                    editingMark.student_id}
                </h3>
                <p className="text-[12px] text-[var(--color-txt-2)]">
                  {editingMark.subject} • {editingMark.class_level} •{" "}
                  {editingMark.sequence}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                      Score
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={editMarkScore}
                      onChange={(e) => setEditMarkScore(e.target.value)}
                      className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] font-bold text-[var(--color-txt)] outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                      Max Score
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={editMarkMax}
                      onChange={(e) => setEditMarkMax(e.target.value)}
                      className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] font-bold text-[var(--color-txt)] outline-none"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingMark(null)}
                    className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                    style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
                  >
                    Save Mark
                  </button>
                </div>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 3. HOMEWORK PAGE (Read+Write + Excel Format Export & Upload)
// ═══════════════════════════════════════════════════════════════════════════

const HOMEWORK_HEADERS = [
  "classLevel",
  "subject",
  "title",
  "description",
  "homeworkType",
  "dueDate",
];

export function HomeworkPage() {
  const {
    isAuthenticated,
    user,
    profile,
    isParent,
    isStudent,
    activeChild,
    can,
    effectiveSchoolId,
    openSignInModal,
  } = useAuth();
  const canTeach = can("manage_homework");
  const [items, setItems] = useState<HomeworkRecord[]>([]);
  const [classes, setClasses] = useState<SchoolClassRecord[]>([]);
  const [tab, setTab] = useState<"active" | "past">("active");
  const [classFilter, setClassFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingHwId, setEditingHwId] = useState<string | null>(null);
  const [cls, setCls] = useState("");
  const [subj, setSubj] = useState("");
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [hwType, setHwType] = useState("assignment");
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const excelRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (isParent && !activeChild) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const scopedClass = isParent
      ? activeChild?.class_level || undefined
      : isStudent
        ? profile?.class_level || undefined
        : classFilter === "All"
          ? undefined
          : classFilter;
    const [hRes, cList] = await Promise.all([
      fetchHomeworkList(effectiveSchoolId, scopedClass),
      fetchSchoolClasses(effectiveSchoolId),
    ]);
    if (hRes.error) setToast({ tone: "err", text: hRes.error });
    setItems(hRes.data);
    setClasses(cList);
    setLoading(false);
  }, [effectiveSchoolId, classFilter, isParent, isStudent, activeChild, profile?.class_level]);

  useEffect(() => {
    void load();
  }, [load, isAuthenticated]);

  const nowMs = Date.now();
  const visible = useMemo(
    () =>
      items.filter((h) => {
        const dueMs = new Date(h.due_at).getTime();
        return tab === "active"
          ? dueMs >= nowMs - 86400000
          : dueMs < nowMs - 86400000;
      }),
    [items, tab, nowMs],
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openSignInModal();
      return;
    }
    setSaving(true);
    let attachmentUrl: string | null = null;
    let attachmentName: string | null = null;
    if (attachFile) {
      const up = await uploadStorageFile(
        attachFile,
        `homework/${effectiveSchoolId}`,
      );
      if (up.error) {
        setSaving(false);
        setToast({ tone: "err", text: up.error });
        return;
      }
      attachmentUrl = up.url;
      attachmentName = attachFile.name;
    }

    if (editingHwId) {
      const res = await updateHomeworkRecord(editingHwId, {
        class_level: cls.trim() || classes[0]?.name || "Form 5",
        subject: subj.trim(),
        title: title.trim(),
        description: desc.trim(),
        homework_type: hwType,
        due_at: new Date(`${dueDate}T23:59:00`).toISOString(),
      });
      setSaving(false);
      if (res.error) {
        setToast({ tone: "err", text: res.error });
        return;
      }
      setCreateOpen(false);
      setEditingHwId(null);
      setTitle("");
      setDesc("");
      setToast({
        tone: "ok",
        text: "Homework updated permanently in database.",
      });
      await load();
      return;
    }

    const res = await createHomeworkBatch([
      {
        school_id: effectiveSchoolId,
        class_level: cls.trim() || classes[0]?.name || "Form 5",
        subject: subj.trim(),
        teacher_id: user.id,
        title: title.trim(),
        description: desc.trim(),
        homework_type: hwType,
        due_at: new Date(`${dueDate}T23:59:00`).toISOString(),
        attachment_url: attachmentUrl,
        attachment_name: attachmentName,
      },
    ]);
    setSaving(false);
    if (res.error) {
      setToast({ tone: "err", text: res.error });
      return;
    }
    setCreateOpen(false);
    setTitle("");
    setDesc("");
    setAttachFile(null);
    setToast({ tone: "ok", text: "Homework published to Supabase." });
    await load();
  };

  const handleDownloadFormat = () => {
    const sampleDue = new Date(Date.now() + 5 * 86400000)
      .toISOString()
      .slice(0, 10);
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Homework_Format.xlsx`,
      "Homework",
      HOMEWORK_HEADERS,
      [
        [
          classes[0]?.name || "Form 5",
          "Mathematics",
          "Quadratic Equations Exercise Set 3",
          "Complete questions 1 to 10 in your exercise book.",
          "assignment",
          sampleDue,
        ],
      ],
    );
    setToast({ tone: "ok", text: "Downloaded Homework Excel format (.xlsx)." });
  };

  const handleExport = () => {
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Homework_Export.xlsx`,
      "Homework",
      HOMEWORK_HEADERS,
      items.map((h) => [
        h.class_level,
        h.subject,
        h.title,
        h.description,
        h.homework_type,
        h.due_at.slice(0, 10),
      ]),
    );
  };

  const handleUploadExcel = async (file: File | undefined) => {
    if (!file || !user) return;
    try {
      const table = await parseSpreadsheetFile(file);
      if (table.length < 2) {
        setToast({ tone: "err", text: "Spreadsheet has no rows." });
        return;
      }
      const header = table[0].map(normalizeHeaderKey);
      const col = (aliases: string[]) =>
        header.findIndex((h) => aliases.includes(h));
      const cIdx = col(["classlevel", "class", "form"]);
      const sIdx = col(["subject", "course"]);
      const tIdx = col(["title", "homework", "assignment"]);
      const dIdx = col(["description", "details", "instructions"]);
      const typeIdx = col(["homeworktype", "type"]);
      const dueIdx = col(["duedate", "due", "deadline"]);
      if (cIdx < 0 || sIdx < 0 || tIdx < 0) {
        setToast({
          tone: "err",
          text: "Missing required columns: classLevel, subject, title.",
        });
        return;
      }
      const rows = table
        .slice(1)
        .map((r) => {
          const dueRaw = dueIdx >= 0 ? (r[dueIdx] ?? "").trim() : "";
          const parsedDue = dueRaw
            ? new Date(`${dueRaw}T23:59:00`)
            : new Date(Date.now() + 7 * 86400000);
          return {
            school_id: effectiveSchoolId,
            class_level: (r[cIdx] ?? "").trim(),
            subject: (r[sIdx] ?? "").trim(),
            teacher_id: user.id,
            title: (r[tIdx] ?? "").trim(),
            description: dIdx >= 0 ? (r[dIdx] ?? "").trim() : "",
            homework_type:
              (typeIdx >= 0 ? (r[typeIdx] ?? "").trim() : "") || "assignment",
            due_at: Number.isNaN(parsedDue.getTime())
              ? new Date(Date.now() + 7 * 86400000).toISOString()
              : parsedDue.toISOString(),
          };
        })
        .filter((r) => r.class_level && r.subject && r.title);

      const res = await createHomeworkBatch(rows);
      if (res.error) {
        setToast({ tone: "err", text: res.error });
        return;
      }
      setToast({
        tone: "ok",
        text: `Uploaded ${res.count} homework item(s) from Excel.`,
      });
      await load();
    } catch (err) {
      setToast({
        tone: "err",
        text:
          err instanceof Error ? err.message : "Failed to parse spreadsheet.",
      });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      <ToastBanner toast={toast} onClear={() => setToast(null)} />
      <ParentChildBanner />
      <SchoolRequiredNotice
        effectiveSchoolId={effectiveSchoolId}
        isAuthenticated={isAuthenticated}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-1">
            {[
              { key: "active" as const, label: "Assigned" },
              { key: "past" as const, label: "Past Due" },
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

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[12px] font-bold text-[var(--color-txt)]"
          >
            <option value="All">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {canTeach && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadFormat}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)]"
            >
              Excel Format
            </button>
            <input
              ref={excelRef}
              type="file"
              accept=".xlsx,.csv"
              className="hidden"
              onChange={(e) => {
                void handleUploadExcel(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => excelRef.current?.click()}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)]"
            >
              Upload Excel
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)]"
            >
              Export
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingHwId(null);
                setTitle("");
                setDesc("");
                setCreateOpen(true);
              }}
              className="rounded-[9px] px-3.5 py-1.5 text-[12px] font-bold"
              style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
            >
              + Assign Homework
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Loading homework…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
          No homework items in this tab yet.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((hw) => (
            <div
              key={hw.id}
              className="flex flex-wrap items-start justify-between gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]"
            >
              <div className="flex items-start gap-3">
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--color-orange)]" />
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-[var(--color-primary-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
                      {hw.class_level}
                    </span>
                    <span className="rounded bg-[var(--color-surf-2)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-txt-2)]">
                      {hw.subject}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-[14px] font-bold text-[var(--color-txt)]">
                    {hw.title}
                  </h3>
                  {hw.description && (
                    <p className="mt-1 text-[12px] text-[var(--color-txt-2)]">
                      {hw.description}
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] font-semibold text-[var(--color-muted)]">
                    Due {new Date(hw.due_at).toLocaleDateString()} •{" "}
                    {hw.homework_type}
                  </p>
                </div>
              </div>
              {canTeach && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingHwId(hw.id);
                      setCls(hw.class_level);
                      setSubj(hw.subject);
                      setTitle(hw.title);
                      setDesc(hw.description);
                      setHwType(hw.homework_type);
                      setDueDate(hw.due_at.slice(0, 10));
                      setCreateOpen(true);
                    }}
                    className="rounded-lg border border-[var(--color-border)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-txt)]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void deleteHomeworkRecord(hw.id).then((r) => {
                        if (r.error) setToast({ tone: "err", text: r.error });
                        else void load();
                      })
                    }
                    className="rounded-lg bg-[var(--color-red-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-red)]"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={(e) => void handleCreate(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[500px] space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
          >
            <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
              {editingHwId ? "Edit Homework" : "Assign Homework"}
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                required
                list="hw-cls-list"
                placeholder="Class Level *"
                value={cls}
                onChange={(e) => setCls(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <datalist id="hw-cls-list">
                {classes.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
              <input
                required
                placeholder="Subject *"
                value={subj}
                onChange={(e) => setSubj(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <input
              required
              placeholder="Homework Title *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={hwType}
                onChange={(e) => setHwType(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              >
                <option value="assignment">Assignment</option>
                <option value="lab">Lab / Workshop</option>
                <option value="project">Project</option>
                <option value="reading">Reading</option>
              </select>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <textarea
              rows={3}
              placeholder="Instructions / questions…"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <input
              type="file"
              onChange={(e) => setAttachFile(e.target.files?.[0] ?? null)}
              className="w-full text-[12px] text-[var(--color-txt)]"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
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
                {saving ? "Saving…" : "Publish Homework"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 4. SCHOOL TIMETABLE PAGE (Read+Write + Excel Format Export & Upload)
// ═══════════════════════════════════════════════════════════════════════════

const TIMETABLE_HEADERS = [
  "classLevel",
  "dayOfWeek",
  "startTime",
  "endTime",
  "subject",
  "teacherName",
  "room",
];

export function TimetablePage() {
  const {
    isAuthenticated,
    profile,
    isParent,
    isStudent,
    activeChild,
    can,
    effectiveSchoolId,
  } = useAuth();
  const canTeach = can("manage_timetable");
  const [slots, setSlots] = useState<SchoolTimetableSlot[]>([]);
  const [classes, setClasses] = useState<SchoolClassRecord[]>([]);
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [classFilter, setClassFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [cls, setCls] = useState("");
  const [day, setDay] = useState(1);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("09:30");
  const [subject, setSubject] = useState("");
  const [teacher, setTeacher] = useState("");
  const [room, setRoom] = useState("");
  const excelRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (isParent && !activeChild) {
      setSlots([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const scopedClass = isParent
      ? activeChild?.class_level || undefined
      : isStudent
        ? profile?.class_level || undefined
        : classFilter === "All"
          ? undefined
          : classFilter;
    const [tRes, cList] = await Promise.all([
      fetchSchoolTimetable(effectiveSchoolId, scopedClass),
      fetchSchoolClasses(effectiveSchoolId),
    ]);
    if (tRes.error) setToast({ tone: "err", text: tRes.error });
    setSlots(tRes.data);
    setClasses(cList);
    setLoading(false);
  }, [effectiveSchoolId, classFilter, isParent, isStudent, activeChild, profile?.class_level]);

  useEffect(() => {
    void load();
  }, [load, isAuthenticated]);

  const daySlots = useMemo(
    () => slots.filter((s) => s.day_of_week === selectedDay),
    [slots, selectedDay],
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (start >= end) {
      setToast({
        tone: "err",
        text: "End time must be later than start time.",
      });
      return;
    }
    if (editingSlotId) {
      const res = await updateTimetableSlot(editingSlotId, {
        class_level: cls.trim() || classes[0]?.name || "Form 5",
        day_of_week: day,
        start_time: start,
        end_time: end,
        subject: subject.trim(),
        teacher_name: teacher.trim(),
        room: room.trim() || null,
      });
      if (res.error) {
        setToast({ tone: "err", text: res.error });
        return;
      }
      setAddOpen(false);
      setEditingSlotId(null);
      setSelectedDay(day);
      setToast({ tone: "ok", text: "Timetable period updated in database." });
      await load();
      return;
    }

    const res = await createTimetableSlotsBatch([
      {
        school_id: effectiveSchoolId,
        class_level: cls.trim() || classes[0]?.name || "Form 5",
        day_of_week: day,
        start_time: start,
        end_time: end,
        subject: subject.trim(),
        teacher_name: teacher.trim(),
        room: room.trim() || null,
      },
    ]);
    if (res.error) {
      setToast({ tone: "err", text: res.error });
      return;
    }
    setAddOpen(false);
    setSubject("");
    setRoom("");
    setSelectedDay(day);
    setToast({ tone: "ok", text: "Timetable slot saved." });
    await load();
  };

  const handleDownloadFormat = () => {
    const sampleClass = classes[0]?.name || "Form 5";
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Timetable_Format.xlsx`,
      "Timetable",
      TIMETABLE_HEADERS,
      [
        [
          sampleClass,
          "Monday",
          "08:00",
          "09:00",
          "Mathematics",
          "Mr. Nkwenti",
          "Room 12",
        ],
        [
          sampleClass,
          "Monday",
          "09:00",
          "10:00",
          "Physics",
          "Dr. Taku",
          "Lab 1",
        ],
        [
          sampleClass,
          "Tuesday",
          "08:00",
          "09:30",
          "Electrotechnics",
          "Eng. Fotso",
          "Workshop A",
        ],
      ],
    );
    setToast({
      tone: "ok",
      text: "Downloaded Timetable Excel format (.xlsx).",
    });
  };

  const handleExport = () => {
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Timetable_Export.xlsx`,
      "Timetable",
      TIMETABLE_HEADERS,
      slots.map((s) => [
        s.class_level,
        SCHOOL_DAYS.find((d) => d.num === s.day_of_week)?.name ??
          String(s.day_of_week),
        s.start_time,
        s.end_time,
        s.subject,
        s.teacher_name,
        s.room ?? "",
      ]),
    );
  };

  const handleUploadExcel = async (file: File | undefined) => {
    if (!file) return;
    try {
      const table = await parseSpreadsheetFile(file);
      if (table.length < 2) {
        setToast({ tone: "err", text: "Spreadsheet is empty." });
        return;
      }
      const header = table[0].map(normalizeHeaderKey);
      const col = (aliases: string[]) =>
        header.findIndex((h) => aliases.includes(h));
      const cIdx = col(["classlevel", "class", "form"]);
      const dIdx = col(["dayofweek", "day"]);
      const stIdx = col(["starttime", "start", "from"]);
      const enIdx = col(["endtime", "end", "to"]);
      const subIdx = col(["subject", "course"]);
      const tIdx = col(["teachername", "teacher", "lecturer"]);
      const rIdx = col(["room", "classroom", "hall"]);

      if (cIdx < 0 || dIdx < 0 || stIdx < 0 || enIdx < 0 || subIdx < 0) {
        setToast({
          tone: "err",
          text: "Missing required columns (classLevel, dayOfWeek, startTime, endTime, subject).",
        });
        return;
      }

      const toInsert: Parameters<typeof createTimetableSlotsBatch>[0] = [];
      for (let i = 1; i < table.length; i++) {
        const r = table[i];
        const cLvl = (r[cIdx] ?? "").trim();
        const dayNum = parseDayNumber(r[dIdx] ?? "");
        const sTime = normalizeTimeStr(r[stIdx] ?? "");
        const eTime = normalizeTimeStr(r[enIdx] ?? "");
        const sub = (r[subIdx] ?? "").trim();
        if (!cLvl || !dayNum || !sTime || !eTime || !sub || sTime >= eTime)
          continue;
        toInsert.push({
          school_id: effectiveSchoolId,
          class_level: cLvl,
          day_of_week: dayNum,
          start_time: sTime,
          end_time: eTime,
          subject: sub,
          teacher_name: tIdx >= 0 ? (r[tIdx] ?? "").trim() : "",
          room: rIdx >= 0 ? (r[rIdx] ?? "").trim() || null : null,
        });
      }

      if (toInsert.length === 0) {
        setToast({ tone: "err", text: "No valid timetable rows parsed." });
        return;
      }
      const res = await createTimetableSlotsBatch(toInsert);
      if (res.error) {
        setToast({ tone: "err", text: res.error });
        return;
      }
      setToast({
        tone: "ok",
        text: `Imported ${res.count} timetable slot(s) from Excel.`,
      });
      await load();
    } catch (err) {
      setToast({
        tone: "err",
        text:
          err instanceof Error ? err.message : "Failed to parse spreadsheet.",
      });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      <ToastBanner toast={toast} onClear={() => setToast(null)} />
      <ParentChildBanner />
      <SchoolRequiredNotice
        effectiveSchoolId={effectiveSchoolId}
        isAuthenticated={isAuthenticated}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {SCHOOL_DAYS.map((d) => (
            <button
              key={d.num}
              type="button"
              onClick={() => setSelectedDay(d.num)}
              className="rounded-[10px] border px-3 py-1.5 text-[12px] font-bold"
              style={
                selectedDay === d.num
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
              {d.name}
            </button>
          ))}
        </div>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
        >
          <option value="All">All Classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {canTeach && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadFormat}
            className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)]"
          >
            Download Excel Format (.xlsx)
          </button>
          <input
            ref={excelRef}
            type="file"
            accept=".xlsx,.csv"
            className="hidden"
            onChange={(e) => {
              void handleUploadExcel(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => excelRef.current?.click()}
            className="rounded-[9px] px-3 py-1.5 text-[11.5px] font-bold text-white"
            style={{ backgroundColor: "var(--color-btn-primary)", color: "var(--color-btn-primary-ink)" }}
          >
            Upload Excel / CSV
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)]"
          >
            Export Timetable (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingSlotId(null);
              setDay(selectedDay);
              setSubject("");
              setRoom("");
              setAddOpen(true);
            }}
            className="ml-auto rounded-[9px] px-3.5 py-1.5 text-[12px] font-bold"
            style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
          >
            + Add Period
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Loading timetable…
        </div>
      ) : daySlots.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
          No periods scheduled for{" "}
          {SCHOOL_DAYS.find((d) => d.num === selectedDay)?.name}.
        </div>
      ) : (
        <div className="space-y-3">
          {daySlots.map((slot) => (
            <div
              key={slot.id}
              className="flex items-center justify-between gap-3.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]"
            >
              <div className="flex items-center gap-3.5">
                <span
                  className="h-11 w-1 rounded-full"
                  style={{ backgroundColor: "var(--color-shell-accent)" }}
                />
                <div>
                  <div className="text-[11px] font-bold text-[var(--color-primary)]">
                    {slot.start_time} – {slot.end_time} • {slot.class_level}
                  </div>
                  <div className="text-[14px] font-bold text-[var(--color-txt)]">
                    {slot.subject}
                  </div>
                  <div className="text-[11.5px] text-[var(--color-txt-2)]">
                    {[slot.teacher_name, slot.room]
                      .filter(Boolean)
                      .join(" • ") || BRAND.appName}
                  </div>
                </div>
              </div>
              {canTeach && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSlotId(slot.id);
                      setCls(slot.class_level);
                      setDay(slot.day_of_week);
                      setStart(slot.start_time);
                      setEnd(slot.end_time);
                      setSubject(slot.subject);
                      setTeacher(slot.teacher_name);
                      setRoom(slot.room ?? "");
                      setAddOpen(true);
                    }}
                    className="rounded-lg border border-[var(--color-border)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-txt)]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void deleteTimetableSlot(slot.id).then((r) => {
                        if (r.error) setToast({ tone: "err", text: r.error });
                        else void load();
                      })
                    }
                    className="rounded-lg bg-[var(--color-red-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-red)]"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {addOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={(e) => void handleAdd(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
          >
            <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
              {editingSlotId ? "Edit Timetable Period" : "Add Timetable Period"}
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                required
                list="tt-cls-list"
                placeholder="Class Level *"
                value={cls}
                onChange={(e) => setCls(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <datalist id="tt-cls-list">
                {classes.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
              <select
                value={day}
                onChange={(e) => setDay(Number(e.target.value))}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              >
                {SCHOOL_DAYS.map((d) => (
                  <option key={d.num} value={d.num}>
                    {d.name}
                  </option>
                ))}
              </select>
              <input
                type="time"
                required
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                type="time"
                required
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <input
              required
              placeholder="Subject *"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                placeholder="Teacher Name"
                value={teacher}
                onChange={(e) => setTeacher(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                placeholder="Room / Lab"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                Save Period
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 5. ATTENDANCE PAGE (Read+Write Register + Excel Format Export & Upload)
// ═══════════════════════════════════════════════════════════════════════════

const ATTENDANCE_HEADERS = [
  "studentName",
  "classLevel",
  "sessionDate",
  "subject",
  "status",
  "note",
];

export function AttendancePage() {
  const {
    isAuthenticated,
    loading: authLoading,
    user,
    profile,
    isParent,
    activeChild,
    authorizedClasses,
    can,
    effectiveSchoolId,
    openSignInModal,
  } = useAuth();
  const canTeach = can("record_attendance");

  const [classes, setClasses] = useState<SchoolClassRecord[]>([]);
  const [students, setStudents] = useState<StudentRosterRecord[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [sessionDate, setSessionDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [subject, setSubject] = useState("");
  const [statusMap, setStatusMap] = useState<Record<string, AttendanceStatus>>(
    {},
  );
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);
  const excelRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    if (isParent && !activeChild) {
      setRecords([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const [clsListRaw, stuRes] = await Promise.all([
      fetchSchoolClasses(effectiveSchoolId),
      canTeach
        ? fetchSchoolStudents(effectiveSchoolId)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const allowedSet =
      authorizedClasses !== null
        ? new Set(authorizedClasses.map((c) => c.toLowerCase()))
        : null;
    const clsList = allowedSet
      ? clsListRaw.filter((c) => allowedSet.has(c.name.toLowerCase()))
      : clsListRaw;
    const stuList = allowedSet
      ? stuRes.data.filter((s) => allowedSet.has(s.class_level.toLowerCase()))
      : stuRes.data;
    setClasses(clsList);
    setStudents(stuList);
    if (stuRes.error) setToast({ tone: "err", text: stuRes.error });

    const effClass =
      selectedClass || clsList[0]?.name || stuList[0]?.class_level || "";
    if (!selectedClass && effClass) setSelectedClass(effClass);

    const targetStudentId = canTeach
      ? undefined
      : isParent
        ? activeChild?.student_id
        : user?.id;

    const attRes = await fetchAttendanceRecords({
      schoolId: effectiveSchoolId,
      studentId: targetStudentId,
      classLevel: canTeach && effClass ? effClass : undefined,
      sessionDate: canTeach ? sessionDate : undefined,
    });
    if (attRes.error) setToast({ tone: "err", text: attRes.error });
    setRecords(attRes.data);
    setLoading(false);
  }, [
    authLoading,
    isAuthenticated,
    effectiveSchoolId,
    canTeach,
    isParent,
    activeChild,
    authorizedClasses,
    selectedClass,
    sessionDate,
    user?.id,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  const classStudents = useMemo(
    () =>
      selectedClass
        ? students.filter(
            (s) => s.class_level.toLowerCase() === selectedClass.toLowerCase(),
          )
        : students,
    [students, selectedClass],
  );

  useEffect(() => {
    const nextStatus: Record<string, AttendanceStatus> = {};
    const nextNote: Record<string, string> = {};
    for (const s of classStudents) nextStatus[s.id] = "present";
    for (const r of records) {
      if (r.session_date === sessionDate) {
        nextStatus[r.student_id] = r.status;
        if (r.note) nextNote[r.student_id] = r.note;
      }
    }
    setStatusMap(nextStatus);
    setNoteMap(nextNote);
  }, [classStudents, records, sessionDate]);

  const counts = useMemo(() => {
    const c = { present: 0, late: 0, absent: 0, excused: 0 };
    for (const r of records) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [records]);

  const handleSaveRegister = async () => {
    if (!profile || classStudents.length === 0) return;
    setSaving(true);
    const res = await upsertAttendanceBatch(
      classStudents.map((s) => ({
        school_id: effectiveSchoolId,
        class_level: selectedClass || s.class_level,
        subject: subject.trim(),
        session_date: sessionDate,
        student_id: s.id,
        student_name: s.student_name,
        status: statusMap[s.id] ?? "present",
        note: noteMap[s.id] ?? "",
        recorded_by: profile.name,
      })),
    );
    setSaving(false);
    if (res.error) {
      setToast({ tone: "err", text: res.error });
      return;
    }
    setToast({
      tone: "ok",
      text: `Saved attendance register for ${res.count} student(s) on ${sessionDate}.`,
    });
    await load();
  };

  const handleDownloadFormat = () => {
    const cls = selectedClass || classes[0]?.name || "Form 5";
    const rows =
      classStudents.length > 0
        ? classStudents.map((s) => [
            s.student_name,
            cls,
            sessionDate,
            subject,
            statusMap[s.id] ?? "present",
            noteMap[s.id] ?? "",
          ])
        : [["Brice Ngono", cls, sessionDate, "", "present", ""]];
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Attendance_Format_${cls.replace(/\s+/g, "_")}_${sessionDate}.xlsx`,
      "Attendance",
      ATTENDANCE_HEADERS,
      rows,
    );
    setToast({
      tone: "ok",
      text: "Downloaded Attendance Excel format (.xlsx).",
    });
  };

  const handleExport = () => {
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Attendance_Export_${sessionDate}.xlsx`,
      "Attendance",
      ATTENDANCE_HEADERS,
      records.map((r) => [
        r.student_name,
        r.class_level,
        r.session_date,
        r.subject,
        r.status,
        r.note ?? "",
      ]),
    );
  };

  const handleUploadExcel = async (file: File | undefined) => {
    if (!file || !profile) return;
    try {
      const table = await parseSpreadsheetFile(file);
      if (table.length < 2) return;
      const header = table[0].map(normalizeHeaderKey);
      const col = (aliases: string[]) =>
        header.findIndex((h) => aliases.includes(h));
      const nIdx = col(["studentname", "name", "student"]);
      const cIdx = col(["classlevel", "class"]);
      const dIdx = col(["sessiondate", "date"]);
      const subIdx = col(["subject"]);
      const stIdx = col(["status"]);
      const noteIdx = col(["note", "remark", "reason"]);
      if (nIdx < 0 || stIdx < 0) {
        setToast({
          tone: "err",
          text: "Missing studentName or status column.",
        });
        return;
      }
      const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
      const rows: Parameters<typeof upsertAttendanceBatch>[0] = [];
      for (let i = 1; i < table.length; i++) {
        const r = table[i];
        const sName = (r[nIdx] ?? "").trim();
        const cLvl = (cIdx >= 0 ? (r[cIdx] ?? "").trim() : "") || selectedClass;
        const dt = (dIdx >= 0 ? (r[dIdx] ?? "").trim() : "") || sessionDate;
        const rawSt = (r[stIdx] ?? "").trim().toLowerCase();
        const status: AttendanceStatus =
          rawSt === "absent" || rawSt === "late" || rawSt === "excused"
            ? rawSt
            : "present";
        if (!sName) continue;
        const match = students.find(
          (st) => norm(st.student_name) === norm(sName),
        );
        rows.push({
          school_id: effectiveSchoolId,
          class_level: cLvl || "General",
          subject: subIdx >= 0 ? (r[subIdx] ?? "").trim() : "",
          session_date: dt,
          student_id:
            match?.id || `att_${norm(sName).replace(/[^a-z0-9]/g, "_")}`,
          student_name: sName,
          status,
          note: noteIdx >= 0 ? (r[noteIdx] ?? "").trim() : "",
          recorded_by: profile.name,
        });
      }
      const res = await upsertAttendanceBatch(rows);
      if (res.error) {
        setToast({ tone: "err", text: res.error });
        return;
      }
      setToast({
        tone: "ok",
        text: `Imported ${res.count} attendance record(s) from Excel.`,
      });
      await load();
    } catch (err) {
      setToast({
        tone: "err",
        text:
          err instanceof Error ? err.message : "Failed to parse spreadsheet.",
      });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      <ToastBanner toast={toast} onClear={() => setToast(null)} />
      <ParentChildBanner />
      <SchoolRequiredNotice
        effectiveSchoolId={effectiveSchoolId}
        isAuthenticated={isAuthenticated}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: "Present",
            value: counts.present,
            color: "var(--color-green)",
            bg: "var(--color-green-bg)",
          },
          {
            label: "Late",
            value: counts.late,
            color: "var(--color-orange)",
            bg: "var(--color-orange-bg)",
          },
          {
            label: "Absent",
            value: counts.absent,
            color: "var(--color-red)",
            bg: "var(--color-red-bg)",
          },
          {
            label: "Excused",
            value: counts.excused,
            color: "var(--color-primary)",
            bg: "var(--color-primary-bg)",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4"
          >
            <span
              className="inline-block rounded-md px-2 py-0.5 text-[11px] font-bold"
              style={{ backgroundColor: stat.bg, color: stat.color }}
            >
              {stat.label}
            </span>
            <div className="mt-2 text-[22px] font-semibold text-[var(--color-txt)]">
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {!isAuthenticated ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center">
          <h2 className="text-[14.5px] font-bold text-[var(--color-txt)]">
            Sign in to view or mark attendance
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
      ) : canTeach ? (
        <section className="space-y-4 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              list="att-cls-list"
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              placeholder="Class Level (e.g. Form 5)"
              className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] font-semibold text-[var(--color-txt)] outline-none"
            />
            <datalist id="att-cls-list">
              {classes.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
            <input
              type="date"
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] font-semibold text-[var(--color-txt)] outline-none"
            />
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject (blank = whole-day register)"
              className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadFormat}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)]"
            >
              Download Excel Format (.xlsx)
            </button>
            <input
              ref={excelRef}
              type="file"
              accept=".xlsx,.csv"
              className="hidden"
              onChange={(e) => {
                void handleUploadExcel(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => excelRef.current?.click()}
              className="rounded-[9px] px-3 py-1.5 text-[11.5px] font-bold text-white"
              style={{ backgroundColor: "var(--color-btn-primary)", color: "var(--color-btn-primary-ink)" }}
            >
              Upload Excel / CSV
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)]"
            >
              Export (.xlsx)
            </button>
            <button
              type="button"
              disabled={saving || classStudents.length === 0}
              onClick={() => void handleSaveRegister()}
              className="ml-auto rounded-[9px] px-4 py-1.5 text-[12px] font-bold disabled:opacity-45"
              style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
            >
              {saving ? "Saving…" : "Save Attendance Register"}
            </button>
          </div>

          {loading ? (
            <p className="py-6 text-center text-[12.5px] text-[var(--color-txt-2)]">
              Loading…
            </p>
          ) : classStudents.length === 0 ? (
            <p className="rounded-xl bg-[var(--color-surf-2)] p-4 text-[12px] text-[var(--color-txt-2)]">
              No students found in {selectedClass || "this class"}. Add students
              under School Connect → Manage Classes &amp; Roster or upload an
              Attendance Excel file directly.
            </p>
          ) : (
            <div className="space-y-2">
              {classStudents.map((stu) => {
                const st = statusMap[stu.id] ?? "present";
                return (
                  <div
                    key={stu.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3"
                  >
                    <div className="min-w-[160px] font-bold text-[12.5px] text-[var(--color-txt)]">
                      {stu.student_name}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          "present",
                          "late",
                          "absent",
                          "excused",
                        ] as AttendanceStatus[]
                      ).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setStatusMap((prev) => ({ ...prev, [stu.id]: opt }))
                          }
                          className="rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize"
                          style={
                            st === opt
                              ? { backgroundColor: "var(--color-brand-bar)", color: "var(--color-brand-bar-accent)" }
                              : {
                                  backgroundColor: "var(--color-surf)",
                                  color: "var(--color-txt-2)",
                                }
                          }
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    <input
                      placeholder="Note…"
                      value={noteMap[stu.id] ?? ""}
                      onChange={(e) =>
                        setNoteMap((prev) => ({
                          ...prev,
                          [stu.id]: e.target.value,
                        }))
                      }
                      className="w-40 rounded-lg border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1 text-[11.5px] text-[var(--color-txt)] outline-none"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <h3 className="mb-3 text-[14px] font-semibold text-[var(--color-txt)]">
            My Attendance History ({records.length})
          </h3>
          {records.length === 0 ? (
            <p className="text-[12.5px] text-[var(--color-txt-2)]">
              No attendance entries recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {records.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-[10px] bg-[var(--color-surf-2)] px-3 py-2.5 text-[12.5px]"
                >
                  <div>
                    <span className="font-bold text-[var(--color-txt)]">
                      {r.session_date}
                    </span>
                    {r.subject && (
                      <span className="ml-2 text-[var(--color-txt-2)]">
                        • {r.subject}
                      </span>
                    )}
                  </div>
                  <span className="rounded-full bg-[var(--color-primary-bg)] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[var(--color-primary)]">
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 6. FEES & LEDGER PAGE (Read+Write Ledger + Excel Format Export & Upload)
// ═══════════════════════════════════════════════════════════════════════════

const FEES_HEADERS = [
  "studentName",
  "classLevel",
  "academicYear",
  "term",
  "entryType",
  "amount",
  "entryDate",
  "reference",
  "note",
];

export function FeesPage() {
  const {
    isAuthenticated,
    loading: authLoading,
    user,
    profile,
    isParent,
    activeChild,
    can,
    effectiveSchoolId,
    openSignInModal,
  } = useAuth();
  // Strictly School Admin / Super Admin for writing or viewing all students' fees
  const canTeach = can("manage_fees");

  const [entries, setEntries] = useState<FeeLedgerEntry[]>([]);
  const [classes, setClasses] = useState<SchoolClassRecord[]>([]);
  const [students, setStudents] = useState<StudentRosterRecord[]>([]);
  const [classFilter, setClassFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [editingFeeId, setEditingFeeId] = useState<string | null>(null);
  const [studentName, setStudentName] = useState("");
  const [classLevel, setClassLevel] = useState("");
  const [entryType, setEntryType] = useState<"charge" | "payment">("payment");
  const [amount, setAmount] = useState("");
  const [entryDate, setEntryDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [term, setTerm] = useState("Term 1");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const excelRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    if (isParent && !activeChild) {
      setEntries([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const targetStudentId = canTeach
      ? undefined
      : isParent
        ? activeChild?.student_id
        : user?.id;
    const [fRes, cList, sRes] = await Promise.all([
      fetchFeeLedger({
        schoolId: effectiveSchoolId,
        studentId: targetStudentId,
        classLevel: canTeach && classFilter !== "All" ? classFilter : undefined,
      }),
      fetchSchoolClasses(effectiveSchoolId),
      canTeach
        ? fetchSchoolStudents(effectiveSchoolId)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (fRes.error) setToast({ tone: "err", text: fRes.error });
    if (sRes.error) setToast({ tone: "err", text: sRes.error });
    setEntries(fRes.data);
    setClasses(cList);
    setStudents(sRes.data);
    setLoading(false);
  }, [
    authLoading,
    isAuthenticated,
    effectiveSchoolId,
    canTeach,
    isParent,
    activeChild,
    user?.id,
    classFilter,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = useMemo(() => {
    let charged = 0;
    let paid = 0;
    for (const e of entries) {
      if (e.entry_type === "charge") charged += e.amount;
      else paid += e.amount;
    }
    return { charged, paid, balance: charged - paid };
  }, [entries]);

  const handleRecordEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setToast({ tone: "err", text: "Amount must be a positive number." });
      return;
    }
    if (editingFeeId) {
      const res = await updateFeeEntry(editingFeeId, {
        student_name: studentName.trim(),
        class_level: classLevel.trim() || "General",
        term,
        entry_type: entryType,
        amount: amt,
        entry_date: entryDate,
        reference: reference.trim(),
        note: note.trim() || null,
      });
      if (res.error) {
        setToast({ tone: "err", text: res.error });
        return;
      }
      setAddOpen(false);
      setEditingFeeId(null);
      setToast({
        tone: "ok",
        text: "Updated fee ledger entry permanently in database.",
      });
      await load();
      return;
    }

    const match = students.find(
      (s) => s.student_name.toLowerCase() === studentName.trim().toLowerCase(),
    );
    const res = await createFeeEntriesBatch([
      {
        school_id: effectiveSchoolId,
        student_id:
          match?.id ||
          `fee_${studentName
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "_")}`,
        student_name: studentName.trim(),
        class_level: classLevel.trim() || match?.class_level || "General",
        academic_year: String(new Date().getFullYear()),
        term,
        entry_type: entryType,
        amount: amt,
        entry_date: entryDate,
        reference: reference.trim(),
        note: note.trim(),
        recorded_by: profile.name,
      },
    ]);
    if (res.error) {
      setToast({ tone: "err", text: res.error });
      return;
    }
    setAddOpen(false);
    setStudentName("");
    setAmount("");
    setReference("");
    setNote("");
    setToast({
      tone: "ok",
      text: `Recorded ${entryType} of ${amt.toLocaleString()} XAF.`,
    });
    await load();
  };

  const handleDownloadFormat = () => {
    const yr = String(new Date().getFullYear());
    const today = new Date().toISOString().slice(0, 10);
    const cls = classes[0]?.name || "Form 5";
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Fees_Ledger_Format.xlsx`,
      "FeesLedger",
      FEES_HEADERS,
      [
        [
          "Brice Ngono",
          cls,
          yr,
          "Term 1",
          "charge",
          "150000",
          today,
          "INV-2026-001",
          "Annual Tuition",
        ],
        [
          "Brice Ngono",
          cls,
          yr,
          "Term 1",
          "payment",
          "75000",
          today,
          "SLIP-44901",
          "First Installment",
        ],
      ],
    );
    setToast({
      tone: "ok",
      text: "Downloaded Fees Ledger Excel format (.xlsx).",
    });
  };

  const handleExport = () => {
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Fees_Ledger_Export.xlsx`,
      "FeesLedger",
      FEES_HEADERS,
      entries.map((e) => [
        e.student_name,
        e.class_level,
        e.academic_year,
        e.term,
        e.entry_type,
        e.amount,
        e.entry_date,
        e.reference,
        e.note ?? "",
      ]),
    );
  };

  const handleUploadExcel = async (file: File | undefined) => {
    if (!file || !profile) return;
    try {
      const table = await parseSpreadsheetFile(file);
      if (table.length < 2) return;
      const header = table[0].map(normalizeHeaderKey);
      const col = (aliases: string[]) =>
        header.findIndex((h) => aliases.includes(h));
      const nIdx = col(["studentname", "name", "student"]);
      const cIdx = col(["classlevel", "class"]);
      const yIdx = col(["academicyear", "year"]);
      const tmIdx = col(["term"]);
      const tyIdx = col(["entrytype", "type"]);
      const aIdx = col(["amount"]);
      const dtIdx = col(["entrydate", "date"]);
      const refIdx = col(["reference", "receipt", "slip"]);
      const ntIdx = col(["note", "remark"]);

      if (nIdx < 0 || aIdx < 0) {
        setToast({
          tone: "err",
          text: "Missing studentName or amount column.",
        });
        return;
      }

      const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
      const today = new Date().toISOString().slice(0, 10);
      const rows: Parameters<typeof createFeeEntriesBatch>[0] = [];
      for (let i = 1; i < table.length; i++) {
        const r = table[i];
        const sName = (r[nIdx] ?? "").trim();
        const amt = Number((r[aIdx] ?? "").replace(/[^0-9.]/g, ""));
        if (!sName || !Number.isFinite(amt) || amt <= 0) continue;
        const rawType =
          tyIdx >= 0 ? (r[tyIdx] ?? "").trim().toLowerCase() : "payment";
        const match = students.find(
          (s) => norm(s.student_name) === norm(sName),
        );
        rows.push({
          school_id: effectiveSchoolId,
          student_id:
            match?.id || `fee_${norm(sName).replace(/[^a-z0-9]/g, "_")}`,
          student_name: sName,
          class_level:
            (cIdx >= 0 ? (r[cIdx] ?? "").trim() : "") ||
            match?.class_level ||
            "General",
          academic_year:
            (yIdx >= 0 ? (r[yIdx] ?? "").trim() : "") ||
            String(new Date().getFullYear()),
          term: (tmIdx >= 0 ? (r[tmIdx] ?? "").trim() : "") || "Term 1",
          entry_type: rawType === "charge" ? "charge" : "payment",
          amount: amt,
          entry_date: (dtIdx >= 0 ? (r[dtIdx] ?? "").trim() : "") || today,
          reference: refIdx >= 0 ? (r[refIdx] ?? "").trim() : "",
          note: ntIdx >= 0 ? (r[ntIdx] ?? "").trim() : "",
          recorded_by: profile.name,
        });
      }
      const res = await createFeeEntriesBatch(rows);
      if (res.error) {
        setToast({ tone: "err", text: res.error });
        return;
      }
      setToast({
        tone: "ok",
        text: `Imported ${res.count} fee ledger entry(ies) from Excel.`,
      });
      await load();
    } catch (err) {
      setToast({
        tone: "err",
        text:
          err instanceof Error ? err.message : "Failed to parse spreadsheet.",
      });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      <ToastBanner toast={toast} onClear={() => setToast(null)} />
      <ParentChildBanner />
      <SchoolRequiredNotice
        effectiveSchoolId={effectiveSchoolId}
        isAuthenticated={isAuthenticated}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            label: "Total Tuition Assessed",
            value: `${totals.charged.toLocaleString()} XAF`,
          },
          {
            label: "Recorded Payments",
            value: `${totals.paid.toLocaleString()} XAF`,
          },
          {
            label: "Remaining Balance",
            value: `${totals.balance.toLocaleString()} XAF`,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4"
          >
            <div className="text-[11px] font-semibold text-[var(--color-txt-2)]">
              {item.label}
            </div>
            <div className="mt-1.5 text-[18px] font-semibold text-[var(--color-txt)]">
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {!isAuthenticated ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center">
          <h2 className="text-[14.5px] font-bold text-[var(--color-txt)]">
            Sign in to view or record Tuition &amp; Fees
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
      ) : (
        <>
          {canTeach && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
              >
                <option value="All">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleDownloadFormat}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)]"
              >
                Download Excel Format (.xlsx)
              </button>
              <input
                ref={excelRef}
                type="file"
                accept=".xlsx,.csv"
                className="hidden"
                onChange={(e) => {
                  void handleUploadExcel(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => excelRef.current?.click()}
                className="rounded-[9px] px-3 py-1.5 text-[11.5px] font-bold text-white"
                style={{ backgroundColor: "var(--color-btn-primary)", color: "var(--color-btn-primary-ink)" }}
              >
                Upload Excel / CSV
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)]"
              >
                Export (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingFeeId(null);
                  setStudentName("");
                  setAmount("");
                  setReference("");
                  setNote("");
                  setAddOpen(true);
                }}
                className="ml-auto rounded-[9px] px-3.5 py-1.5 text-[12px] font-bold"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                + Record Fee Entry
              </button>
            </div>
          )}

          {loading ? (
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
              Loading fee ledger…
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
              No fee ledger entries recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)]">
              <table className="w-full border-collapse text-left text-[12.5px]">
                <thead className="bg-[var(--color-surf-2)] text-[11px] font-bold text-[var(--color-txt-2)]">
                  <tr>
                    <th className="px-3.5 py-2.5">Date</th>
                    <th className="px-3.5 py-2.5">Student</th>
                    <th className="px-3.5 py-2.5">Class</th>
                    <th className="px-3.5 py-2.5">Type</th>
                    <th className="px-3.5 py-2.5">Amount</th>
                    <th className="px-3.5 py-2.5">Reference</th>
                    {canTeach && (
                      <th className="px-3.5 py-2.5 text-right">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="px-3.5 py-2.5 text-[var(--color-txt-2)]">
                        {entry.entry_date}
                      </td>
                      <td className="px-3.5 py-2.5 font-semibold text-[var(--color-txt)]">
                        {entry.student_name}
                      </td>
                      <td className="px-3.5 py-2.5 text-[var(--color-txt-2)]">
                        {entry.class_level}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className="rounded-full px-2 py-0.5 text-[11px] font-bold uppercase"
                          style={
                            entry.entry_type === "payment"
                              ? {
                                  backgroundColor: "var(--color-green-bg)",
                                  color: "var(--color-green)",
                                }
                              : {
                                  backgroundColor: "var(--color-orange-bg)",
                                  color: "var(--color-orange)",
                                }
                          }
                        >
                          {entry.entry_type}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 font-semibold text-[var(--color-txt)]">
                        {entry.amount.toLocaleString()} XAF
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] text-[var(--color-txt-2)]">
                        {entry.reference || "—"}
                      </td>
                      {canTeach && (
                        <td className="px-3.5 py-2.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFeeId(entry.id);
                                setStudentName(entry.student_name);
                                setClassLevel(entry.class_level);
                                setEntryType(entry.entry_type);
                                setAmount(String(entry.amount));
                                setEntryDate(entry.entry_date);
                                setTerm(entry.term);
                                setReference(entry.reference);
                                setNote(entry.note ?? "");
                                setAddOpen(true);
                              }}
                              className="text-[11px] font-bold text-[var(--color-primary)] hover:underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void deleteFeeEntry(entry.id).then((r) => {
                                  if (r.error)
                                    setToast({ tone: "err", text: r.error });
                                  else void load();
                                })
                              }
                              className="text-[11px] font-bold text-[var(--color-red)] hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {addOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={(e) => void handleRecordEntry(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
          >
            <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
              {editingFeeId
                ? "Edit Fee Ledger Entry"
                : "Record Tuition Charge or Payment"}
            </h3>
            <input
              required
              list="fee-stu-list"
              placeholder="Student Full Name *"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <datalist id="fee-stu-list">
              {students.map((s) => (
                <option key={s.id} value={s.student_name} />
              ))}
            </datalist>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                list="fee-cls-list"
                placeholder="Class Level"
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <datalist id="fee-cls-list">
                {classes.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
              <select
                value={entryType}
                onChange={(e) =>
                  setEntryType(e.target.value as "charge" | "payment")
                }
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              >
                <option value="payment">Payment</option>
                <option value="charge">Charge / Obligation</option>
              </select>
              <input
                type="number"
                required
                min={1}
                placeholder="Amount (XAF) *"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                placeholder="Term (e.g. Term 1)"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                placeholder="Receipt / Bank Slip Ref"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <input
              placeholder="Note (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                Save Entry
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 7. ANNOUNCEMENTS PAGE (Read+Write on `announcements`)
// ═══════════════════════════════════════════════════════════════════════════

export function AnnouncementsPage() {
  const { isAuthenticated, user, profile, can, effectiveSchoolId } =
    useAuth();
  const canTeach = can("manage_announcements");
  const [items, setItems] = useState<AnnouncementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchAnnouncements();
    if (res.error) setToast({ tone: "err", text: res.error });
    setItems(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, isAuthenticated]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !title.trim() || !body.trim()) return;
    setPublishing(true);
    if (editingAnnId) {
      const res = await updateAnnouncement(editingAnnId, { title, body });
      setPublishing(false);
      if (res.error) {
        setToast({ tone: "err", text: res.error });
        return;
      }
      setEditingAnnId(null);
      setTitle("");
      setBody("");
      setToast({
        tone: "ok",
        text: "Announcement updated permanently in database.",
      });
      await load();
      return;
    }
    const res = await publishAnnouncement({
      title,
      body,
      authorId: user.id,
      authorName: profile.name,
      institutionId: effectiveSchoolId,
    });
    setPublishing(false);
    if (res.error) {
      setToast({ tone: "err", text: res.error });
      return;
    }
    setTitle("");
    setBody("");
    setToast({ tone: "ok", text: "Announcement published." });
    await load();
  };

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6">
      <ToastBanner toast={toast} onClear={() => setToast(null)} />

      {canTeach && (
        <form
          onSubmit={(e) => void handlePublish(e)}
          className="space-y-2.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]"
        >
          <h2 className="text-[14px] font-semibold text-[var(--color-txt)]">
            {editingAnnId
              ? "Edit Campus Announcement"
              : "Publish Campus Announcement"}
          </h2>
          <input
            required
            placeholder="Announcement Title *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none"
          />
          <textarea
            required
            rows={2}
            placeholder="Announcement details…"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
          />
          <div className="flex justify-end gap-2">
            {editingAnnId && (
              <button
                type="button"
                onClick={() => {
                  setEditingAnnId(null);
                  setTitle("");
                  setBody("");
                }}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel Edit
              </button>
            )}
            <button
              type="submit"
              disabled={publishing}
              className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
              style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
            >
              {publishing
                ? "Saving…"
                : editingAnnId
                  ? "Save Changes"
                  : "Publish Announcement"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Loading announcements…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[12.5px] text-[var(--color-txt-2)]">
          No announcements published yet.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => (
            <article
              key={item.id}
              className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[var(--color-purple-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-purple)]">
                    NOTICE
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--color-txt-2)]">
                    {item.author_name || `${BRAND.appName} Office`}
                  </span>
                  <span className="text-[11px] text-[var(--color-muted)]">
                    • {new Date(item.created_at).toLocaleDateString()}
                  </span>
                </div>
                {canTeach && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAnnId(item.id);
                        setTitle(item.title);
                        setBody(item.body);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="text-[11px] font-bold text-[var(--color-primary)] hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteAnnouncement(item.id).then((res) => {
                          if (res.error)
                            setToast({ tone: "err", text: res.error });
                          else void load();
                        })
                      }
                      className="text-[11px] font-bold text-[var(--color-red)] hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
              <h2 className="mt-2 text-[15px] font-bold text-[var(--color-txt)]">
                {item.title}
              </h2>
              <p className="mt-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-[var(--color-txt-2)]">
                {item.body}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
