import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AppIcon, type IconName } from "../components/icons/NavIcons";
import { FilePreviewModal } from "../components/library/FilePreviewModal";
import { ArrowRelay } from "../components/ui/MicroInteractions";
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
    openSignInModal,
    openSignUpModal,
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
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);

  const welcomeKey = user?.id
    ? `ladybird_welcome_dismissed_${user.id}`
    : null;

  useEffect(() => {
    if (!welcomeKey) {
      setWelcomeDismissed(false);
      return;
    }
    try {
      setWelcomeDismissed(localStorage.getItem(welcomeKey) === "1");
    } catch {
      setWelcomeDismissed(false);
    }
  }, [welcomeKey]);

  const dismissWelcome = () => {
    setWelcomeDismissed(true);
    if (!welcomeKey) return;
    try {
      localStorage.setItem(welcomeKey, "1");
      if (user?.id) {
        localStorage.removeItem(`ladybird_welcome_pending_${user.id}`);
      }
    } catch {
      // ignore storage restrictions
    }
  };

  const firstName =
    (profile?.name || "").trim().split(/\s+/)[0] || "there";

  const quickStartSteps: Array<{
    title: string;
    detail: string;
    to: string;
    icon: IconName;
  }> = isParent
    ? [
        {
          title: "Open My Child's Report Cards",
          detail: "Check official term averages and teacher remarks",
          to: "/report-cards",
          icon: "award",
        },
        {
          title: "Review Marks & Attendance",
          detail: "Follow class progress across the session",
          to: "/marks",
          icon: "marks",
        },
        {
          title: "Read Campus Notices",
          detail: "Stay updated on school announcements",
          to: "/announcements",
          icon: "announcements",
        },
      ]
    : role === "school_admin" || role === "super_admin"
      ? [
          {
            title: "Manage School Connect",
            detail: "Review classes, student rosters, and calendar events",
            to: "/school-connect",
            icon: "schoolConnect",
          },
          {
            title: "Mint Access Vouchers",
            detail: "Issue student, teacher, and parent onboarding codes",
            to: "/admin",
            icon: "key",
          },
          {
            title: "Publish Report Cards",
            detail: "Review class broadsheets and official PDFs",
            to: "/report-cards",
            icon: "award",
          },
        ]
      : role === "lecturer" || role === "department_admin"
        ? [
            {
              title: "Enter Class Marks",
              detail: "Record grades manually or upload an Excel sheet",
              to: "/marks",
              icon: "marks",
            },
            {
              title: "Prepare Exam Papers",
              detail: "Compose printable papers from past questions",
              to: "/exam-papers",
              icon: "fileText",
            },
            {
              title: "View Class Lists",
              detail: "Inspect student rosters for your assigned classes",
              to: "/class-lists",
              icon: "clubs",
            },
          ]
        : [
            {
              title: "Browse the Study Library",
              detail: "Open textbooks, lecture notes, and past papers",
              to: "/library",
              icon: "library",
            },
            {
              title: "Try a Practice Quiz",
              detail: "Test yourself with instant grading and earn XP",
              to: "/tests",
              icon: "tests",
            },
            profile?.is_premium
              ? {
                  title: "Check Your Marks",
                  detail: "Track sequence grades and official report cards",
                  to: "/marks",
                  icon: "marks",
                }
              : {
                  title: "Have a School Access Code?",
                  detail: "Enter your Ladybird code in Settings anytime",
                  to: "/settings",
                  icon: "key",
                },
          ];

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
        setMarks(marksRes.data.slice(0, 4));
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
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-6">
      {/* 1. Ladybird Distinctive Blue & Grey Campus Header */}
      <section className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-sm)]">
        <div
          className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border)] px-5 py-5 sm:px-6 sm:py-6"
          style={{
            backgroundColor: "var(--color-brand-bar)",
            color: "var(--color-shell-text)",
          }}
        >
          <div className="min-w-0">
            <div
              className="font-mono-num text-[12px] font-medium"
              style={{ color: "var(--color-shell-muted)" }}
            >
              {todayFormatted}
            </div>
            <h2 className="mt-1 truncate text-[21px] font-bold leading-tight tracking-[-0.015em] text-white sm:text-[23px]">
              {BRAND.fullName}
            </h2>
            <p
              className="mt-1 truncate text-[13px]"
              style={{ color: "var(--color-shell-icon)" }}
            >
              {BRAND.tagline}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAuthenticated ? (
              <Link
                to="/report-cards"
                className="inline-flex h-10 items-center gap-2 rounded-[8px] px-4 text-[13px] font-semibold no-underline transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: "var(--color-btn-primary)",
                  color: "var(--color-btn-primary-ink)",
                }}
              >
                <AppIcon name="award" size={15} />
                <ArrowRelay size={13}>
                  <span>Report Cards</span>
                </ArrowRelay>
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={openSignUpModal}
                  className="inline-flex h-10 items-center gap-2 rounded-[8px] border border-white/20 bg-white/10 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-white/15"
                >
                  <span>Create Account</span>
                </button>
                <button
                  type="button"
                  onClick={openSignInModal}
                  className="inline-flex h-10 items-center gap-2 rounded-[8px] px-4 text-[13px] font-semibold transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: "var(--color-btn-primary)",
                    color: "var(--color-btn-primary-ink)",
                  }}
                >
                  <ArrowRelay size={13}>
                    <span>Sign In to Portal</span>
                  </ArrowRelay>
                </button>
              </>
            )}
          </div>
        </div>

        {/* 4-Column Cool Grey Academic Snapshot Strip */}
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
              className="flex flex-col bg-[var(--color-surf)] px-4 py-4 no-underline transition-colors hover:bg-[var(--color-surf-2)]/65 sm:px-5"
            >
              <span className="text-[12px] font-medium text-[var(--color-muted)]">{stat.label}</span>
              <span className="mt-1 font-mono-num text-[22px] font-bold tracking-[-0.02em] text-[var(--color-txt)]">
                {stat.value}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 1b. Guided Role-Tailored First-Run Checklist (dismissible, immediate time-to-value) */}
      {isAuthenticated && !welcomeDismissed && (
        <section className="rounded-[12px] border border-[var(--color-primary)]/25 bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
          <div className="mb-3.5 flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
                Welcome to {BRAND.appName}, {firstName} — quick start
              </h3>
              <p className="mt-0.5 text-[12.5px] text-[var(--color-muted)]">
                Pick where you want to start. You can dismiss this card anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissWelcome}
              aria-label="Dismiss quick start"
              className="rounded-[6px] px-2 py-1 text-[12px] font-medium text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
            >
              Dismiss
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {quickStartSteps.map((step, index) => (
              <Link
                key={step.title}
                to={step.to}
                className="group flex items-start gap-3 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/45 p-3.5 no-underline transition-colors hover:border-[var(--color-primary)]/45 hover:bg-[var(--color-primary-bg)]/45"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] text-[12px] font-bold text-white">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[var(--color-txt)] group-hover:text-[var(--color-primary)]">
                    {step.title}
                  </div>
                  <div className="mt-0.5 text-[12px] leading-snug text-[var(--color-muted)]">
                    {step.detail}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 2. Signature Ladybird Split: My Marks + Academic Library */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* My Marks Card */}
        <div className="flex flex-col rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AppIcon name="marks" size={16} className="text-[var(--color-primary)]" />
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
                My Marks &amp; Term Grades
              </h3>
            </div>
            <Link
              to="/report-cards"
              className="mi-pen-underline text-[12.5px] font-medium text-[var(--color-primary)] no-underline"
            >
              Open Report Card
            </Link>
          </div>

          {!isAuthenticated ? (
            <div className="flex flex-1 flex-col items-start justify-center rounded-[8px] bg-[var(--color-surf-2)]/70 p-4">
              <p className="text-[13px] leading-relaxed text-[var(--color-txt-2)]">
                Sign in with your Ladybird student, teacher, or admin account to view term marks and class grades.
              </p>
              <button
                type="button"
                onClick={openSignInModal}
                className="mt-3.5 h-9 rounded-[8px] bg-[var(--color-btn-primary)] px-4 text-[12.5px] font-semibold text-[var(--color-btn-primary-ink)] transition-opacity hover:opacity-90"
              >
                Sign In
              </button>
            </div>
          ) : marks.length === 0 ? (
            <div className="flex flex-1 flex-col justify-center rounded-[8px] bg-[var(--color-surf-2)]/70 p-4 text-[13px] leading-relaxed text-[var(--color-txt-2)]">
              No marks published yet for this session. Teachers and admins can enter marks manually or upload an Excel sheet in Marks &amp; Grades.
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border-2)]">
              {marks.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-medium text-[var(--color-txt)]">
                      {m.subject}
                    </div>
                    <div className="truncate text-[12px] text-[var(--color-muted)]">
                      {m.class_level} · {m.sequence}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-num text-[13.5px] font-semibold text-[var(--color-primary)]">
                    {m.score}/{m.max_score}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Academic Library 2x2 Deep-Link Card */}
        <div className="flex flex-col rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AppIcon name="library" size={16} className="text-[var(--color-primary)]" />
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
                Academic Library
              </h3>
            </div>
            <Link
              to="/library"
              className="text-[12.5px] font-medium text-[var(--color-primary)] no-underline hover:underline"
            >
              Open Explorer
            </Link>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-3">
            {LIBRARY_SHORTCUTS.map((item) => (
              <Link
                key={item.label}
                to={item.to}
                className="flex h-full flex-col justify-between rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/45 p-3.5 no-underline transition-colors hover:border-[var(--color-primary)]/45 hover:bg-[var(--color-primary-bg)]/50"
              >
                <AppIcon name={item.icon} size={18} className="text-[var(--color-primary)]" />
                <div className="mt-3">
                  <div className="text-[13.5px] font-semibold text-[var(--color-txt)]">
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

      {/* 3. Campus Communication Strip (Timetable · Messages · Announcements) */}
      <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
        <div className="mb-3.5 flex items-center justify-between">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
            Campus Communication
          </h3>
          <span className="text-[12px] font-medium text-[var(--color-muted)]">
            {isAuthenticated ? formatRoleLabel(role) : BRAND.academicSession}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Link
            to="/timetable"
            className="group flex items-center justify-between rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/45 px-4 py-3.5 no-underline transition-colors hover:border-[var(--color-primary)]/45 hover:bg-[var(--color-primary-bg)]/45"
          >
            <div className="flex items-center gap-3">
              <AppIcon name="timetable" size={18} className="text-[var(--color-primary)]" />
              <div>
                <div className="text-[13.5px] font-semibold text-[var(--color-txt)]">Timetable</div>
                <div className="font-mono-num text-[12px] text-[var(--color-muted)]">
                  {todaySlots.length} slot{todaySlots.length === 1 ? "" : "s"} today
                </div>
              </div>
            </div>
            <ArrowRelay size={14} className="text-[var(--color-muted)]" />
          </Link>

          <Link
            to="/messages"
            className="group flex items-center justify-between rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/45 px-4 py-3.5 no-underline transition-colors hover:border-[var(--color-primary)]/45 hover:bg-[var(--color-primary-bg)]/45"
          >
            <div className="flex items-center gap-3">
              <AppIcon name="messages" size={18} className="text-[var(--color-primary)]" />
              <div>
                <div className="text-[13.5px] font-semibold text-[var(--color-txt)]">Messages</div>
                <div className="text-[12px] text-[var(--color-muted)]">
                  Staff &amp; classmates
                </div>
              </div>
            </div>
            <ArrowRelay size={14} className="text-[var(--color-muted)]" />
          </Link>

          <Link
            to="/announcements"
            className="group flex items-center justify-between rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/45 px-4 py-3.5 no-underline transition-colors hover:border-[var(--color-primary)]/45 hover:bg-[var(--color-primary-bg)]/45"
          >
            <div className="flex items-center gap-3">
              <AppIcon name="announcements" size={18} className="text-[var(--color-primary)]" />
              <div>
                <div className="text-[13.5px] font-semibold text-[var(--color-txt)]">Notices</div>
                <div className="font-mono-num text-[12px] text-[var(--color-muted)]">
                  {recentAnnouncements.length} recent
                </div>
              </div>
            </div>
            <ArrowRelay size={14} className="text-[var(--color-muted)]" />
          </Link>
        </div>
      </section>

      {/* 4. Today's Schedule & Homework (shown on mobile/tablet where the Right Sidebar is hidden, preventing desktop duplication) */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:hidden">
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
          <div className="mb-3.5 flex items-center justify-between">
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
              Today&apos;s schedule
            </h3>
            <Link
              to="/study-plan"
              className="text-[12.5px] font-medium text-[var(--color-primary)] no-underline hover:underline"
            >
              Study planner
            </Link>
          </div>
          {todaySlots.length === 0 ? (
            <p className="text-[13px] text-[var(--color-txt-2)]">
              No study blocks or class periods scheduled for today
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border-2)]">
              {todaySlots.map((slot) => (
                <div
                  key={slot.id}
                  className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="h-7 w-[2px] shrink-0 rounded-full bg-[var(--color-primary)]" />
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-medium text-[var(--color-txt)]">
                      {slot.title}
                    </div>
                    <div className="truncate font-mono-num text-[12px] text-[var(--color-muted)]">
                      {slot.time} · {slot.subtitle}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
          <div className="mb-3.5 flex items-center justify-between">
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
              Homework &amp; tasks
            </h3>
            <Link
              to="/homework"
              className="text-[12.5px] font-medium text-[var(--color-primary)] no-underline hover:underline"
            >
              View all
            </Link>
          </div>
          {recentHomework.length === 0 ? (
            <p className="text-[13px] text-[var(--color-txt-2)]">
              No active homework deadlines posted yet
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border-2)]">
              {recentHomework.map((hw) => (
                <Link
                  key={hw.id}
                  to="/homework"
                  className="flex items-center justify-between gap-2 py-2.5 no-underline transition-colors hover:text-[var(--color-primary)] first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-medium text-[var(--color-txt)]">
                      {hw.title}
                    </div>
                    <div className="truncate text-[12px] text-[var(--color-muted)]">
                      {hw.subject} · Due {new Date(hw.due_at).toLocaleDateString()}
                    </div>
                  </div>
                  <AppIcon name="chevronRight" size={15} className="shrink-0 text-[var(--color-muted)]" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 5. Recent Library Resources */}
      <section>
        <div className="mb-3.5 flex items-center justify-between">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
            Recently uploaded study materials
          </h3>
          <Link
            to="/library"
            className="text-[12.5px] font-medium text-[var(--color-primary)] no-underline hover:underline"
          >
            Browse all
          </Link>
        </div>

        {loading ? (
          <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-6 text-center text-[13px] text-[var(--color-txt-2)]">
            Loading library resources…
          </div>
        ) : recentMaterials.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-6 text-center text-[13px] text-[var(--color-txt-2)]">
            Sign in to view published Ladybird textbooks, lecture notes, and past examination papers.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentMaterials.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreviewItem(item)}
                className="flex flex-col rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 text-left shadow-[var(--shadow-sm)] transition-colors hover:border-[var(--color-primary)]/45"
              >
                <span className="text-[11.5px] font-semibold text-[var(--color-primary)]">
                  {CONTENT_TYPE_LABELS[item.content_type]}
                </span>
                <div className="mt-1.5 line-clamp-2 text-[13.5px] font-semibold text-[var(--color-txt)]">
                  {item.title}
                </div>
                <div className="mt-auto flex items-center justify-between pt-3 font-mono-num text-[12px] text-[var(--color-muted)]">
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
