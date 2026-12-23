/**
 * School-Wide Academic Power-Ranking Engine for End-of-Year Awards.
 *
 * Accounts for the relative academic difficulty of each class level using
 * progressive class-level difficulty coefficients so an 18/20 in Lower Sixth
 * (18 × 1.15 = 20.70) ranks ahead of a 19/20 in Form 1 (19 × 0.88 = 16.72).
 *
 * Coefficients are calibrated consistently across the whole school, transparent
 * on every row, and tunable by School Administrators.
 */

import { BRAND } from '../config/brand';
import type {
  AttendanceRecord,
  SchoolMarkRecord,
  StudentRosterRecord,
} from '../api/schoolApi';
import {
  assignCompetitionRanks,
  computeClassResults,
  round2,
  type ClassWeightingProfile,
  type ReportCardRecord,
  type ReportPeriodKey,
  type StudentReportData,
  type SubjectCoefficientConfig,
} from './academicAnalytics';

export type PowerRankingLevelKey =
  | 'class_4'
  | 'class_5'
  | 'class_6'
  | 'form_1'
  | 'form_2'
  | 'form_3'
  | 'form_4'
  | 'form_5'
  | 'lower_sixth'
  | 'upper_sixth'
  | 'vocational_y1'
  | 'vocational_y2'
  | 'vocational_adv'
  | 'other';

export interface ClassDifficultyLevelSpec {
  key: PowerRankingLevelKey;
  label: string;
  division:
    | 'Upper Primary'
    | 'Lower Secondary'
    | 'O-Level Secondary'
    | 'Upper Secondary'
    | 'Vocational / Technical';
  defaultCoefficient: number;
  rationale: string;
}

/**
 * Calibrated progressive class-level difficulty coefficients across Cameroonian
 * primary, secondary, sixth-form, and vocational tracks.
 *
 * Example verification:
 *   Form 1 (19.00/20 × 0.88)      = 16.72 Power Index
 *   Lower Sixth (18.00/20 × 1.15) = 20.70 Power Index  -> Lower Sixth ranks higher!
 */
export const DEFAULT_CLASS_DIFFICULTY_LEVELS: ClassDifficultyLevelSpec[] = [
  {
    key: 'class_4',
    label: 'Class 4 / Primary 4',
    division: 'Upper Primary',
    defaultCoefficient: 0.78,
    rationale: 'Foundational upper-primary curriculum',
  },
  {
    key: 'class_5',
    label: 'Class 5 / CM1',
    division: 'Upper Primary',
    defaultCoefficient: 0.81,
    rationale: 'Intermediate upper-primary curriculum',
  },
  {
    key: 'class_6',
    label: 'Class 6 / CM2',
    division: 'Upper Primary',
    defaultCoefficient: 0.84,
    rationale: 'First School Leaving Certificate (FSLC) exam year',
  },
  {
    key: 'form_1',
    label: 'Form 1 / 6ème',
    division: 'Lower Secondary',
    defaultCoefficient: 0.88,
    rationale: 'Introductory secondary curriculum',
  },
  {
    key: 'form_2',
    label: 'Form 2 / 5ème',
    division: 'Lower Secondary',
    defaultCoefficient: 0.92,
    rationale: 'Developing secondary analytical depth',
  },
  {
    key: 'form_3',
    label: 'Form 3 / 4ème',
    division: 'Lower Secondary',
    defaultCoefficient: 0.96,
    rationale: 'Upper-junior secondary transition',
  },
  {
    key: 'form_4',
    label: 'Form 4 / 3ème',
    division: 'O-Level Secondary',
    defaultCoefficient: 1.02,
    rationale: 'Pre-GCE O-Level / BEPC specialized subjects',
  },
  {
    key: 'form_5',
    label: 'Form 5 / 2nde',
    division: 'O-Level Secondary',
    defaultCoefficient: 1.08,
    rationale: 'GCE O-Level national examination year',
  },
  {
    key: 'lower_sixth',
    label: 'Lower Sixth / 1ère',
    division: 'Upper Secondary',
    defaultCoefficient: 1.15,
    rationale: 'GCE A-Level / Probatoire intensive specialized coursework',
  },
  {
    key: 'upper_sixth',
    label: 'Upper Sixth / Terminale',
    division: 'Upper Secondary',
    defaultCoefficient: 1.22,
    rationale: 'GCE A-Level / Baccalauréat terminal examination year',
  },
  {
    key: 'vocational_y1',
    label: 'Vocational Year 1 / CAP',
    division: 'Vocational / Technical',
    defaultCoefficient: 1.05,
    rationale: 'Technical theory + industrial workshop assessments',
  },
  {
    key: 'vocational_y2',
    label: 'Vocational Year 2 / Probatoire Tech',
    division: 'Vocational / Technical',
    defaultCoefficient: 1.12,
    rationale: 'Advanced applied engineering & trade certification',
  },
  {
    key: 'vocational_adv',
    label: 'Advanced Vocational / BTS',
    division: 'Vocational / Technical',
    defaultCoefficient: 1.2,
    rationale: 'Post-secondary higher technical diploma standard',
  },
  {
    key: 'other',
    label: 'Other / General Track',
    division: 'Vocational / Technical',
    defaultCoefficient: 1.0,
    rationale: 'Baseline neutral difficulty multiplier (1.00)',
  },
];

