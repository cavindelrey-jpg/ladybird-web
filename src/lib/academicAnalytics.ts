import type {
  AttendanceRecord,
  SchoolMarkRecord,
  StudentRosterRecord,
} from '../api/schoolApi';
import {
  areWeightingConfigsComparable,
  getSubjectWeightFromResolved,
  resolveClassWeighting,
  type ClassWeightingProfile,
  type ResolvedWeightingConfig,
  type SubjectCoefficientConfig,
} from './weightingEngine';

export type {
  ClassLevelTier,
  ClassWeightingProfile,
  ResolvedWeightingConfig,
  SubjectCoefficientConfig,
  WeightingMethod,
} from './weightingEngine';

// ─── Academic Sequences, Terms & Periods ────────────────────────────────────

export type CanonicalSequenceKey =
  | 't1s1'
  | 't1s2'
  | 't2s1'
  | 't2s2'
  | 't3s1'
  | 't3s2';

export type TermKey = 'term1' | 'term2' | 'term3';

export type ReportPeriodMode = 'sequence' | 'term' | 'annual';

export type ReportPeriodKey = CanonicalSequenceKey | TermKey | 'annual';

export type GradeScale = '20' | '100';

export type ReportWorkflowStatus =
  | 'draft'
  | 'validated'
  | 'approved'
  | 'published'
  | 'amended';

export interface SequenceDefinition {
  key: CanonicalSequenceKey;
  legacyKeys: string[];
  term: TermKey;
  termNumber: 1 | 2 | 3;
  sequenceNumber: 1 | 2 | 3 | 4 | 5 | 6;
  shortLabel: string;
  label: string;
  termLabel: string;
}

export const CANONICAL_SEQUENCES: SequenceDefinition[] = [
  {
    key: 't1s1',
    legacyKeys: ['t1s1', 's1', 'seq1'],
    term: 'term1',
    termNumber: 1,
    sequenceNumber: 1,
    shortLabel: 'Seq 1',
    label: 'Term 1 — Sequence 1',
    termLabel: 'First Term',
  },
  {
    key: 't1s2',
    legacyKeys: ['t1s2', 's2', 'seq2'],
    term: 'term1',
    termNumber: 1,
    sequenceNumber: 2,
    shortLabel: 'Seq 2',
    label: 'Term 1 — Sequence 2',
    termLabel: 'First Term',
  },
  {
    key: 't2s1',
    legacyKeys: ['t2s1', 't2s3', 's3', 'seq3'],
    term: 'term2',
    termNumber: 2,
    sequenceNumber: 3,
    shortLabel: 'Seq 3',
    label: 'Term 2 — Sequence 3',
    termLabel: 'Second Term',
  },
  {
    key: 't2s2',
    legacyKeys: ['t2s2', 't2s4', 's4', 'seq4'],
    term: 'term2',
    termNumber: 2,
    sequenceNumber: 4,
    shortLabel: 'Seq 4',
    label: 'Term 2 — Sequence 4',
    termLabel: 'Second Term',
  },
  {
    key: 't3s1',
    legacyKeys: ['t3s1', 't3s5', 's5', 'seq5'],
    term: 'term3',
    termNumber: 3,
    sequenceNumber: 5,
    shortLabel: 'Seq 5',
    label: 'Term 3 — Sequence 5',
    termLabel: 'Third Term',
  },
  {
    key: 't3s2',
    legacyKeys: ['t3s2', 't3s6', 's6', 'seq6'],
    term: 'term3',
    termNumber: 3,
    sequenceNumber: 6,
    shortLabel: 'Seq 6',
    label: 'Term 3 — Sequence 6',
    termLabel: 'Third Term',
  },
];

export const TERM_DEFINITIONS: Array<{
  key: TermKey;
  label: string;
  shortLabel: string;
  sequences: [CanonicalSequenceKey, CanonicalSequenceKey];
}> = [
  {
    key: 'term1',
    label: 'First Term (Seq 1 & Seq 2)',
    shortLabel: 'Term 1',
    sequences: ['t1s1', 't1s2'],
  },
  {
    key: 'term2',
    label: 'Second Term (Seq 3 & Seq 4)',
    shortLabel: 'Term 2',
    sequences: ['t2s1', 't2s2'],
  },
  {
    key: 'term3',
    label: 'Third Term (Seq 5 & Seq 6)',
    shortLabel: 'Term 3',
    sequences: ['t3s1', 't3s2'],
  },
];

const SEQUENCE_ALIAS_MAP: Record<string, CanonicalSequenceKey> = {};
for (const def of CANONICAL_SEQUENCES) {
  SEQUENCE_ALIAS_MAP[def.key] = def.key;
  for (const alias of def.legacyKeys) {
    SEQUENCE_ALIAS_MAP[alias] = def.key;
  }
}

export function normalizeSequenceKey(raw: string): CanonicalSequenceKey {
  const cleaned = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return SEQUENCE_ALIAS_MAP[cleaned] ?? 't1s1';
}

export function getSequenceDefinition(key: string): SequenceDefinition {
  const canonical = normalizeSequenceKey(key);
  return (
    CANONICAL_SEQUENCES.find((s) => s.key === canonical) ??
    CANONICAL_SEQUENCES[0]
  );
}

export function getPreviousSequence(
  key: CanonicalSequenceKey,
): CanonicalSequenceKey | null {
  const idx = CANONICAL_SEQUENCES.findIndex((s) => s.key === key);
  return idx > 0 ? CANONICAL_SEQUENCES[idx - 1].key : null;
}

export function getPreviousTerm(term: TermKey): TermKey | null {
  if (term === 'term2') return 'term1';
  if (term === 'term3') return 'term2';
  return null;
}

export function getPeriodLabel(periodKey: ReportPeriodKey): string {
  if (periodKey === 'annual') return 'Annual Cumulative Report Card';
  const term = TERM_DEFINITIONS.find((t) => t.key === periodKey);
  if (term) return term.label;
  return getSequenceDefinition(periodKey).label;
}

export function getPeriodShortLabel(periodKey: ReportPeriodKey): string {
  if (periodKey === 'annual') return 'Annual';
  const term = TERM_DEFINITIONS.find((t) => t.key === periodKey);
  if (term) return term.shortLabel;
  return getSequenceDefinition(periodKey).shortLabel;
}

// ─── Grading Scale, Formatting & Appreciation (Cameroon / CFPMI /20) ────────

export type LetterGrade = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export interface GradeBandInfo {
  grade: LetterGrade;
  minOn20: number;
  maxOn20: number;
  appreciation: string;
  standing: string;
  tone: 'emerald' | 'blue' | 'teal' | 'amber' | 'orange' | 'rose';
}

export const CFPMI_GRADE_BANDS: GradeBandInfo[] = [
  {
    grade: 'A',
    minOn20: 16,
    maxOn20: 20,
    appreciation: 'Excellent',
    standing: 'Honour Roll — Distinction',
    tone: 'emerald',
  },
  {
    grade: 'B',
    minOn20: 14,
    maxOn20: 15.99,
    appreciation: 'Very Good',
    standing: 'Honour Roll — Very Good',
    tone: 'blue',
  },
  {
    grade: 'C',
    minOn20: 12,
    maxOn20: 13.99,
    appreciation: 'Good',
    standing: 'Encouragement',
    tone: 'teal',
  },
  {
    grade: 'D',
    minOn20: 10,
    maxOn20: 11.99,
    appreciation: 'Fair / Pass',
    standing: 'Satisfactory Pass',
    tone: 'amber',
  },
  {
    grade: 'E',
    minOn20: 8,
    maxOn20: 9.99,
    appreciation: 'Weak',
    standing: 'Academic Warning',
    tone: 'orange',
  },
  {
    grade: 'F',
    minOn20: 0,
    maxOn20: 7.99,
    appreciation: 'Needs Support',
    standing: 'Academic Probation',
    tone: 'rose',
  },
];

export const PASS_MARK_ON_20 = 10;

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Formats marks precisely without rounding 6.5 -> 7, stripping redundant trailing zeroes.
 */
export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const rounded = round2(value);
  if (Math.abs(rounded - Math.round(rounded)) < 0.001) {
    return String(Math.round(rounded));
  }
  const fixed = rounded.toFixed(2);
  return fixed.endsWith('0') ? fixed.slice(0, -1) : fixed;
}

