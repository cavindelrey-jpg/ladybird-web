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
    <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
          {MONTH_NAMES[month]} {year}
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setMonthCursor(new Date(year, month - 1, 1))}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
          >
            <AppIcon name="chevronLeft" size={16} />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => setMonthCursor(new Date(year, month + 1, 1))}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
          >
            <AppIcon name="chevronRight" size={16} />
          </button>
        </div>
      </div>

      <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-[var(--color-muted)]">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
          <span key={d} className="py-1">
            {d}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center font-mono-num">
        {cells.map((day, idx) => {
          const isToday =
            day !== null &&
            year === now.getFullYear() &&
            month === now.getMonth() &&
            day === now.getDate();
          return (
            <div key={idx} className="flex items-center justify-center">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-[6px] text-[12px] ${
                  isToday
                    ? "font-medium"
                    : "font-normal text-[var(--color-txt-2)]"
                }`}
                style={
                  isToday
                    ? {
                        backgroundColor: "var(--color-btn-primary)",
                        color: "var(--color-btn-primary-ink)",
                      }
                    : undefined
                }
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
    <div className="flex flex-col gap-4 p-4">
      {isParent && isSchoolPortal ? (
        <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
              Parent Portal
            </h3>
            <Link
              to="/my-child"
              className="text-[12px] font-medium text-[var(--color-primary)] no-underline hover:underline"
            >
              Open
            </Link>
          </div>
          <p className="text-[12.5px] leading-relaxed text-[var(--color-txt-2)]">
            {activeChild
              ? `Viewing ${activeChild.student_name}${activeChild.class_level ? ` (${activeChild.class_level})` : ""} — read-only academic records.`
              : "No linked child found yet. Contact your school administrator."}
          </p>
        </section>
      ) : (
        <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
              Your progress
            </h3>
            <Link
              to="/tests"
              className="text-[12px] font-medium text-[var(--color-primary)] no-underline hover:underline"
            >
              Quizzes
            </Link>
          </div>

          <div className="mb-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[12px] text-[var(--color-txt-2)]">
                {isSignedIn
                  ? `${xp} XP across ${data.quizzesCompleted} quizzes`
                  : "Sign in to track study progress"}
              </span>
              <span className="font-mono-num text-[12px] font-semibold text-[var(--color-txt)]">
                {progressPct}%
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surf-2)]">
              <div
                className="h-full rounded-full bg-[var(--color-shell-accent)]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[var(--color-border)] rounded-[8px] bg-[var(--color-surf-2)]/65 py-2.5 text-center">
            {[
              { value: String(xp), label: "XP" },
              { value: `${streak}d`, label: "Streak" },
              { value: String(data.quizzesCompleted), label: "Quizzes" },
            ].map((m) => (
              <div key={m.label} className="px-2">
                <div className="font-mono-num text-[15px] font-semibold text-[var(--color-txt)]">
                  {m.value}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-[var(--color-muted)]">
                  {m.label}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {isSignedIn && isSchoolPortal && (
        <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
              Today&apos;s schedule
            </h3>
            <Link
              to="/timetable"
              className="text-[12px] font-medium text-[var(--color-primary)] no-underline hover:underline"
            >
              Timetable
            </Link>
          </div>
          {data.todaySlots.length === 0 ? (
            <p className="text-[12.5px] text-[var(--color-muted)]">
              No scheduled slots for today
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border-2)]">
              {data.todaySlots.map((slot) => (
                <div
                  key={slot.id}
                  className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <span
                    className="h-7 w-[2px] shrink-0 rounded-full"
                    style={{ backgroundColor: "var(--color-shell-accent)" }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-[var(--color-txt)]">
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
        </section>
      )}

      {isSignedIn && isSchoolPortal && (
        <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
              Homework &amp; tasks
            </h3>
            <Link
              to="/homework"
              className="text-[12px] font-medium text-[var(--color-primary)] no-underline hover:underline"
            >
              View all
            </Link>
          </div>
          {data.recentHomework.length === 0 ? (
            <p className="text-[12.5px] text-[var(--color-muted)]">
              No active homework deadlines
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border-2)]">
              {data.recentHomework.slice(0, 3).map((hw) => (
                <Link
                  key={hw.id}
                  to="/homework"
                  className="block py-2.5 no-underline transition-colors hover:text-[var(--color-primary)] first:pt-0 last:pb-0"
                >
                  <div className="truncate text-[13px] font-medium text-[var(--color-txt)]">
                    {hw.title}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[var(--color-muted)]">
                    {hw.subject} · Due {new Date(hw.due_at).toLocaleDateString()}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
            Announcements
          </h3>
          <Link
            to="/announcements"
            className="text-[12px] font-medium text-[var(--color-primary)] no-underline hover:underline"
          >
            View all
          </Link>
        </div>
        {data.recentAnnouncements.length === 0 ? (
          <p className="text-[12.5px] text-[var(--color-muted)]">
            No announcements published yet
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-border-2)]">
            {data.recentAnnouncements.slice(0, 2).map((a) => (
              <div
                key={a.id}
                className="py-2.5 first:pt-0 last:pb-0"
              >
                <div className="text-[13px] font-medium text-[var(--color-txt)]">
                  {a.title}
                </div>
                <div className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[var(--color-txt-2)]">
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
    <div className="flex flex-col gap-4 p-4">
      <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
        <div className="mb-2 flex items-center gap-2">
          <AppIcon
            name="bookmarks"
            size={16}
            className="text-[var(--color-primary)]"
          />
          <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
            Saved &amp; Bookmarks
          </h3>
        </div>
        <p className="text-[12.5px] leading-relaxed text-[var(--color-txt-2)]">
          Bookmark past papers and textbooks inside the protected reader for
          quick access.
        </p>
        <Link
          to="/bookmarks"
          className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--color-primary)] no-underline hover:underline"
        >
          <span>Open Bookmarks</span>
          <AppIcon name="chevronRight" size={15} />
        </Link>
      </section>

      <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
        <h3 className="mb-3 text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
          Recently published
        </h3>
        {data.recentMaterials.length === 0 ? (
          <p className="text-[12.5px] text-[var(--color-muted)]">
            Sign in to see recently uploaded library items
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-border-2)]">
            {data.recentMaterials.map((item) => (
              <Link
                key={item.id}
                to="/library"
                className="flex items-center gap-2.5 py-2.5 no-underline transition-colors hover:text-[var(--color-primary)] first:pt-0 last:pb-0"
              >
                <AppIcon
                  name="fileText"
                  size={15}
                  className="shrink-0 text-[var(--color-muted)]"
                />
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-[var(--color-txt)]">
                    {item.title}
                  </div>
                  <div className="text-[12px] text-[var(--color-muted)]">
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
    <div className="flex flex-col gap-4 p-4">
      <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
        <div className="mb-3 flex items-center gap-2">
          <AppIcon
            name="courses"
            size={16}
            className="text-[var(--color-primary)]"
          />
          <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
            Available Courses
          </h3>
        </div>
        {data.courses.length === 0 ? (
          <p className="text-[12.5px] text-[var(--color-muted)]">
            No published courses loaded yet
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-border-2)]">
            {data.courses.slice(0, 3).map((c) => (
              <Link
                key={c.id}
                to="/courses"
                className="block py-2.5 no-underline transition-colors hover:text-[var(--color-primary)] first:pt-0 last:pb-0"
              >
                <div className="truncate text-[13px] font-medium text-[var(--color-txt)]">
                  {c.title}
                </div>
                <div className="mt-0.5 text-[12px] text-[var(--color-muted)]">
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
    <div className="flex flex-col gap-4 p-4">
      <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
        <div className="mb-3 flex items-center gap-2">
          <AppIcon
            name="award"
            size={16}
            className="text-[var(--color-primary)]"
          />
          <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
            Quiz progress
          </h3>
        </div>
        <div className="grid grid-cols-2 divide-x divide-[var(--color-border)] rounded-[8px] bg-[var(--color-surf-2)]/65 py-3 text-center">
          <div className="px-2">
            <div className="font-mono-num text-[20px] font-bold text-[var(--color-txt)]">
              {data.quizzesCompleted}
            </div>
            <div className="mt-0.5 text-[12px] text-[var(--color-muted)]">
              Completed
            </div>
          </div>
          <div className="px-2">
            <div className="font-mono-num text-[20px] font-bold text-[var(--color-txt)]">
              {xp}
            </div>
            <div className="mt-0.5 text-[12px] text-[var(--color-muted)]">
              XP earned
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
        <h3 className="mb-2 text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
          Exam readiness
        </h3>
        <ul className="m-0 list-disc space-y-2 pl-4 text-[12.5px] leading-relaxed text-[var(--color-txt-2)]">
          <li>
            Select any published quiz to practice live MCQs with instant
            grading.
          </li>
          <li>Review explanations after submitting each attempt.</li>
          <li>Lecturers and admins can publish new quizzes directly.</li>
        </ul>
      </section>
    </div>
  );
}

function MessagesContextualPanel() {
  return (
    <div className="flex flex-col gap-4 p-4">
      <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
        <div className="mb-2 flex items-center gap-2">
          <AppIcon
            name="messages"
            size={16}
            className="text-[var(--color-primary)]"
          />
          <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
            Direct messaging
          </h3>
        </div>
        <p className="text-[12.5px] leading-relaxed text-[var(--color-txt-2)]">
          Use Find people inside Messages to reach classmates, lecturers, and
          school administrators in {BRAND.appName}.
        </p>
      </section>
    </div>
  );
}

function SchoolContextualPanel({ data }: { data: LiveSidebarData }) {
  return (
    <div className="flex flex-col gap-4 p-4">
      <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
        <div className="mb-3 flex items-center gap-2">
          <AppIcon
            name="schoolConnect"
            size={16}
            className="text-[var(--color-primary)]"
          />
          <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--color-txt)]">
            {BRAND.appName} Campus Pulse
          </h3>
        </div>
        {data.recentAnnouncements.length === 0 ? (
          <p className="text-[12.5px] text-[var(--color-muted)]">
            No campus notices published yet
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-border-2)]">
            {data.recentAnnouncements.slice(0, 3).map((a) => (
              <div
                key={a.id}
                className="py-2.5 first:pt-0 last:pb-0"
              >
                <div className="text-[13px] font-medium text-[var(--color-txt)]">
                  {a.title}
                </div>
                <div className="mt-0.5 text-[12px] text-[var(--color-muted)]">
                  {a.author_name} ·{" "}
                  {new Date(a.created_at).toLocaleDateString()}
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
