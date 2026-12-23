import { describe, expect, it } from 'vitest';
import type {
  AttendanceRecord,
  SchoolMarkRecord,
  StudentRosterRecord,
} from '../api/schoolApi';
import { computeClassResults } from './academicAnalytics';
import {
  DEFAULT_CLASS_DIFFICULTY_LEVELS,
  computeSchoolPowerRanking,
  detectPowerRankingLevel,
} from './powerRanking';
import { computeStudentSevenAnalytics } from './studentAnalytics';

function makeStudent(
  id: string,
  studentName: string,
  classLevel: string,
): StudentRosterRecord {
  return {
    id,
    school_id: 'cfpmi-1',
    student_name: studentName,
    email: `${id}@cfpmi.edu.cm`,
    class_level: classLevel,
    matricule: `MAT-${id.toUpperCase()}`,
    parent_contact: '+237 670 00 00 00',
    gender: 'M',
    status: 'active',
    source: 'roster',
  };
}

function makeMark(
  studentId: string,
  classLevel: string,
  subject: string,
  score: number,
  sequence = 't1s1',
  year = '2026',
): SchoolMarkRecord {
  return {
    id: `${studentId}-${subject}-${sequence}`,
    school_id: 'cfpmi-1',
    student_id: studentId,
    class_level: classLevel,
    subject,
    sequence,
    academic_year: year,
    score,
    max_score: 20,
    teacher_name: 'Mr. Ndifor',
    teacher_remark: '',
    graded_at: '2026-01-15T10:00:00Z',
  };
}