export function normalizeScoreTo20(score: number, maxScore: number): number {
  if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0) {
    return 0;
  }
  const clamped = Math.max(0, Math.min(score, maxScore));
  return round2((clamped / maxScore) * 20);
}

export function scaleFrom20(scoreOn20: number, scale: GradeScale): number {
  return scale === '100' ? round2(scoreOn20 * 5) : round2(scoreOn20);
}

export function resolveGradeBand(scoreOn20: number): GradeBandInfo {
  const safe = Math.max(0, Math.min(20, round2(scoreOn20)));
  for (const band of CFPMI_GRADE_BANDS) {
    if (safe >= band.minOn20) return band;
  }
  return CFPMI_GRADE_BANDS[CFPMI_GRADE_BANDS.length - 1];
}

export function formatOrdinal(rank: number): string {
  if (!Number.isFinite(rank) || rank <= 0) return '—';
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
  switch (rank % 10) {
    case 1:
      return `${rank}st`;
    case 2:
      return `${rank}nd`;
    case 3:
      return `${rank}rd`;
    default:
      return `${rank}th`;
  }
}

export function recommendPromotion(
  averageOn20: number,
  evaluatedSubjects: number,
  passThreshold = PASS_MARK_ON_20,
): PromotionDecision {
  if (evaluatedSubjects === 0) return 'Pending';
  if (averageOn20 >= passThreshold) return 'Promoted';
  if (averageOn20 >= Math.max(0, passThreshold - 1)) return 'Promoted on Trial';
  return 'Repeat';
}

// ─── Workflow, Validation, Snapshot & Report Data Types ─────────────────────

export type ConductRating =
  | 'Excellent'
  | 'Very Good'
  | 'Good'
  | 'Fair'
  | 'Needs Improvement';

export type PromotionDecision =
  | 'Promoted'
  | 'Promoted on Trial'
  | 'Repeat'
  | 'Pending';

export interface ValidationIssue {
  code:
    | 'no_marks'
    | 'missing_required_subject'
    | 'missing_class_subject'
    | 'unconfigured_weighting'
    | 'unweighted_subject';
  severity: 'error' | 'warning';
  message: string;
}

export interface SubjectReportRow {
  subject: string;
  category: string;
  coefficient: number;
  isWeightExplicit: boolean;
  teacherName: string;
  teacherRemark: string;
  /** Primary evaluated mark for the selected period, normalized out of 20. */
  scoreOn20: number;
  /** Original raw mark & denominator preserved intact. */
  rawScore: number | null;
  rawMaxScore: number | null;
  /** Sequence breakdown for Term report cards (normalized /20). */
  seq1On20: number | null;
  seq2On20: number | null;
  /** Term breakdown for Annual report cards (normalized /20). */
  term1On20: number | null;
  term2On20: number | null;
  term3On20: number | null;
  /** scoreOn20 * coefficient */
  weightedScore: number;
  grade: LetterGrade;
  appreciation: string;
  tone: GradeBandInfo['tone'];
  passed: boolean;
  subjectRank: number | null;
  subjectEvaluatedCount: number;
  classAvgOn20: number | null;
  classMinOn20: number | null;
  classMaxOn20: number | null;
  previousScoreOn20: number | null;
  deltaOn20: number | null;
}

export interface StudentAttendanceSummary {
  present: number;
  absent: number;
  late: number;
  excused: number;
  total: number;
  ratePct: number;
}

export interface ReportCardSnapshot {
  capturedAt: string;
  versionNumber: number;
  studentId: string;
  studentName: string;
  matricule: string;
  classLevel: string;
  gender: string;
  periodKey: ReportPeriodKey;
  academicYear: string;
  classTeacherName: string;
  weightingLabel: string;
  weightingSignature: string;
  passThresholdOn20: number;
  subjects: SubjectReportRow[];
  totalCoefficient: number;
  totalWeightedScore: number;
  averageOn20: number;
  averagePct: number;
  grade: LetterGrade;
  appreciation: string;
  standing: string;
  tone: GradeBandInfo['tone'];
  passed: boolean;
  rank: number | null;
  totalRankedStudents: number;
  classAverageOn20: number | null;
  classHighestOn20: number | null;
  classLowestOn20: number | null;
  subjectsPassed: number;
  subjectsFailed: number;
  attendance: StudentAttendanceSummary;
  conductRating: ConductRating;
  promotionDecision: PromotionDecision;
  classMasterRemark: string;
  principalRemark: string;
}

export interface ReportCardRecord {
  id?: string;
  school_id: string;
  student_id: string;
  class_level: string;
  period_key: string;
  academic_year: string;
  workflow_status: ReportWorkflowStatus;
  version_number: number;
  is_complete: boolean;
  validation_issues: ValidationIssue[];
  class_teacher_name: string;
  class_master_remark: string;
  principal_remark: string;
  conduct_rating: ConductRating;
  promotion_decision: PromotionDecision;
  weighting_profile_label: string;
  published_snapshot: ReportCardSnapshot | null;
  validated_by?: string | null;
  validated_at?: string | null;
  approved_by?: string | null;
  approved_by_name?: string;
  approved_at?: string | null;
  published_by?: string | null;
  published_by_name?: string;
  published_at: string | null;
  last_amended_by?: string | null;
  last_amended_by_name?: string;
  last_amended_at?: string | null;
  last_amendment_reason?: string;
  updated_at?: string;
}

export interface ReportCardAmendmentRecord {
  id: string;
  report_card_id: string | null;
  school_id: string;
  student_id: string;
  class_level: string;
  period_key: string;
  academic_year: string;
  version_number: number;
  previous_snapshot: ReportCardSnapshot;
  amended_snapshot: ReportCardSnapshot;
  reason: string;
  amended_by: string | null;
  amended_by_name: string;
  amended_at: string;
}

export interface StudentReportData {
  studentId: string;
  studentName: string;
  matricule: string;
  classLevel: string;
  gender: string;
  email: string;
  periodKey: ReportPeriodKey;
  academicYear: string;
  classTeacherName: string;
  weightingLabel: string;
  weightingSignature: string;
  isWeightingConfigured: boolean;
  passThresholdOn20: number;
  subjects: SubjectReportRow[];
  totalCoefficient: number;
  totalWeightedScore: number;
  averageOn20: number;
  averagePct: number;
  previousAverageOn20: number | null;
  deltaOn20: number | null;
  grade: LetterGrade;
  appreciation: string;
  standing: string;
  tone: GradeBandInfo['tone'];
  passed: boolean;
  isHonourRoll: boolean;
  isAtRisk: boolean;
  subjectsPassed: number;
  subjectsFailed: number;
  rank: number | null;
  totalRankedStudents: number;
  autoPromotion: PromotionDecision;
  attendance: StudentAttendanceSummary;
  /** Validation & completeness state for the release gate. */
  isComplete: boolean;
  missingSubjects: string[];
  validationIssues: ValidationIssue[];
  /** Workflow record from DB (draft / validated / approved / published / amended). */
  record: ReportCardRecord | null;
  workflowStatus: ReportWorkflowStatus;
  /** True when live marks diverged from the frozen published snapshot. */
  hasDriftFromPublished: boolean;
  /** True when the rendered data came from the immutable historical snapshot. */
  isFrozenSnapshot: boolean;
}

export interface SubjectChampionEntry {
  subject: string;
  scoreOn20: number;
  students: Array<{
    studentId: string;
    studentName: string;
    classLevel: string;
    matricule: string;
  }>;
}

export interface SubjectAnalyticsRow {
  subject: string;
  category: string;
  coefficient: number;
  teacherName: string;
  evaluatedCount: number;
  averageOn20: number;
  highestOn20: number;
  lowestOn20: number;
  passCount: number;
  failCount: number;
  passRatePct: number;
  grade: LetterGrade;
  riskLevel: 'strong' | 'moderate' | 'attention';
  bestPerformers: Array<{
    studentId: string;
    studentName: string;
    classLevel: string;
    scoreOn20: number;
  }>;
}

export interface GradeDistributionBucket {
  grade: LetterGrade;
  label: string;
  rangeLabel: string;
  count: number;
  percentage: number;
  tone: GradeBandInfo['tone'];
}

export interface PeriodTrendPoint {
  periodKey: ReportPeriodKey;
  label: string;
  shortLabel: string;
  averageOn20: number;
  passRatePct: number;
  evaluatedCount: number;
}

