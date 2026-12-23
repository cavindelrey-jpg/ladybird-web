import { describe, expect, it } from 'vitest';
import {
  computeClassResults,
  computeSchoolAnalytics,
  createReportCardSnapshot,
  formatOrdinal,
  formatScore,
  hasDriftSinceSnapshot,
  hydrateReportFromRecord,
  normalizeScoreTo20,
  normalizeSequenceKey,
  resolveGradeBand,
  scaleFrom20,
  type ClassWeightingProfile,
  type ReportCardRecord,
  type SubjectCoefficientConfig,
} from './academicAnalytics';
import {
  areWeightingConfigsComparable,
  detectClassTier,
  resolveClassWeighting,
} from './weightingEngine';
import { buildReportCardsPdfBytes } from './reportCardPdf';
import type {
  AttendanceRecord,
  SchoolMarkRecord,
  StudentRosterRecord,
} from '../api/schoolApi';

const SCHOOL_ID = '446007a8-4389-40eb-bfa7-5452541b5a1f';

const ROSTER: StudentRosterRecord[] = [
  {
    id: 'stu-1',
    school_id: SCHOOL_ID,
    student_name: 'Amina Bello',
    class_level: 'Form 5 Science',
    email: 'amina@cfpmi.edu',
    matricule: 'CF-2026-001',
    parent_contact: '+237 670 00 00 01',
    gender: 'F',
    status: 'active',
    source: 'roster',
  },
  {
    id: 'stu-2',
    school_id: SCHOOL_ID,
    student_name: 'Brice Ngono',
    class_level: 'Form 5 Science',
    email: 'brice@cfpmi.edu',
    matricule: 'CF-2026-002',
    parent_contact: '+237 670 00 00 02',
    gender: 'M',
    status: 'active',
    source: 'roster',
  },
  {
    id: 'stu-3',
    school_id: SCHOOL_ID,
    student_name: 'Claire Fotso',
    class_level: 'Form 5 Science',
    email: 'claire@cfpmi.edu',
    matricule: 'CF-2026-003',
    parent_contact: '+237 670 00 00 03',
    gender: 'F',
    status: 'active',
    source: 'roster',
  },
  {
    id: 'stu-4',
    school_id: SCHOOL_ID,
    student_name: 'Daniel Mbah',
    class_level: 'Form 5 Science',
    email: 'daniel@cfpmi.edu',
    matricule: 'CF-2026-004',
    parent_contact: '+237 670 00 00 04',
    gender: 'M',
    status: 'active',
    source: 'roster',
  },
];

function mkMark(
  id: string,
  student_id: string,
  subject: string,
  sequence: string,
  score: number,
  max_score = 20,
  class_level = 'Form 5 Science',
): SchoolMarkRecord {
  return {
    id,
    school_id: SCHOOL_ID,
    student_id,
    class_level,
    subject,
    teacher_name: 'Mr. Tabi',
    teacher_remark: score >= 14 ? 'Strong work' : 'Keep practicing',
    sequence,
    academic_year: '2026',
    score,
    max_score,
    graded_at: '2026-10-15T10:00:00Z',
  };
}

const FORM5_PROFILE: ClassWeightingProfile = {
  school_id: SCHOOL_ID,
  class_level: 'Form 5 Science',
  academic_year: '2026',
  class_tier: 'form_5',
  profile_name: 'Form 5 Exam Class Weighting',
  weighting_method: 'subject_coefficients',
  pass_threshold_on_20: 10,
  excellence_threshold_on_20: 14,
  required_subjects: ['Mathematics', 'English'],
  is_configured: true,
  reference_source: 'Golden Board',
  notes: '',
};

const FORM5_COEFFS: SubjectCoefficientConfig[] = [
  {
    school_id: SCHOOL_ID,
    class_level: 'Form 5 Science',
    subject: 'Mathematics',
    academic_year: '2026',
    coefficient: 4,
    category: 'Core',
    is_required: true,
  },
  {
    school_id: SCHOOL_ID,
    class_level: 'Form 5 Science',
    subject: 'English',
    academic_year: '2026',
    coefficient: 2,
    category: 'Languages',
    is_required: true,
  },
];