describe('School-Wide Academic Power-Ranking Engine', () => {
  it('detects progressive class difficulty levels accurately including section letters', () => {
    expect(detectPowerRankingLevel('Class 5A').key).toBe('class_5');
    expect(detectPowerRankingLevel('Form 1B').key).toBe('form_1');
    expect(detectPowerRankingLevel('Form 4 Science').key).toBe('form_4');
    expect(detectPowerRankingLevel('Form 5A').key).toBe('form_5');
    expect(detectPowerRankingLevel('Lower Sixth Science').key).toBe('lower_sixth');
    expect(detectPowerRankingLevel('Upper Sixth Arts').key).toBe('upper_sixth');
    expect(detectPowerRankingLevel('Terminale C').key).toBe('upper_sixth');
    expect(detectPowerRankingLevel('Première D').key).toBe('lower_sixth');
    expect(detectPowerRankingLevel('BTS Year 2').key).toBe('vocational_adv');
  });

  it('ranks an 18/20 in Lower Sixth ABOVE a 19/20 in Form 1 due to class-level difficulty coefficients', () => {
    const students = [
      makeStudent('s-f1', 'Amina Form One', 'Form 1'),
      makeStudent('s-l6', 'Ndi Lower Sixth', 'Lower Sixth'),
      makeStudent('s-u6', 'Benoit Upper Sixth', 'Upper Sixth'),
    ];
    const marks = [
      makeMark('s-f1', 'Form 1', 'Mathematics', 19),
      makeMark('s-f1', 'Form 1', 'English', 19),
      makeMark('s-l6', 'Lower Sixth', 'Mathematics', 18),
      makeMark('s-l6', 'Lower Sixth', 'Physics', 18),
      makeMark('s-u6', 'Upper Sixth', 'Mathematics', 17),
      makeMark('s-u6', 'Upper Sixth', 'Physics', 17),
    ];

    const result = computeSchoolPowerRanking({
      classNames: ['Form 1', 'Lower Sixth', 'Upper Sixth'],
      periodKey: 't1s1',
      academicYear: '2026',
      students,
      marks,
      attendance: [],
      weightingProfiles: [],
      coefficients: [],
      records: [],
    });

    expect(result.students).toHaveLength(3);
    // Upper Sixth: 17 * 1.22 = 20.74 -> #1
    // Lower Sixth: 18 * 1.15 = 20.70 -> #2
    // Form 1:      19 * 0.88 = 16.72 -> #3
    expect(result.students[0].studentId).toBe('s-u6');
    expect(result.students[0].powerScore).toBeCloseTo(20.74, 2);
    expect(result.students[1].studentId).toBe('s-l6');
    expect(result.students[1].powerScore).toBeCloseTo(20.7, 2);
    expect(result.students[2].studentId).toBe('s-f1');
    expect(result.students[2].powerScore).toBeCloseTo(16.72, 2);

    // Core rule: 18 in Lower Sixth ranks strictly ahead of 19 in Form 1
    expect(result.students[1].schoolPowerRank).toBeLessThan(
      result.students[2].schoolPowerRank,
    );
    expect(result.top3Overall[0]?.studentId).toBe('s-u6');
  });

  it('assigns tied competition ranks and respects admin difficulty coefficient overrides', () => {
    const students = [
      makeStudent('s1', 'Student A', 'Form 1'),
      makeStudent('s2', 'Student B', 'Form 1'),
      makeStudent('s3', 'Student C', 'Form 5'),
    ];
    const marks = [
      makeMark('s1', 'Form 1', 'Mathematics', 15),
      makeMark('s2', 'Form 1', 'Mathematics', 15),
      makeMark('s3', 'Form 5', 'Mathematics', 14),
    ];

    const result = computeSchoolPowerRanking({
      classNames: ['Form 1', 'Form 5'],
      periodKey: 't1s1',
      academicYear: '2026',
      students,
      marks,
      attendance: [],
      weightingProfiles: [],
      coefficients: [],
      records: [],
      difficultyOverrides: { form_1: 1.0, form_5: 1.2 },
    });

    // Form 5: 14 * 1.2 = 16.8 -> #1
    // Form 1 tied: 15 * 1.0 = 15.0 -> both #2
    expect(result.students[0].studentId).toBe('s3');
    expect(result.students[0].schoolPowerRank).toBe(1);
    expect(result.students[1].schoolPowerRank).toBe(2);
    expect(result.students[2].schoolPowerRank).toBe(2);
    expect(result.divisionChampions.length).toBeGreaterThanOrEqual(2);
  });

  it('keeps default difficulty coefficients strictly progressive across secondary levels', () => {
    const map = Object.fromEntries(
      DEFAULT_CLASS_DIFFICULTY_LEVELS.map((l) => [l.key, l.defaultCoefficient]),
    );
    expect(map.class_4).toBeLessThan(map.class_6);
    expect(map.class_6).toBeLessThan(map.form_1);
    expect(map.form_1).toBeLessThan(map.form_3);
    expect(map.form_3).toBeLessThan(map.form_5);
    expect(map.form_5).toBeLessThan(map.lower_sixth);
    expect(map.lower_sixth).toBeLessThan(map.upper_sixth);
  });
});