export interface ClassPerformanceMetrics {
  totalRosterStudents: number;
  evaluatedStudents: number;
  averageOn20: number;
  averagePct: number;
  medianOn20: number;
  stdDevOn20: number;
  highestOn20: number;
  lowestOn20: number;
  passCount: number;
  failCount: number;
  passRatePct: number;
  failRatePct: number;
  aboveThresholdCount: number;
  passThresholdOn20: number;
  honourRollCount: number;
  atRiskCount: number;
  gradeDistribution: GradeDistributionBucket[];
}

export interface ClassValidationSummary {
  totalStudents: number;
  completeCount: number;
  incompleteCount: number;
  ungradedCount: number;
  approvedCount: number;
  publishedCount: number;
  driftedCount: number;
  weightingConfigured: boolean;
  canApproveAny: boolean;
  canPublishAny: boolean;
  blockingReasons: string[];
}

export interface ClassAnalyticsBundle {
  classLevel: string;
  periodKey: ReportPeriodKey;
  academicYear: string;
  weightingConfig: ResolvedWeightingConfig;
  students: StudentReportData[];
  subjectNames: string[];
  subjectAnalytics: SubjectAnalyticsRow[];
  metrics: ClassPerformanceMetrics;
  validationSummary: ClassValidationSummary;
  sequenceTrend: PeriodTrendPoint[];
  termTrend: PeriodTrendPoint[];
  /** Best (1st), 2nd-best, and 3rd-best students in this class (including ties). */
  top3Students: StudentReportData[];
  topPerformers: StudentReportData[];
  mostImproved: StudentReportData[];
  atRiskStudents: StudentReportData[];
  bestInEnglish: SubjectChampionEntry | null;
  bestInMathematics: SubjectChampionEntry | null;
  bestBySubject: SubjectChampionEntry[];
}

export interface ClassComparisonSummary {
  classLevel: string;
  classTierLabel: string;
  weightingLabel: string;
  weightingSignature: string;
  isWeightingConfigured: boolean;
  totalStudents: number;
  evaluatedStudents: number;
  averageOn20: number;
  passRatePct: number;
  failRatePct: number;
  honourRollCount: number;
  atRiskCount: number;
  topStudentName: string | null;
  topStudentAvgOn20: number | null;
  secondStudentName: string | null;
  thirdStudentName: string | null;
}

export interface SchoolAnalyticsSummary {
  periodKey: ReportPeriodKey;
  academicYear: string;
  totalClasses: number;
  totalStudents: number;
  evaluatedStudents: number;
  schoolAverageOn20: number;
  schoolPassRatePct: number;
  schoolFailRatePct: number;
  aboveThresholdCount: number;
  totalHonourRoll: number;
  totalAtRisk: number;
  /** Prevents invalid cross-class comparisons when weighting systems differ. */
  hasIncompatibleWeightingSystems: boolean;
  weightingComparabilityNote: string | null;
  bestPerformingClass: ClassComparisonSummary | null;
  weakestPerformingClass: ClassComparisonSummary | null;
  gradeDistribution: GradeDistributionBucket[];
  classComparisons: ClassComparisonSummary[];
  subjectAnalytics: SubjectAnalyticsRow[];
  bestInEnglish: SubjectChampionEntry | null;
  bestInMathematics: SubjectChampionEntry | null;
  bestBySubject: SubjectChampionEntry[];
  sequenceTrend: PeriodTrendPoint[];
  termTrend: PeriodTrendPoint[];
}

// ─── Snapshot Creation, Hydration & Drift Detection ─────────────────────────

export function createReportCardSnapshot(
  report: StudentReportData,
  classMetrics: ClassPerformanceMetrics | null,
  overrides?: Partial<{
    versionNumber: number;
    classTeacherName: string;
    classMasterRemark: string;
    principalRemark: string;
    conductRating: ConductRating;
    promotionDecision: PromotionDecision;
  }>,
): ReportCardSnapshot {
  return {
    capturedAt: new Date().toISOString(),
    versionNumber: overrides?.versionNumber ?? report.record?.version_number ?? 1,
    studentId: report.studentId,
    studentName: report.studentName,
    matricule: report.matricule,
    classLevel: report.classLevel,
    gender: report.gender,
    periodKey: report.periodKey,
    academicYear: report.academicYear,
    classTeacherName:
      overrides?.classTeacherName ??
      report.record?.class_teacher_name ??
      report.classTeacherName,
    weightingLabel: report.weightingLabel,
    weightingSignature: report.weightingSignature,
    passThresholdOn20: report.passThresholdOn20,
    subjects: report.subjects.map((s) => ({ ...s })),
    totalCoefficient: report.totalCoefficient,
    totalWeightedScore: report.totalWeightedScore,
    averageOn20: report.averageOn20,
    averagePct: report.averagePct,
    grade: report.grade,
    appreciation: report.appreciation,
    standing: report.standing,
    tone: report.tone,
    passed: report.passed,
    rank: report.rank,
    totalRankedStudents: report.totalRankedStudents,
    classAverageOn20: classMetrics ? classMetrics.averageOn20 : null,
    classHighestOn20: classMetrics ? classMetrics.highestOn20 : null,
    classLowestOn20: classMetrics ? classMetrics.lowestOn20 : null,
    subjectsPassed: report.subjectsPassed,
    subjectsFailed: report.subjectsFailed,
    attendance: { ...report.attendance },
    conductRating:
      overrides?.conductRating ?? report.record?.conduct_rating ?? 'Good',
    promotionDecision:
      overrides?.promotionDecision ??
      (report.record?.promotion_decision &&
      report.record.promotion_decision !== 'Pending'
        ? report.record.promotion_decision
        : report.autoPromotion),
    classMasterRemark:
      overrides?.classMasterRemark ?? report.record?.class_master_remark ?? '',
    principalRemark:
      overrides?.principalRemark ?? report.record?.principal_remark ?? '',
  };
}

/**
 * Detects whether live underlying marks/weights have drifted from the frozen
 * historical snapshot issued to the student/parent.
 */