export type DifficultyCoefficientMap = Record<PowerRankingLevelKey, number>;

export function getDefaultDifficultyMap(): DifficultyCoefficientMap {
  const map = {} as DifficultyCoefficientMap;
  for (const spec of DEFAULT_CLASS_DIFFICULTY_LEVELS) {
    map[spec.key] = spec.defaultCoefficient;
  }
  return map;
}

const STORAGE_KEY_PREFIX = `${BRAND.id}_power_rank_coeffs_v1_`;

export function loadPowerRankingCoefficients(
  schoolId: string,
): DifficultyCoefficientMap {
  const defaults = getDefaultDifficultyMap();
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${schoolId}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<DifficultyCoefficientMap>;
    for (const spec of DEFAULT_CLASS_DIFFICULTY_LEVELS) {
      const val = parsed[spec.key];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0.5 && val <= 1.6) {
        defaults[spec.key] = round2(val);
      }
    }
    return defaults;
  } catch {
    return defaults;
  }
}

export function savePowerRankingCoefficients(
  schoolId: string,
  map: DifficultyCoefficientMap,
): void {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${schoolId}`, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

/**
 * Resolves any class name (e.g. "Lower Sixth Science", "Form 1A", "Upper Sixth Arts",
 * "Class 6", "CAP Electrical Year 1") to its calibrated difficulty level key.
 */
export function detectPowerRankingLevel(classLevel: string): ClassDifficultyLevelSpec {
  const s = classLevel.trim().toLowerCase();
  const find = (key: PowerRankingLevelKey) =>
    DEFAULT_CLASS_DIFFICULTY_LEVELS.find((d) => d.key === key)!;

  if (/\b(upper\s*sixth|u\.?s\.?[sa]?|terminale|tle)\b/.test(s)) {
    return find('upper_sixth');
  }
  if (/\b(lower\s*sixth|l\.?s\.?[sa]?|1ere|1ère|premiere|première)\b/.test(s)) {
    return find('lower_sixth');
  }
  if (/\b(form\s*5[a-z]?|f5[a-z]?|2nde|seconde)\b/.test(s)) {
    return find('form_5');
  }
  if (/\b(form\s*4[a-z]?|f4[a-z]?|3e|3eme|3ème|troisieme|troisième)\b/.test(s)) {
    return find('form_4');
  }
  if (/\b(form\s*3[a-z]?|f3[a-z]?|4e|4eme|4ème)\b/.test(s)) {
    return find('form_3');
  }
  if (/\b(form\s*2[a-z]?|f2[a-z]?|5e|5eme|5ème)\b/.test(s)) {
    return find('form_2');
  }
  if (/\b(form\s*1[a-z]?|f1[a-z]?|6e|6eme|6ème)\b/.test(s)) {
    return find('form_1');
  }
  if (/\b(class\s*6[a-z]?|primary\s*6[a-z]?|p6[a-z]?|cm\s*2)\b/.test(s)) {
    return find('class_6');
  }
  if (/\b(class\s*5[a-z]?|primary\s*5[a-z]?|p5[a-z]?|cm\s*1)\b/.test(s)) {
    return find('class_5');
  }
  if (/\b(class\s*4[a-z]?|primary\s*4[a-z]?|p4[a-z]?|upper\s*primary)\b/.test(s)) {
    return find('class_4');
  }
  if (/\b(bts|hnd|advanced|year\s*3|level\s*3)\b/.test(s)) {
    return find('vocational_adv');
  }
  if (/\b(probatoire|year\s*2|level\s*2)\b/.test(s)) {
    return find('vocational_y2');
  }
  if (/\b(cap|year\s*1|level\s*1|welding|electric|mechanic|plumbing|industrial)\b/.test(s)) {
    return find('vocational_y1');
  }
  return find('other');
}

export type AwardLaureateTier =
  | 'School Dux (Gold)'
  | 'Vice-Dux (Silver)'
  | 'Third Laureate (Bronze)'
  | 'Dean’s Distinction'
  | 'Honour Roll Laureate'
  | 'Merit Award'
  | 'Participant';

export interface PowerRankedStudent {
  studentId: string;
  studentName: string;
  matricule: string;
  classLevel: string;
  levelKey: PowerRankingLevelKey;
  levelLabel: string;
  division: ClassDifficultyLevelSpec['division'];
  rawAverageOn20: number;
  difficultyCoefficient: number;
  /** School-wide adjusted academic power index = rawAverageOn20 * difficultyCoefficient */
  powerScore: number;
  classRank: number | null;
  classSize: number;
  schoolPowerRank: number;
  divisionRank: number;
  awardTier: AwardLaureateTier;
  grade: StudentReportData['grade'];
  subjectsEvaluated: number;
  passed: boolean;
}

export interface DivisionChampion {
  division: ClassDifficultyLevelSpec['division'];
  powerScore: number;
  students: PowerRankedStudent[];
}

export interface SchoolPowerRankingResult {
  periodKey: ReportPeriodKey;
  academicYear: string;
  totalRanked: number;
  coefficientsUsed: DifficultyCoefficientMap;
  students: PowerRankedStudent[];
  top3Overall: PowerRankedStudent[];
  divisionChampions: DivisionChampion[];
  averagePowerScore: number;
  highestPowerScore: number;
}

function assignAwardTier(rank: number, rawAvg: number, passed: boolean): AwardLaureateTier {
  if (!passed) return 'Participant';
  if (rank === 1) return 'School Dux (Gold)';
  if (rank === 2) return 'Vice-Dux (Silver)';
  if (rank === 3) return 'Third Laureate (Bronze)';
  if (rank <= 10 && rawAvg >= 15) return 'Dean’s Distinction';
  if (rawAvg >= 14) return 'Honour Roll Laureate';
  if (rawAvg >= 12) return 'Merit Award';
  return 'Participant';
}

export function computeSchoolPowerRanking(params: {
  classNames: string[];
  periodKey: ReportPeriodKey;
  academicYear: string;
  students: StudentRosterRecord[];
  marks: SchoolMarkRecord[];
  attendance?: AttendanceRecord[];
  weightingProfiles?: ClassWeightingProfile[];
  coefficients?: SubjectCoefficientConfig[];
  records?: ReportCardRecord[];
  difficultyOverrides?: Partial<DifficultyCoefficientMap>;
}): SchoolPowerRankingResult {
  const coeffMap: DifficultyCoefficientMap = {
    ...getDefaultDifficultyMap(),
    ...(params.difficultyOverrides ?? {}),
  };

  const uniqueClasses = Array.from(
    new Set([
      ...params.classNames,
      ...params.students.map((s) => s.class_level).filter(Boolean),
      ...params.marks.map((m) => m.class_level).filter(Boolean),
    ]),
  ).sort((a, b) => a.localeCompare(b));

  const unranked: Array<
    Omit<PowerRankedStudent, 'schoolPowerRank' | 'divisionRank' | 'awardTier'>
  > = [];

  for (const cls of uniqueClasses) {
    const bundle = computeClassResults({
      classLevel: cls,
      periodKey: params.periodKey,
      academicYear: params.academicYear,
      students: params.students,
      marks: params.marks,
      attendance: params.attendance,
      weightingProfiles: params.weightingProfiles,
      coefficients: params.coefficients,
      records: params.records,
    });
    const spec = detectPowerRankingLevel(cls);
    const diffCoeff = coeffMap[spec.key] ?? spec.defaultCoefficient;

    for (const st of bundle.students) {
      if (st.subjects.length === 0) continue;
      const powerScore = round2(st.averageOn20 * diffCoeff);
      unranked.push({
        studentId: st.studentId,
        studentName: st.studentName,
        matricule: st.matricule,
        classLevel: st.classLevel,
        levelKey: spec.key,
        levelLabel: spec.label,
        division: spec.division,
        rawAverageOn20: st.averageOn20,
        difficultyCoefficient: diffCoeff,
        powerScore,
        classRank: st.rank,
        classSize: st.totalRankedStudents,
        grade: st.grade,
        subjectsEvaluated: st.subjects.length,
        passed: st.passed,
      });
    }
  }

  // Overall competition ranking strictly by Power Score (ties receive equal rank!)
  const overallRankMap = assignCompetitionRanks(unranked, (s) => s.powerScore);

  // Per-division competition ranking
  const byDivision = new Map<
    ClassDifficultyLevelSpec['division'],
    typeof unranked
  >();
  for (const item of unranked) {
    const list = byDivision.get(item.division) ?? [];
    list.push(item);
    byDivision.set(item.division, list);
  }
  const divRankLookup = new Map<string, number>();
  for (const list of byDivision.values()) {
    const dMap = assignCompetitionRanks(list, (s) => s.powerScore);
    for (const item of list) {
      divRankLookup.set(item.studentId, dMap.get(item) ?? 1);
    }
  }

  const ranked: PowerRankedStudent[] = unranked
    .map((item) => {
      const schoolPowerRank = overallRankMap.get(item) ?? 1;
      const divisionRank = divRankLookup.get(item.studentId) ?? 1;
      return {
        ...item,
        schoolPowerRank,
        divisionRank,
        awardTier: assignAwardTier(
          schoolPowerRank,
          item.rawAverageOn20,
          item.passed,
        ),
      };
    })
    .sort(
      (a, b) =>
        a.schoolPowerRank - b.schoolPowerRank ||
        b.rawAverageOn20 - a.rawAverageOn20 ||
        a.studentName.localeCompare(b.studentName),
    );

  const top3Overall = ranked.filter((s) => s.schoolPowerRank <= 3);

  const divisionChampions: DivisionChampion[] = Array.from(
    byDivision.keys(),
  ).map((division) => {
    const champs = ranked.filter(
      (s) => s.division === division && s.divisionRank === 1,
    );
    return {
      division,
      powerScore: champs[0]?.powerScore ?? 0,
      students: champs,
    };
  });

  const avgPower =
    ranked.length > 0
      ? round2(
          ranked.reduce((acc, s) => acc + s.powerScore, 0) / ranked.length,
        )
      : 0;

  return {
    periodKey: params.periodKey,
    academicYear: params.academicYear,
    totalRanked: ranked.length,
    coefficientsUsed: coeffMap,
    students: ranked,
    top3Overall,
    divisionChampions,
    averagePowerScore: avgPower,
    highestPowerScore: ranked[0]?.powerScore ?? 0,
  };
}
