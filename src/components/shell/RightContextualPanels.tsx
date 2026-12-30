import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AppIcon } from "../icons/NavIcons";
import { BRAND } from "../../config/brand";
import { useAuth } from "../../context/AuthContext";
import {
  fetchCourses,
  fetchHomeSummary,
  type CourseRecord,
} from "../../api/learningApi";
import type { ContextualPanelKind } from "./navConfig";
import { CONTENT_TYPE_LABELS, type AcademicContent } from "../../types/models";

interface RightContextualPanelProps {
  kind: ContextualPanelKind;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function InteractiveCalendarCard() {
  const now = new Date();
  const [monthCursor, setMonthCursor] = useState(
    () => new Date(now.getFullYear(), now.getMonth(), 1),
  );

  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingBlanks = new Date(year, month, 1).getDay();

  const cells: (number | null)[] = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <section className="px-4 py-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display text-[15px] font-semibold text-[var(--color-txt)]">
          {MONTH_NAMES[month]} {year}
        </h3>
        <div className="inline-flex items-center divide-x divide-[var(--color-border)] border border-[var(--color-border)] bg-[var(--color-surf)]">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setMonthCursor(new Date(year, month - 1, 1))}
            className="flex h-6 w-6 items-center justify-center text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
          >
            <AppIcon name="chevronLeft" size={14} />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => setMonthCursor(new Date(year, month + 1, 1))}
            className="flex h-6 w-6 items-center justify-center text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
          >
            <AppIcon name="chevronRight" size={14} />
          </button>
        </div>
      </div>

      <div className="mb-1.5 grid grid-cols-7 border-b border-[var(--color-border)] pb-1 text-center font-mono-num text-[11px] text-[var(--color-muted)]">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-0.5 text-center font-mono-num">
        {cells.map((day, idx) => {
          const isToday =
            day !== null &&
            year === now.getFullYear() &&
            month === now.getMonth() &&
            day === now.getDate();
          return (
            <div key={idx} className="flex items-center justify-center">
              <span
                className={`flex h-7 w-7 items-center justify-center text-[12px] ${
                  isToday
                    ? "bg-[var(--color-primary)] font-semibold text-[var(--color-shell-accent-ink)]"
                    : "font-normal text-[var(--color-txt-2)]"
                }`}
              >
                {day ?? ""}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

interface LiveSidebarData {
  recentMaterials: AcademicContent[];
  quizzesCompleted: number;
  todaySlots: Array<{
    id: string;
    time: string;
    title: string;
    subtitle: string;
  }>;
  recentHomework: Array<{
    id: string;
    title: string;
    subject: string;
    due_at: string;
  }>;
  recentAnnouncements: Array<{
    id: string;
    title: string;
    body: string;
    author_name: string;
    created_at: string;
  }>;
  courses: CourseRecord[];
}

function useLiveSidebarData(): LiveSidebarData {
  const { user, effectiveSchoolId, isSignedIn } = useAuth();
  const [data, setData] = useState<LiveSidebarData>({
    recentMaterials: [],
    quizzesCompleted: 0,
    todaySlots: [],
    recentHomework: [],
    recentAnnouncements: [],
    courses: [],
  });

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetchHomeSummary({
        userId: user?.id ?? null,
        schoolId: effectiveSchoolId,
      }),
      fetchCourses(),
    ])
      .then(([summary, coursesRes]) => {
        if (!active) return;
        setData({
          recentMaterials: summary.recentMaterials,
          quizzesCompleted: summary.quizzesCompleted,
          todaySlots: summary.todaySlots,
          recentHomework: summary.recentHomework,
          recentAnnouncements: summary.recentAnnouncements,
          courses: coursesRes.courses.slice(0, 4),
        });
      })
      .catch(() => {
        // Keep last loaded sidebar data when offline or request fails
      });
    return () => {
      active = false;
    };
  }, [user?.id, effectiveSchoolId, isSignedIn]);

  return data;
}

