/**
 * Seven Meaningful Student Analytics Engine.
 *
 * All 7 analytical dimensions are computed strictly from real student marks,
 * coefficients, class benchmarks, and attendance records — zero fabricated data.
 */

import {
  round2,
  type PeriodTrendPoint,
  type StudentReportData,
} from './academicAnalytics';

export interface ProgressionForecastAnalytics {
  evaluatedPeriods: number;
  points: PeriodTrendPoint[];
  slopePerPeriod: number;
  projectedNextOn20: number | null;
  direction: 'rising' | 'steady' | 'declining' | 'insufficient_data';
  bestPeriodLabel: string | null;
  bestPeriodAvgOn20: number | null;
}

export interface MasteryRadarAxis {
  subject: string;
  shortLabel: string;
  scoreOn20: number;
  classAvgOn20: number | null;
  passThresholdOn20: number;
}

export interface MasteryRadarAnalytics {
  axes: MasteryRadarAxis[];
  masteryCount: number; // >= 14/20
  proficientCount: number; // 10..13.99/20
  developingCount: number; // < 10/20
  balanceNote: string;
}

export interface CoefficientImpactRow {
  subject: string;
  coefficient: number;
  scoreOn20: number;
  /** Exact weighted points contributed toward the overall /20 average. */
  averageContributionOn20: number;
  /** Share of total weight (%). */
  weightSharePct: number;
  /** How much the overall average rises if this subject improves by +2/20. */
  liftPer2PointsOn20: number;
  headroomOn20: number;
  leverageScore: number;
}

export interface CoefficientImpactAnalytics {
  rows: CoefficientImpactRow[];
  highestLeverageSubject: CoefficientImpactRow | null;
  topContributorSubject: CoefficientImpactRow | null;
}

export interface ConsistencyAnalytics {
  stdDevOn20: number;
  spreadOn20: number;
  coefficientOfVariationPct: number;
  reliabilityIndex: number; // 0..100
  profile: 'Highly Consistent' | 'Balanced' | 'Specialized' | 'Needs Stabilization' | 'Insufficient Data';
  strongestSubject: string | null;
  weakestSubject: string | null;
}

export interface MarginTargetStep {
  label: string;
  targetOn20: number;
  achieved: boolean;
  gapOn20: number;
  weightedPointsNeeded: number;
}

export interface PassMarginAnalytics {
  passThresholdOn20: number;
  marginOn20: number;
  riskTier: 'Safe / High Distinction' | 'Comfortable' | 'Borderline' | 'At Risk';
  subjectMargins: Array<{
    subject: string;
    scoreOn20: number;
    marginOn20: number;
    passed: boolean;
  }>;
  milestones: MarginTargetStep[];
}

export interface PeerBenchmarkAnalytics {
  hasPeerBenchmarks: boolean;
  percentileTopPct: number | null; // e.g., 15 => "Top 15%"
  percentileRank: number | null; // e.g., 85th percentile
  deltaVsClassAvgOn20: number | null;
  aboveClassAvgSubjects: number;
  subjectBenchmarks: Array<{
    subject: string;
    studentOn20: number;
    classMinOn20: number;
    classAvgOn20: number;
    classMaxOn20: number;
    deltaVsAvgOn20: number;
  }>;
}

export interface AttendanceMomentumAnalytics {
  attendanceRatePct: number;
  totalSessions: number;
  unexcusedAbsences: number;
  attendanceRisk: 'Strong' | 'Watch' | 'Critical' | 'No Records';
  improvingSubjectsCount: number;
  decliningSubjectsCount: number;
  steadySubjectsCount: number;
  actionPriorities: Array<{
    subject: string;
    reason: string;
    potentialGainOn20: number;
  }>;
}

export interface StudentSevenAnalyticsBundle {
  progression: ProgressionForecastAnalytics;
  masteryRadar: MasteryRadarAnalytics;
  coefficientImpact: CoefficientImpactAnalytics;
  consistency: ConsistencyAnalytics;
  passMargin: PassMarginAnalytics;
  peerBenchmark: PeerBenchmarkAnalytics;
  attendanceMomentum: AttendanceMomentumAnalytics;
}

