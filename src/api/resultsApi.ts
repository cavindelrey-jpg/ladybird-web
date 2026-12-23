import { supabase } from '../lib/supabase';
import { resolveSchoolId } from '../lib/schoolId';
import { BRAND } from '../config/brand';
import type {
  ClassLevelTier,
  ClassWeightingProfile,
  ConductRating,
  PromotionDecision,
  ReportCardAmendmentRecord,
  ReportCardRecord,
  ReportCardSnapshot,
  ReportWorkflowStatus,
  SubjectCoefficientConfig,
  ValidationIssue,
  WeightingMethod,
} from '../lib/academicAnalytics';
import type { SchoolMarkRecord } from './schoolApi';

function isTableMissingError(
  err: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!err) return false;
  const code = String(err.code ?? '');
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

let profilesTableAvailable: boolean | null = null;
let coeffTableAvailable: boolean | null = null;
let recordsTableAvailable: boolean | null = null;
let amendmentsTableAvailable: boolean | null = null;

function localProfilesKey(schoolId: string, academicYear: string): string {
  return `${BRAND.id}_weighting_profiles_v2_${schoolId}_${academicYear}`;
}

function localCoeffKey(schoolId: string, academicYear: string): string {
  return `${BRAND.id}_subject_coefficients_v2_${schoolId}_${academicYear}`;
}

function localRecordsKey(schoolId: string, academicYear: string): string {
  return `${BRAND.id}_report_card_records_v2_${schoolId}_${academicYear}`;
}