describe('Class-Specific Weighting Engine (Upper Primary, Lower Secondary, Form 4, Form 5, Upper Secondary)', () => {
  it('distinguishes all required class tiers without collapsing Form 1/2, Form 4, and Form 5', () => {
    expect(detectClassTier('Class 6')).toBe('upper_primary');
    expect(detectClassTier('Upper Primary 5')).toBe('upper_primary');
    expect(detectClassTier('Form 1A')).toBe('lower_secondary');
    expect(detectClassTier('Form 2B')).toBe('lower_secondary');
    expect(detectClassTier('Form 4 Science')).toBe('form_4');
    expect(detectClassTier('Form 5 Science')).toBe('form_5');
    expect(detectClassTier('Upper Sixth Science')).toBe('upper_secondary');
    expect(detectClassTier('Industrial Welding Year 1')).toBe('custom');
  });

  it('documents missing Golden Board weighting rules instead of silently fabricating weights', () => {
    const unresolved = resolveClassWeighting({
      classLevel: 'Form 4 Arts',
      profiles: [],
      coefficients: [],
      observedSubjects: ['English', 'History'],
    });
    expect(unresolved.isConfigured).toBe(false);
    expect(unresolved.classTier).toBe('form_4');
    expect(unresolved.missingConfigNotice).toMatch(/Golden Board/i);
    expect(unresolved.displayLabel).toMatch(/Unconfigured/i);
  });

  it('prevents invalid direct comparison between classes using different weighting tiers', () => {
    const form5Cfg = resolveClassWeighting({
      classLevel: 'Form 5 Science',
      profiles: [FORM5_PROFILE],
      coefficients: FORM5_COEFFS,
      observedSubjects: ['Mathematics', 'English'],
    });
    const form4Cfg = resolveClassWeighting({
      classLevel: 'Form 4 Science',
      profiles: [
        {
          ...FORM5_PROFILE,
          class_level: 'Form 4 Science',
          class_tier: 'form_4',
          profile_name: 'Form 4 Pre-Exam Weighting',
        },
      ],
      coefficients: FORM5_COEFFS.map((c) => ({
        ...c,
        class_level: 'Form 4 Science',
      })),
      observedSubjects: ['Mathematics', 'English'],
    });

    expect(form5Cfg.isConfigured).toBe(true);
    expect(form4Cfg.isConfigured).toBe(true);
    expect(areWeightingConfigsComparable(form5Cfg, form4Cfg)).toBe(false);
  });
});

