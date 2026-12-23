import { AppIcon } from '../icons/NavIcons';
import { BRAND } from '../../config/brand';
import {
  formatOrdinal,
  formatScore,
  scaleFrom20,
  type ClassAnalyticsBundle,
  type GradeDistributionBucket,
  type GradeScale,
  type PeriodTrendPoint,
  type SchoolAnalyticsSummary,
  type StudentReportData,
  type SubjectAnalyticsRow,
  type SubjectChampionEntry,
} from '../../lib/academicAnalytics';
import { gradeToneClasses } from './OfficialReportCard';

interface PerformanceAnalyticsPanelProps {
  mode: 'class' | 'school' | 'personal';
  scale: GradeScale;
  classBundle?: ClassAnalyticsBundle | null;
  schoolSummary?: SchoolAnalyticsSummary | null;
  personalReport?: StudentReportData | null;
  personalTrend?: PeriodTrendPoint[];
  onSelectStudent?: (studentId: string) => void;
  onSelectClass?: (classLevel: string) => void;
}

function toneBarColor(
  tone: 'emerald' | 'blue' | 'teal' | 'amber' | 'orange' | 'rose',
): string {
  switch (tone) {
    case 'emerald':
      return '#16a34a';
    case 'blue':
      return '#2563eb';
    case 'teal':
      return '#0d9488';
    case 'amber':
      return '#d97706';
    case 'orange':
      return '#ea580c';
    case 'rose':
      return '#e11d48';
  }
}

function ProgressionTrendChart({
  points,
  scale,
  title,
  subtitle,
  passLineOn20 = 10,
}: {
  points: PeriodTrendPoint[];
  scale: GradeScale;
  title: string;
  subtitle: string;
  passLineOn20?: number;
}) {
  const activePoints = points.filter((p) => p.evaluatedCount > 0);
  const maxDenom = scale === '100' ? 100 : 20;
  const passLineVal = scaleFrom20(passLineOn20, scale);

  const width = 560;
  const height = 210;
  const padL = 36;
  const padR = 20;
  const padT = 22;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xForIndex = (idx: number) => {
    if (points.length <= 1) return padL + plotW / 2;
    return padL + (idx / (points.length - 1)) * plotW;
  };
  const yForOn20 = (valOn20: number) => {
    const clamped = Math.max(0, Math.min(20, valOn20));
    return padT + plotH - (clamped / 20) * plotH;
  };

  const coords = points.map((p, idx) => ({
    ...p,
    x: xForIndex(idx),
    y: yForOn20(p.averageOn20),
    hasData: p.evaluatedCount > 0,
  }));

  const dataCoords = coords.filter((c) => c.hasData);
  const linePath = dataCoords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    dataCoords.length >= 2
      ? `${linePath} L ${dataCoords[dataCoords.length - 1].x.toFixed(1)} ${(
          padT + plotH
        ).toFixed(1)} L ${dataCoords[0].x.toFixed(1)} ${(padT + plotH).toFixed(
          1,
        )} Z`
      : '';

  const passY = yForOn20(passLineOn20);

  return (
    <section className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-bold text-[var(--color-txt)]">
            {title}
          </h3>
          <p className="text-[11.5px] text-[var(--color-txt-2)]">{subtitle}</p>
        </div>
        <span className="rounded-full bg-[var(--color-surf-2)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-txt-2)]">
          Threshold: {formatScore(passLineVal)}/{maxDenom}
        </span>
      </div>

      {activePoints.length === 0 ? (
        <div className="flex h-[180px] items-center justify-center rounded-[10px] bg-[var(--color-surf-2)]/60 text-[12.5px] text-[var(--color-muted)]">
          Record marks across periods to visualize progression trends.
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={title}
            className="h-[210px] w-full min-w-[340px]"
          >
            {[0, 5, 10, 15, 20].map((tick) => {
              const y = yForOn20(tick);
              const labelVal = scale === '100' ? tick * 5 : tick;
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={width - padR}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity={0.1}
                    className="text-[var(--color-txt)]"
                  />
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    className="fill-[var(--color-muted)] font-mono"
                  >
                    {labelVal}
                  </text>
                </g>
              );
            })}

            <line
              x1={padL}
              y1={passY}
              x2={width - padR}
              y2={passY}
              stroke="currentColor"
              strokeOpacity={0.45}
              strokeDasharray="4 4"
              className="text-amber-500"
            />
            <text
              x={width - padR}
              y={passY - 5}
              textAnchor="end"
              fontSize="9.5"
              className="fill-amber-600 dark:fill-amber-400 font-semibold"
            >
              Pass ({formatScore(passLineVal)})
            </text>

            {areaPath && (
              <path
                d={areaPath}
                fill="var(--color-primary)"
                fillOpacity={0.1}
              />
            )}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="var(--color-primary)"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {coords.map((pt) => (
              <g key={pt.periodKey}>
                <text
                  x={pt.x}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="10.5"
                  className="fill-[var(--color-txt-2)] font-medium"
                >
                  {pt.shortLabel}
                </text>
                {pt.hasData ? (
                  <>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={4.5}
                      fill="var(--color-surf)"
                      stroke="var(--color-primary)"
                      strokeWidth={2.5}
                    />
                    <text
                      x={pt.x}
                      y={pt.y - 10}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      className="fill-[var(--color-txt)] font-mono"
                    >
                      {formatScore(scaleFrom20(pt.averageOn20, scale))}
                    </text>
                  </>
                ) : (
                  <circle
                    cx={pt.x}
                    cy={padT + plotH}
                    r={2.5}
                    className="fill-[var(--color-muted)]"
                    fillOpacity={0.35}
                  />
                )}
              </g>
            ))}
          </svg>
        </div>
      )}
    </section>
  );
}