function localAmendmentsKey(schoolId: string, academicYear: string): string {
  return `${BRAND.id}_report_card_amendments_v2_${schoolId}_${academicYear}`;
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

// ─── Full-Year Marks Loader (All Sequences for Analytics & Term Reports) ────

export async function fetchAcademicYearMarks(params: {
  schoolId: string;
  academicYear?: string;
  classLevel?: string;
  studentId?: string;
}): Promise<{ data: SchoolMarkRecord[]; error: string | null }> {
  const sid = resolveSchoolId(params.schoolId);
  if (!sid) return { data: [], error: null };

  let q = supabase.from('school_marks').select('*').eq('school_id', sid);
  if (params.studentId) q = q.eq('student_id', params.studentId);
  if (params.classLevel && params.classLevel !== 'All') {
    q = q.eq('class_level', params.classLevel);
  }
  if (params.academicYear && params.academicYear !== 'All') {
    q = q.eq('academic_year', params.academicYear);
  }

  const { data, error } = await q.order('subject', { ascending: true }).limit(5000);
  if (error) return { data: [], error: error.message };

  return {
    data: (data ?? []).map((m) => ({
      id: String(m.id),
      school_id: String(m.school_id),
      student_id: String(m.student_id),
      class_level: String(m.class_level ?? ''),
      subject: String(m.subject ?? ''),
      teacher_name: String(m.teacher_name ?? ''),
      teacher_remark: m.teacher_remark ? String(m.teacher_remark) : '',
      sequence: String(m.sequence ?? 't1s1'),
      academic_year: String(m.academic_year ?? ''),
      score: Number(m.score ?? 0),
      max_score: Number(m.max_score ?? 20),
      graded_at: m.graded_at ? String(m.graded_at) : null,
    })),
    error: null,
  };
}

// ─── Class Teachers / Class Masters Lookup (`users.class_master_of_class`) ──

export async function fetchClassTeachersMap(
  schoolId: string,
): Promise<Record<string, string>> {
  const sid = resolveSchoolId(schoolId);
  if (!sid) return {};
  const { data, error } = await supabase
    .from('users')
    .select('name, class_master_of_class')
    .eq('institution_id', sid)
    .not('class_master_of_class', 'is', null);

  if (error || !data) return {};
  const map: Record<string, string> = {};
  for (const row of data) {
    const cls = String(row.class_master_of_class ?? '').trim();
    const name = String(row.name ?? '').trim();
    if (cls && name) {
      map[cls.toLowerCase()] = name;
    }
  }
  return map;
}

// ─── Class-Specific Weighting Profiles (`class_weighting_profiles`) ─────────

export async function fetchClassWeightingProfiles(
  schoolId: string,
  academicYear: string,
): Promise<{ data: ClassWeightingProfile[]; error: string | null }> {
  const sid = resolveSchoolId(schoolId);
  if (!sid) return { data: [], error: null };

  const localFallback = readLocalJson<ClassWeightingProfile[]>(
    localProfilesKey(sid, academicYear),
    [],
  );

  if (profilesTableAvailable === false) {
    return { data: localFallback, error: null };
  }

  const { data, error } = await supabase
    .from('class_weighting_profiles')
    .select('*')
    .eq('school_id', sid)
    .eq('academic_year', academicYear)
    .order('class_level', { ascending: true });

  if (error) {
    if (isTableMissingError(error)) {
      profilesTableAvailable = false;
      return { data: localFallback, error: null };
    }
    return { data: localFallback, error: error.message };
  }

  profilesTableAvailable = true;
  const rows: ClassWeightingProfile[] = (data ?? []).map((r) => ({
    id: String(r.id),
    school_id: String(r.school_id),
    class_level: String(r.class_level ?? ''),
    academic_year: String(r.academic_year ?? academicYear),
    class_tier: String(r.class_tier ?? 'custom') as ClassLevelTier,
    profile_name: String(r.profile_name ?? ''),
    weighting_method: (String(
      r.weighting_method ?? 'subject_coefficients',
    ) as WeightingMethod),
    pass_threshold_on_20: Number(r.pass_threshold_on_20 ?? 10),
    excellence_threshold_on_20: Number(r.excellence_threshold_on_20 ?? 14),
    required_subjects: Array.isArray(r.required_subjects)
      ? r.required_subjects.map(String)
      : [],
    is_configured: Boolean(r.is_configured),
    reference_source: String(r.reference_source ?? ''),
    notes: String(r.notes ?? ''),
    updated_at: r.updated_at ? String(r.updated_at) : undefined,
  }));
  writeLocalJson(localProfilesKey(sid, academicYear), rows);
  return { data: rows, error: null };
}

export async function upsertClassWeightingProfile(
  profile: Omit<ClassWeightingProfile, 'id' | 'updated_at'>,
  actorUserId: string | null,
): Promise<{ storage: 'supabase' | 'local'; error: string | null }> {
  const sid = resolveSchoolId(profile.school_id);
  if (!sid || !profile.class_level.trim()) {
    return { storage: 'supabase', error: 'Class level is required.' };
  }
  const now = new Date().toISOString();
  const normalized: ClassWeightingProfile = {
    ...profile,
    school_id: sid,
    class_level: profile.class_level.trim(),
    profile_name: profile.profile_name.trim(),
    required_subjects: Array.from(
      new Set(profile.required_subjects.map((s) => s.trim()).filter(Boolean)),
    ),
    updated_at: now,
  };

  const persistLocal = () => {
    const existing = readLocalJson<ClassWeightingProfile[]>(
      localProfilesKey(sid, normalized.academic_year),
      [],
    );
    const filtered = existing.filter(
      (p) => p.class_level.toLowerCase() !== normalized.class_level.toLowerCase(),
    );
    filtered.push(normalized);
    writeLocalJson(localProfilesKey(sid, normalized.academic_year), filtered);
  };

  if (profilesTableAvailable !== false) {
    const { data, error } = await supabase
      .from('class_weighting_profiles')
      .upsert(
        {
          school_id: sid,
          class_level: normalized.class_level,
          academic_year: normalized.academic_year,
          class_tier: normalized.class_tier,
          profile_name: normalized.profile_name,
          weighting_method: normalized.weighting_method,
          pass_threshold_on_20: normalized.pass_threshold_on_20,
          excellence_threshold_on_20: normalized.excellence_threshold_on_20,
          required_subjects: normalized.required_subjects,
          is_configured: normalized.is_configured,
          reference_source: normalized.reference_source,
          notes: normalized.notes,
          updated_by: actorUserId,
          updated_at: now,
        },
        { onConflict: 'school_id,class_level,academic_year' },
      )
      .select('id');

    if (!error) {
      if (!data || data.length === 0) {
        return {
          storage: 'supabase',
          error:
            'Database permission (RLS) rejected saving weighting profile. Administrator privileges required.',
        };
      }
      profilesTableAvailable = true;
      persistLocal();
      return { storage: 'supabase', error: null };
    }
    if (!isTableMissingError(error)) {
      return { storage: 'supabase', error: error.message };
    }
    profilesTableAvailable = false;
  }

  persistLocal();
  return { storage: 'local', error: null };
}

// ─── Subject Coefficients (`subject_coefficients`) ──────────────────────────

export async function fetchSubjectCoefficients(
  schoolId: string,
  academicYear: string,
): Promise<{ data: SubjectCoefficientConfig[]; error: string | null }> {
  const sid = resolveSchoolId(schoolId);
  if (!sid) return { data: [], error: null };

  const localFallback = readLocalJson<SubjectCoefficientConfig[]>(
    localCoeffKey(sid, academicYear),
    [],
  );

  if (coeffTableAvailable === false) {
    return { data: localFallback, error: null };
  }

  const { data, error } = await supabase
    .from('subject_coefficients')
    .select('*')
    .eq('school_id', sid)
    .eq('academic_year', academicYear)
    .order('subject', { ascending: true });

  if (error) {
    if (isTableMissingError(error)) {
      coeffTableAvailable = false;
      return { data: localFallback, error: null };
    }
    return { data: localFallback, error: error.message };
  }

  coeffTableAvailable = true;
  const rows: SubjectCoefficientConfig[] = (data ?? []).map((r) => ({
    id: String(r.id),
    school_id: String(r.school_id),
    class_level: String(r.class_level ?? ''),
    subject: String(r.subject ?? ''),
    academic_year: String(r.academic_year ?? academicYear),
    coefficient: Number(r.coefficient ?? 1),
    category: String(r.category ?? 'Core'),
    is_required: Boolean(r.is_required),
  }));
  writeLocalJson(localCoeffKey(sid, academicYear), rows);
  return { data: rows, error: null };
}

export async function upsertSubjectCoefficients(
  schoolId: string,
  academicYear: string,
  entries: Array<{
    class_level: string;
    subject: string;
    coefficient: number;
    category?: string;
    is_required?: boolean;
  }>,
  actorUserId: string | null,
): Promise<{ count: number; storage: 'supabase' | 'local'; error: string | null }> {
  const sid = resolveSchoolId(schoolId);
  if (!sid || entries.length === 0) {
    return { count: 0, storage: 'supabase', error: null };
  }

  const normalized: SubjectCoefficientConfig[] = entries
    .filter(
      (e) =>
        e.subject.trim().length > 0 &&
        Number.isFinite(e.coefficient) &&
        e.coefficient > 0,
    )
    .map((e) => ({
      school_id: sid,
      class_level: e.class_level.trim(),
      subject: e.subject.trim(),
      academic_year: academicYear,
      coefficient: Math.max(0.5, Math.min(20, Number(e.coefficient))),
      category: (e.category ?? 'Core').trim() || 'Core',
      is_required: Boolean(e.is_required),
    }));

  if (normalized.length === 0) {
    return {
      count: 0,
      storage: 'supabase',
      error: 'No valid subject weights provided.',
    };
  }

  const mergeLocal = () => {
    const existing = readLocalJson<SubjectCoefficientConfig[]>(
      localCoeffKey(sid, academicYear),
      [],
    );
    const map = new Map<string, SubjectCoefficientConfig>();
    for (const item of existing) {
      map.set(
        `${item.class_level.toLowerCase()}::${item.subject.toLowerCase()}`,
        item,
      );
    }
    for (const item of normalized) {
      map.set(
        `${item.class_level.toLowerCase()}::${item.subject.toLowerCase()}`,
        item,
      );
    }
    writeLocalJson(localCoeffKey(sid, academicYear), Array.from(map.values()));
  };

  if (coeffTableAvailable !== false) {
    const payload = normalized.map((n) => ({
      ...n,
      updated_by: actorUserId,
      updated_at: new Date().toISOString(),
    }));
    const { data, error } = await supabase
      .from('subject_coefficients')
      .upsert(payload, {
        onConflict: 'school_id,class_level,subject,academic_year',
      })
      .select('id');

    if (!error) {
      if (!data || data.length === 0) {
        return {
          count: 0,
          storage: 'supabase',
          error:
            'Database permission (RLS) rejected saving subject weights. Administrator privileges required.',
        };
      }
      coeffTableAvailable = true;
      mergeLocal();
      return { count: data.length, storage: 'supabase', error: null };
    }

    if (!isTableMissingError(error)) {
      return { count: 0, storage: 'supabase', error: error.message };
    }
    coeffTableAvailable = false;
  }

  mergeLocal();
  return { count: normalized.length, storage: 'local', error: null };
}

// ─── Report Card Workflow Records & Immutable Snapshots ─────────────────────

function mapReportCardRow(
  r: Record<string, unknown>,
  academicYear: string,
): ReportCardRecord {
  const statusRaw = String(r.workflow_status ?? 'draft');
  const workflow_status: ReportWorkflowStatus =
    statusRaw === 'validated' ||
    statusRaw === 'approved' ||
    statusRaw === 'published' ||
    statusRaw === 'amended'
      ? statusRaw
      : 'draft';

  return {
    id: r.id ? String(r.id) : undefined,
    school_id: String(r.school_id ?? ''),
    student_id: String(r.student_id ?? ''),
    class_level: String(r.class_level ?? ''),
    period_key: String(r.period_key ?? ''),
    academic_year: String(r.academic_year ?? academicYear),
    workflow_status,
    version_number: Number(r.version_number ?? 1),
    is_complete: Boolean(r.is_complete),
    validation_issues: Array.isArray(r.validation_issues)
      ? (r.validation_issues as ValidationIssue[])
      : [],
    class_teacher_name: String(r.class_teacher_name ?? ''),
    class_master_remark: String(r.class_master_remark ?? ''),
    principal_remark: String(r.principal_remark ?? ''),
    conduct_rating: String(r.conduct_rating ?? 'Good') as ConductRating,
    promotion_decision: String(
      r.promotion_decision ?? 'Pending',
    ) as PromotionDecision,
    weighting_profile_label: String(r.weighting_profile_label ?? ''),
    published_snapshot:
      r.published_snapshot && typeof r.published_snapshot === 'object'
        ? (r.published_snapshot as ReportCardSnapshot)
        : null,
    validated_by: r.validated_by ? String(r.validated_by) : null,
    validated_at: r.validated_at ? String(r.validated_at) : null,
    approved_by: r.approved_by ? String(r.approved_by) : null,
    approved_by_name: String(r.approved_by_name ?? ''),
    approved_at: r.approved_at ? String(r.approved_at) : null,
    published_by: r.published_by ? String(r.published_by) : null,
    published_by_name: String(r.published_by_name ?? ''),
    published_at: r.published_at ? String(r.published_at) : null,
    last_amended_by: r.last_amended_by ? String(r.last_amended_by) : null,
    last_amended_by_name: String(r.last_amended_by_name ?? ''),
    last_amended_at: r.last_amended_at ? String(r.last_amended_at) : null,
    last_amendment_reason: String(r.last_amendment_reason ?? ''),
    updated_at: r.updated_at ? String(r.updated_at) : undefined,
  };
}

export async function fetchReportCardRecords(params: {
  schoolId: string;
  academicYear: string;
  studentId?: string;
  periodKey?: string;
  /** Defense-in-depth: strictly returns only published/amended rows for Student/Parent views. */
  onlyPublished?: boolean;
}): Promise<{ data: ReportCardRecord[]; error: string | null }> {
  const sid = resolveSchoolId(params.schoolId);
  if (!sid) return { data: [], error: null };

  const filterRows = (all: ReportCardRecord[]) =>
    all.filter(
      (r) =>
        (!params.studentId || r.student_id === params.studentId) &&
        (!params.periodKey || r.period_key === params.periodKey) &&
        (!params.onlyPublished ||
          r.workflow_status === 'published' ||
          r.workflow_status === 'amended'),
    );

  const localAll = readLocalJson<ReportCardRecord[]>(
    localRecordsKey(sid, params.academicYear),
    [],
  );

  if (recordsTableAvailable === false) {
    return { data: filterRows(localAll), error: null };
  }

  let q = supabase
    .from('report_card_records')
    .select('*')
    .eq('school_id', sid)
    .eq('academic_year', params.academicYear);

  if (params.studentId) q = q.eq('student_id', params.studentId);
  if (params.periodKey) q = q.eq('period_key', params.periodKey);
  if (params.onlyPublished) {
    q = q.in('workflow_status', ['published', 'amended']);
  }

  const { data, error } = await q.limit(3000);
  if (error) {
    if (isTableMissingError(error)) {
      recordsTableAvailable = false;
      return { data: filterRows(localAll), error: null };
    }
    return { data: filterRows(localAll), error: error.message };
  }

  recordsTableAvailable = true;
  const mapped = (data ?? []).map((row) =>
    mapReportCardRow(row as Record<string, unknown>, params.academicYear),
  );
  if (!params.studentId && !params.periodKey && !params.onlyPublished) {
    writeLocalJson(localRecordsKey(sid, params.academicYear), mapped);
  }
  return { data: filterRows(mapped), error: null };
}

function mergeLocalRecords(
  sid: string,
  academicYear: string,
  incoming: ReportCardRecord[],
): void {
  const existing = readLocalJson<ReportCardRecord[]>(
    localRecordsKey(sid, academicYear),
    [],
  );
  const map = new Map<string, ReportCardRecord>();
  for (const r of existing) {
    map.set(`${r.student_id}::${r.period_key}`, r);
  }
  for (const r of incoming) {
    map.set(`${r.student_id}::${r.period_key}`, r);
  }
  writeLocalJson(localRecordsKey(sid, academicYear), Array.from(map.values()));
}

/**
 * Saves remarks, conduct, promotion decision, and class teacher on a draft / validated / approved card.
 * Explicitly blocks silent modification of already-published/amended report cards.
 */
export async function saveReportCardDraftRemarks(
  input: {
    school_id: string;
    student_id: string;
    class_level: string;
    period_key: string;
    academic_year: string;
    is_complete: boolean;
    validation_issues: ValidationIssue[];
    class_teacher_name: string;
    class_master_remark: string;
    principal_remark: string;
    conduct_rating: ConductRating;
    promotion_decision: PromotionDecision;
    weighting_profile_label: string;
    existingRecord: ReportCardRecord | null;
  },
  actorUserId: string | null,
): Promise<{ storage: 'supabase' | 'local'; error: string | null }> {
  const existing = input.existingRecord;
  if (
    existing &&
    (existing.workflow_status === 'published' ||
      existing.workflow_status === 'amended')
  ) {
    return {
      storage: 'supabase',
      error:
        'This report card has already been released. Use the explicit Amendment workflow to record an authorized correction.',
    };
  }

  const sid = resolveSchoolId(input.school_id);
  const now = new Date().toISOString();
  const nextStatus: ReportWorkflowStatus =
    existing?.workflow_status === 'approved' && input.is_complete
      ? 'approved'
      : input.is_complete
        ? 'validated'
        : 'draft';

  const record: ReportCardRecord = {
    id: existing?.id,
    school_id: sid,
    student_id: input.student_id,
    class_level: input.class_level,
    period_key: input.period_key,
    academic_year: input.academic_year,
    workflow_status: nextStatus,
    version_number: existing?.version_number ?? 1,
    is_complete: input.is_complete,
    validation_issues: input.validation_issues,
    class_teacher_name: input.class_teacher_name,
    class_master_remark: input.class_master_remark,
    principal_remark: input.principal_remark,
    conduct_rating: input.conduct_rating,
    promotion_decision: input.promotion_decision,
    weighting_profile_label: input.weighting_profile_label,
    published_snapshot: null,
    validated_by: input.is_complete ? actorUserId : null,
    validated_at: input.is_complete ? now : null,
    approved_by: existing?.approved_by ?? null,
    approved_by_name: existing?.approved_by_name ?? '',
    approved_at: existing?.approved_at ?? null,
    published_by: null,
    published_by_name: '',
    published_at: null,
    updated_at: now,
  };

  if (recordsTableAvailable !== false) {
    const { data, error } = await supabase
      .from('report_card_records')
      .upsert(
        {
          school_id: sid,
          student_id: record.student_id,
          class_level: record.class_level,
          period_key: record.period_key,
          academic_year: record.academic_year,
          workflow_status: record.workflow_status,
          version_number: record.version_number,
          is_complete: record.is_complete,
          validation_issues: record.validation_issues,
          class_teacher_name: record.class_teacher_name,
          class_master_remark: record.class_master_remark,
          principal_remark: record.principal_remark,
          conduct_rating: record.conduct_rating,
          promotion_decision: record.promotion_decision,
          weighting_profile_label: record.weighting_profile_label,
          validated_by: record.validated_by,
          validated_at: record.validated_at,
          updated_by: actorUserId,
          updated_at: now,
        },
        { onConflict: 'school_id,student_id,period_key,academic_year' },
      )
      .select('id');

    if (!error) {
      if (!data || data.length === 0) {
        return {
          storage: 'supabase',
          error: 'Database permission (RLS) rejected saving report card draft.',
        };
      }
      recordsTableAvailable = true;
      mergeLocalRecords(sid, record.academic_year, [
        { ...record, id: String(data[0].id) },
      ]);
      return { storage: 'supabase', error: null };
    }
    if (!isTableMissingError(error)) {
      return { storage: 'supabase', error: error.message };
    }
    recordsTableAvailable = false;
  }

  mergeLocalRecords(sid, record.academic_year, [record]);
  return { storage: 'local', error: null };
}

/**
 * Administrator workflow step: Approve validated & complete report cards.
 * Refuses incomplete records or classes with missing weighting configs.
 */
export async function approveReportCardsBatch(params: {
  schoolId: string;
  academicYear: string;
  items: Array<{
    student_id: string;
    class_level: string;
    period_key: string;
    is_complete: boolean;
    validation_issues: ValidationIssue[];
    class_teacher_name: string;
    weighting_profile_label: string;
    existingRecord: ReportCardRecord | null;
  }>;
  actorUserId: string | null;
  actorName: string;
}): Promise<{ count: number; skippedIncomplete: number; storage: 'supabase' | 'local'; error: string | null }> {
  const sid = resolveSchoolId(params.schoolId);
  const now = new Date().toISOString();

  const eligible = params.items.filter(
    (item) =>
      item.is_complete &&
      item.existingRecord?.workflow_status !== 'published' &&
      item.existingRecord?.workflow_status !== 'amended',
  );
  const skippedIncomplete = params.items.filter((i) => !i.is_complete).length;

  if (eligible.length === 0) {
    return {
      count: 0,
      skippedIncomplete,
      storage: 'supabase',
      error:
        skippedIncomplete > 0
          ? `Cannot approve: ${skippedIncomplete} record(s) are incomplete or missing weighting configuration.`
          : 'No draft report cards pending approval.',
    };
  }

  const records: ReportCardRecord[] = eligible.map((item) => {
    const prev = item.existingRecord;
    return {
      id: prev?.id,
      school_id: sid,
      student_id: item.student_id,
      class_level: item.class_level,
      period_key: item.period_key,
      academic_year: params.academicYear,
      workflow_status: 'approved',
      version_number: prev?.version_number ?? 1,
      is_complete: true,
      validation_issues: item.validation_issues,
      class_teacher_name:
        prev?.class_teacher_name || item.class_teacher_name || '',
      class_master_remark: prev?.class_master_remark ?? '',
      principal_remark: prev?.principal_remark ?? '',
      conduct_rating: prev?.conduct_rating ?? 'Good',
      promotion_decision: prev?.promotion_decision ?? 'Pending',
      weighting_profile_label: item.weighting_profile_label,
      published_snapshot: null,
      validated_by: prev?.validated_by ?? params.actorUserId,
      validated_at: prev?.validated_at ?? now,
      approved_by: params.actorUserId,
      approved_by_name: params.actorName,
      approved_at: now,
      published_by: null,
      published_by_name: '',
      published_at: null,
      updated_at: now,
    };
  });

  if (recordsTableAvailable !== false) {
    const payload = records.map((r) => ({
      school_id: r.school_id,
      student_id: r.student_id,
      class_level: r.class_level,
      period_key: r.period_key,
      academic_year: r.academic_year,
      workflow_status: 'approved',
      version_number: r.version_number,
      is_complete: true,
      validation_issues: r.validation_issues,
      class_teacher_name: r.class_teacher_name,
      class_master_remark: r.class_master_remark,
      principal_remark: r.principal_remark,
      conduct_rating: r.conduct_rating,
      promotion_decision: r.promotion_decision,
      weighting_profile_label: r.weighting_profile_label,
      validated_by: r.validated_by,
      validated_at: r.validated_at,
      approved_by: params.actorUserId,
      approved_by_name: params.actorName,
      approved_at: now,
      updated_by: params.actorUserId,
      updated_at: now,
    }));

    const { data, error } = await supabase
      .from('report_card_records')
      .upsert(payload, {
        onConflict: 'school_id,student_id,period_key,academic_year',
      })
      .select('id, student_id');

    if (!error) {
      if (!data || data.length === 0) {
        return {
          count: 0,
          skippedIncomplete,
          storage: 'supabase',
          error:
            'Database permission (RLS) rejected approving report cards. Administrator privileges required.',
        };
      }
      recordsTableAvailable = true;
      const idByStudent = new Map(
        data.map((d) => [String(d.student_id), String(d.id)]),
      );
      mergeLocalRecords(
        sid,
        params.academicYear,
        records.map((r) => ({ ...r, id: idByStudent.get(r.student_id) ?? r.id })),
      );
      return { count: data.length, skippedIncomplete, storage: 'supabase', error: null };
    }

    if (!isTableMissingError(error)) {
      return { count: 0, skippedIncomplete, storage: 'supabase', error: error.message };
    }
    recordsTableAvailable = false;
  }

  mergeLocalRecords(sid, params.academicYear, records);
  return { count: records.length, skippedIncomplete, storage: 'local', error: null };
}

/**
 * Administrator workflow step: Publish APPROVED report cards and freeze
 * immutable historical snapshots so subsequent mark edits never silently alter them.
 */
export async function publishReportCardsBatch(params: {
  schoolId: string;
  academicYear: string;
  items: Array<{
    student_id: string;
    class_level: string;
    period_key: string;
    is_complete: boolean;
    weighting_profile_label: string;
    snapshot: ReportCardSnapshot;
    existingRecord: ReportCardRecord | null;
  }>;
  actorUserId: string | null;
  actorName: string;
}): Promise<{ count: number; storage: 'supabase' | 'local'; error: string | null }> {
  const sid = resolveSchoolId(params.schoolId);
  const now = new Date().toISOString();

  // Enforce: ONLY approved & complete records may be published!
  const eligible = params.items.filter(
    (item) =>
      item.is_complete &&
      item.existingRecord?.workflow_status === 'approved',
  );

  if (eligible.length === 0) {
    return {
      count: 0,
      storage: 'supabase',
      error:
        'Only approved, complete report cards can be published. Approve validated drafts first.',
    };
  }

  const records: ReportCardRecord[] = eligible.map((item) => {
    const prev = item.existingRecord!;
    return {
      ...prev,
      school_id: sid,
      workflow_status: 'published',
      is_complete: true,
      weighting_profile_label: item.weighting_profile_label,
      published_snapshot: item.snapshot,
      published_by: params.actorUserId,
      published_by_name: params.actorName,
      published_at: now,
      updated_at: now,
    };
  });

  if (recordsTableAvailable !== false) {
    const payload = records.map((r) => ({
      school_id: r.school_id,
      student_id: r.student_id,
      class_level: r.class_level,
      period_key: r.period_key,
      academic_year: r.academic_year,
      workflow_status: 'published',
      version_number: r.version_number,
      is_complete: true,
      validation_issues: r.validation_issues,
      class_teacher_name: r.class_teacher_name,
      class_master_remark: r.class_master_remark,
      principal_remark: r.principal_remark,
      conduct_rating: r.conduct_rating,
      promotion_decision: r.promotion_decision,
      weighting_profile_label: r.weighting_profile_label,
      published_snapshot: r.published_snapshot,
      validated_by: r.validated_by,
      validated_at: r.validated_at,
      approved_by: r.approved_by,
      approved_by_name: r.approved_by_name,
      approved_at: r.approved_at,
      published_by: params.actorUserId,
      published_by_name: params.actorName,
      published_at: now,
      updated_by: params.actorUserId,
      updated_at: now,
    }));

    const { data, error } = await supabase
      .from('report_card_records')
      .upsert(payload, {
        onConflict: 'school_id,student_id,period_key,academic_year',
      })
      .select('id, student_id');

    if (!error) {
      if (!data || data.length === 0) {
        return {
          count: 0,
          storage: 'supabase',
          error:
            'Database permission (RLS) rejected publishing report cards. Administrator privileges required.',
        };
      }
      recordsTableAvailable = true;
      const idByStudent = new Map(
        data.map((d) => [String(d.student_id), String(d.id)]),
      );
      mergeLocalRecords(
        sid,
        params.academicYear,
        records.map((r) => ({ ...r, id: idByStudent.get(r.student_id) ?? r.id })),
      );
      return { count: data.length, storage: 'supabase', error: null };
    }

    if (!isTableMissingError(error)) {
      return { count: 0, storage: 'supabase', error: error.message };
    }
    recordsTableAvailable = false;
  }

  mergeLocalRecords(sid, params.academicYear, records);
  return { count: records.length, storage: 'local', error: null };
}

/**
 * Explicit Amendment Process for an already-released report card.
 * Preserves the previous immutable snapshot in `report_card_amendments`,
 * increments `version_number`, and records the authorizing administrator & reason.
 */
export async function amendPublishedReportCard(params: {
  existingRecord: ReportCardRecord;
  newSnapshot: ReportCardSnapshot;
  reason: string;
  classMasterRemark?: string;
  principalRemark?: string;
  conductRating?: ConductRating;
  promotionDecision?: PromotionDecision;
  actorUserId: string | null;
  actorName: string;
}): Promise<{ versionNumber: number; storage: 'supabase' | 'local'; error: string | null }> {
  const prev = params.existingRecord;
  const cleanReason = params.reason.trim();
  if (!cleanReason) {
    return {
      versionNumber: prev.version_number,
      storage: 'supabase',
      error: 'An explicit amendment reason is required before re-issuing a published report card.',
    };
  }
  if (
    prev.workflow_status !== 'published' &&
    prev.workflow_status !== 'amended'
  ) {
    return {
      versionNumber: prev.version_number,
      storage: 'supabase',
      error: 'Only published report cards require an amendment.',
    };
  }
  if (!prev.published_snapshot) {
    return {
      versionNumber: prev.version_number,
      storage: 'supabase',
      error: 'Original published snapshot is missing.',
    };
  }

  const sid = resolveSchoolId(prev.school_id);
  const now = new Date().toISOString();
  const nextVersion = (prev.version_number || 1) + 1;
  const amendedSnap: ReportCardSnapshot = {
    ...params.newSnapshot,
    versionNumber: nextVersion,
    capturedAt: now,
  };

  const updatedRecord: ReportCardRecord = {
    ...prev,
    school_id: sid,
    workflow_status: 'amended',
    version_number: nextVersion,
    is_complete: true,
    class_master_remark: params.classMasterRemark ?? prev.class_master_remark,
    principal_remark: params.principalRemark ?? prev.principal_remark,
    conduct_rating: params.conductRating ?? prev.conduct_rating,
    promotion_decision: params.promotionDecision ?? prev.promotion_decision,
    published_snapshot: amendedSnap,
    last_amended_by: params.actorUserId,
    last_amended_by_name: params.actorName,
    last_amended_at: now,
    last_amendment_reason: cleanReason,
    updated_at: now,
  };

  const amendmentEntry: ReportCardAmendmentRecord = {
    id: `amend_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    report_card_id: prev.id ?? null,
    school_id: sid,
    student_id: prev.student_id,
    class_level: prev.class_level,
    period_key: prev.period_key,
    academic_year: prev.academic_year,
    version_number: nextVersion,
    previous_snapshot: prev.published_snapshot,
    amended_snapshot: amendedSnap,
    reason: cleanReason,
    amended_by: params.actorUserId,
    amended_by_name: params.actorName,
    amended_at: now,
  };

  const persistLocalAmendment = () => {
    const existing = readLocalJson<ReportCardAmendmentRecord[]>(
      localAmendmentsKey(sid, prev.academic_year),
      [],
    );
    existing.unshift(amendmentEntry);
    writeLocalJson(localAmendmentsKey(sid, prev.academic_year), existing);
  };

  if (recordsTableAvailable !== false) {
    const { data, error } = await supabase
      .from('report_card_records')
      .update({
        workflow_status: 'amended',
        version_number: nextVersion,
        is_complete: true,
        class_master_remark: updatedRecord.class_master_remark,
        principal_remark: updatedRecord.principal_remark,
        conduct_rating: updatedRecord.conduct_rating,
        promotion_decision: updatedRecord.promotion_decision,
        published_snapshot: amendedSnap,
        last_amended_by: params.actorUserId,
        last_amended_by_name: params.actorName,
        last_amended_at: now,
        last_amendment_reason: cleanReason,
        updated_by: params.actorUserId,
        updated_at: now,
      })
      .eq('school_id', sid)
      .eq('student_id', prev.student_id)
      .eq('period_key', prev.period_key)
      .eq('academic_year', prev.academic_year)
      .select('id');

    if (!error) {
      if (!data || data.length === 0) {
        return {
          versionNumber: prev.version_number,
          storage: 'supabase',
          error:
            'Database permission (RLS) rejected amending this report card. Administrator privileges required.',
        };
      }
      recordsTableAvailable = true;
      const reportCardId = String(data[0].id);

      if (amendmentsTableAvailable !== false) {
        const amendRes = await supabase.from('report_card_amendments').insert({
          report_card_id: reportCardId,
          school_id: sid,
          student_id: prev.student_id,
          class_level: prev.class_level,
          period_key: prev.period_key,
          academic_year: prev.academic_year,
          version_number: nextVersion,
          previous_snapshot: prev.published_snapshot,
          amended_snapshot: amendedSnap,
          reason: cleanReason,
          amended_by: params.actorUserId,
          amended_by_name: params.actorName,
          amended_at: now,
        });
        if (amendRes.error && isTableMissingError(amendRes.error)) {
          amendmentsTableAvailable = false;
        }
      }

      mergeLocalRecords(sid, prev.academic_year, [
        { ...updatedRecord, id: reportCardId },
      ]);
      persistLocalAmendment();
      return { versionNumber: nextVersion, storage: 'supabase', error: null };
    }

    if (!isTableMissingError(error)) {
      return {
        versionNumber: prev.version_number,
        storage: 'supabase',
        error: error.message,
      };
    }
    recordsTableAvailable = false;
  }

  mergeLocalRecords(sid, prev.academic_year, [updatedRecord]);
  persistLocalAmendment();
  return { versionNumber: nextVersion, storage: 'local', error: null };
}

export async function fetchReportCardAmendments(params: {
  schoolId: string;
  academicYear: string;
  studentId?: string;
  periodKey?: string;
}): Promise<{ data: ReportCardAmendmentRecord[]; error: string | null }> {
  const sid = resolveSchoolId(params.schoolId);
  if (!sid) return { data: [], error: null };

  const filterRows = (all: ReportCardAmendmentRecord[]) =>
    all.filter(
      (a) =>
        (!params.studentId || a.student_id === params.studentId) &&
        (!params.periodKey || a.period_key === params.periodKey),
    );

  const localAll = readLocalJson<ReportCardAmendmentRecord[]>(
    localAmendmentsKey(sid, params.academicYear),
    [],
  );

  if (amendmentsTableAvailable === false) {
    return { data: filterRows(localAll), error: null };
  }

  let q = supabase
    .from('report_card_amendments')
    .select('*')
    .eq('school_id', sid)
    .eq('academic_year', params.academicYear)
    .order('amended_at', { ascending: false });

  if (params.studentId) q = q.eq('student_id', params.studentId);
  if (params.periodKey) q = q.eq('period_key', params.periodKey);

  const { data, error } = await q.limit(200);
  if (error) {
    if (isTableMissingError(error)) {
      amendmentsTableAvailable = false;
      return { data: filterRows(localAll), error: null };
    }
    return { data: filterRows(localAll), error: error.message };
  }

  amendmentsTableAvailable = true;
  const rows: ReportCardAmendmentRecord[] = (data ?? []).map((r) => ({
    id: String(r.id),
    report_card_id: r.report_card_id ? String(r.report_card_id) : null,
    school_id: String(r.school_id),
    student_id: String(r.student_id),
    class_level: String(r.class_level ?? ''),
    period_key: String(r.period_key ?? ''),
    academic_year: String(r.academic_year ?? params.academicYear),
    version_number: Number(r.version_number ?? 2),
    previous_snapshot: r.previous_snapshot as ReportCardSnapshot,
    amended_snapshot: r.amended_snapshot as ReportCardSnapshot,
    reason: String(r.reason ?? ''),
    amended_by: r.amended_by ? String(r.amended_by) : null,
    amended_by_name: String(r.amended_by_name ?? ''),
    amended_at: String(r.amended_at ?? ''),
  }));
  return { data: rows, error: null };
}