describe('Seven Meaningful Student Analytics Engine', () => {
  it('computes all 7 analytics strictly from real student marks, class peers, and attendance', () => {
    const students = [
      makeStudent('stu-1', 'Tanyi Emmanuel', 'Form 4'),
      makeStudent('stu-2', 'Ngono Marie', 'Form 4'),
      makeStudent('stu-3', 'Fonkeng Paul', 'Form 4'),
    ];
    const marks = [
      // Seq 1
      makeMark('stu-1', 'Form 4', 'Mathematics', 12, 't1s1'),
      makeMark('stu-1', 'Form 4', 'English', 14, 't1s1'),
      makeMark('stu-1', 'Form 4', 'Physics', 9, 't1s1'),
      // Seq 2 (improving!)
      makeMark('stu-1', 'Form 4', 'Mathematics', 15, 't1s2'),
      makeMark('stu-1', 'Form 4', 'English', 15, 't1s2'),
      makeMark('stu-1', 'Form 4', 'Physics', 11, 't1s2'),
      // Peers in Term 1 (t1s1 + t1s2)
      makeMark('stu-2', 'Form 4', 'Mathematics', 18, 't1s1'),
      makeMark('stu-2', 'Form 4', 'English', 16, 't1s1'),
      makeMark('stu-2', 'Form 4', 'Physics', 17, 't1s1'),
      makeMark('stu-3', 'Form 4', 'Mathematics', 8, 't1s1'),
      makeMark('stu-3', 'Form 4', 'English', 9, 't1s1'),
      makeMark('stu-3', 'Form 4', 'Physics', 7, 't1s1'),
    ];
    const attendance: AttendanceRecord[] = [
      {
        id: 'att-1',
        school_id: 'cfpmi-1',
        student_id: 'stu-1',
        student_name: 'Tanyi Emmanuel',
        class_level: 'Form 4',
        subject: 'General',
        session_date: '2026-01-10',
        status: 'present',
        note: null,
        recorded_by: 'teacher-1',
      },
      {
        id: 'att-2',
        school_id: 'cfpmi-1',
        student_id: 'stu-1',
        student_name: 'Tanyi Emmanuel',
        class_level: 'Form 4',
        subject: 'General',
        session_date: '2026-01-11',
        status: 'absent',
        note: null,
        recorded_by: 'teacher-1',
      },
    ];

    const bundle = computeClassResults({
      classLevel: 'Form 4',
      periodKey: 'term1',
      academicYear: '2026',
      students,
      marks,
      attendance,
      weightingProfiles: [],
      coefficients: [
        {
          id: 'c1',
          school_id: 'cfpmi-1',
          class_level: 'Form 4',
          academic_year: '2026',
          subject: 'Mathematics',
          coefficient: 5,
          category: 'Core',
          is_required: true,
        },
        {
          id: 'c2',
          school_id: 'cfpmi-1',
          class_level: 'Form 4',
          academic_year: '2026',
          subject: 'Physics',
          coefficient: 4,
          category: 'Sciences',
          is_required: true,
        },
        {
          id: 'c3',
          school_id: 'cfpmi-1',
          class_level: 'Form 4',
          academic_year: '2026',
          subject: 'English',
          coefficient: 3,
          category: 'Languages',
          is_required: true,
        },
      ],
      records: [],
    });

    const report = bundle.students.find((s) => s.studentId === 'stu-1')!;
    const analytics = computeStudentSevenAnalytics({
      report,
      trendPoints: [
        {
          periodKey: 't1s1',
          label: 'Term 1 — Sequence 1',
          shortLabel: 'T1S1',
          averageOn20: 11.5,
          passRatePct: 100,
          evaluatedCount: 1,
        },
        {
          periodKey: 't1s2',
          label: 'Term 1 — Sequence 2',
          shortLabel: 'T1S2',
          averageOn20: 13.7,
          passRatePct: 100,
          evaluatedCount: 1,
        },
      ],
      classAverageOn20: bundle.metrics.averageOn20,
    });

    // 1. Progression & Forecast
    expect(analytics.progression.evaluatedPeriods).toBe(2);
    expect(analytics.progression.direction).toBe('rising');
    expect(analytics.progression.projectedNextOn20).not.toBeNull();

    // 2. Subject Mastery Radar
    expect(analytics.masteryRadar.axes).toHaveLength(3);

    // 3. Coefficient Impact & Leverage
    expect(analytics.coefficientImpact.rows).toHaveLength(3);
    expect(analytics.coefficientImpact.highestLeverageSubject).not.toBeNull();

    // 4. Consistency & Reliability
    expect(analytics.consistency.reliabilityIndex).toBeGreaterThan(0);
    expect(analytics.consistency.strongestSubject).toBe('English');
    expect(analytics.consistency.weakestSubject).toBe('Physics');

    // 5. Pass-Margin & Target Sensitivity
    expect(analytics.passMargin.marginOn20).toBeGreaterThan(0);
    expect(analytics.passMargin.milestones.length).toBeGreaterThan(0);

    // 6. Peer Benchmark & Percentile Standing
    expect(analytics.peerBenchmark.hasPeerBenchmarks).toBe(true);
    expect(analytics.peerBenchmark.subjectBenchmarks).toHaveLength(3);

    // 7. Attendance & Study Momentum
    expect(analytics.attendanceMomentum.totalSessions).toBe(2);
    expect(analytics.attendanceMomentum.attendanceRatePct).toBe(50);
  });
});