function GradeDistributionCard({
  buckets,
  title = 'Grade Distribution (A–F)',
}: {
  buckets: GradeDistributionBucket[];
  title?: string;
}) {
  const maxCount = Math.max(1, ...buckets.map((b) => b.count));

  return (
    <section className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
      <div className="mb-3">
        <h3 className="text-[14px] font-bold text-[var(--color-txt)]">
          {title}
        </h3>
        <p className="text-[11.5px] text-[var(--color-txt-2)]">
          Cameroon / {BRAND.appName} /20 grading bands
        </p>
      </div>

      <div className="space-y-2.5">
        {buckets.map((b) => {
          const widthPct =
            b.count > 0 ? Math.max(6, (b.count / maxCount) * 100) : 0;
          return (
            <div key={b.grade} className="space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex h-5 w-6 items-center justify-center rounded border text-[11px] font-bold ${gradeToneClasses(
                      b.tone,
                    )}`}
                  >
                    {b.grade}
                  </span>
                  <span className="font-semibold text-[var(--color-txt)]">
                    {b.label}
                  </span>
                  <span className="text-[11px] text-[var(--color-muted)]">
                    ({b.rangeLabel})
                  </span>
                </div>
                <span className="font-mono-num text-[12px] font-semibold text-[var(--color-txt)]">
                  {b.count}{' '}
                  <span className="text-[11px] font-normal text-[var(--color-muted)]">
                    ({formatScore(b.percentage)}%)
                  </span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-surf-2)]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: toneBarColor(b.tone),
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SubjectChampionsSection({
  bestInEnglish,
  bestInMathematics,
  bestBySubject,
  scale,
  onSelectStudent,
}: {
  bestInEnglish: SubjectChampionEntry | null;
  bestInMathematics: SubjectChampionEntry | null;
  bestBySubject: SubjectChampionEntry[];
  scale: GradeScale;
  onSelectStudent?: (studentId: string) => void;
}) {
  const maxDenom = scale === '100' ? 100 : 20;

  return (
    <section className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-bold text-[var(--color-txt)]">
            Best Subject Performers (English, Mathematics &amp; All Subjects)
          </h3>
          <p className="text-[11.5px] text-[var(--color-txt-2)]">
            Calculated directly from actual marks — tied top scores are listed together
          </p>
        </div>
      </div>

      {/* Featured English & Mathematics Champions */}
      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[10px] border border-blue-500/25 bg-blue-500/8 p-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-blue-700 dark:text-blue-300">
            Best Student in English
          </div>
          {bestInEnglish && bestInEnglish.students.length > 0 ? (
            <div className="mt-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="text-[14px] font-bold text-[var(--color-txt)]">
                  {bestInEnglish.students.map((s) => s.studentName).join(' & ')}
                </div>
                <span className="font-mono-num text-[14px] font-bold text-blue-700 dark:text-blue-300">
                  {formatScore(scaleFrom20(bestInEnglish.scoreOn20, scale))} /{' '}
                  {maxDenom}
                </span>
              </div>
              <div className="text-[11px] text-[var(--color-txt-2)]">
                {bestInEnglish.subject} ·{' '}
                {bestInEnglish.students
                  .map((s) => s.classLevel)
                  .filter(Boolean)
                  .join(', ')}
              </div>
            </div>
          ) : (
            <div className="mt-1 text-[12px] text-[var(--color-muted)]">
              No English marks recorded for this period.
            </div>
          )}
        </div>

        <div className="rounded-[10px] border border-emerald-500/25 bg-emerald-500/8 p-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
            Best Student in Mathematics
          </div>
          {bestInMathematics && bestInMathematics.students.length > 0 ? (
            <div className="mt-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="text-[14px] font-bold text-[var(--color-txt)]">
                  {bestInMathematics.students
                    .map((s) => s.studentName)
                    .join(' & ')}
                </div>
                <span className="font-mono-num text-[14px] font-bold text-emerald-700 dark:text-emerald-300">
                  {formatScore(scaleFrom20(bestInMathematics.scoreOn20, scale))}{' '}
                  / {maxDenom}
                </span>
              </div>
              <div className="text-[11px] text-[var(--color-txt-2)]">
                {bestInMathematics.subject} ·{' '}
                {bestInMathematics.students
                  .map((s) => s.classLevel)
                  .filter(Boolean)
                  .join(', ')}
              </div>
            </div>
          ) : (
            <div className="mt-1 text-[12px] text-[var(--color-muted)]">
              No Mathematics marks recorded for this period.
            </div>
          )}
        </div>
      </div>

      {/* Best in Every Subject Grid */}
      {bestBySubject.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {bestBySubject.map((entry) => (
            <div
              key={entry.subject}
              className="flex items-center justify-between gap-2 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/60 px-3 py-2"
            >
              <div className="min-w-0">
                <div className="truncate text-[11px] font-bold text-[var(--color-muted)]">
                  {entry.subject}
                </div>
                <div className="truncate text-[12.5px] font-semibold text-[var(--color-txt)]">
                  {entry.students.map((st, idx) => (
                    <span key={st.studentId}>
                      {idx > 0 ? ', ' : ''}
                      {onSelectStudent ? (
                        <button
                          type="button"
                          onClick={() => onSelectStudent(st.studentId)}
                          className="hover:text-[var(--color-primary)] hover:underline"
                        >
                          {st.studentName}
                        </button>
                      ) : (
                        st.studentName
                      )}
                    </span>
                  ))}
                </div>
              </div>
              <span className="shrink-0 font-mono-num text-[12.5px] font-bold text-[var(--color-primary)]">
                {formatScore(scaleFrom20(entry.scoreOn20, scale))}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function SubjectPerformanceCard({
  subjects,
  scale,
}: {
  subjects: SubjectAnalyticsRow[];
  scale: GradeScale;
}) {
  const maxDenom = scale === '100' ? 100 : 20;

  return (
    <section className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-bold text-[var(--color-txt)]">
            Subject-by-Subject Performance Distribution
          </h3>
          <p className="text-[11.5px] text-[var(--color-txt-2)]">
            Subject average, pass/fail percentages, spread, and top performer per subject
          </p>
        </div>
        <span className="text-[11.5px] font-semibold text-[var(--color-muted)]">
          {subjects.length} subject{subjects.length === 1 ? '' : 's'}
        </span>
      </div>

      {subjects.length === 0 ? (
        <p className="py-6 text-center text-[12.5px] text-[var(--color-muted)]">
          No subject results recorded for this period yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead className="bg-[var(--color-surf-2)] text-[10.5px] font-bold uppercase tracking-wide text-[var(--color-txt-2)]">
              <tr className="border-b border-[var(--color-border)]">
                <th className="px-3 py-2">Subject</th>
                <th className="px-2 py-2 text-center">Wt</th>
                <th className="px-3 py-2">Average (/{maxDenom})</th>
                <th className="px-2 py-2 text-right">Pass %</th>
                <th className="px-2 py-2 text-right">Min / Max</th>
                <th className="px-2.5 py-2">Best Student</th>
                <th className="px-2 py-2 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {subjects.map((sub) => {
                const barPct = Math.min(
                  100,
                  Math.max(0, (sub.averageOn20 / 20) * 100),
                );
                const riskStyle =
                  sub.riskLevel === 'strong'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : sub.riskLevel === 'moderate'
                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
                const riskLabel =
                  sub.riskLevel === 'strong'
                    ? 'Strong'
                    : sub.riskLevel === 'moderate'
                      ? 'On Track'
                      : 'Needs Focus';

                return (
                  <tr key={sub.subject}>
                    <td className="px-3 py-2.5 font-semibold text-[var(--color-txt)]">
                      <div>{sub.subject}</div>
                      <div className="text-[10.5px] font-normal text-[var(--color-muted)]">
                        {sub.evaluatedCount} assessed
                        {sub.teacherName ? ` · ${sub.teacherName}` : ''}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono-num text-[var(--color-txt-2)]">
                      {formatScore(sub.coefficient)}
                    </td>
                    <td className="min-w-[140px] px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-[var(--color-surf-2)]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${barPct}%`,
                              backgroundColor:
                                sub.averageOn20 >= 14
                                  ? '#16a34a'
                                  : sub.averageOn20 >= 10
                                    ? '#2563eb'
                                    : '#e11d48',
                            }}
                          />
                          <span
                            aria-hidden="true"
                            className="absolute top-0 bottom-0 left-1/2 w-[1.5px] bg-amber-500/70"
                          />
                        </div>
                        <span className="w-10 text-right font-mono-num font-bold text-[var(--color-txt)]">
                          {formatScore(scaleFrom20(sub.averageOn20, scale))}
                        </span>
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono-num font-semibold text-[var(--color-txt)]">
                      {formatScore(sub.passRatePct)}%
                      <div className="text-[10px] font-normal text-[var(--color-muted)]">
                        {sub.passCount}/{sub.evaluatedCount}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono-num text-[var(--color-txt-2)]">
                      {formatScore(scaleFrom20(sub.lowestOn20, scale))} –{' '}
                      {formatScore(scaleFrom20(sub.highestOn20, scale))}
                    </td>
                    <td className="px-2.5 py-2.5 text-[11.5px] text-[var(--color-txt)]">
                      {sub.bestPerformers.length > 0
                        ? sub.bestPerformers.map((b) => b.studentName).join(', ')
                        : '—'}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${riskStyle}`}
                      >
                        {riskLabel}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function PerformanceAnalyticsPanel({
  mode,
  scale,
  classBundle,
  schoolSummary,
  personalReport,
  personalTrend = [],
  onSelectStudent,
  onSelectClass,
}: PerformanceAnalyticsPanelProps) {
  const maxDenom = scale === '100' ? 100 : 20;

  // ── 1. PERSONAL STUDENT / PARENT ANALYTICS VIEW ──────────────────────────
  if (mode === 'personal' && personalReport) {
    const sortedByScore = [...personalReport.subjects].sort(
      (a, b) => b.scoreOn20 - a.scoreOn20,
    );
    const strongest = sortedByScore.slice(0, 3);
    const needsFocus = sortedByScore
      .filter((s) => s.scoreOn20 < 12)
      .slice(-3)
      .reverse();

    const personalGradeDist: GradeDistributionBucket[] = (
      ['A', 'B', 'C', 'D', 'E', 'F'] as const
    ).map((g) => {
      const count = personalReport.subjects.filter((s) => s.grade === g).length;
      const total = personalReport.subjects.length;
      const meta = {
        A: { label: 'Excellent', range: '16–20 / 20', tone: 'emerald' as const },
        B: { label: 'Very Good', range: '14–16 / 20', tone: 'blue' as const },
        C: { label: 'Good', range: '12–14 / 20', tone: 'teal' as const },
        D: { label: 'Fair / Pass', range: '10–12 / 20', tone: 'amber' as const },
        E: { label: 'Weak', range: '8–10 / 20', tone: 'orange' as const },
        F: { label: 'Needs Support', range: '< 8 / 20', tone: 'rose' as const },
      }[g];
      return {
        grade: g,
        label: meta.label,
        rangeLabel: meta.range,
        count,
        percentage: total > 0 ? Math.round((count / total) * 100) : 0,
        tone: meta.tone,
      };
    });

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
            <div className="text-[11.5px] font-medium text-[var(--color-muted)]">
              Weighted Average
            </div>
            <div className="mt-1 font-mono-num text-[22px] font-bold text-[var(--color-txt)]">
              {personalReport.subjects.length > 0
                ? `${formatScore(
                    scaleFrom20(personalReport.averageOn20, scale),
                  )} / ${maxDenom}`
                : '—'}
            </div>
            <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
              {personalReport.standing}
            </div>
          </div>

          <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
            <div className="text-[11.5px] font-medium text-[var(--color-muted)]">
              Subjects Passed
            </div>
            <div className="mt-1 font-mono-num text-[22px] font-bold text-[var(--color-txt)]">
              {personalReport.subjectsPassed} / {personalReport.subjects.length}
            </div>
            <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
              {personalReport.subjects.length > 0
                ? `${Math.round(
                    (personalReport.subjectsPassed /
                      personalReport.subjects.length) *
                      100,
                  )}% pass rate`
                : 'No subjects yet'}
            </div>
          </div>

          <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
            <div className="text-[11.5px] font-medium text-[var(--color-muted)]">
              Class Position
            </div>
            <div className="mt-1 font-mono-num text-[22px] font-bold text-[var(--color-txt)]">
              {personalReport.rank !== null
                ? `${formatOrdinal(personalReport.rank)} / ${personalReport.totalRankedStudents}`
                : '—'}
            </div>
            <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
              From official published bulletin
            </div>
          </div>

          <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
            <div className="text-[11.5px] font-medium text-[var(--color-muted)]">
              Attendance Rate
            </div>
            <div className="mt-1 font-mono-num text-[22px] font-bold text-[var(--color-txt)]">
              {personalReport.attendance.total > 0
                ? `${personalReport.attendance.ratePct}%`
                : '—'}
            </div>
            <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
              {personalReport.attendance.present} present ·{' '}
              {personalReport.attendance.absent} absent
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ProgressionTrendChart
            points={personalTrend}
            scale={scale}
            passLineOn20={personalReport.passThresholdOn20}
            title="Academic Progression Across Sequences"
            subtitle="Published performance trend across the academic year"
          />
          <GradeDistributionCard
            buckets={personalGradeDist}
            title="Subject Grade Breakdown"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <section className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
            <div className="mb-3 flex items-center gap-2">
              <AppIcon name="award" size={16} className="text-emerald-600" />
              <h3 className="text-[14px] font-bold text-[var(--color-txt)]">
                Top Performing Subjects
              </h3>
            </div>
            {strongest.length === 0 ? (
              <p className="text-[12.5px] text-[var(--color-muted)]">
                No graded subjects yet.
              </p>
            ) : (
              <div className="space-y-2">
                {strongest.map((sub) => (
                  <div
                    key={sub.subject}
                    className="flex items-center justify-between rounded-[9px] bg-[var(--color-surf-2)] px-3 py-2"
                  >
                    <div>
                      <div className="text-[13px] font-semibold text-[var(--color-txt)]">
                        {sub.subject}
                      </div>
                      <div className="text-[11px] text-[var(--color-muted)]">
                        Weight {formatScore(sub.coefficient)} · {sub.appreciation}
                      </div>
                    </div>
                    <div className="text-right font-mono-num text-[14px] font-bold text-emerald-600 dark:text-emerald-400">
                      {formatScore(scaleFrom20(sub.scoreOn20, scale))} / {maxDenom}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
            <div className="mb-3 flex items-center gap-2">
              <AppIcon name="trendingUp" size={16} className="text-amber-600" />
              <h3 className="text-[14px] font-bold text-[var(--color-txt)]">
                Priority Subjects to Strengthen
              </h3>
            </div>
            {needsFocus.length === 0 ? (
              <p className="text-[12.5px] text-emerald-700 dark:text-emerald-300">
                Every evaluated subject is at 12/20 (60%) or above.
              </p>
            ) : (
              <div className="space-y-2">
                {needsFocus.map((sub) => (
                  <div
                    key={sub.subject}
                    className="flex items-center justify-between rounded-[9px] bg-[var(--color-surf-2)] px-3 py-2"
                  >
                    <div>
                      <div className="text-[13px] font-semibold text-[var(--color-txt)]">
                        {sub.subject}
                      </div>
                      <div className="text-[11px] text-[var(--color-muted)]">
                        {sub.scoreOn20 < personalReport.passThresholdOn20
                          ? 'Below pass threshold — prioritize revision'
                          : 'Close to Good (12/20) band'}
                      </div>
                    </div>
                    <div className="text-right font-mono-num text-[14px] font-bold text-rose-600 dark:text-rose-400">
                      {formatScore(scaleFrom20(sub.scoreOn20, scale))} / {maxDenom}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // ── 2. SCHOOL-WIDE ANALYTICS VIEW (Admins) ───────────────────────────────
  if (mode === 'school' && schoolSummary) {
    return (
      <div className="space-y-5">
        {/* Cross-Class Weighting Comparability Guard Banner */}
        {schoolSummary.weightingComparabilityNote && (
          <div className="flex items-start gap-2.5 rounded-[12px] border border-amber-500/40 bg-amber-500/10 p-3.5 text-[12px] text-amber-900 dark:text-amber-200">
            <AppIcon
              name="alertCircle"
              size={16}
              className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400"
            />
            <div>
              <strong>Weighting System Comparability Notice:</strong>{' '}
              {schoolSummary.weightingComparabilityNote}
            </div>
          </div>
        )}

        {/* Executive School KPI Grid */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
            <div className="text-[11.5px] font-medium text-[var(--color-muted)]">
              Students Assessed / School Avg
            </div>
            <div className="mt-1 font-mono-num text-[22px] font-bold text-[var(--color-txt)]">
              {schoolSummary.evaluatedStudents > 0
                ? `${formatScore(
                    scaleFrom20(schoolSummary.schoolAverageOn20, scale),
                  )} / ${maxDenom}`
                : '—'}
            </div>
            <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
              {schoolSummary.evaluatedStudents} of {schoolSummary.totalStudents}{' '}
              assessed ({schoolSummary.totalClasses} classes)
            </div>
          </div>

          <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
            <div className="text-[11.5px] font-medium text-[var(--color-muted)]">
              Pass % / Failure %
            </div>
            <div className="mt-1 flex items-baseline gap-2 font-mono-num text-[22px] font-bold">
              <span className="text-emerald-600 dark:text-emerald-400">
                {formatScore(schoolSummary.schoolPassRatePct)}%
              </span>
              <span className="text-[13px] text-[var(--color-muted)]">/</span>
              <span className="text-rose-600 dark:text-rose-400">
                {formatScore(schoolSummary.schoolFailRatePct)}%
              </span>
            </div>
            <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
              {schoolSummary.aboveThresholdCount} above threshold ·{' '}
              {schoolSummary.totalAtRisk} need intervention
            </div>
          </div>

          <div className="rounded-[12px] border border-emerald-500/25 bg-emerald-500/6 p-4">
            <div className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300">
              Best-Performing Class
            </div>
            <div className="mt-1 truncate text-[17px] font-bold text-[var(--color-txt)]">
              {schoolSummary.bestPerformingClass?.classLevel || '—'}
            </div>
            <div className="mt-0.5 font-mono-num text-[11.5px] text-[var(--color-txt-2)]">
              {schoolSummary.bestPerformingClass
                ? `Avg ${formatScore(
                    scaleFrom20(
                      schoolSummary.bestPerformingClass.averageOn20,
                      scale,
                    ),
                  )}/${maxDenom} · ${formatScore(
                    schoolSummary.bestPerformingClass.passRatePct,
                  )}% pass`
                : 'No evaluated classes'}
            </div>
          </div>

          <div className="rounded-[12px] border border-rose-500/25 bg-rose-500/6 p-4">
            <div className="text-[11.5px] font-semibold text-rose-700 dark:text-rose-300">
              Weakest-Performing Class
            </div>
            <div className="mt-1 truncate text-[17px] font-bold text-[var(--color-txt)]">
              {schoolSummary.weakestPerformingClass?.classLevel || '—'}
            </div>
            <div className="mt-0.5 font-mono-num text-[11.5px] text-[var(--color-txt-2)]">
              {schoolSummary.weakestPerformingClass
                ? `Avg ${formatScore(
                    scaleFrom20(
                      schoolSummary.weakestPerformingClass.averageOn20,
                      scale,
                    ),
                  )}/${maxDenom} · ${formatScore(
                    schoolSummary.weakestPerformingClass.passRatePct,
                  )}% pass`
                : 'No evaluated classes'}
            </div>
          </div>
        </div>

        {/* School-Wide Best in English, Mathematics & All Subjects */}
        <SubjectChampionsSection
          bestInEnglish={schoolSummary.bestInEnglish}
          bestInMathematics={schoolSummary.bestInMathematics}
          bestBySubject={schoolSummary.bestBySubject}
          scale={scale}
        />

        {/* Trends & Grade Distribution */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ProgressionTrendChart
            points={schoolSummary.termTrend}
            scale={scale}
            title="Term-to-Term School Comparison"
            subtitle="Compare Term 1, Term 2, and Term 3 average performance"
          />
          <GradeDistributionCard
            buckets={schoolSummary.gradeDistribution}
            title="School-Wide Grade Distribution"
          />
        </div>

        {/* Class-by-Class Comparison Table */}
        <section className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
          <div className="mb-3">
            <h3 className="text-[14px] font-bold text-[var(--color-txt)]">
              Class-by-Class Performance &amp; Best Student Per Class
            </h3>
            <p className="text-[11.5px] text-[var(--color-txt-2)]">
              Click any class to inspect its weighting rules, broadsheet, and report cards
            </p>
          </div>
          {schoolSummary.classComparisons.length === 0 ? (
            <p className="py-6 text-center text-[12.5px] text-[var(--color-muted)]">
              No class performance data recorded for this academic year yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[12px]">
                <thead className="bg-[var(--color-surf-2)] text-[10.5px] font-bold uppercase tracking-wide text-[var(--color-txt-2)]">
                  <tr className="border-b border-[var(--color-border)]">
                    <th className="px-3 py-2">Class &amp; Tier</th>
                    <th className="px-2 py-2 text-center">Weighting</th>
                    <th className="px-2 py-2 text-center">Assessed</th>
                    <th className="px-2.5 py-2 text-right">Avg (/{maxDenom})</th>
                    <th className="px-2.5 py-2 text-right">Pass / Fail %</th>
                    <th className="px-2.5 py-2">Best Student (1st)</th>
                    <th className="px-2.5 py-2">2nd / 3rd</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {schoolSummary.classComparisons.map((cls) => (
                    <tr
                      key={cls.classLevel}
                      onClick={() => onSelectClass?.(cls.classLevel)}
                      className="cursor-pointer transition-colors hover:bg-[var(--color-surf-2)]/70"
                    >
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-[var(--color-primary)]">
                          {cls.classLevel}
                        </div>
                        <div className="text-[10.5px] text-[var(--color-muted)]">
                          {cls.classTierLabel}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            cls.isWeightingConfigured
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {cls.isWeightingConfigured ? 'Configured' : 'Missing'}
                        </span>
                      </td>
                      <td className="px-2 py-2.5 text-center font-mono-num text-[var(--color-txt-2)]">
                        {cls.evaluatedStudents}/{cls.totalStudents}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono-num font-bold text-[var(--color-txt)]">
                        {cls.evaluatedStudents > 0
                          ? formatScore(scaleFrom20(cls.averageOn20, scale))
                          : '—'}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono-num">
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatScore(cls.passRatePct)}%
                        </span>{' '}
                        /{' '}
                        <span className="text-rose-600 dark:text-rose-400">
                          {formatScore(cls.failRatePct)}%
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 text-[12px]">
                        {cls.topStudentName ? (
                          <span>
                            <strong className="text-[var(--color-txt)]">
                              {cls.topStudentName}
                            </strong>{' '}
                            <span className="font-mono text-[11px] text-[var(--color-muted)]">
                              (
                              {formatScore(
                                scaleFrom20(cls.topStudentAvgOn20 ?? 0, scale),
                              )}
                              )
                            </span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-[11.5px] text-[var(--color-txt-2)]">
                        {[cls.secondStudentName, cls.thirdStudentName]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <SubjectPerformanceCard
          subjects={schoolSummary.subjectAnalytics}
          scale={scale}
        />
      </div>
    );
  }

  // ── 3. CLASS-LEVEL ANALYTICS VIEW (Teachers, Class Masters & Admins) ─────
  if (!classBundle) {
    return (
      <div className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[13px] text-[var(--color-muted)]">
        Select a class to inspect performance analytics.
      </div>
    );
  }

  const { metrics } = classBundle;

  return (
    <div className="space-y-5">
      {/* Executive Class KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="text-[11.5px] font-medium text-[var(--color-muted)]">
            Class Average
          </div>
          <div className="mt-1 font-mono-num text-[22px] font-bold text-[var(--color-txt)]">
            {metrics.evaluatedStudents > 0
              ? `${formatScore(
                  scaleFrom20(metrics.averageOn20, scale),
                )} / ${maxDenom}`
              : '—'}
          </div>
          <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
            Median: {formatScore(scaleFrom20(metrics.medianOn20, scale))} · SD:{' '}
            {formatScore(scaleFrom20(metrics.stdDevOn20, scale))}
          </div>
        </div>

        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="text-[11.5px] font-medium text-[var(--color-muted)]">
            Pass % / Failure %
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-mono-num text-[22px] font-bold">
            <span className="text-emerald-600 dark:text-emerald-400">
              {formatScore(metrics.passRatePct)}%
            </span>
            <span className="text-[13px] text-[var(--color-muted)]">/</span>
            <span className="text-rose-600 dark:text-rose-400">
              {formatScore(metrics.failRatePct)}%
            </span>
          </div>
          <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
            {metrics.aboveThresholdCount} ≥{' '}
            {formatScore(scaleFrom20(metrics.passThresholdOn20, scale))} ·{' '}
            {metrics.failCount} below
          </div>
        </div>

        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="text-[11.5px] font-medium text-[var(--color-muted)]">
            Students Assessed
          </div>
          <div className="mt-1 font-mono-num text-[22px] font-bold text-[var(--color-txt)]">
            {metrics.evaluatedStudents} / {metrics.totalRosterStudents}
          </div>
          <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
            High {formatScore(scaleFrom20(metrics.highestOn20, scale))} · Low{' '}
            {formatScore(scaleFrom20(metrics.lowestOn20, scale))}
          </div>
        </div>

        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="text-[11.5px] font-medium text-[var(--color-muted)]">
            Honour Roll / Intervention
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-mono-num text-[22px] font-bold">
            <span className="text-blue-600 dark:text-blue-400">
              {metrics.honourRollCount}
            </span>
            <span className="text-[14px] text-[var(--color-muted)]">/</span>
            <span className="text-rose-600 dark:text-rose-400">
              {metrics.atRiskCount}
            </span>
          </div>
          <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
            Top achievers vs academic support
          </div>
        </div>
      </div>

      {/* Best, 2nd-Best, 3rd-Best Podium (handles ties!) */}
      <section className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
        <h3 className="mb-3 text-[14px] font-bold text-[var(--color-txt)]">
          Top 3 Class Ranking — {classBundle.classLevel}
        </h3>
        {classBundle.top3Students.length === 0 ? (
          <p className="text-[12.5px] text-[var(--color-muted)]">
            No ranked students recorded for this period yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {classBundle.top3Students.slice(0, 6).map((st) => (
              <button
                key={st.studentId}
                type="button"
                onClick={() => onSelectStudent?.(st.studentId)}
                className="flex items-center justify-between rounded-[11px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/70 p-3.5 text-left transition-colors hover:border-[var(--color-primary)]/40 hover:bg-[var(--color-surf-2)]"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-primary)]">
                    {st.rank !== null ? `${formatOrdinal(st.rank)} Position` : ''}
                  </div>
                  <div className="truncate text-[14px] font-bold text-[var(--color-txt)]">
                    {st.studentName}
                  </div>
                  <div className="text-[11px] text-[var(--color-muted)]">
                    {st.standing}
                  </div>
                </div>
                <div className="ml-2 shrink-0 text-right">
                  <div className="font-mono-num text-[16px] font-bold text-emerald-600 dark:text-emerald-400">
                    {formatScore(scaleFrom20(st.averageOn20, scale))}
                  </div>
                  <div className="text-[10.5px] text-[var(--color-muted)]">
                    /{maxDenom} ({st.grade})
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Subject Champions: English, Mathematics & All Subjects */}
      <SubjectChampionsSection
        bestInEnglish={classBundle.bestInEnglish}
        bestInMathematics={classBundle.bestInMathematics}
        bestBySubject={classBundle.bestBySubject}
        scale={scale}
        onSelectStudent={onSelectStudent}
      />

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ProgressionTrendChart
          points={classBundle.sequenceTrend}
          scale={scale}
          passLineOn20={metrics.passThresholdOn20}
          title={`${classBundle.classLevel} — Sequence Progression`}
          subtitle="Class weighted average across all 6 sequences"
        />
        <GradeDistributionCard buckets={metrics.gradeDistribution} />
      </div>

      {/* Subject Performance Matrix */}
      <SubjectPerformanceCard
        subjects={classBundle.subjectAnalytics}
        scale={scale}
      />

      {/* Actionable Spotlights */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="mb-3 flex items-center gap-2">
            <AppIcon name="award" size={16} className="text-emerald-600" />
            <h3 className="text-[13.5px] font-bold text-[var(--color-txt)]">
              Top Performers (Merit List)
            </h3>
          </div>
          {classBundle.topPerformers.length === 0 ? (
            <p className="text-[12px] text-[var(--color-muted)]">
              No ranked students yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {classBundle.topPerformers.map((st) => (
                <li key={st.studentId}>
                  <button
                    type="button"
                    onClick={() => onSelectStudent?.(st.studentId)}
                    className="flex w-full items-center justify-between rounded-[9px] bg-[var(--color-surf-2)] px-3 py-2 text-left transition-colors hover:bg-[var(--color-surf-3)]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-semibold text-[var(--color-txt)]">
                        {st.rank !== null ? `${formatOrdinal(st.rank)} · ` : ''}
                        {st.studentName}
                      </div>
                      <div className="text-[11px] text-[var(--color-muted)]">
                        {st.standing}
                      </div>
                    </div>
                    <span className="ml-2 shrink-0 font-mono-num text-[13px] font-bold text-emerald-600 dark:text-emerald-400">
                      {formatScore(scaleFrom20(st.averageOn20, scale))}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="mb-3 flex items-center gap-2">
            <AppIcon name="trendingUp" size={16} className="text-blue-600" />
            <h3 className="text-[13.5px] font-bold text-[var(--color-txt)]">
              Most Improved Students
            </h3>
          </div>
          {classBundle.mostImproved.length === 0 ? (
            <p className="text-[12px] text-[var(--color-muted)]">
              Record at least two consecutive periods to measure growth.
            </p>
          ) : (
            <ul className="space-y-2">
              {classBundle.mostImproved.map((st) => (
                <li key={st.studentId}>
                  <button
                    type="button"
                    onClick={() => onSelectStudent?.(st.studentId)}
                    className="flex w-full items-center justify-between rounded-[9px] bg-[var(--color-surf-2)] px-3 py-2 text-left transition-colors hover:bg-[var(--color-surf-3)]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-semibold text-[var(--color-txt)]">
                        {st.studentName}
                      </div>
                      <div className="text-[11px] text-[var(--color-muted)]">
                        Now {formatScore(scaleFrom20(st.averageOn20, scale))} /{' '}
                        {maxDenom}
                      </div>
                    </div>
                    <span className="ml-2 shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono-num text-[12px] font-bold text-emerald-700 dark:text-emerald-300">
                      +{formatScore(scaleFrom20(st.deltaOn20 ?? 0, scale))}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="mb-3 flex items-center gap-2">
            <AppIcon name="alertCircle" size={16} className="text-rose-600" />
            <h3 className="text-[13.5px] font-bold text-[var(--color-txt)]">
              At-Risk Intervention Watchlist
            </h3>
          </div>
          {classBundle.atRiskStudents.length === 0 ? (
            <p className="text-[12px] text-emerald-700 dark:text-emerald-300">
              No students flagged for academic intervention in this period.
            </p>
          ) : (
            <ul className="space-y-2">
              {classBundle.atRiskStudents.slice(0, 6).map((st) => {
                const weakest = [...st.subjects]
                  .sort((a, b) => a.scoreOn20 - b.scoreOn20)
                  .slice(0, 2)
                  .map((s) => s.subject)
                  .join(', ');
                return (
                  <li key={st.studentId}>
                    <button
                      type="button"
                      onClick={() => onSelectStudent?.(st.studentId)}
                      className="flex w-full items-center justify-between rounded-[9px] bg-rose-500/8 px-3 py-2 text-left transition-colors hover:bg-rose-500/15"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[12.5px] font-semibold text-[var(--color-txt)]">
                          {st.studentName}
                        </div>
                        <div className="truncate text-[11px] text-[var(--color-muted)]">
                          Weakest: {weakest || '—'}
                        </div>
                      </div>
                      <span className="ml-2 shrink-0 font-mono-num text-[13px] font-bold text-rose-600 dark:text-rose-400">
                        {formatScore(scaleFrom20(st.averageOn20, scale))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
