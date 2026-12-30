import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AppIcon, type IconName } from "../components/icons/NavIcons";
import { FilePreviewModal } from "../components/library/FilePreviewModal";
import { BRAND } from "../config/brand";
import { useAuth } from "../context/AuthContext";
import { fetchHomeSummary } from "../api/learningApi";
import { fetchSchoolMarks, type SchoolMarkRecord } from "../api/schoolApi";
import {
  CONTENT_TYPE_LABELS,
  formatBytes,
  formatRoleLabel,
  type AcademicContent,
} from "../types/models";

const LIBRARY_SHORTCUTS: Array<{
  label: string;
  subtitle: string;
  icon: IconName;
  to: string;
}> = [
  { label: "Lecture Notes", subtitle: "Class summaries", icon: "fileText", to: "/library" },
  { label: "Past Papers", subtitle: "Exam archive", icon: "pastQuestions", to: "/past-questions" },
  { label: "Textbooks", subtitle: "Core reading", icon: "bookOpen", to: "/library" },
  { label: "Practice Drills", subtitle: "Subject quizzes", icon: "tests", to: "/tests" },
];

export function HomePage() {
  const {
    isAuthenticated,
    profile,
    user,
    role,
    isParent,
    isStudent,
    activeChild,
    effectiveSchoolId,
    canAccessAdmin,
    openSignInModal,
  } = useAuth();

  const [recentMaterials, setRecentMaterials] = useState<AcademicContent[]>([]);
  const [quizzesDone, setQuizzesDone] = useState(0);
  const [todaySlots, setTodaySlots] = useState<
    Array<{ id: string; time: string; title: string; subtitle: string }>
  >([]);
  const [recentHomework, setRecentHomework] = useState<
    Array<{ id: string; title: string; subject: string; due_at: string }>
  >([]);
  const [recentAnnouncements, setRecentAnnouncements] = useState<
    Array<{ id: string; title: string; body: string; author_name: string; created_at: string }>
  >([]);
  const [marks, setMarks] = useState<SchoolMarkRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [previewItem, setPreviewItem] = useState<AcademicContent | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const scopedStudentId = isParent
      ? activeChild?.student_id
      : isStudent
        ? user?.id
        : undefined;
    const scopedSchoolId =
      isParent && activeChild?.institution_id
        ? activeChild.institution_id
        : effectiveSchoolId;
    const shouldFetchMarks =
      isAuthenticated && (!isParent || Boolean(activeChild?.student_id));

    void Promise.all([
      fetchHomeSummary({ userId: user?.id ?? null, schoolId: scopedSchoolId }),
      shouldFetchMarks
        ? fetchSchoolMarks({
            schoolId: scopedSchoolId,
            studentId: scopedStudentId,
          })
        : Promise.resolve({ data: [] as SchoolMarkRecord[], error: null }),
    ])
      .then(([summary, marksRes]) => {
        if (!active) return;
        setRecentMaterials(summary.recentMaterials);
        setQuizzesDone(summary.quizzesCompleted);
        setTodaySlots(summary.todaySlots);
        setRecentHomework(summary.recentHomework);
        setRecentAnnouncements(summary.recentAnnouncements);
        setMarks(marksRes.data.slice(0, 5));
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    user?.id,
    effectiveSchoolId,
    isAuthenticated,
    isParent,
    isStudent,
    activeChild?.student_id,
    activeChild?.institution_id,
  ]);

  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const avgScore =
    marks.length > 0
      ? (
          marks.reduce((acc, m) => acc + (m.max_score > 0 ? (m.score / m.max_score) * 20 : 0), 0) /
          marks.length
        ).toFixed(1)
      : null;

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-8 px-5 py-6 sm:px-8 sm:py-8">
      {/* 1. Scholar's Press Editorial Masthead (zero logo — pure typography & double rule) */}
      <header className="press-double-rule pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-2.5">
          <div className="flex items-center gap-2 font-mono-num text-[11.5px] uppercase tracking-[0.08em] text-[var(--color-muted)]">
            <span className="press-detent press-detent-solid" aria-hidden="true" />
            <span>{todayFormatted}</span>
          </div>
          <div className="font-mono-num text-[11.5px] uppercase tracking-[0.08em] text-[var(--color-muted)]">
            {isAuthenticated
              ? `${formatRoleLabel(role)} · Session ${BRAND.academicSession}`
              : `Session ${BRAND.academicSession}`}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <h2 className="font-display text-[28px] font-semibold leading-[1.12] tracking-[-0.02em] text-[var(--color-txt)] sm:text-[34px]">
              {BRAND.fullName}
            </h2>
            <p className="mt-1.5 font-display text-[15px] italic text-[var(--color-txt-2)]">
              {BRAND.tagline}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAuthenticated ? (
              <>
                <Link
                  to="/report-cards"
                  className="inline-flex h-9 items-center gap-2 px-4 text-[13px] font-semibold no-underline transition-colors hover:bg-[var(--color-primary)]"
                  style={{
                    backgroundColor: "var(--color-btn-primary)",
                    color: "var(--color-btn-primary-ink)",
                  }}
                >
                  <AppIcon name="award" size={15} />
                  <span>Report Cards</span>
                </Link>
                {canAccessAdmin && (
                  <Link
                    to="/admin"
                    className="inline-flex h-9 items-center gap-2 border border-[var(--color-txt)]/30 bg-[var(--color-bg)] px-4 text-[13px] font-semibold text-[var(--color-txt)] no-underline transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                  >
                    <span>Admin</span>
                  </Link>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={openSignInModal}
                className="inline-flex h-9 items-center gap-2 px-4 text-[13px] font-semibold transition-colors hover:bg-[var(--color-primary)]"
                style={{
                  backgroundColor: "var(--color-btn-primary)",
                  color: "var(--color-btn-primary-ink)",
                }}
              >
                <span>Sign In to Portal</span>
                <AppIcon name="arrowForward" size={14} />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 2. 4-Column Ruled Academic Snapshot Ledger */}
      <section aria-label="Academic snapshot" className="-mt-3 border border-[var(--color-border)]">
        <div className="grid grid-cols-2 gap-px bg-[var(--color-border)] sm:grid-cols-4">
          {[
            {
              label: "Latest Marks Avg",
              value: avgScore ? `${avgScore}/20` : "—",
              to: "/marks",
            },
            {
              label: "Library Files",
              value: String(recentMaterials.length),
              to: "/library",
            },
            {
              label: "Study Streak",
              value: `${profile?.streak_days ?? 0}d`,
              to: "/study-plan",
            },
            {
              label: "Quizzes Completed",
              value: String(quizzesDone),
              to: "/tests",
            },
          ].map((stat) => (
            <Link
              key={stat.label}
              to={stat.to}
              className="group flex flex-col bg-[var(--color-surf)] px-4 py-4 no-underline transition-colors hover:bg-[var(--color-bg)] sm:px-5"
            >
              <span className="press-index-label group-hover:text-[var(--color-primary)]">
                {stat.label}
              </span>
              <span className="mt-2 font-mono-num text-[26px] font-semibold leading-none text-[var(--color-txt)]">
                {stat.value}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Signature Split: My Marks Ledger + Academic Library Index */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* My Marks Ledger (7 cols) */}
        <div className="flex flex-col lg:col-span-7">
          <div className="flex items-baseline justify-between border-b border-[var(--color-txt)] pb-2">
            <h3 className="font-display text-[19px] font-semibold text-[var(--color-txt)]">
              My Marks &amp; Term Grades
            </h3>
            <Link
              to="/report-cards"
              className="font-mono-num text-[11.5px] font-medium uppercase tracking-wider text-[var(--color-primary)] no-underline hover:underline"
            >
              Open Report Card →
            </Link>
          </div>

          {!isAuthenticated ? (
            <div className="flex flex-1 flex-col items-start justify-center border-b border-[var(--color-border)] bg-[var(--color-bg)]/60 p-5">
              <p className="m-0 max-w-[46ch] text-[13.5px] leading-relaxed text-[var(--color-txt-2)]">
                Sign in with your Ladybird student, parent, teacher, or admin account to inspect term marks, weighted averages, and report cards.
              </p>
              <button
                type="button"
                onClick={openSignInModal}
                className="mt-4 h-8 px-4 text-[12.5px] font-semibold transition-colors hover:bg-[var(--color-primary)]"
                style={{
                  backgroundColor: "var(--color-btn-primary)",
                  color: "var(--color-btn-primary-ink)",
                }}
              >
                Sign In
              </button>
            </div>
          ) : marks.length === 0 ? (
            <div className="flex flex-1 items-center border-b border-[var(--color-border)] bg-[var(--color-bg)]/50 p-5 text-[13.5px] text-[var(--color-txt-2)]">
              No marks published yet for this session. Teachers and admins can record scores or import Excel sheets in Marks &amp; Grades.
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)] border-b border-[var(--color-border)]">
              {marks.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-4 py-3 transition-colors hover:bg-[var(--color-bg)]/60"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold text-[var(--color-txt)]">
                      {m.subject}
                    </div>
                    <div className="truncate font-mono-num text-[11.5px] text-[var(--color-muted)]">
                      {m.class_level} · {m.sequence}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-num text-[15px] font-semibold text-[var(--color-primary)]">
                    {m.score}/{m.max_score}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Academic Library 2x2 Ruled Directory (5 cols) */}
        <div className="flex flex-col lg:col-span-5">
          <div className="flex items-baseline justify-between border-b border-[var(--color-txt)] pb-2">
            <h3 className="font-display text-[19px] font-semibold text-[var(--color-txt)]">
              Academic Library
            </h3>
            <Link
              to="/library"
              className="font-mono-num text-[11.5px] font-medium uppercase tracking-wider text-[var(--color-primary)] no-underline hover:underline"
            >
              Open Explorer →
            </Link>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-px border-x border-b border-[var(--color-border)] bg-[var(--color-border)]">
            {LIBRARY_SHORTCUTS.map((item) => (
              <Link
                key={item.label}
                to={item.to}
                className="group flex flex-col justify-between bg-[var(--color-surf)] p-4 no-underline transition-colors hover:bg-[var(--color-bg)]"
              >
                <div className="flex items-center justify-between">
                  <AppIcon
                    name={item.icon}
                    size={17}
                    className="text-[var(--color-txt-2)] group-hover:text-[var(--color-primary)]"
                  />
                  <span
                    className="press-detent group-hover:border-[var(--color-primary)] group-hover:bg-[var(--color-primary)]"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-5">
                  <div className="text-[14px] font-semibold text-[var(--color-txt)]">
                    {item.label}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[var(--color-muted)]">
                    {item.subtitle}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Campus Communication Strip (Hairline 3-column index) */}
      <section>
        <div className="flex items-baseline justify-between border-b border-[var(--color-txt)] pb-2">
          <h3 className="font-display text-[19px] font-semibold text-[var(--color-txt)]">
            Campus Communication
          </h3>
          <span className="press-index-label">
            {isAuthenticated ? formatRoleLabel(role) : BRAND.academicSession}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-px border-x border-b border-[var(--color-border)] bg-[var(--color-border)] sm:grid-cols-3">
          {[
            {
              to: "/timetable",
              icon: "timetable" as IconName,
              title: "Timetable",
              meta: `${todaySlots.length} slot${todaySlots.length === 1 ? "" : "s"} today`,
            },
            {
              to: "/messages",
              icon: "messages" as IconName,
              title: "Messages",
              meta: "Staff & classmates",
            },
            {
              to: "/announcements",
              icon: "announcements" as IconName,
              title: "Notices",
              meta: `${recentAnnouncements.length} recent`,
            },
          ].map((item) => (
            <Link
              key={item.title}
              to={item.to}
              className="group flex items-center justify-between bg-[var(--color-surf)] px-4 py-3.5 no-underline transition-colors hover:bg-[var(--color-bg)]"
            >
              <div className="flex items-center gap-3">
                <AppIcon
                  name={item.icon}
                  size={17}
                  className="text-[var(--color-txt-2)] group-hover:text-[var(--color-primary)]"
                />
                <div>
                  <div className="text-[13.5px] font-semibold text-[var(--color-txt)]">
                    {item.title}
                  </div>
                  <div className="font-mono-num text-[11.5px] text-[var(--color-muted)]">
                    {item.meta}
                  </div>
                </div>
              </div>
              <AppIcon
                name="arrowForward"
                size={14}
                className="text-[var(--color-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-primary)]"
              />
            </Link>
          ))}
        </div>
      </section>

      {/* 5. Today's Schedule & Homework */}
      <section className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <div>
          <div className="flex items-baseline justify-between border-b border-[var(--color-border)] pb-2">
            <h3 className="font-display text-[17px] font-semibold text-[var(--color-txt)]">
              Today&apos;s schedule
            </h3>
            <Link
              to="/study-plan"
              className="font-mono-num text-[11px] uppercase tracking-wider text-[var(--color-primary)] no-underline hover:underline"
            >
              Study planner →
            </Link>
          </div>
          {todaySlots.length === 0 ? (
            <p className="m-0 border-b border-[var(--color-border-2)] py-4 text-[13px] text-[var(--color-muted)]">
              No study blocks or class periods scheduled for today.
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border-2)] border-b border-[var(--color-border-2)]">
              {todaySlots.map((slot) => (
                <div key={slot.id} className="flex items-start gap-3 py-3">
                  <span
                    className="press-detent press-detent-solid mt-1.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-semibold text-[var(--color-txt)]">
                      {slot.title}
                    </div>
                    <div className="truncate font-mono-num text-[11.5px] text-[var(--color-muted)]">
                      {slot.time} · {slot.subtitle}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-baseline justify-between border-b border-[var(--color-border)] pb-2">
            <h3 className="font-display text-[17px] font-semibold text-[var(--color-txt)]">
              Homework &amp; tasks
            </h3>
            <Link
              to="/homework"
              className="font-mono-num text-[11px] uppercase tracking-wider text-[var(--color-primary)] no-underline hover:underline"
            >
              View all →
            </Link>
          </div>
          {recentHomework.length === 0 ? (
            <p className="m-0 border-b border-[var(--color-border-2)] py-4 text-[13px] text-[var(--color-muted)]">
              No active homework deadlines posted yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border-2)] border-b border-[var(--color-border-2)]">
              {recentHomework.map((hw) => (
                <Link
                  key={hw.id}
                  to="/homework"
                  className="group flex items-center justify-between gap-2 py-3 no-underline transition-colors hover:bg-[var(--color-bg)]/60"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-semibold text-[var(--color-txt)] group-hover:text-[var(--color-primary)]">
                      {hw.title}
                    </div>
                    <div className="truncate font-mono-num text-[11.5px] text-[var(--color-muted)]">
                      {hw.subject} · Due {new Date(hw.due_at).toLocaleDateString()}
                    </div>
                  </div>
                  <AppIcon name="chevronRight" size={14} className="shrink-0 text-[var(--color-muted)]" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 6. Recent Library Resources (Ruled Editorial Archive Grid) */}
      <section>
        <div className="flex items-baseline justify-between border-b border-[var(--color-txt)] pb-2">
          <h3 className="font-display text-[19px] font-semibold text-[var(--color-txt)]">
            Recently uploaded study materials
          </h3>
          <Link
            to="/library"
            className="font-mono-num text-[11.5px] font-medium uppercase tracking-wider text-[var(--color-primary)] no-underline hover:underline"
          >
            Browse all →
          </Link>
        </div>

        {loading ? (
          <div className="border-b border-[var(--color-border)] py-8 text-center font-mono-num text-[12px] text-[var(--color-muted)]">
            Loading library resources…
          </div>
        ) : recentMaterials.length === 0 ? (
          <div className="border-b border-[var(--color-border)] bg-[var(--color-bg)]/50 py-8 text-center text-[13.5px] text-[var(--color-txt-2)]">
            Sign in to view published Ladybird textbooks, lecture notes, and past examination papers.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-px border-x border-b border-[var(--color-border)] bg-[var(--color-border)] sm:grid-cols-2 lg:grid-cols-4">
            {recentMaterials.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreviewItem(item)}
                className="group flex flex-col bg-[var(--color-surf)] p-4 text-left transition-colors hover:bg-[var(--color-bg)]"
              >
                <span className="font-mono-num text-[11px] font-medium uppercase tracking-wider text-[var(--color-primary)]">
                  {CONTENT_TYPE_LABELS[item.content_type]}
                </span>
                <div className="mt-2 line-clamp-2 font-display text-[15px] font-semibold leading-snug text-[var(--color-txt)] group-hover:text-[var(--color-primary)]">
                  {item.title}
                </div>
                <div className="mt-auto flex items-center justify-between border-t border-[var(--color-border-2)] pt-3 font-mono-num text-[11px] text-[var(--color-muted)]">
                  <span className="truncate">{item.subject || "General"}</span>
                  <span>{item.year ?? formatBytes(item.file_size_bytes)}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <FilePreviewModal
        key={previewItem?.id ?? "lb-home-closed"}
        item={previewItem}
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
}