describe('CFPMI Academic Grading, Ranking, Validation, Snapshots & PDF Engine', () => {
  it('normalizes sequences, scales scores, resolves Cameroon /20 bands, and formats ordinals', () => {
    expect(normalizeSequenceKey('t1s1')).toBe('t1s1');
    expect(normalizeSequenceKey('t2s3')).toBe('t2s1');
    expect(normalizeSequenceKey('t3s6')).toBe('t3s2');

    expect(normalizeScoreTo20(80, 100)).toBe(16);
    expect(scaleFrom20(15.5, '100')).toBe(77.5);
    expect(formatScore(14.0)).toBe('14');
    expect(formatScore(6.5)).toBe('6.5');

    expect(resolveGradeBand(17).grade).toBe('A');
    expect(resolveGradeBand(14.5).grade).toBe('B');
    expect(resolveGradeBand(12.2).grade).toBe('C');
    expect(resolveGradeBand(10).grade).toBe('D');
    expect(resolveGradeBand(8.5).grade).toBe('E');
    expect(resolveGradeBand(5).grade).toBe('F');

    expect(formatOrdinal(1)).toBe('1st');
    expect(formatOrdinal(2)).toBe('2nd');
    expect(formatOrdinal(3)).toBe('3rd');
    expect(formatOrdinal(4)).toBe('4th');
    expect(formatOrdinal(11)).toBe('11th');
  });

  it('computes weighted averages, tied ranks (1st, 2nd, 2nd, 4th), Best in English & Math, and validates missing marks', () => {
    const marks: SchoolMarkRecord[] = [
      // Amina: (18*4 + 15*2) / 6 = 17.00 -> 1st, Best in Math (18)
      mkMark('m1', 'stu-1', 'Mathematics', 't1s1', 18),
      mkMark('m2', 'stu-1', 'English', 't1s1', 15),
      // Brice: (14*4 + 17*2) / 6 = 90/6 = 15.00 -> 2nd (tied), Best in English (17)
      mkMark('m3', 'stu-2', 'Mathematics', 't1s1', 14),
      mkMark('m4', 'stu-2', 'English', 't1s1', 17),
      // Claire: (15*4 + 15*2) / 6 = 90/6 = 15.00 -> 2nd (tied)
      mkMark('m5', 'stu-3', 'Mathematics', 't1s1', 15),
      mkMark('m6', 'stu-3', 'English', 't1s1', 15),
      // Daniel: Missing required English mark -> incomplete + at-risk (7/20)
      mkMark('m7', 'stu-4', 'Mathematics', 't1s1', 7),
    ];

    const attendance: AttendanceRecord[] = [
      {
        id: 'att-1',
        school_id: SCHOOL_ID,
        student_id: 'stu-1',
        student_name: 'Amina Bello',
        class_level: 'Form 5 Science',
        subject: 'General',
        session_date: '2026-10-10',
        status: 'present',
        note: null,
        recorded_by: 'teacher-1',
      },
      {
        id: 'att-2',
        school_id: SCHOOL_ID,
        student_id: 'stu-1',
        student_name: 'Amina Bello',
        class_level: 'Form 5 Science',
        subject: 'General',
        session_date: '2026-10-11',
        status: 'absent',
        note: null,
        recorded_by: 'teacher-1',
      },
    ];

    const bundle = computeClassResults({
      classLevel: 'Form 5 Science',
      periodKey: 't1s1',
      academicYear: '2026',
      students: ROSTER,
      marks,
      attendance,
      weightingProfiles: [FORM5_PROFILE],
      coefficients: FORM5_COEFFS,
      classTeacherName: 'Mr. Tabi',
    });

    const byId = new Map(bundle.students.map((s) => [s.studentId, s]));
    expect(byId.get('stu-1')?.averageOn20).toBe(17);
    expect(byId.get('stu-1')?.rank).toBe(1);
    expect(byId.get('stu-1')?.isComplete).toBe(true);
    expect(byId.get('stu-1')?.attendance.ratePct).toBe(50);

    // Competition ranking: 1st, 2nd, 2nd, 4th
    expect(byId.get('stu-2')?.rank).toBe(2);
    expect(byId.get('stu-3')?.rank).toBe(2);
    expect(byId.get('stu-4')?.rank).toBe(4);
    expect(byId.get('stu-4')?.isComplete).toBe(false);
    expect(byId.get('stu-4')?.missingSubjects).toContain('English');

    // Best in English & Best in Mathematics
    expect(bundle.bestInMathematics?.students.map((s) => s.studentName)).toEqual([
      'Amina Bello',
    ]);
    expect(bundle.bestInEnglish?.students.map((s) => s.studentName)).toEqual([
      'Brice Ngono',
    ]);
    expect(bundle.metrics.passRatePct).toBe(75);
    expect(bundle.metrics.failRatePct).toBe(25);
    expect(bundle.validationSummary.completeCount).toBe(3);
    expect(bundle.validationSummary.incompleteCount).toBe(1);
  });

  it('preserves immutable historical snapshots and detects drift when live marks change after release', () => {
    const initialMarks: SchoolMarkRecord[] = [
      mkMark('m1', 'stu-1', 'Mathematics', 't1s1', 16),
      mkMark('m2', 'stu-1', 'English', 't1s1', 14),
    ];
    const bundle1 = computeClassResults({
      classLevel: 'Form 5 Science',
      periodKey: 't1s1',
      academicYear: '2026',
      students: [ROSTER[0]],
      marks: initialMarks,
      weightingProfiles: [FORM5_PROFILE],
      coefficients: FORM5_COEFFS,
    });
    const live1 = bundle1.students[0];
    const snapshot = createReportCardSnapshot(live1, bundle1.metrics);

    const publishedRecord: ReportCardRecord = {
      id: 'rc-1',
      school_id: SCHOOL_ID,
      student_id: 'stu-1',
      class_level: 'Form 5 Science',
      period_key: 't1s1',
      academic_year: '2026',
      workflow_status: 'published',
      version_number: 1,
      is_complete: true,
      validation_issues: [],
      class_teacher_name: 'Mr. Tabi',
      class_master_remark: 'Excellent',
      principal_remark: 'Keep it up',
      conduct_rating: 'Excellent',
      promotion_decision: 'Promoted',
      weighting_profile_label: live1.weightingLabel,
      published_snapshot: snapshot,
      published_at: '2026-10-20T12:00:00Z',
    };

    // Simulate teacher modifying Math mark later from 16 -> 12
    const editedMarks: SchoolMarkRecord[] = [
      mkMark('m1', 'stu-1', 'Mathematics', 't1s1', 12),
      mkMark('m2', 'stu-1', 'English', 't1s1', 14),
    ];
    const bundle2 = computeClassResults({
      classLevel: 'Form 5 Science',
      periodKey: 't1s1',
      academicYear: '2026',
      students: [ROSTER[0]],
      marks: editedMarks,
      weightingProfiles: [FORM5_PROFILE],
      coefficients: FORM5_COEFFS,
      records: [publishedRecord],
    });
    const live2 = bundle2.students[0];
    expect(hasDriftSinceSnapshot(live2, snapshot)).toBe(true);

    // Hydrating from publishedRecord MUST still preserve the original released average (15.33), NOT silently show 12.67!
    const frozen = hydrateReportFromRecord(publishedRecord, live2)!;
    expect(frozen.isFrozenSnapshot).toBe(true);
    expect(frozen.hasDriftFromPublished).toBe(true);
    expect(frozen.averageOn20).toBe(live1.averageOn20);
  });

  it('computes school-wide Best & Weakest Class and flags incompatible weighting systems', () => {
    const otherStudent: StudentRosterRecord = {
      ...ROSTER[0],
      id: 'stu-other',
      student_name: 'Paul Eto',
      class_level: 'Form 4 Electrical',
    };
    const marks: SchoolMarkRecord[] = [
      mkMark('s1', 'stu-1', 'Mathematics', 't1s1', 18, 20, 'Form 5 Science'),
      mkMark('s2', 'stu-other', 'Mathematics', 't1s1', 11, 20, 'Form 4 Electrical'),
    ];

    const summary = computeSchoolAnalytics({
      classNames: ['Form 5 Science', 'Form 4 Electrical'],
      periodKey: 't1s1',
      academicYear: '2026',
      students: [ROSTER[0], otherStudent],
      marks,
      weightingProfiles: [FORM5_PROFILE],
      coefficients: FORM5_COEFFS,
    });

    expect(summary.bestPerformingClass?.classLevel).toBe('Form 5 Science');
    expect(summary.weakestPerformingClass?.classLevel).toBe('Form 4 Electrical');
    expect(summary.hasIncompatibleWeightingSystems).toBe(true);
    expect(summary.weightingComparabilityNote).toBeTruthy();
  });

  it('generates valid multi-page A4 PDF bytes for individual and bulk class report card bundles', async () => {
    const marks: SchoolMarkRecord[] = [
      mkMark('p1', 'stu-1', 'Mathematics', 't1s1', 17),
      mkMark('p2', 'stu-1', 'English', 't1s1', 15),
      mkMark('p3', 'stu-2', 'Mathematics', 't1s1', 13),
      mkMark('p4', 'stu-2', 'English', 't1s1', 14),
    ];
    const bundle = computeClassResults({
      classLevel: 'Form 5 Science',
      periodKey: 't1s1',
      academicYear: '2026',
      students: ROSTER.slice(0, 2),
      marks,
      weightingProfiles: [FORM5_PROFILE],
      coefficients: FORM5_COEFFS,
    });

    const pdfBytes = await buildReportCardsPdfBytes({
      reports: bundle.students,
      classMetrics: bundle.metrics,
      schoolInfo: null,
      scale: '20',
    });

    const decoded = new TextDecoder('latin1').decode(pdfBytes);
    expect(decoded.startsWith('%PDF-1.4')).toBe(true);
    expect(decoded.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(decoded).toContain('Amina Bello');
    expect(decoded).toContain('Brice Ngono');
    expect(decoded).toContain('Form 5 Exam Class Weighting');
    expect(decoded).toContain('Page 1 of 2');
    expect(decoded).toContain('Page 2 of 2');
  });
});