function shortSubjectName(name: string): string {
  const clean = name.trim();
  if (clean.length <= 12) return clean;
  const words = clean.split(/\s+/);
  if (words.length >= 2) {
    return words
      .map((w, idx) => (idx === 0 ? w.slice(0, 6) : w.slice(0, 4)))
      .join(' ')
      .slice(0, 12);
  }
  return clean.slice(0, 11) + '…';
}

export function computeStudentSevenAnalytics(params: {
  report: StudentReportData;
  trendPoints: PeriodTrendPoint[];
  classAverageOn20?: number | null;
}): StudentSevenAnalyticsBundle {
  const { report, trendPoints, classAverageOn20 = null } = params;
  const subjects = report.subjects;
  const passThreshold = report.passThresholdOn20 || 10;

  // ── 1. Longitudinal Progression & OLS Trajectory Forecast ────────────────
  const activeTrend = trendPoints.filter((p) => p.evaluatedCount > 0);
  let slope = 0;
  let projectedNextOn20: number | null = null;
  let direction: ProgressionForecastAnalytics['direction'] = 'insufficient_data';

  if (activeTrend.length >= 2) {
    const n = activeTrend.length;
    const xs = activeTrend.map((_, i) => i + 1);
    const ys = activeTrend.map((p) => p.averageOn20);
    const meanX = xs.reduce((a, b) => a + b, 0) / n;
    const meanY = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (xs[i] - meanX) * (ys[i] - meanY);
      den += (xs[i] - meanX) ** 2;
    }
    slope = den > 0 ? round2(num / den) : 0;
    const intercept = meanY - slope * meanX;
    projectedNextOn20 = round2(
      Math.max(0, Math.min(20, intercept + slope * (n + 1))),
    );
    direction =
      slope >= 0.35 ? 'rising' : slope <= -0.35 ? 'declining' : 'steady';
  } else if (activeTrend.length === 1) {
    projectedNextOn20 = activeTrend[0].averageOn20;
    direction = 'steady';
  }

  let bestPeriod: PeriodTrendPoint | null = null;
  for (const pt of activeTrend) {
    if (!bestPeriod || pt.averageOn20 > bestPeriod.averageOn20) {
      bestPeriod = pt;
    }
  }

  const progression: ProgressionForecastAnalytics = {
    evaluatedPeriods: activeTrend.length,
    points: trendPoints,
    slopePerPeriod: slope,
    projectedNextOn20,
    direction,
    bestPeriodLabel: bestPeriod?.shortLabel ?? null,
    bestPeriodAvgOn20: bestPeriod?.averageOn20 ?? null,
  };

  // ── 2. Subject Mastery Radar Profile ─────────────────────────────────────
  const axes: MasteryRadarAxis[] = subjects.map((s) => ({
    subject: s.subject,
    shortLabel: shortSubjectName(s.subject),
    scoreOn20: s.scoreOn20,
    classAvgOn20: s.classAvgOn20,
    passThresholdOn20: passThreshold,
  }));
  const masteryCount = subjects.filter((s) => s.scoreOn20 >= 14).length;
  const proficientCount = subjects.filter(
    (s) => s.scoreOn20 >= passThreshold && s.scoreOn20 < 14,
  ).length;
  const developingCount = subjects.filter(
    (s) => s.scoreOn20 < passThreshold,
  ).length;

  const balanceNote =
    subjects.length === 0
      ? 'No subjects evaluated yet.'
      : developingCount === 0 && masteryCount >= Math.ceil(subjects.length / 2)
        ? 'Broad mastery across the curriculum with zero subjects below pass.'
        : developingCount === 0
          ? 'Solid all-round passing profile; push proficient subjects past 14/20.'
          : `${developingCount} subject${developingCount === 1 ? '' : 's'} below ${passThreshold}/20 need targeted remediation.`;

  const masteryRadar: MasteryRadarAnalytics = {
    axes,
    masteryCount,
    proficientCount,
    developingCount,
    balanceNote,
  };

  // ── 3. Coefficient-Weighted Impact & High-Leverage Subjects ──────────────
  const totalCoef = report.totalCoefficient > 0 ? report.totalCoefficient : 1;
  const impactRows: CoefficientImpactRow[] = subjects
    .map((s) => {
      const weightSharePct = round2((s.coefficient / totalCoef) * 100);
      const averageContributionOn20 = round2(
        (s.scoreOn20 * s.coefficient) / totalCoef,
      );
      const headroomOn20 = round2(Math.max(0, 20 - s.scoreOn20));
      const realisticGain = Math.min(2, headroomOn20);
      const liftPer2PointsOn20 = round2(
        (realisticGain * s.coefficient) / totalCoef,
      );
      // Higher weight + lower current score = highest strategic study leverage
      const leverageScore = round2(
        (s.coefficient / totalCoef) * Math.max(0, 16 - s.scoreOn20),
      );
      return {
        subject: s.subject,
        coefficient: s.coefficient,
        scoreOn20: s.scoreOn20,
        averageContributionOn20,
        weightSharePct,
        liftPer2PointsOn20,
        headroomOn20,
        leverageScore,
      };
    })
    .sort((a, b) => b.averageContributionOn20 - a.averageContributionOn20);

  const highestLeverageSubject =
    [...impactRows].sort((a, b) => b.leverageScore - a.leverageScore)[0] ?? null;

  const coefficientImpact: CoefficientImpactAnalytics = {
    rows: impactRows,
    highestLeverageSubject,
    topContributorSubject: impactRows[0] ?? null,
  };

  // ── 4. Consistency, Volatility & Reliability Index ───────────────────────
  const scores = subjects.map((s) => s.scoreOn20);
  const mean =
    scores.length > 0
      ? scores.reduce((a, b) => a + b, 0) / scores.length
      : 0;
  const variance =
    scores.length > 1
      ? scores.reduce((acc, v) => acc + (v - mean) ** 2, 0) / scores.length
      : 0;
  const stdDevOn20 = round2(Math.sqrt(variance));
  const spreadOn20 =
    scores.length > 0
      ? round2(Math.max(...scores) - Math.min(...scores))
      : 0;
  const cvPct = mean > 0 ? round2((stdDevOn20 / mean) * 100) : 0;
  const reliabilityIndex =
    scores.length === 0
      ? 0
      : Math.max(0, Math.min(100, Math.round(100 - stdDevOn20 * 14)));

  const sortedByScore = [...subjects].sort((a, b) => b.scoreOn20 - a.scoreOn20);
  const profile: ConsistencyAnalytics['profile'] =
    scores.length < 2
      ? 'Insufficient Data'
      : stdDevOn20 <= 1.5
        ? 'Highly Consistent'
        : stdDevOn20 <= 2.8
          ? 'Balanced'
          : stdDevOn20 <= 4.2
            ? 'Specialized'
            : 'Needs Stabilization';

  const consistency: ConsistencyAnalytics = {
    stdDevOn20,
    spreadOn20,
    coefficientOfVariationPct: cvPct,
    reliabilityIndex,
    profile,
    strongestSubject: sortedByScore[0]?.subject ?? null,
    weakestSubject: sortedByScore[sortedByScore.length - 1]?.subject ?? null,
  };

  // ── 5. Pass-Margin & Target Sensitivity Gauge ────────────────────────────
  const marginOn20 = round2(report.averageOn20 - passThreshold);
  const riskTier: PassMarginAnalytics['riskTier'] =
    report.averageOn20 >= 14
      ? 'Safe / High Distinction'
      : report.averageOn20 >= passThreshold + 1.5
        ? 'Comfortable'
        : report.averageOn20 >= passThreshold
          ? 'Borderline'
          : 'At Risk';

  const milestones: MarginTargetStep[] = [
    { label: 'Pass Threshold', targetOn20: passThreshold },
    { label: 'Encouragement', targetOn20: 12 },
    { label: 'Honour Roll', targetOn20: 14 },
    { label: 'Distinction', targetOn20: 16 },
  ].map((m) => {
    const gap = round2(Math.max(0, m.targetOn20 - report.averageOn20));
    return {
      label: m.label,
      targetOn20: m.targetOn20,
      achieved: report.subjects.length > 0 && report.averageOn20 >= m.targetOn20,
      gapOn20: gap,
      weightedPointsNeeded: round2(gap * totalCoef),
    };
  });

  const passMargin: PassMarginAnalytics = {
    passThresholdOn20: passThreshold,
    marginOn20,
    riskTier,
    subjectMargins: subjects
      .map((s) => ({
        subject: s.subject,
        scoreOn20: s.scoreOn20,
        marginOn20: round2(s.scoreOn20 - passThreshold),
        passed: s.passed,
      }))
      .sort((a, b) => a.marginOn20 - b.marginOn20),
    milestones,
  };

  // ── 6. Peer Benchmark & Privacy-Safe Percentile Standing ─────────────────
  const subjectBenchmarks = subjects
    .filter(
      (s) =>
        s.classAvgOn20 !== null &&
        s.classMinOn20 !== null &&
        s.classMaxOn20 !== null,
    )
    .map((s) => ({
      subject: s.subject,
      studentOn20: s.scoreOn20,
      classMinOn20: s.classMinOn20!,
      classAvgOn20: s.classAvgOn20!,
      classMaxOn20: s.classMaxOn20!,
      deltaVsAvgOn20: round2(s.scoreOn20 - s.classAvgOn20!),
    }));

  const hasPeerBenchmarks =
    subjectBenchmarks.length > 0 ||
    (report.rank !== null && report.totalRankedStudents > 0);

  let percentileTopPct: number | null = null;
  let percentileRank: number | null = null;
  if (report.rank !== null && report.totalRankedStudents > 0) {
    percentileTopPct = Math.max(
      1,
      Math.round((report.rank / report.totalRankedStudents) * 100),
    );
    percentileRank = Math.max(
      1,
      Math.min(
        99,
        Math.round(
          ((report.totalRankedStudents - report.rank + 1) /
            report.totalRankedStudents) *
            100,
        ),
      ),
    );
  }

  const resolvedClassAvg =
    classAverageOn20 ??
    report.record?.published_snapshot?.classAverageOn20 ??
    null;

  const peerBenchmark: PeerBenchmarkAnalytics = {
    hasPeerBenchmarks,
    percentileTopPct,
    percentileRank,
    deltaVsClassAvgOn20:
      resolvedClassAvg !== null && subjects.length > 0
        ? round2(report.averageOn20 - resolvedClassAvg)
        : null,
    aboveClassAvgSubjects: subjectBenchmarks.filter(
      (b) => b.deltaVsAvgOn20 >= 0,
    ).length,
    subjectBenchmarks,
  };

  // ── 7. Attendance–Performance Correlation & Study Momentum ───────────────
  const att = report.attendance;
  const attendanceRisk: AttendanceMomentumAnalytics['attendanceRisk'] =
    att.total === 0
      ? 'No Records'
      : att.ratePct >= 90 && att.absent <= 2
        ? 'Strong'
        : att.ratePct >= 75
          ? 'Watch'
          : 'Critical';

  let improvingSubjectsCount = 0;
  let decliningSubjectsCount = 0;
  let steadySubjectsCount = 0;
  for (const s of subjects) {
    if (s.deltaOn20 === null) continue;
    if (s.deltaOn20 > 0.25) improvingSubjectsCount++;
    else if (s.deltaOn20 < -0.25) decliningSubjectsCount++;
    else steadySubjectsCount++;
  }

  const actionPriorities = [...impactRows]
    .filter((r) => r.scoreOn20 < 14)
    .sort((a, b) => b.leverageScore - a.leverageScore)
    .slice(0, 3)
    .map((r) => ({
      subject: r.subject,
      reason:
        r.scoreOn20 < passThreshold
          ? `Below pass (${r.scoreOn20}/20) with weight ${r.coefficient} (${r.weightSharePct}% of average)`
          : `High-leverage subject (weight ${r.coefficient}) — +2 pts adds +${r.liftPer2PointsOn20}/20 overall`,
      potentialGainOn20: r.liftPer2PointsOn20,
    }));

  const attendanceMomentum: AttendanceMomentumAnalytics = {
    attendanceRatePct: att.ratePct,
    totalSessions: att.total,
    unexcusedAbsences: att.absent,
    attendanceRisk,
    improvingSubjectsCount,
    decliningSubjectsCount,
    steadySubjectsCount,
    actionPriorities,
  };

  return {
    progression,
    masteryRadar,
    coefficientImpact,
    consistency,
    passMargin,
    peerBenchmark,
    attendanceMomentum,
  };
}