export function hasDriftSinceSnapshot(
  liveReport: Pick<
    StudentReportData,
    'averageOn20' | 'totalWeightedScore' | 'subjects' | 'weightingSignature'
  >,
  snapshot: ReportCardSnapshot | null | undefined,
): boolean {
  if (!snapshot) return false;
  if (round2(liveReport.averageOn20) !== round2(snapshot.averageOn20)) {
    return true;
  }
  if (
    round2(liveReport.totalWeightedScore) !== round2(snapshot.totalWeightedScore)
  ) {
    return true;
  }
  if (liveReport.subjects.length !== snapshot.subjects.length) return true;
  for (let i = 0; i < liveReport.subjects.length; i++) {
    const a = liveReport.subjects[i];
    const b = snapshot.subjects[i];
    if (
      !b ||
      a.subject !== b.subject ||
      round2(a.scoreOn20) !== round2(b.scoreOn20) ||
      round2(a.coefficient) !== round2(b.coefficient)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Hydrates a StudentReportData directly from an immutable published snapshot so
 * released report cards NEVER silently change when underlying marks are edited.
 */
export function hydrateReportFromRecord(
  record: ReportCardRecord,
  fallbackLive?: StudentReportData | null,
): StudentReportData | null {
  const snap = record.published_snapshot;
  if (!snap) return fallbackLive ?? null;

  const drift = fallbackLive ? hasDriftSinceSnapshot(fallbackLive, snap) : false;

  return {
    studentId: snap.studentId,
    studentName: snap.studentName,
    matricule: snap.matricule,
    classLevel: snap.classLevel,
    gender: snap.gender,
    email: fallbackLive?.email ?? '',
    periodKey: snap.periodKey,
    academicYear: snap.academicYear,
    classTeacherName: snap.classTeacherName,
    weightingLabel: snap.weightingLabel,
    weightingSignature: snap.weightingSignature,
    isWeightingConfigured: true,
    passThresholdOn20: snap.passThresholdOn20,
    subjects: snap.subjects,
    totalCoefficient: snap.totalCoefficient,
    totalWeightedScore: snap.totalWeightedScore,
    averageOn20: snap.averageOn20,
    averagePct: snap.averagePct,
    previousAverageOn20: fallbackLive?.previousAverageOn20 ?? null,
    deltaOn20: fallbackLive?.deltaOn20 ?? null,
    grade: snap.grade,
    appreciation: snap.appreciation,
    standing: snap.standing,
    tone: snap.tone,
    passed: snap.passed,
    isHonourRoll: snap.averageOn20 >= 14,
    isAtRisk: snap.averageOn20 < snap.passThresholdOn20,
    subjectsPassed: snap.subjectsPassed,
    subjectsFailed: snap.subjectsFailed,
    rank: snap.rank,
    totalRankedStudents: snap.totalRankedStudents,
    autoPromotion: snap.promotionDecision,
    attendance: snap.attendance,
    isComplete: true,
    missingSubjects: [],
    validationIssues: [],
    record,
    workflowStatus: record.workflow_status,
    hasDriftFromPublished: drift,
    isFrozenSnapshot: true,
  };
}

// ─── Internal Helpers ───────────────────────────────────────────────────────

/**
 * Standard competition ranking (1, 2, 2, 4) for descending numeric values.
 */
export function assignCompetitionRanks<T>(
  items: T[],
  getScore: (item: T) => number,
): Map<T, number> {
  const sorted = [...items].sort((a, b) => getScore(b) - getScore(a));
  const ranks = new Map<T, number>();
  let prevScore: number | null = null;
  let currentRank = 0;

  sorted.forEach((item, index) => {
    const score = round2(getScore(item));
    if (prevScore === null || score < prevScore) {
      currentRank = index + 1;
      prevScore = score;
    }
    ranks.set(item, currentRank);
  });

  return ranks;
}

export function summarizeAttendance(
  records: AttendanceRecord[],
): StudentAttendanceSummary {
  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;
  for (const r of records) {
    if (r.status === 'present') present++;
    else if (r.status === 'absent') absent++;
    else if (r.status === 'late') late++;
    else if (r.status === 'excused') excused++;
  }
  const total = present + absent + late + excused;
  const ratePct =
    total > 0 ? Math.round(((present + late) / total) * 100) : 100;
  return { present, absent, late, excused, total, ratePct };
}

function isEnglishSubject(subjectName: string): boolean {
  const s = subjectName.trim().toLowerCase();
  if (s.includes('literature')) return false;
  return (
    s === 'english' ||
    s === 'english language' ||
    s === 'anglais' ||
    /^english(\s|$)/.test(s)
  );
}

function isMathematicsSubject(subjectName: string): boolean {
  const s = subjectName.trim().toLowerCase();
  if (s.includes('further') || s.includes('additional')) return false;
  return (
    s === 'mathematics' ||
    s === 'maths' ||
    s === 'math' ||
    s === 'mathématiques' ||
    s === 'mathematiques' ||
    /^math(ematics|s)?(\s|$)/.test(s)
  );
}

interface AggregatedSubjectScore {
  subject: string;
  teacherName: string;
  teacherRemark: string;
  scoreOn20: number;
  rawScore: number | null;
  rawMaxScore: number | null;
  seq1On20: number | null;
  seq2On20: number | null;
  term1On20: number | null;
  term2On20: number | null;
  term3On20: number | null;
}

function aggregateStudentSubjectsForPeriod(
  studentMarks: SchoolMarkRecord[],
  periodKey: ReportPeriodKey,
): Map<string, AggregatedSubjectScore> {
  const bySubject = new Map<
    string,
    {
      displayName: string;
      teacherName: string;
      teacherRemark: string;
      bySeq: Map<CanonicalSequenceKey, SchoolMarkRecord>;
    }
  >();

  for (const m of studentMarks) {
    const subjName = m.subject.trim();
    if (!subjName) continue;
    const key = subjName.toLowerCase();
    const seq = normalizeSequenceKey(m.sequence);
    let bucket = bySubject.get(key);
    if (!bucket) {
      bucket = {
        displayName: subjName,
        teacherName: m.teacher_name || '',
        teacherRemark: m.teacher_remark || '',
        bySeq: new Map(),
      };
      bySubject.set(key, bucket);
    }
    if (!bucket.teacherName && m.teacher_name) {
      bucket.teacherName = m.teacher_name;
    }
    if (m.teacher_remark) {
      bucket.teacherRemark = m.teacher_remark;
    }
    bucket.bySeq.set(seq, m);
  }

  const result = new Map<string, AggregatedSubjectScore>();

  for (const [subjKey, bucket] of bySubject.entries()) {
    const getSeqVal = (s: CanonicalSequenceKey): number | null => {
      const rec = bucket.bySeq.get(s);
      return rec ? normalizeScoreTo20(rec.score, rec.max_score) : null;
    };

    const getTermAvg = (term: TermKey): number | null => {
      const def = TERM_DEFINITIONS.find((t) => t.key === term)!;
      const v1 = getSeqVal(def.sequences[0]);
      const v2 = getSeqVal(def.sequences[1]);
      if (v1 !== null && v2 !== null) return round2((v1 + v2) / 2);
      if (v1 !== null) return v1;
      if (v2 !== null) return v2;
      return null;
    };

    if (periodKey === 'annual') {
      const t1 = getTermAvg('term1');
      const t2 = getTermAvg('term2');
      const t3 = getTermAvg('term3');
      const vals = [t1, t2, t3].filter((v): v is number => v !== null);
      if (vals.length === 0) continue;
      const avg = round2(vals.reduce((a, b) => a + b, 0) / vals.length);
      result.set(subjKey, {
        subject: bucket.displayName,
        teacherName: bucket.teacherName,
        teacherRemark: bucket.teacherRemark,
        scoreOn20: avg,
        rawScore: null,
        rawMaxScore: null,
        seq1On20: null,
        seq2On20: null,
        term1On20: t1,
        term2On20: t2,
        term3On20: t3,
      });
    } else if (
      periodKey === 'term1' ||
      periodKey === 'term2' ||
      periodKey === 'term3'
    ) {
      const def = TERM_DEFINITIONS.find((t) => t.key === periodKey)!;
      const s1 = getSeqVal(def.sequences[0]);
      const s2 = getSeqVal(def.sequences[1]);
      const vals = [s1, s2].filter((v): v is number => v !== null);
      if (vals.length === 0) continue;
      const avg = round2(vals.reduce((a, b) => a + b, 0) / vals.length);
      result.set(subjKey, {
        subject: bucket.displayName,
        teacherName: bucket.teacherName,
        teacherRemark: bucket.teacherRemark,
        scoreOn20: avg,
        rawScore: null,
        rawMaxScore: null,
        seq1On20: s1,
        seq2On20: s2,
        term1On20: null,
        term2On20: null,
        term3On20: null,
      });
    } else {
      const canonical = normalizeSequenceKey(periodKey);
      const rec = bucket.bySeq.get(canonical);
      if (!rec) continue;
      const on20 = normalizeScoreTo20(rec.score, rec.max_score);
      result.set(subjKey, {
        subject: bucket.displayName,
        teacherName: rec.teacher_name || bucket.teacherName,
        teacherRemark: rec.teacher_remark || bucket.teacherRemark,
        scoreOn20: on20,
        rawScore: rec.score,
        rawMaxScore: rec.max_score,
        seq1On20: null,
        seq2On20: null,
        term1On20: null,
        term2On20: null,
        term3On20: null,
      });
    }
  }

  return result;
}

function getPreviousPeriodKey(
  periodKey: ReportPeriodKey,
): ReportPeriodKey | null {
  if (periodKey === 'annual') return null;
  if (periodKey === 'term1' || periodKey === 'term2' || periodKey === 'term3') {
    return getPreviousTerm(periodKey);
  }
  return getPreviousSequence(normalizeSequenceKey(periodKey));
}

function buildGradeDistribution(
  scoresOn20: number[],
): GradeDistributionBucket[] {
  const counts: Record<LetterGrade, number> = {
    A: 0,
    B: 0,
    C: 0,
    D: 0,
    E: 0,
    F: 0,
  };
  for (const s of scoresOn20) {
    const band = resolveGradeBand(s);
    counts[band.grade]++;
  }
  const total = scoresOn20.length;
  return CFPMI_GRADE_BANDS.map((band) => ({
    grade: band.grade,
    label: band.appreciation,
    rangeLabel:
      band.grade === 'F'
        ? '< 8 / 20'
        : `${band.minOn20}–${Math.ceil(band.maxOn20)} / 20`,
    count: counts[band.grade],
    percentage: total > 0 ? round2((counts[band.grade] / total) * 100) : 0,
    tone: band.tone,
  }));
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return round2(sorted[mid]);
  return round2((sorted[mid - 1] + sorted[mid]) / 2);
}

function computeStdDev(values: number[], mean: number): number {
  if (values.length <= 1) return 0;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return round2(Math.sqrt(variance));
}

// ─── Main Class Results, Validation & Analytics Engine ──────────────────────

export interface ComputeClassResultsParams {
  classLevel: string;
  periodKey: ReportPeriodKey;
  academicYear: string;
  students: StudentRosterRecord[];
  marks: SchoolMarkRecord[];
  attendance?: AttendanceRecord[];
  weightingProfiles?: ClassWeightingProfile[];
  coefficients?: SubjectCoefficientConfig[];
  records?: ReportCardRecord[];
  classTeacherName?: string;
  /** When true (student/parent single-student view), hides peer-derived ranks unless hydrated from snapshot. */
  singleStudentMode?: boolean;
}

export function computeClassResults(
  params: ComputeClassResultsParams,
): ClassAnalyticsBundle {
  const {
    classLevel,
    periodKey,
    academicYear,
    marks,
    attendance = [],
    weightingProfiles = [],
    coefficients = [],
    records = [],
    classTeacherName = '',
    singleStudentMode = false,
  } = params;

  const normClass = classLevel.trim().toLowerCase();
  const classMarks = marks.filter((m) => {
    const yearMatch =
      !academicYear ||
      !m.academic_year ||
      m.academic_year.trim() === academicYear.trim();
    const clsMatch =
      !normClass || m.class_level.trim().toLowerCase() === normClass;
    return yearMatch && clsMatch;
  });

  // Collect observed subjects for weighting validation
  const observedSubjects = Array.from(
    new Set(classMarks.map((m) => m.subject.trim()).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b));

  const weightingConfig = resolveClassWeighting({
    classLevel,
    profiles: weightingProfiles,
    coefficients,
    observedSubjects,
  });

  const passThreshold = weightingConfig.passThresholdOn20;
  const excellenceThreshold = weightingConfig.excellenceThresholdOn20;

  // Merge roster students with any student IDs present in marks
  const studentMap = new Map<string, StudentRosterRecord>();
  for (const st of params.students) {
    if (!normClass || st.class_level.trim().toLowerCase() === normClass) {
      studentMap.set(st.id, st);
    }
  }
  for (const m of classMarks) {
    if (!studentMap.has(m.student_id)) {
      studentMap.set(m.student_id, {
        id: m.student_id,
        school_id: m.school_id,
        student_name: `Student (${m.student_id.slice(0, 8)})`,
        class_level: m.class_level || classLevel,
        email: '',
        matricule: '',
        parent_contact: '',
        gender: '',
        status: 'active',
        source: 'user',
      });
    }
  }

  const allStudents = Array.from(studentMap.values());

  const marksByStudent = new Map<string, SchoolMarkRecord[]>();
  for (const m of classMarks) {
    const list = marksByStudent.get(m.student_id) ?? [];
    list.push(m);
    marksByStudent.set(m.student_id, list);
  }

  const attendanceByStudent = new Map<string, AttendanceRecord[]>();
  for (const a of attendance) {
    const list = attendanceByStudent.get(a.student_id) ?? [];
    list.push(a);
    attendanceByStudent.set(a.student_id, list);
  }

  const recordByStudent = new Map<string, ReportCardRecord>();
  for (const r of records) {
    if (
      r.period_key === periodKey &&
      (!academicYear || r.academic_year === academicYear)
    ) {
      recordByStudent.set(r.student_id, r);
    }
  }

  // Aggregate current & previous period subject scores per student
  const prevPeriodKey = getPreviousPeriodKey(periodKey);
  const currentAggByStudent = new Map<
    string,
    Map<string, AggregatedSubjectScore>
  >();
  const prevAggByStudent = new Map<
    string,
    Map<string, AggregatedSubjectScore>
  >();

  const subjectEntriesPool = new Map<
    string,
    {
      displayName: string;
      teacherName: string;
      entries: Array<{
        studentId: string;
        studentName: string;
        matricule: string;
        classLevel: string;
        scoreOn20: number;
      }>;
    }
  >();

  for (const st of allStudents) {
    const stMarks = marksByStudent.get(st.id) ?? [];
    const curAgg = aggregateStudentSubjectsForPeriod(stMarks, periodKey);
    currentAggByStudent.set(st.id, curAgg);

    if (prevPeriodKey) {
      prevAggByStudent.set(
        st.id,
        aggregateStudentSubjectsForPeriod(stMarks, prevPeriodKey),
      );
    }

    for (const [subjKey, agg] of curAgg.entries()) {
      let pool = subjectEntriesPool.get(subjKey);
      if (!pool) {
        pool = {
          displayName: agg.subject,
          teacherName: agg.teacherName,
          entries: [],
        };
        subjectEntriesPool.set(subjKey, pool);
      }
      if (!pool.teacherName && agg.teacherName) {
        pool.teacherName = agg.teacherName;
      }
      pool.entries.push({
        studentId: st.id,
        studentName: st.student_name,
        matricule: st.matricule,
        classLevel: st.class_level || classLevel,
        scoreOn20: agg.scoreOn20,
      });
    }
  }

  // Compute subject stats, subject competition ranks, and Best Student in EACH Subject
  const subjectRankLookup = new Map<string, number>();
  const subjectStatsLookup = new Map<
    string,
    { avg: number; min: number; max: number; count: number }
  >();
  const subjectAnalytics: SubjectAnalyticsRow[] = [];
  const bestBySubject: SubjectChampionEntry[] = [];

  for (const [subjKey, pool] of subjectEntriesPool.entries()) {
    const rankMap = assignCompetitionRanks(pool.entries, (e) => e.scoreOn20);
    let sum = 0;
    let highest = -Infinity;
    let lowest = Infinity;
    let passCount = 0;

    for (const e of pool.entries) {
      sum += e.scoreOn20;
      if (e.scoreOn20 > highest) highest = e.scoreOn20;
      if (e.scoreOn20 < lowest) lowest = e.scoreOn20;
      if (e.scoreOn20 >= passThreshold) passCount++;
      subjectRankLookup.set(`${subjKey}:${e.studentId}`, rankMap.get(e) ?? 1);
    }

    const count = pool.entries.length;
    const avg = count > 0 ? round2(sum / count) : 0;
    const passRatePct = count > 0 ? round2((passCount / count) * 100) : 0;
    const weightInfo = getSubjectWeightFromResolved(
      weightingConfig,
      pool.displayName,
    );
    const band = resolveGradeBand(avg);
    const topScore = count > 0 ? round2(highest) : 0;

    const champions = pool.entries
      .filter((e) => round2(e.scoreOn20) === topScore)
      .sort((a, b) => a.studentName.localeCompare(b.studentName));

    subjectStatsLookup.set(subjKey, {
      avg,
      min: count > 0 ? round2(lowest) : 0,
      max: topScore,
      count,
    });

    bestBySubject.push({
      subject: pool.displayName,
      scoreOn20: topScore,
      students: champions.map((c) => ({
        studentId: c.studentId,
        studentName: c.studentName,
        classLevel: c.classLevel,
        matricule: c.matricule,
      })),
    });

    subjectAnalytics.push({
      subject: pool.displayName,
      category: weightInfo.category,
      coefficient: weightInfo.weight,
      teacherName: pool.teacherName,
      evaluatedCount: count,
      averageOn20: avg,
      highestOn20: topScore,
      lowestOn20: count > 0 ? round2(lowest) : 0,
      passCount,
      failCount: count - passCount,
      passRatePct,
      grade: band.grade,
      riskLevel:
        passRatePct >= 75 && avg >= 12
          ? 'strong'
          : passRatePct >= 50 && avg >= passThreshold
            ? 'moderate'
            : 'attention',
      bestPerformers: champions.map((c) => ({
        studentId: c.studentId,
        studentName: c.studentName,
        classLevel: c.classLevel,
        scoreOn20: c.scoreOn20,
      })),
    });
  }

  subjectAnalytics.sort((a, b) => a.subject.localeCompare(b.subject));
  bestBySubject.sort((a, b) => a.subject.localeCompare(b.subject));
  const subjectNames = subjectAnalytics.map((s) => s.subject);

  const bestInEnglish =
    bestBySubject.find((b) => isEnglishSubject(b.subject)) ?? null;
  const bestInMathematics =
    bestBySubject.find((b) => isMathematicsSubject(b.subject)) ?? null;

  // Build unranked StudentReportData with Validation & Completeness checks
  const unrankedStudents: Array<
    Omit<StudentReportData, 'rank' | 'totalRankedStudents'>
  > = allStudents.map((st) => {
    const curAgg = currentAggByStudent.get(st.id) ?? new Map();
    const prevAgg = prevAggByStudent.get(st.id) ?? new Map();
    const dbRec = recordByStudent.get(st.id) ?? null;

    let totalCoef = 0;
    let totalWeighted = 0;
    let subjectsPassed = 0;
    let subjectsFailed = 0;

    const subjects: SubjectReportRow[] = [];
    for (const [subjKey, agg] of curAgg.entries()) {
      const weightInfo = getSubjectWeightFromResolved(
        weightingConfig,
        agg.subject,
      );
      const weighted = round2(agg.scoreOn20 * weightInfo.weight);
      totalCoef += weightInfo.weight;
      totalWeighted += weighted;

      const passed = agg.scoreOn20 >= passThreshold;
      if (passed) subjectsPassed++;
      else subjectsFailed++;

      const band = resolveGradeBand(agg.scoreOn20);
      const stats = subjectStatsLookup.get(subjKey);
      const prevScore = prevAgg.get(subjKey)?.scoreOn20 ?? null;
      const delta =
        prevScore !== null ? round2(agg.scoreOn20 - prevScore) : null;

      subjects.push({
        subject: agg.subject,
        category: weightInfo.category,
        coefficient: weightInfo.weight,
        isWeightExplicit: weightInfo.isExplicitlyConfigured,
        teacherName: agg.teacherName,
        teacherRemark: agg.teacherRemark,
        scoreOn20: agg.scoreOn20,
        rawScore: agg.rawScore,
        rawMaxScore: agg.rawMaxScore,
        seq1On20: agg.seq1On20,
        seq2On20: agg.seq2On20,
        term1On20: agg.term1On20,
        term2On20: agg.term2On20,
        term3On20: agg.term3On20,
        weightedScore: weighted,
        grade: band.grade,
        appreciation: band.appreciation,
        tone: band.tone,
        passed,
        subjectRank: singleStudentMode
          ? null
          : (subjectRankLookup.get(`${subjKey}:${st.id}`) ?? null),
        subjectEvaluatedCount: stats?.count ?? 1,
        classAvgOn20: singleStudentMode ? null : (stats?.avg ?? null),
        classMinOn20: singleStudentMode ? null : (stats?.min ?? null),
        classMaxOn20: singleStudentMode ? null : (stats?.max ?? null),
        previousScoreOn20: prevScore,
        deltaOn20: delta,
      });
    }

    subjects.sort((a, b) => a.subject.localeCompare(b.subject));

    // Validation & incomplete record checks
    const validationIssues: ValidationIssue[] = [];
    const missingSubjects: string[] = [];

    if (subjects.length === 0) {
      validationIssues.push({
        code: 'no_marks',
        severity: 'error',
        message: 'No marks recorded for this student in the selected period.',
      });
    }

    if (!weightingConfig.isConfigured) {
      validationIssues.push({
        code: 'unconfigured_weighting',
        severity: 'error',
        message:
          weightingConfig.missingConfigNotice ||
          `Weighting configuration for ${classLevel} is missing.`,
      });
    }

    // Check required subjects configured on the class weighting profile
    for (const req of weightingConfig.requiredSubjects) {
      if (!curAgg.has(req.toLowerCase())) {
        missingSubjects.push(req);
        validationIssues.push({
          code: 'missing_required_subject',
          severity: 'error',
          message: `Missing required subject mark: ${req}.`,
        });
      }
    }

    // Warn when a student is missing a subject that most classmates have marks in
    if (!singleStudentMode && subjectNames.length > 0 && subjects.length > 0) {
      for (const classSubj of subjectNames) {
        const key = classSubj.toLowerCase();
        if (
          !curAgg.has(key) &&
          !missingSubjects.some((m) => m.toLowerCase() === key)
        ) {
          missingSubjects.push(classSubj);
          validationIssues.push({
            code: 'missing_class_subject',
            severity: 'warning',
            message: `No mark recorded for class subject "${classSubj}" (excluded from denominator).`,
          });
        }
      }
    }

    const isComplete = !validationIssues.some((v) => v.severity === 'error');
    const averageOn20 = totalCoef > 0 ? round2(totalWeighted / totalCoef) : 0;

    // Previous period weighted average for progression delta
    let previousAverageOn20: number | null = null;
    if (prevAgg.size > 0) {
      let pCoef = 0;
      let pWeighted = 0;
      for (const agg of prevAgg.values()) {
        const wi = getSubjectWeightFromResolved(weightingConfig, agg.subject);
        pCoef += wi.weight;
        pWeighted += agg.scoreOn20 * wi.weight;
      }
      if (pCoef > 0) previousAverageOn20 = round2(pWeighted / pCoef);
    }

    const deltaOn20 =
      subjects.length > 0 && previousAverageOn20 !== null
        ? round2(averageOn20 - previousAverageOn20)
        : null;

    const overallBand = resolveGradeBand(averageOn20);
    const evaluated = subjects.length > 0;
    const passed = evaluated && averageOn20 >= passThreshold;
    const isHonourRoll = evaluated && averageOn20 >= excellenceThreshold;
    const isAtRisk =
      evaluated &&
      (averageOn20 < passThreshold || (deltaOn20 !== null && deltaOn20 <= -1.5));

    const drift =
      dbRec?.published_snapshot &&
      (dbRec.workflow_status === 'published' ||
        dbRec.workflow_status === 'amended')
        ? hasDriftSinceSnapshot(
            {
              averageOn20,
              totalWeightedScore: round2(totalWeighted),
              subjects,
              weightingSignature: weightingConfig.compatibilitySignature,
            },
            dbRec.published_snapshot,
          )
        : false;

    return {
      studentId: st.id,
      studentName: st.student_name,
      matricule: st.matricule,
      classLevel: st.class_level || classLevel,
      gender: st.gender,
      email: st.email,
      periodKey,
      academicYear,
      classTeacherName:
        dbRec?.class_teacher_name || classTeacherName || '',
      weightingLabel: weightingConfig.displayLabel,
      weightingSignature: weightingConfig.compatibilitySignature,
      isWeightingConfigured: weightingConfig.isConfigured,
      passThresholdOn20: passThreshold,
      subjects,
      totalCoefficient: round2(totalCoef),
      totalWeightedScore: round2(totalWeighted),
      averageOn20,
      averagePct: round2(averageOn20 * 5),
      previousAverageOn20,
      deltaOn20,
      grade: overallBand.grade,
      appreciation: overallBand.appreciation,
      standing: evaluated ? overallBand.standing : 'No Marks Recorded',
      tone: overallBand.tone,
      passed,
      isHonourRoll,
      isAtRisk,
      subjectsPassed,
      subjectsFailed,
      autoPromotion: recommendPromotion(
        averageOn20,
        subjects.length,
        passThreshold,
      ),
      attendance: summarizeAttendance(attendanceByStudent.get(st.id) ?? []),
      isComplete,
      missingSubjects,
      validationIssues,
      record: dbRec,
      workflowStatus: dbRec?.workflow_status ?? 'draft',
      hasDriftFromPublished: drift,
      isFrozenSnapshot: false,
    };
  });

  // Competition ranking (1st, 2nd, 2nd, 4th) purely from computed weighted averages
  const evaluatedPool = unrankedStudents.filter((s) => s.subjects.length > 0);
  const rankMap = assignCompetitionRanks(evaluatedPool, (s) => s.averageOn20);
  const totalRanked = evaluatedPool.length;

  const rankedStudents: StudentReportData[] = unrankedStudents
    .map((s) => ({
      ...s,
      rank:
        singleStudentMode || s.subjects.length === 0
          ? null
          : (rankMap.get(s) ?? null),
      totalRankedStudents: singleStudentMode ? 0 : totalRanked,
    }))
    .sort((a, b) => {
      if (a.rank !== null && b.rank !== null) {
        return a.rank - b.rank || a.studentName.localeCompare(b.studentName);
      }
      if (a.rank !== null) return -1;
      if (b.rank !== null) return 1;
      return a.studentName.localeCompare(b.studentName);
    });

  // Class performance metrics
  const evaluatedStudentsList = rankedStudents.filter(
    (s) => s.subjects.length > 0,
  );
  const evaluatedAverages = evaluatedStudentsList.map((s) => s.averageOn20);

  const classAvg =
    evaluatedAverages.length > 0
      ? round2(
          evaluatedAverages.reduce((acc, v) => acc + v, 0) /
            evaluatedAverages.length,
        )
      : 0;
  const passCount = evaluatedStudentsList.filter((s) => s.passed).length;
  const failCount = evaluatedStudentsList.length - passCount;
  const passRatePct =
    evaluatedStudentsList.length > 0
      ? round2((passCount / evaluatedStudentsList.length) * 100)
      : 0;

  const metrics: ClassPerformanceMetrics = {
    totalRosterStudents: rankedStudents.length,
    evaluatedStudents: evaluatedStudentsList.length,
    averageOn20: classAvg,
    averagePct: round2(classAvg * 5),
    medianOn20: computeMedian(evaluatedAverages),
    stdDevOn20: computeStdDev(evaluatedAverages, classAvg),
    highestOn20:
      evaluatedAverages.length > 0 ? round2(Math.max(...evaluatedAverages)) : 0,
    lowestOn20:
      evaluatedAverages.length > 0 ? round2(Math.min(...evaluatedAverages)) : 0,
    passCount,
    failCount,
    passRatePct,
    failRatePct:
      evaluatedStudentsList.length > 0 ? round2(100 - passRatePct) : 0,
    aboveThresholdCount: passCount,
    passThresholdOn20: passThreshold,
    honourRollCount: evaluatedStudentsList.filter((s) => s.isHonourRoll).length,
    atRiskCount: evaluatedStudentsList.filter((s) => s.isAtRisk).length,
    gradeDistribution: buildGradeDistribution(evaluatedAverages),
  };

  // Class validation summary
  const completeCount = rankedStudents.filter((s) => s.isComplete).length;
  const ungradedCount = rankedStudents.filter(
    (s) => s.subjects.length === 0,
  ).length;
  const incompleteCount = rankedStudents.length - completeCount;
  const approvedCount = rankedStudents.filter(
    (s) => s.workflowStatus === 'approved',
  ).length;
  const publishedCount = rankedStudents.filter(
    (s) =>
      s.workflowStatus === 'published' || s.workflowStatus === 'amended',
  ).length;
  const driftedCount = rankedStudents.filter(
    (s) => s.hasDriftFromPublished,
  ).length;

  const blockingReasons: string[] = [];
  if (!weightingConfig.isConfigured && weightingConfig.missingConfigNotice) {
    blockingReasons.push(weightingConfig.missingConfigNotice);
  }
  if (evaluatedStudentsList.length === 0) {
    blockingReasons.push('No student marks recorded for this period yet.');
  }
  if (incompleteCount > 0 && evaluatedStudentsList.length > 0) {
    blockingReasons.push(
      `${incompleteCount} student record${
        incompleteCount === 1 ? ' is' : 's are'
      } incomplete or missing required subject marks.`,
    );
  }

  const validationSummary: ClassValidationSummary = {
    totalStudents: rankedStudents.length,
    completeCount,
    incompleteCount,
    ungradedCount,
    approvedCount,
    publishedCount,
    driftedCount,
    weightingConfigured: weightingConfig.isConfigured,
    canApproveAny:
      weightingConfig.isConfigured &&
      rankedStudents.some(
        (s) =>
          s.isComplete &&
          s.workflowStatus !== 'approved' &&
          s.workflowStatus !== 'published' &&
          s.workflowStatus !== 'amended',
      ),
    canPublishAny:
      weightingConfig.isConfigured &&
      rankedStudents.some(
        (s) => s.isComplete && s.workflowStatus === 'approved',
      ),
    blockingReasons,
  };

  // Progression trends across all 6 sequences & 3 terms
  const computePeriodPoint = (
    pKey: ReportPeriodKey,
    label: string,
    shortLabel: string,
  ): PeriodTrendPoint => {
    const studentAvgs: number[] = [];
    for (const st of allStudents) {
      const agg = aggregateStudentSubjectsForPeriod(
        marksByStudent.get(st.id) ?? [],
        pKey,
      );
      if (agg.size === 0) continue;
      let cSum = 0;
      let wSum = 0;
      for (const item of agg.values()) {
        const wi = getSubjectWeightFromResolved(weightingConfig, item.subject);
        cSum += wi.weight;
        wSum += item.scoreOn20 * wi.weight;
      }
      if (cSum > 0) studentAvgs.push(round2(wSum / cSum));
    }
    const avg =
      studentAvgs.length > 0
        ? round2(studentAvgs.reduce((a, b) => a + b, 0) / studentAvgs.length)
        : 0;
    const pCount = studentAvgs.filter((v) => v >= passThreshold).length;
    return {
      periodKey: pKey,
      label,
      shortLabel,
      averageOn20: avg,
      passRatePct:
        studentAvgs.length > 0
          ? round2((pCount / studentAvgs.length) * 100)
          : 0,
      evaluatedCount: studentAvgs.length,
    };
  };

  const sequenceTrend = CANONICAL_SEQUENCES.map((s) =>
    computePeriodPoint(s.key, s.label, s.shortLabel),
  );
  const termTrend = TERM_DEFINITIONS.map((t) =>
    computePeriodPoint(t.key, t.label, t.shortLabel),
  );

  // Top 3 (respecting ties: anyone ranked 1, 2, or 3!)
  const top3Students = evaluatedStudentsList.filter(
    (s) => s.rank !== null && s.rank <= 3,
  );
  const topPerformers = evaluatedStudentsList.slice(0, 5);

  const mostImproved = rankedStudents
    .filter((s) => s.deltaOn20 !== null && s.deltaOn20 > 0)
    .sort((a, b) => (b.deltaOn20 ?? 0) - (a.deltaOn20 ?? 0))
    .slice(0, 5);

  const atRiskStudents = rankedStudents
    .filter((s) => s.isAtRisk)
    .sort((a, b) => a.averageOn20 - b.averageOn20);

  return {
    classLevel,
    periodKey,
    academicYear,
    weightingConfig,
    students: rankedStudents,
    subjectNames,
    subjectAnalytics,
    metrics,
    validationSummary,
    sequenceTrend,
    termTrend,
    top3Students,
    topPerformers,
    mostImproved,
    atRiskStudents,
    bestInEnglish,
    bestInMathematics,
    bestBySubject,
  };
}

// ─── School-Wide Multi-Class Performance Analytics ──────────────────────────

export function computeSchoolAnalytics(params: {
  classNames: string[];
  periodKey: ReportPeriodKey;
  academicYear: string;
  students: StudentRosterRecord[];
  marks: SchoolMarkRecord[];
  attendance?: AttendanceRecord[];
  weightingProfiles?: ClassWeightingProfile[];
  coefficients?: SubjectCoefficientConfig[];
  records?: ReportCardRecord[];
}): SchoolAnalyticsSummary {
  const {
    periodKey,
    academicYear,
    students,
    marks,
    attendance = [],
    weightingProfiles = [],
    coefficients = [],
    records = [],
  } = params;

  const uniqueClasses = Array.from(
    new Set([
      ...params.classNames,
      ...students.map((s) => s.class_level).filter(Boolean),
      ...marks.map((m) => m.class_level).filter(Boolean),
    ]),
  ).sort((a, b) => a.localeCompare(b));

  const classBundles = uniqueClasses.map((cls) =>
    computeClassResults({
      classLevel: cls,
      periodKey,
      academicYear,
      students,
      marks,
      attendance,
      weightingProfiles,
      coefficients,
      records,
    }),
  );

  // Check whether evaluated classes use incompatible weighting configurations
  const evaluatedBundles = classBundles.filter(
    (b) => b.metrics.evaluatedStudents > 0,
  );
  let hasIncompatibleWeightingSystems = false;
  if (evaluatedBundles.length > 1) {
    const firstCfg = evaluatedBundles[0].weightingConfig;
    for (let i = 1; i < evaluatedBundles.length; i++) {
      if (
        !areWeightingConfigsComparable(
          firstCfg,
          evaluatedBundles[i].weightingConfig,
        )
      ) {
        hasIncompatibleWeightingSystems = true;
        break;
      }
    }
  }

  const weightingComparabilityNote = hasIncompatibleWeightingSystems
    ? 'Notice: Evaluated classes use distinct class-level weighting profiles (or unconfigured rules). Direct cross-class average comparisons should be interpreted within each class tier rather than across different weighting systems.'
    : null;

  const allEvaluatedStudents = classBundles.flatMap((b) =>
    b.students.filter((s) => s.subjects.length > 0),
  );

  const allAvgs = allEvaluatedStudents.map((s) => s.averageOn20);
  const schoolAverageOn20 =
    allAvgs.length > 0
      ? round2(allAvgs.reduce((a, b) => a + b, 0) / allAvgs.length)
      : 0;
  const totalPass = allEvaluatedStudents.filter((s) => s.passed).length;
  const schoolPassRatePct =
    allEvaluatedStudents.length > 0
      ? round2((totalPass / allEvaluatedStudents.length) * 100)
      : 0;

  const classComparisons: ClassComparisonSummary[] = classBundles
    .map((b) => {
      const rank1 = b.students.find((s) => s.rank === 1) ?? null;
      const rank2 = b.students.find((s) => s.rank === 2) ?? null;
      const rank3 = b.students.find((s) => s.rank === 3) ?? null;
      return {
        classLevel: b.classLevel,
        classTierLabel: b.weightingConfig.tierLabel,
        weightingLabel: b.weightingConfig.displayLabel,
        weightingSignature: b.weightingConfig.compatibilitySignature,
        isWeightingConfigured: b.weightingConfig.isConfigured,
        totalStudents: b.metrics.totalRosterStudents,
        evaluatedStudents: b.metrics.evaluatedStudents,
        averageOn20: b.metrics.averageOn20,
        passRatePct: b.metrics.passRatePct,
        failRatePct: b.metrics.failRatePct,
        honourRollCount: b.metrics.honourRollCount,
        atRiskCount: b.metrics.atRiskCount,
        topStudentName: rank1 ? rank1.studentName : null,
        topStudentAvgOn20: rank1 ? rank1.averageOn20 : null,
        secondStudentName: rank2 ? rank2.studentName : null,
        thirdStudentName: rank3 ? rank3.studentName : null,
      };
    })
    .sort((a, b) => b.averageOn20 - a.averageOn20);

  const rankedEvaluatedClasses = classComparisons.filter(
    (c) => c.evaluatedStudents > 0,
  );
  const bestPerformingClass = rankedEvaluatedClasses[0] ?? null;
  const weakestPerformingClass =
    rankedEvaluatedClasses.length > 0
      ? rankedEvaluatedClasses[rankedEvaluatedClasses.length - 1]
      : null;

  // Merge subject analytics & school-wide best performers per subject
  const subjPool = new Map<
    string,
    {
      displayName: string;
      category: string;
      coefficient: number;
      teacherName: string;
      entries: Array<{
        studentId: string;
        studentName: string;
        classLevel: string;
        matricule: string;
        scoreOn20: number;
        passed: boolean;
      }>;
    }
  >();

  for (const st of allEvaluatedStudents) {
    for (const sub of st.subjects) {
      const key = sub.subject.toLowerCase();
      let p = subjPool.get(key);
      if (!p) {
        p = {
          displayName: sub.subject,
          category: sub.category,
          coefficient: sub.coefficient,
          teacherName: sub.teacherName,
          entries: [],
        };
        subjPool.set(key, p);
      }
      p.entries.push({
        studentId: st.studentId,
        studentName: st.studentName,
        classLevel: st.classLevel,
        matricule: st.matricule,
        scoreOn20: sub.scoreOn20,
        passed: sub.passed,
      });
    }
  }

  const bestBySubject: SubjectChampionEntry[] = [];
  const subjectAnalytics: SubjectAnalyticsRow[] = Array.from(subjPool.values())
    .map((p) => {
      const count = p.entries.length;
      const scores = p.entries.map((e) => e.scoreOn20);
      const avg =
        count > 0 ? round2(scores.reduce((a, b) => a + b, 0) / count) : 0;
      const highest = count > 0 ? round2(Math.max(...scores)) : 0;
      const lowest = count > 0 ? round2(Math.min(...scores)) : 0;
      const passCount = p.entries.filter((e) => e.passed).length;
      const passRatePct = count > 0 ? round2((passCount / count) * 100) : 0;

      const champions = p.entries
        .filter((e) => round2(e.scoreOn20) === highest)
        .sort((a, b) => a.studentName.localeCompare(b.studentName));

      bestBySubject.push({
        subject: p.displayName,
        scoreOn20: highest,
        students: champions.map((c) => ({
          studentId: c.studentId,
          studentName: c.studentName,
          classLevel: c.classLevel,
          matricule: c.matricule,
        })),
      });

      return {
        subject: p.displayName,
        category: p.category,
        coefficient: p.coefficient,
        teacherName: p.teacherName,
        evaluatedCount: count,
        averageOn20: avg,
        highestOn20: highest,
        lowestOn20: lowest,
        passCount,
        failCount: count - passCount,
        passRatePct,
        grade: resolveGradeBand(avg).grade,
        riskLevel: (passRatePct >= 75 && avg >= 12
          ? 'strong'
          : passRatePct >= 50 && avg >= 10
            ? 'moderate'
            : 'attention') as SubjectAnalyticsRow['riskLevel'],
        bestPerformers: champions.map((c) => ({
          studentId: c.studentId,
          studentName: c.studentName,
          classLevel: c.classLevel,
          scoreOn20: c.scoreOn20,
        })),
      };
    })
    .sort((a, b) => b.averageOn20 - a.averageOn20);

  bestBySubject.sort((a, b) => a.subject.localeCompare(b.subject));
  const bestInEnglish =
    bestBySubject.find((b) => isEnglishSubject(b.subject)) ?? null;
  const bestInMathematics =
    bestBySubject.find((b) => isMathematicsSubject(b.subject)) ?? null;

  const mergeTrend = (
    pick: (b: ClassAnalyticsBundle) => PeriodTrendPoint[],
    keys: Array<{ key: ReportPeriodKey; label: string; shortLabel: string }>,
  ): PeriodTrendPoint[] =>
    keys.map((def) => {
      const pts = classBundles
        .map((b) => pick(b).find((pt) => pt.periodKey === def.key))
        .filter((pt): pt is PeriodTrendPoint =>
          Boolean(pt && pt.evaluatedCount > 0),
        );
      const totalEval = pts.reduce((acc, p) => acc + p.evaluatedCount, 0);
      const avg =
        totalEval > 0
          ? round2(
              pts.reduce(
                (acc, p) => acc + p.averageOn20 * p.evaluatedCount,
                0,
              ) / totalEval,
            )
          : 0;
      const passRate =
        totalEval > 0
          ? round2(
              pts.reduce(
                (acc, p) => acc + p.passRatePct * p.evaluatedCount,
                0,
              ) / totalEval,
            )
          : 0;
      return {
        periodKey: def.key,
        label: def.label,
        shortLabel: def.shortLabel,
        averageOn20: avg,
        passRatePct: passRate,
        evaluatedCount: totalEval,
      };
    });

  const sequenceTrend = mergeTrend(
    (b) => b.sequenceTrend,
    CANONICAL_SEQUENCES.map((s) => ({
      key: s.key,
      label: s.label,
      shortLabel: s.shortLabel,
    })),
  );
  const termTrend = mergeTrend(
    (b) => b.termTrend,
    TERM_DEFINITIONS.map((t) => ({
      key: t.key,
      label: t.label,
      shortLabel: t.shortLabel,
    })),
  );

  return {
    periodKey,
    academicYear,
    totalClasses: uniqueClasses.length,
    totalStudents: classBundles.reduce(
      (acc, b) => acc + b.metrics.totalRosterStudents,
      0,
    ),
    evaluatedStudents: allEvaluatedStudents.length,
    schoolAverageOn20,
    schoolPassRatePct,
    schoolFailRatePct:
      allEvaluatedStudents.length > 0 ? round2(100 - schoolPassRatePct) : 0,
    aboveThresholdCount: totalPass,
    totalHonourRoll: allEvaluatedStudents.filter((s) => s.isHonourRoll).length,
    totalAtRisk: allEvaluatedStudents.filter((s) => s.isAtRisk).length,
    hasIncompatibleWeightingSystems,
    weightingComparabilityNote,
    bestPerformingClass,
    weakestPerformingClass,
    gradeDistribution: buildGradeDistribution(allAvgs),
    classComparisons,
    subjectAnalytics,
    bestInEnglish,
    bestInMathematics,
    bestBySubject,
    sequenceTrend,
    termTrend,
  };
}
