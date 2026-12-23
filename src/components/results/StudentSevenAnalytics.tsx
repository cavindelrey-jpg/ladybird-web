import { useMemo } from 'react';
import { AppIcon } from '../icons/NavIcons';
import { TiltCard } from '../ui/MicroInteractions';
import {
  formatScore,
  scaleFrom20,
  type GradeScale,
  type PeriodTrendPoint,
  type StudentReportData,
} from '../../lib/academicAnalytics';
import { computeStudentSevenAnalytics } from '../../lib/studentAnalytics';

interface StudentSevenAnalyticsProps {
  report: StudentReportData;
  trendPoints: PeriodTrendPoint[];
  scale: GradeScale;
  classAverageOn20?: number | null;
}

function SubjectRadarSvg({
  axes,
}: {
  axes: Array<{
    subject: string;
    shortLabel: string;
    scoreOn20: number;
    classAvgOn20: number | null;
    passThresholdOn20: number;
  }>;
}) {
  if (axes.length < 3) {
    return (
      <div className="space-y-2 py-2">
        {axes.map((a) => (
          <div key={a.subject} className="space-y-1">
            <div className="flex justify-between text-[11.5px]">
              <span className="font-semibold text-[var(--color-txt)]">
                {a.subject}
              </span>
              <span className="font-mono-num font-bold text-[var(--color-primary)]">
                {formatScore(a.scoreOn20)}/20
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--color-surf-2)]">
              <div
                className="h-full rounded-full bg-[var(--color-primary)]"
                style={{ width: `${Math.min(100, (a.scoreOn20 / 20) * 100)}%` }}
              />
            </div>
          </div>
        ))}
        {axes.length === 0 && (
          <p className="py-6 text-center text-[12px] text-[var(--color-muted)]">
            No subjects evaluated yet.
          </p>
        )}
      </div>
    );
  }

  const displayAxes = axes.slice(0, 8);
  const cx = 140;
  const cy = 115;
  const maxR = 76;
  const angleStep = (Math.PI * 2) / displayAxes.length;

  const pointAt = (idx: number, valOn20: number) => {
    const r = (Math.max(0, Math.min(20, valOn20)) / 20) * maxR;
    const angle = -Math.PI / 2 + idx * angleStep;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const polyString = (vals: number[]) =>
    vals
      .map((v, i) => {
        const pt = pointAt(i, v);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');

  const studentPoly = polyString(displayAxes.map((a) => a.scoreOn20));
  const passPoly = polyString(displayAxes.map((a) => a.passThresholdOn20));
  const hasClassAvg = displayAxes.every((a) => a.classAvgOn20 !== null);
  const classPoly = hasClassAvg
    ? polyString(displayAxes.map((a) => a.classAvgOn20 ?? 0))
    : null;

  return (
    <svg
      viewBox="0 0 280 230"
      role="img"
      aria-label="Subject mastery radar chart"
      className="mx-auto h-[220px] w-full max-w-[290px]"
    >
      {[5, 10, 15, 20].map((ring) => (
        <polygon
          key={ring}
          points={polyString(displayAxes.map(() => ring))}
          fill="none"
          stroke="currentColor"
          strokeOpacity={ring === 10 ? 0.25 : 0.1}
          strokeDasharray={ring === 10 ? '3 3' : undefined}
          className="text-[var(--color-txt)]"
        />
      ))}

      {displayAxes.map((axis, idx) => {
        const edge = pointAt(idx, 20);
        const labelPt = pointAt(idx, 24);
        return (
          <g key={axis.subject}>
            <line
              x1={cx}
              y1={cy}
              x2={edge.x}
              y2={edge.y}
              stroke="currentColor"
              strokeOpacity={0.12}
              className="text-[var(--color-txt)]"
            />
            <text
              x={labelPt.x}
              y={labelPt.y + 3}
              textAnchor="middle"
              fontSize="9"
              className="fill-[var(--color-txt-2)] font-semibold"
            >
              {axis.shortLabel}
            </text>
          </g>
        );
      })}

      {/* Pass threshold polygon */}
      <polygon
        points={passPoly}
        fill="none"
        stroke="#d97706"
        strokeWidth={1.2}
        strokeDasharray="4 3"
      />

      {/* Class average polygon */}
      {classPoly && (
        <polygon
          points={classPoly}
          fill="#64748b"
          fillOpacity={0.12}
          stroke="#64748b"
          strokeWidth={1.4}
        />
      )}

      {/* Student mastery polygon */}
      <polygon
        points={studentPoly}
        fill="var(--color-primary)"
        fillOpacity={0.22}
        stroke="var(--color-primary)"
        strokeWidth={2}
      />
      {displayAxes.map((a, idx) => {
        const pt = pointAt(idx, a.scoreOn20);
        return (
          <circle
            key={a.subject}
            cx={pt.x}
            cy={pt.y}
            r={3.2}
            fill="var(--color-surf)"
            stroke="var(--color-primary)"
            strokeWidth={2}
          />
        );
      })}
    </svg>
  );
}

/**
 * Renders all 7 Meaningful Student Analytics directly beneath the Student Report Card.
 */
export function StudentSevenAnalytics({
  report,
  trendPoints,
  scale,
  classAverageOn20 = null,
}: StudentSevenAnalyticsProps) {
  const analytics = useMemo(
    () =>
      computeStudentSevenAnalytics({
        report,
        trendPoints,
        classAverageOn20,
      }),
    [report, trendPoints, classAverageOn20],
  );

  const maxDenom = scale === '100' ? 100 : 20;
  const activeTrend = analytics.progression.points.filter(
    (p) => p.evaluatedCount > 0,
  );

  return (
    <section
      aria-label="Seven Student Performance Analytics"
      className="no-print space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="mi-brackets text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
            7-Dimension Student Analytics
          </span>
          <h3 className="mt-1 text-[16px] font-bold text-[var(--color-txt)]">
            Deep Academic Diagnostics — {report.studentName}
          </h3>
        </div>
        <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1 font-mono-num text-[11px] text-[var(--color-txt-2)]">
          Computed live from real records · Scale /{maxDenom}
        </span>
      </div>

      {/* Row 1: (1) Trajectory Forecast + (2) Subject Mastery Radar */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 1. Longitudinal Progression & Trajectory Forecast */}
        <TiltCard className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                01 · Longitudinal Progression &amp; Forecast
              </div>
              <h4 className="text-[13.5px] font-bold text-[var(--color-txt)]">
                Academic Trajectory
              </h4>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono-num text-[11px] font-bold ${
                analytics.progression.direction === 'rising'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : analytics.progression.direction === 'declining'
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : 'bg-[var(--color-surf-2)] text-[var(--color-txt-2)]'
              }`}
            >
              {analytics.progression.direction === 'rising'
                ? `Rising (+${formatScore(
                    scaleFrom20(analytics.progression.slopePerPeriod, scale),
                  )}/seq)`
                : analytics.progression.direction === 'declining'
                  ? `Declining (${formatScore(
                      scaleFrom20(analytics.progression.slopePerPeriod, scale),
                    )}/seq)`
                  : analytics.progression.direction === 'steady'
                    ? 'Steady Pace'
                    : 'Baseline Period'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-[10px] bg-[var(--color-surf-2)]/70 p-2.5 text-center">
            <div>
              <div className="text-[10px] text-[var(--color-muted)]">
                Periods Graded
              </div>
              <div className="font-mono-num text-[15px] font-bold text-[var(--color-txt)]">
                {analytics.progression.evaluatedPeriods}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--color-muted)]">
                Projected Next
              </div>
              <div className="font-mono-num text-[15px] font-bold text-[var(--color-primary)]">
                {analytics.progression.projectedNextOn20 !== null
                  ? formatScore(
                      scaleFrom20(
                        analytics.progression.projectedNextOn20,
                        scale,
                      ),
                    )
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--color-muted)]">
                Peak Period
              </div>
              <div className="font-mono-num text-[15px] font-bold text-emerald-600 dark:text-emerald-400">
                {analytics.progression.bestPeriodAvgOn20 !== null
                  ? `${analytics.progression.bestPeriodLabel} (${formatScore(
                      scaleFrom20(
                        analytics.progression.bestPeriodAvgOn20,
                        scale,
                      ),
                    )})`
                  : '—'}
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-end gap-2">
            {analytics.progression.points.map((pt) => {
              const pct =
                pt.evaluatedCount > 0
                  ? Math.max(8, Math.round((pt.averageOn20 / 20) * 100))
                  : 4;
              return (
                <div
                  key={pt.periodKey}
                  className="flex flex-1 flex-col items-center gap-1"
                >
                  <span className="font-mono-num text-[10px] font-semibold text-[var(--color-txt)]">
                    {pt.evaluatedCount > 0
                      ? formatScore(scaleFrom20(pt.averageOn20, scale))
                      : '·'}
                  </span>
                  <div className="flex h-20 w-full items-end rounded-[6px] bg-[var(--color-surf-2)] p-1">
                    <div
                      className="w-full rounded-[4px] transition-all"
                      style={{
                        height: `${pct}%`,
                        backgroundColor:
                          pt.evaluatedCount === 0
                            ? 'var(--color-border)'
                            : pt.averageOn20 >= report.passThresholdOn20
                              ? 'var(--color-primary)'
                              : '#e11d48',
                      }}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-[var(--color-muted)]">
                    {pt.shortLabel}
                  </span>
                </div>
              );
            })}
          </div>
          {activeTrend.length < 2 && (
            <p className="mt-2 text-[11px] text-[var(--color-muted)]">
              Record at least two sequences to compute linear trajectory slope &amp; next-period forecast.
            </p>
          )}
        </TiltCard>

        {/* 2. Subject Mastery Radar Profile */}
        <TiltCard className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="mb-1 flex items-start justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                02 · Subject Mastery Radar
              </div>
              <h4 className="text-[13.5px] font-bold text-[var(--color-txt)]">
                Cross-Curriculum Balance
              </h4>
            </div>
            <div className="flex gap-1.5 text-[10.5px] font-semibold">
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300">
                {analytics.masteryRadar.masteryCount} Mastered
              </span>
              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-700 dark:text-rose-300">
                {analytics.masteryRadar.developingCount} Developing
              </span>
            </div>
          </div>

          <SubjectRadarSvg axes={analytics.masteryRadar.axes} />

          <p className="mt-1 text-center text-[11.5px] text-[var(--color-txt-2)]">
            {analytics.masteryRadar.balanceNote}
          </p>
        </TiltCard>
      </div>

      {/* Row 2: (3) Coefficient Impact & Leverage + (4) Consistency Index + (5) Pass-Margin Gauge */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* 3. Coefficient-Weighted Impact & Leverage */}
        <div className="mi-tracing-line rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
            03 · Coefficient Impact &amp; Leverage
          </div>
          <h4 className="text-[13.5px] font-bold text-[var(--color-txt)]">
            Weighted Contribution
          </h4>
          {analytics.coefficientImpact.highestLeverageSubject && (
            <div className="mt-2 rounded-[9px] bg-[var(--color-primary-bg)]/60 p-2.5 text-[11.5px]">
              <span className="font-bold text-[var(--color-primary)]">
                Highest Study Leverage:
              </span>{' '}
              <strong>
                {analytics.coefficientImpact.highestLeverageSubject.subject}
              </strong>{' '}
              (+2 pts raises average by{' '}
              <strong>
                +
                {formatScore(
                  scaleFrom20(
                    analytics.coefficientImpact.highestLeverageSubject
                      .liftPer2PointsOn20,
                    scale,
                  ),
                )}
              </strong>
              )
            </div>
          )}
          <div className="mt-3 space-y-2">
            {analytics.coefficientImpact.rows.slice(0, 5).map((r) => (
              <div key={r.subject} className="space-y-0.5">
                <div className="flex justify-between text-[11.5px]">
                  <span className="truncate font-semibold text-[var(--color-txt)]">
                    {r.subject}{' '}
                    <span className="font-normal text-[var(--color-muted)]">
                      (×{formatScore(r.coefficient)})
                    </span>
                  </span>
                  <span className="font-mono-num text-[var(--color-txt-2)]">
                    +{formatScore(scaleFrom20(r.averageContributionOn20, scale))}{' '}
                    ({r.weightSharePct}%)
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--color-surf-2)]">
                  <div
                    className="h-full rounded-full bg-[var(--color-primary)]"
                    style={{ width: `${Math.min(100, r.weightSharePct * 2)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 4. Consistency & Reliability Index */}
        <div className="mi-tracing-line rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
            04 · Consistency &amp; Volatility
          </div>
          <h4 className="text-[13.5px] font-bold text-[var(--color-txt)]">
            Reliability Index
          </h4>

          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono-num text-[28px] font-bold text-[var(--color-primary)]">
              {analytics.consistency.reliabilityIndex}
              <span className="text-[13px] font-normal text-[var(--color-muted)]">
                /100
              </span>
            </span>
            <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-txt)]">
              {analytics.consistency.profile}
            </span>
          </div>

          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--color-surf-2)]">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${analytics.consistency.reliabilityIndex}%`,
                backgroundColor:
                  analytics.consistency.reliabilityIndex >= 70
                    ? '#16a34a'
                    : analytics.consistency.reliabilityIndex >= 45
                      ? '#d97706'
                      : '#e11d48',
              }}
            />
          </div>

          <dl className="mt-3 space-y-1.5 text-[11.5px]">
            <div className="flex justify-between">
              <dt className="text-[var(--color-txt-2)]">Std Deviation</dt>
              <dd className="font-mono-num font-semibold text-[var(--color-txt)]">
                ±{formatScore(scaleFrom20(analytics.consistency.stdDevOn20, scale))}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--color-txt-2)]">High–Low Spread</dt>
              <dd className="font-mono-num font-semibold text-[var(--color-txt)]">
                {formatScore(scaleFrom20(analytics.consistency.spreadOn20, scale))}{' '}
                pts
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--color-txt-2)]">Strongest / Weakest</dt>
              <dd className="truncate font-semibold text-[var(--color-txt)]">
                {analytics.consistency.strongestSubject || '—'} /{' '}
                {analytics.consistency.weakestSubject || '—'}
              </dd>
            </div>
          </dl>
        </div>

        {/* 5. Pass-Margin & Target Sensitivity Gauge */}
        <div className="mi-tracing-line rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
            05 · Pass-Margin &amp; Milestones
          </div>
          <h4 className="text-[13.5px] font-bold text-[var(--color-txt)]">
            Safety Buffer &amp; Target Gaps
          </h4>

          <div className="mt-2 flex items-center justify-between rounded-[9px] bg-[var(--color-surf-2)] px-3 py-2">
            <span className="text-[11.5px] font-semibold text-[var(--color-txt-2)]">
              Buffer vs Pass
            </span>
            <span
              className={`font-mono-num text-[14px] font-bold ${
                analytics.passMargin.marginOn20 >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {analytics.passMargin.marginOn20 >= 0 ? '+' : ''}
              {formatScore(scaleFrom20(analytics.passMargin.marginOn20, scale))}
            </span>
          </div>

          <div className="mt-3 space-y-1.5">
            {analytics.passMargin.milestones.map((m) => (
              <div
                key={m.label}
                className="flex items-center justify-between rounded-[7px] border border-[var(--color-border)] px-2.5 py-1.5 text-[11.5px]"
              >
                <span className="font-semibold text-[var(--color-txt)]">
                  {m.label} ({formatScore(scaleFrom20(m.targetOn20, scale))})
                </span>
                {m.achieved ? (
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                    <AppIcon name="check" size={12} /> Achieved
                  </span>
                ) : (
                  <span className="font-mono-num text-[var(--color-txt-2)]">
                    +{formatScore(scaleFrom20(m.gapOn20, scale))} needed
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: (6) Peer Benchmark & Percentile + (7) Attendance–Performance & Study Momentum */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 6. Peer Benchmark & Privacy-Safe Percentile */}
        <div className="mi-tracing-line rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                06 · Peer Benchmark &amp; Percentile
              </div>
              <h4 className="text-[13.5px] font-bold text-[var(--color-txt)]">
                Standing vs Class Range
              </h4>
            </div>
            {analytics.peerBenchmark.percentileTopPct !== null && (
              <span className="rounded-full bg-blue-500/15 px-2.5 py-0.5 font-mono-num text-[11px] font-bold text-blue-700 dark:text-blue-300">
                Top {analytics.peerBenchmark.percentileTopPct}% (P
                {analytics.peerBenchmark.percentileRank})
              </span>
            )}
          </div>

          {!analytics.peerBenchmark.hasPeerBenchmarks ? (
            <p className="py-4 text-[12px] text-[var(--color-muted)]">
              Class benchmark data is available once class results are tabulated and published.
            </p>
          ) : (
            <div className="space-y-2.5">
              {analytics.peerBenchmark.deltaVsClassAvgOn20 !== null && (
                <div className="rounded-[9px] bg-[var(--color-surf-2)] px-3 py-2 text-[12px]">
                  Overall average is{' '}
                  <strong
                    className={
                      analytics.peerBenchmark.deltaVsClassAvgOn20 >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }
                  >
                    {analytics.peerBenchmark.deltaVsClassAvgOn20 >= 0 ? '+' : ''}
                    {formatScore(
                      scaleFrom20(
                        analytics.peerBenchmark.deltaVsClassAvgOn20,
                        scale,
                      ),
                    )}
                  </strong>{' '}
                  vs class average ({analytics.peerBenchmark.aboveClassAvgSubjects}/
                  {analytics.peerBenchmark.subjectBenchmarks.length} subjects above
                  average).
                </div>
              )}

              {analytics.peerBenchmark.subjectBenchmarks.slice(0, 5).map((b) => {
                const minPct = (b.classMinOn20 / 20) * 100;
                const maxPct = (b.classMaxOn20 / 20) * 100;
                const avgPct = (b.classAvgOn20 / 20) * 100;
                const stuPct = (b.studentOn20 / 20) * 100;
                return (
                  <div key={b.subject} className="space-y-1">
                    <div className="flex justify-between text-[11.5px]">
                      <span className="font-semibold text-[var(--color-txt)]">
                        {b.subject}
                      </span>
                      <span className="font-mono-num text-[var(--color-txt-2)]">
                        You {formatScore(scaleFrom20(b.studentOn20, scale))} · Avg{' '}
                        {formatScore(scaleFrom20(b.classAvgOn20, scale))}
                      </span>
                    </div>
                    <div className="relative h-2.5 rounded-full bg-[var(--color-surf-2)]">
                      {/* Class min–max range bar */}
                      <span
                        className="absolute top-0.5 bottom-0.5 rounded-full bg-slate-400/35"
                        style={{
                          left: `${minPct}%`,
                          width: `${Math.max(2, maxPct - minPct)}%`,
                        }}
                      />
                      {/* Class avg tick */}
                      <span
                        className="absolute top-0 bottom-0 w-[2px] bg-amber-500"
                        style={{ left: `${avgPct}%` }}
                      />
                      {/* Student dot */}
                      <span
                        className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--color-surf)] bg-[var(--color-primary)]"
                        style={{ left: `${stuPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 7. Attendance–Performance & Study Momentum */}
        <div className="mi-tracing-line rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                07 · Attendance &amp; Study Momentum
              </div>
              <h4 className="text-[13.5px] font-bold text-[var(--color-txt)]">
                Presence &amp; Action Plan
              </h4>
            </div>
            <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-txt)]">
              Attendance: {analytics.attendanceMomentum.attendanceRisk}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-[9px] bg-[var(--color-surf-2)]/70 p-2.5 text-center">
            <div>
              <div className="text-[10px] text-[var(--color-muted)]">
                Presence Rate
              </div>
              <div className="font-mono-num text-[14px] font-bold text-[var(--color-txt)]">
                {analytics.attendanceMomentum.totalSessions > 0
                  ? `${analytics.attendanceMomentum.attendanceRatePct}%`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--color-muted)]">
                Improving Subj
              </div>
              <div className="font-mono-num text-[14px] font-bold text-emerald-600 dark:text-emerald-400">
                {analytics.attendanceMomentum.improvingSubjectsCount}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--color-muted)]">
                Declining Subj
              </div>
              <div className="font-mono-num text-[14px] font-bold text-rose-600 dark:text-rose-400">
                {analytics.attendanceMomentum.decliningSubjectsCount}
              </div>
            </div>
          </div>

          <div className="mt-3 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-muted)]">
              Data-Driven Study Priorities
            </div>
            {analytics.attendanceMomentum.actionPriorities.length === 0 ? (
              <p className="text-[12px] text-emerald-700 dark:text-emerald-300">
                All evaluated subjects are at 14/20 or above — focus on maintaining distinction consistency.
              </p>
            ) : (
              analytics.attendanceMomentum.actionPriorities.map((p) => (
                <div
                  key={p.subject}
                  className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/50 px-3 py-2 text-[11.5px]"
                >
                  <div className="font-bold text-[var(--color-txt)]">
                    {p.subject}
                  </div>
                  <div className="text-[var(--color-txt-2)]">{p.reason}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
