import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AppIcon } from "../components/icons/NavIcons";
import { UserAvatar } from "../components/common/UserAvatar";
import { BRAND } from "../config/brand";
import { useAuth } from "../context/AuthContext";
import { fetchAnnouncements } from "../api/adminApi";
import type { AnnouncementRecord } from "../types/models";
import {
  fetchAttendanceRecords,
  fetchFeeLedger,
  fetchHomeworkList,
  fetchSchoolMarks,
  type AttendanceRecord,
  type FeeLedgerEntry,
  type HomeworkRecord,
  type SchoolMarkRecord,
} from "../api/schoolApi";
import {
  getSequenceDefinition,
  normalizeScoreTo20,
  normalizeSequenceKey,
  resolveGradeBand,
} from "../lib/academicAnalytics";

const SEQUENCE_LABELS: Record<string, string> = {
  t1s1: "Term 1 · Seq 1",
  t1s2: "Term 1 · Seq 2",
  t2s1: "Term 2 · Seq 3",
  t2s2: "Term 2 · Seq 4",
  t3s1: "Term 3 · Seq 5",
  t3s2: "Term 3 · Seq 6",
};

export function ParentPortalPage() {
  const {
    profile,
    effectiveSchoolId,
    linkedChildren,
    activeChild,
    setActiveChildId,
  } = useAuth();

  const [marks, setMarks] = useState<SchoolMarkRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [homework, setHomework] = useState<HomeworkRecord[]>([]);
  const [fees, setFees] = useState<FeeLedgerEntry[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [selectedSequence, setSelectedSequence] = useState<string>("All");
  const [loading, setLoading] = useState(false);

  const childSchoolId = activeChild?.institution_id || effectiveSchoolId;

  useEffect(() => {
    if (!activeChild) {
      setMarks([]);
      setAttendance([]);
      setHomework([]);
      setFees([]);
      setAnnouncements([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchSchoolMarks({
        schoolId: childSchoolId,
        studentId: activeChild.student_id,
      }),
      fetchAttendanceRecords({
        schoolId: childSchoolId,
        studentId: activeChild.student_id,
      }),
      fetchHomeworkList(childSchoolId, activeChild.class_level || undefined),
      fetchFeeLedger({
        schoolId: childSchoolId,
        studentId: activeChild.student_id,
      }),
      fetchAnnouncements(),
    ])
      .then(([marksRes, attRes, hwRes, feeRes, annRes]) => {
        if (cancelled) return;
        setMarks(marksRes.data);
        setAttendance(attRes.data);
        setHomework(hwRes.data.slice(0, 6));
        setFees(feeRes.data);
        setAnnouncements(
          annRes.data
            .filter((a) => !a.institution_id || a.institution_id === childSchoolId)
            .slice(0, 5),
        );
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeChild, childSchoolId]);

  const sequences = useMemo(
    () => Array.from(new Set(marks.map((m) => m.sequence))).sort(),
    [marks],
  );

  const filteredMarks = useMemo(
    () =>
      selectedSequence === "All"
        ? marks
        : marks.filter((m) => m.sequence === selectedSequence),
    [marks, selectedSequence],
  );

  const reportSummary = useMemo(() => {
    if (filteredMarks.length === 0) {
      return { avg20: 0, pct: 0, passed: 0, total: 0 };
    }
    let sumNormalized = 0;
    let passed = 0;
    for (const m of filteredMarks) {
      const ratio = m.max_score > 0 ? m.score / m.max_score : 0;
      sumNormalized += ratio * 20;
      if (ratio >= 0.5) passed += 1;
    }
    const avg20 = sumNormalized / filteredMarks.length;
    return {
      avg20,
      pct: (avg20 / 20) * 100,
      passed,
      total: filteredMarks.length,
    };
  }, [filteredMarks]);

  const attendanceStats = useMemo(() => {
    const present = attendance.filter((a) => a.status === "present").length;
    const late = attendance.filter((a) => a.status === "late").length;
    const absent = attendance.filter((a) => a.status === "absent").length;
    const excused = attendance.filter((a) => a.status === "excused").length;
    const total = attendance.length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 100;
    return { present, late, absent, excused, total, rate };
  }, [attendance]);

  const feeSummary = useMemo(() => {
    const billed = fees
      .filter((f) => f.entry_type === "charge")
      .reduce((acc, f) => acc + f.amount, 0);
    const paid = fees
      .filter((f) => f.entry_type === "payment")
      .reduce((acc, f) => acc + f.amount, 0);
    return { billed, paid, balance: billed - paid };
  }, [fees]);

  return (
    <div className="mx-auto w-full max-w-[1040px] space-y-6 px-5 py-6 sm:px-8 sm:py-7">
      {/* Header & Read-Only Notice */}
      <header className="press-double-rule flex flex-wrap items-end justify-between gap-4 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="press-detent press-detent-solid" aria-hidden="true" />
            <span className="press-index-label text-[var(--color-primary)]">
              Parent Portal · Read-Only
            </span>
            <span className="text-[var(--color-border)]">/</span>
            <span className="font-mono-num text-[11.5px] text-[var(--color-muted)]">
              Signed in as {profile?.name || "Parent"}
            </span>
          </div>
          <h2 className="mt-2 font-display text-[24px] font-semibold leading-tight text-[var(--color-txt)]">
            My Child &amp; Academic Progress
          </h2>
          <p className="mt-1 text-[13px] text-[var(--color-txt-2)]">
            View your registered {linkedChildren.length > 1 ? "children's" : "child's"}{" "}
            official marks, report cards, attendance, homework, and tuition statement.
          </p>
        </div>

        {activeChild && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/report-cards"
              className="inline-flex h-9 items-center gap-2 px-3.5 text-[13px] font-semibold no-underline transition-colors hover:bg-[var(--color-primary)]"
              style={{
                backgroundColor: "var(--color-btn-primary)",
                color: "var(--color-btn-primary-ink)",
              }}
            >
              <AppIcon name="award" size={15} />
              Official Report Card &amp; Analytics
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-2 border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 text-[13px] font-semibold text-[var(--color-txt)] transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
            >
              <AppIcon name="fileText" size={15} />
              Print Report Card
            </button>
          </div>
        )}
      </header>

      {/* Multi-Child Switcher */}
      {linkedChildren.length > 0 && (
        <div
          className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surf)] p-4"
          aria-label="Registered children switcher"
        >
          <div className="mb-2.5 text-[12px] font-semibold text-[var(--color-muted)]">
            Registered {linkedChildren.length === 1 ? "Child" : `Children (${linkedChildren.length})`}
          </div>
          <div className="flex flex-wrap gap-2.5">
            {linkedChildren.map((child) => {
              const selected = activeChild?.student_id === child.student_id;
              return (
                <button
                  key={child.student_id}
                  type="button"
                  onClick={() => setActiveChildId(child.student_id)}
                  aria-pressed={selected}
                  className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2 text-left transition-colors ${
                    selected
                      ? "border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-txt)]"
                      : "border-[var(--color-border)] bg-[var(--color-surf-2)] text-[var(--color-txt-2)] hover:text-[var(--color-txt)]"
                  }`}
                >
                  <UserAvatar
                    name={child.student_name}
                    photoUrl={child.photo_url}
                    size={30}
                  />
                  <div>
                    <div className="text-[13px] font-semibold leading-tight">
                      {child.student_name}
                    </div>
                    <div className="text-[11px] text-[var(--color-muted)]">
                      {child.class_level || "Enrolled Student"}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* No Linked Children Empty State */}
      {linkedChildren.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-surf-2)] text-[var(--color-muted)]">
            <AppIcon name="user" size={22} />
          </div>
          <h3 className="mt-3 text-base font-bold text-[var(--color-txt)]">
            No Linked Student Account Found
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] text-[var(--color-txt-2)]">
            Your parent account is not yet linked to a student at {BRAND.appName}.
            Redeem your parent voucher code or ask your school administrator to link
            your account to your child&apos;s student profile.
          </p>
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
              <div className="text-[12px] font-medium text-[var(--color-muted)]">
                Academic Average
              </div>
              <div className="mt-1 text-2xl font-bold text-[var(--color-txt)]">
                {reportSummary.total > 0
                  ? `${reportSummary.avg20.toFixed(2)} / 20`
                  : "—"}
              </div>
              <div className="mt-1 text-[12px] text-[var(--color-txt-2)]">
                {reportSummary.total > 0
                  ? `${reportSummary.passed}/${reportSummary.total} subjects passed`
                  : "No marks published yet"}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
              <div className="text-[12px] font-medium text-[var(--color-muted)]">
                Attendance Rate
              </div>
              <div className="mt-1 text-2xl font-bold text-[var(--color-txt)]">
                {attendanceStats.total > 0 ? `${attendanceStats.rate}%` : "—"}
              </div>
              <div className="mt-1 text-[12px] text-[var(--color-txt-2)]">
                {attendanceStats.present} present · {attendanceStats.absent} absent ·{" "}
                {attendanceStats.late} late
              </div>
            </div>

            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
              <div className="text-[12px] font-medium text-[var(--color-muted)]">
                Upcoming Homework
              </div>
              <div className="mt-1 text-2xl font-bold text-[var(--color-txt)]">
                {homework.length}
              </div>
              <div className="mt-1 text-[12px] text-[var(--color-txt-2)]">
                Class: {activeChild?.class_level || "Not assigned"}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
              <div className="text-[12px] font-medium text-[var(--color-muted)]">
                Fee Balance
              </div>
              <div className="mt-1 text-2xl font-bold text-[var(--color-txt)]">
                {feeSummary.balance.toLocaleString()} XAF
              </div>
              <div className="mt-1 text-[12px] text-[var(--color-txt-2)]">
                Paid {feeSummary.paid.toLocaleString()} /{" "}
                {feeSummary.billed.toLocaleString()} XAF
              </div>
            </div>
          </div>

          {/* Official Report Card Table (Read-Only) */}
          <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surf)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[var(--color-txt)]">
                  Report Card — {activeChild?.student_name}
                </h3>
                <p className="text-[12px] text-[var(--color-txt-2)]">
                  {activeChild?.class_level || "Student"} · Official published scores (read-only)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter report card by sequence"
                  value={selectedSequence}
                  onChange={(e) => setSelectedSequence(e.target.value)}
                  className="h-8 rounded-lg border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 text-[12px] text-[var(--color-txt)]"
                >
                  <option value="All">All Sequences</option>
                  {sequences.map((seq) => (
                    <option key={seq} value={seq}>
                      {SEQUENCE_LABELS[normalizeSequenceKey(seq)] ||
                        getSequenceDefinition(seq).label}
                    </option>
                  ))}
                </select>
                <Link
                  to="/report-cards?tab=analytics"
                  className="text-[12px] font-semibold text-[var(--color-accent)] no-underline hover:underline"
                >
                  Analytics →
                </Link>
                <Link
                  to="/marks"
                  className="text-[12px] font-semibold text-[var(--color-accent)] no-underline hover:underline"
                >
                  Full Marks View →
                </Link>
              </div>
            </div>

            {loading ? (
              <div className="p-8 text-center text-[13px] text-[var(--color-muted)]">
                Loading {activeChild?.student_name}&apos;s academic records…
              </div>
            ) : filteredMarks.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[var(--color-muted)]">
                No examination marks have been recorded for this period yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surf-2)] text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                      <th className="px-5 py-2.5">Subject</th>
                      <th className="px-4 py-2.5">Sequence</th>
                      <th className="px-4 py-2.5">Score</th>
                      <th className="px-4 py-2.5">Grade</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Teacher</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMarks.map((m) => {
                      const on20 = normalizeScoreTo20(m.score, m.max_score);
                      const band = resolveGradeBand(on20);
                      const pass = m.max_score > 0 && m.score / m.max_score >= 0.5;
                      return (
                        <tr
                          key={m.id}
                          className="border-b border-[var(--color-border)] last:border-b-0"
                        >
                          <td className="px-5 py-3 font-medium text-[var(--color-txt)]">
                            {m.subject}
                          </td>
                          <td className="px-4 py-3 text-[var(--color-txt-2)]">
                            {SEQUENCE_LABELS[normalizeSequenceKey(m.sequence)] ||
                              getSequenceDefinition(m.sequence).label}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[var(--color-txt)]">
                            {m.score} / {m.max_score}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[var(--color-txt)]">
                            {band.grade} · {band.appreciation}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                pass
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              }`}
                            >
                              {pass ? "Pass" : "Below Avg"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[var(--color-txt-2)]">
                            {m.teacher_name || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Bottom 2-Column Grid: Homework & Announcements */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surf)] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--color-txt)]">
                  Recent Homework ({activeChild?.class_level || "Class"})
                </h3>
                <Link
                  to="/homework"
                  className="text-[12px] font-semibold text-[var(--color-accent)] no-underline hover:underline"
                >
                  View all →
                </Link>
              </div>
              {homework.length === 0 ? (
                <p className="text-[13px] text-[var(--color-muted)]">
                  No homework assignments posted for this class.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {homework.map((hw) => (
                    <li
                      key={hw.id}
                      className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[var(--color-txt)]">
                          {hw.title}
                        </span>
                        <span className="text-[11px] text-[var(--color-muted)]">
                          Due {hw.due_at ? hw.due_at.slice(0, 10) : "TBD"}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[12px] text-[var(--color-txt-2)]">
                        {hw.subject}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surf)] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--color-txt)]">
                  School Announcements
                </h3>
                <Link
                  to="/announcements"
                  className="text-[12px] font-semibold text-[var(--color-accent)] no-underline hover:underline"
                >
                  All notices →
                </Link>
              </div>
              {announcements.length === 0 ? (
                <p className="text-[13px] text-[var(--color-muted)]">
                  No school announcements published recently.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {announcements.map((a) => (
                    <li
                      key={a.id}
                      className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3"
                    >
                      <div className="text-[13px] font-semibold text-[var(--color-txt)]">
                        {a.title}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[12px] text-[var(--color-txt-2)]">
                        {a.body}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