function DefaultAcademicRightPanel({ data }: { data: LiveSidebarData }) {
  const { isSignedIn, isParent, activeChild, profile } = useAuth();
  const isSchoolPortal = BRAND.id !== "academia";
  const xp =
    profile?.lifetime_xp ?? profile?.xp_balance ?? profile?.xp_total ?? 0;
  const streak = profile?.streak_days ?? 0;
  const progressPct = Math.min(
    100,
    Math.round(data.quizzesCompleted * 10 + Math.min(50, xp / 10)),
  );

  return (
    <div className="divide-y divide-[var(--color-border)]">
      {isParent && isSchoolPortal ? (
        <section className="px-4 py-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-display text-[15px] font-semibold text-[var(--color-txt)]">
              Parent Portal
            </h3>
            <Link
              to="/my-child"
              className="font-mono-num text-[11px] font-medium uppercase tracking-wider text-[var(--color-primary)] no-underline hover:underline"
            >
              Open →
            </Link>
          </div>
          <p className="m-0 text-[13px] leading-relaxed text-[var(--color-txt-2)]">
            {activeChild
              ? `Viewing ${activeChild.student_name}${activeChild.class_level ? ` (${activeChild.class_level})` : ""} — read-only academic records.`
              : "No linked child found yet. Contact your school administrator."}
          </p>
        </section>
      ) : (
        <section className="px-4 py-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-[15px] font-semibold text-[var(--color-txt)]">
              Your progress
            </h3>
            <Link
              to="/tests"
              className="font-mono-num text-[11px] font-medium uppercase tracking-wider text-[var(--color-primary)] no-underline hover:underline"
            >
              Quizzes →
            </Link>
          </div>

          <div className="mb-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[12.5px] text-[var(--color-txt-2)]">
                {isSignedIn
                  ? `${xp} XP · ${data.quizzesCompleted} quizzes`
                  : "Sign in to track study progress"}
              </span>
              <span className="font-mono-num text-[12px] font-semibold text-[var(--color-txt)]">
                {progressPct}%
              </span>
            </div>
            <div className="mt-2 h-[3px] w-full bg-[var(--color-surf-3)]">
              <div
                className="h-full bg-[var(--color-primary)]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[var(--color-border)] border border-[var(--color-border)] bg-[var(--color-surf)] py-2 text-center">
            {[
              { value: String(xp), label: "XP" },
              { value: `${streak}d`, label: "Streak" },
              { value: String(data.quizzesCompleted), label: "Quizzes" },
            ].map((m) => (
              <div key={m.label} className="px-2">
                <div className="font-mono-num text-[15px] font-semibold text-[var(--color-txt)]">
                  {m.value}
                </div>
                <div className="mt-0.5 font-mono-num text-[11px] uppercase text-[var(--color-muted)]">
                  {m.label}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {isSignedIn && isSchoolPortal && (
        <section className="px-4 py-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-[15px] font-semibold text-[var(--color-txt)]">
              Today&apos;s schedule
            </h3>
            <Link
              to="/timetable"
              className="font-mono-num text-[11px] font-medium uppercase tracking-wider text-[var(--color-primary)] no-underline hover:underline"
            >
              Timetable →
            </Link>
          </div>
          {data.todaySlots.length === 0 ? (
            <p className="m-0 text-[13px] text-[var(--color-muted)]">
              No scheduled slots for today.
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border-2)] border-t border-[var(--color-border-2)]">
              {data.todaySlots.map((slot) => (
                <div key={slot.id} className="flex items-start gap-2.5 py-2.5">
                  <span
                    className="press-detent press-detent-solid mt-1.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold text-[var(--color-txt)]">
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
        </section>
      )}

      {isSignedIn && isSchoolPortal && (
        <section className="px-4 py-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-[15px] font-semibold text-[var(--color-txt)]">
              Homework &amp; tasks
            </h3>
            <Link
              to="/homework"
              className="font-mono-num text-[11px] font-medium uppercase tracking-wider text-[var(--color-primary)] no-underline hover:underline"
            >
              All →
            </Link>
          </div>
          {data.recentHomework.length === 0 ? (
            <p className="m-0 text-[13px] text-[var(--color-muted)]">
              No active homework deadlines.
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border-2)] border-t border-[var(--color-border-2)]">
              {data.recentHomework.slice(0, 3).map((hw) => (
                <div key={hw.id} className="py-2.5">
                  <div className="truncate text-[13px] font-semibold text-[var(--color-txt)]">
                    {hw.title}
                  </div>
                  <div className="mt-0.5 font-mono-num text-[11.5px] text-[var(--color-muted)]">
                    {hw.subject} · Due {new Date(hw.due_at).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="px-4 py-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-[15px] font-semibold text-[var(--color-txt)]">
            Announcements
          </h3>
          <Link
            to="/announcements"
            className="font-mono-num text-[11px] font-medium uppercase tracking-wider text-[var(--color-primary)] no-underline hover:underline"
          >
            All →
          </Link>
        </div>
        {data.recentAnnouncements.length === 0 ? (
          <p className="m-0 text-[13px] text-[var(--color-muted)]">
            No announcements published yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-border-2)] border-t border-[var(--color-border-2)]">
            {data.recentAnnouncements.slice(0, 2).map((a) => (
              <div key={a.id} className="py-2.5">
                <div className="text-[13px] font-semibold text-[var(--color-txt)]">
                  {a.title}
                </div>
                <div className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-[var(--color-txt-2)]">
                  {a.body}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <InteractiveCalendarCard />
    </div>
  );
}

function LibraryContextualPanel({ data }: { data: LiveSidebarData }) {
  return (
    <div className="divide-y divide-[var(--color-border)]">
      <section className="px-4 py-4">
        <div className="mb-2 flex items-center gap-2">
          <span className="press-detent press-detent-solid" aria-hidden="true" />
          <h3 className="font-display text-[15px] font-semibold text-[var(--color-txt)]">
            Saved &amp; Bookmarks
          </h3>
        </div>
        <p className="m-0 text-[13px] leading-relaxed text-[var(--color-txt-2)]">
          Bookmark past papers and textbooks inside the reader for immediate recall.
        </p>
        <Link
          to="/bookmarks"
          className="mt-3 inline-flex items-center gap-1 font-mono-num text-[11.5px] font-semibold uppercase tracking-wider text-[var(--color-primary)] no-underline hover:underline"
        >
          <span>Open Bookmarks</span>
          <AppIcon name="chevronRight" size={14} />
        </Link>
      </section>

      <section className="px-4 py-4">
        <h3 className="mb-3 font-display text-[15px] font-semibold text-[var(--color-txt)]">
          Recently published
        </h3>
        {data.recentMaterials.length === 0 ? (
          <p className="m-0 text-[13px] text-[var(--color-muted)]">
            Sign in to see recently uploaded library items.
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-border-2)] border-t border-[var(--color-border-2)]">
            {data.recentMaterials.map((item) => (
              <Link
                key={item.id}
                to="/library"
                className="flex items-start gap-2.5 py-2.5 no-underline transition-colors hover:text-[var(--color-primary)]"
              >
                <AppIcon
                  name="fileText"
                  size={15}
                  className="mt-0.5 shrink-0 text-[var(--color-muted)]"
                />
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold text-[var(--color-txt)]">
                    {item.title}
                  </div>
                  <div className="font-mono-num text-[11.5px] text-[var(--color-muted)]">
                    {CONTENT_TYPE_LABELS[item.content_type]}
                    {item.subject ? ` · ${item.subject}` : ""}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function CoursesContextualPanel({ data }: { data: LiveSidebarData }) {
  return (
    <div className="divide-y divide-[var(--color-border)]">
      <section className="px-4 py-4">
        <div className="mb-3 flex items-center gap-2">
          <span className="press-detent press-detent-solid" aria-hidden="true" />
          <h3 className="font-display text-[15px] font-semibold text-[var(--color-txt)]">
            Available Courses
          </h3>
        </div>
        {data.courses.length === 0 ? (
          <p className="m-0 text-[13px] text-[var(--color-muted)]">
            No published courses loaded yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-border-2)] border-t border-[var(--color-border-2)]">
            {data.courses.slice(0, 3).map((c) => (
              <Link
                key={c.id}
                to="/courses"
                className="block py-2.5 no-underline transition-colors hover:text-[var(--color-primary)]"
              >
                <div className="truncate text-[13px] font-semibold text-[var(--color-txt)]">
                  {c.title}
                </div>
                <div className="mt-0.5 font-mono-num text-[11.5px] text-[var(--color-muted)]">
                  {c.level} · {c.category}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
      <InteractiveCalendarCard />
    </div>
  );
}

function QuizzesContextualPanel({ data }: { data: LiveSidebarData }) {
  const { profile } = useAuth();
  const xp =
    profile?.lifetime_xp ?? profile?.xp_balance ?? profile?.xp_total ?? 0;

  return (
    <div className="divide-y divide-[var(--color-border)]">
      <section className="px-4 py-4">
        <h3 className="mb-3 font-display text-[15px] font-semibold text-[var(--color-txt)]">
          Quiz progress
        </h3>
        <div className="grid grid-cols-2 divide-x divide-[var(--color-border)] border border-[var(--color-border)] bg-[var(--color-surf)] py-3 text-center">
          <div className="px-2">
            <div className="font-mono-num text-[20px] font-semibold text-[var(--color-txt)]">
              {data.quizzesCompleted}
            </div>
            <div className="mt-0.5 font-mono-num text-[11px] uppercase text-[var(--color-muted)]">
              Completed
            </div>
          </div>
          <div className="px-2">
            <div className="font-mono-num text-[20px] font-semibold text-[var(--color-txt)]">
              {xp}
            </div>
            <div className="mt-0.5 font-mono-num text-[11px] uppercase text-[var(--color-muted)]">
              XP earned
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 py-4">
        <h3 className="mb-2 font-display text-[15px] font-semibold text-[var(--color-txt)]">
          Exam readiness
        </h3>
        <ul className="m-0 list-disc space-y-2 pl-4 text-[13px] leading-relaxed text-[var(--color-txt-2)]">
          <li>Select any published quiz to practice live MCQs with instant grading.</li>
          <li>Review explanations after submitting each attempt.</li>
          <li>Lecturers and admins can publish new quizzes directly.</li>
        </ul>
      </section>
    </div>
  );
}

function MessagesContextualPanel() {
  return (
    <div className="divide-y divide-[var(--color-border)]">
      <section className="px-4 py-4">
        <div className="mb-2 flex items-center gap-2">
          <span className="press-detent press-detent-solid" aria-hidden="true" />
          <h3 className="font-display text-[15px] font-semibold text-[var(--color-txt)]">
            Direct messaging
          </h3>
        </div>
        <p className="m-0 text-[13px] leading-relaxed text-[var(--color-txt-2)]">
          Use Find people inside Messages to reach classmates, lecturers, and
          school administrators in {BRAND.appName}.
        </p>
      </section>
    </div>
  );
}

function SchoolContextualPanel({ data }: { data: LiveSidebarData }) {
  return (
    <div className="divide-y divide-[var(--color-border)]">
      <section className="px-4 py-4">
        <div className="mb-3 flex items-center gap-2">
          <span className="press-detent press-detent-solid" aria-hidden="true" />
          <h3 className="font-display text-[15px] font-semibold text-[var(--color-txt)]">
            {BRAND.appName} Campus Pulse
          </h3>
        </div>
        {data.recentAnnouncements.length === 0 ? (
          <p className="m-0 text-[13px] text-[var(--color-muted)]">
            No campus notices published yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-border-2)] border-t border-[var(--color-border-2)]">
            {data.recentAnnouncements.slice(0, 3).map((a) => (
              <div key={a.id} className="py-2.5">
                <div className="text-[13px] font-semibold text-[var(--color-txt)]">
                  {a.title}
                </div>
                <div className="mt-0.5 font-mono-num text-[11.5px] text-[var(--color-muted)]">
                  {a.author_name} · {new Date(a.created_at).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      <InteractiveCalendarCard />
    </div>
  );
}

export function RightContextualPanel({ kind }: RightContextualPanelProps) {
  const data = useLiveSidebarData();
  switch (kind) {
    case "library":
      return <LibraryContextualPanel data={data} />;
    case "courses":
      return <CoursesContextualPanel data={data} />;
    case "quizzes":
      return <QuizzesContextualPanel data={data} />;
    case "messages":
      return <MessagesContextualPanel />;
    case "school":
      return <SchoolContextualPanel data={data} />;
    default:
      return <DefaultAcademicRightPanel data={data} />;
  }
}
