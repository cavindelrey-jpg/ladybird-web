import { APP_CONTENT_BUCKET, supabase } from '../lib/supabase';
import { resolveSchoolId } from '../lib/schoolId';
import { BRAND } from '../config/brand';

function isTableMissingError(err: { code?: string; message?: string } | null | undefined): boolean {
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

// Track whether dedicated roster/class tables exist in the live Supabase schema
let schoolStudentsTableAvailable: boolean | null = null;
let schoolClassesTableAvailable: boolean | null = null;

function classBucketKey(schoolId: string): string {
  return `${resolveSchoolId(schoolId)}:classes`;
}

// ─── School Info (`institutions`) ───────────────────────────────────────────

export interface SchoolInfo {
  id: string;
  school_code: string;
  school_name: string;
  tagline: string;
  contact_email: string;
  website_url: string;
  country: string;
  logo_url: string | null;
  banner_image: string | null;
}

export async function fetchSchoolInfo(schoolId: string): Promise<SchoolInfo | null> {
  const id = resolveSchoolId(schoolId);
  if (!id) return null;
  const { data } = await supabase
    .from('institutions')
    .select(
      'id, school_code, school_name, tagline, contact_email, website_url, country, logo_url, banner_image',
    )
    .eq('id', id)
    .maybeSingle();

  if (!data) return null;
  return {
    id: String(data.id),
    school_code: String(data.school_code ?? BRAND.voucherPrefix),
    school_name: String(data.school_name ?? BRAND.fullName),
    tagline: String(data.tagline ?? ''),
    contact_email: String(data.contact_email ?? ''),
    website_url: String(data.website_url ?? ''),
    country: String(data.country ?? 'Cameroon'),
    logo_url: data.logo_url ? String(data.logo_url) : null,
    banner_image: data.banner_image ? String(data.banner_image) : null,
  };
}

export async function updateSchoolInfo(
  schoolId: string,
  patch: Partial<
    Pick<
      SchoolInfo,
      'school_name' | 'tagline' | 'contact_email' | 'website_url' | 'country'
    >
  >,
): Promise<{ error: string | null }> {
  const id = resolveSchoolId(schoolId);
  const { data, error } = await supabase
    .from('institutions')
    .update(patch)
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return {
      error:
        'Database permission (RLS) rejected updating school information. Super Admin privileges are required.',
    };
  }
  return { error: null };
}

// ─── School Classes (`school_classes` -> persistent `school_subjects` bucket) ─

export interface SchoolClassRecord {
  id: string;
  school_id: string;
  name: string;
  code: string;
  programme: string;
  academic_year: string;
  display_order: number;
  storage: 'school_classes' | 'school_subjects' | 'derived';
}

function parseClassLabel(raw: string): { name: string; programme: string } {
  const parts = raw.split(' :: ');
  return {
    name: (parts[0] ?? raw).trim(),
    programme: (parts[1] ?? '').trim(),
  };
}

function formatClassLabel(name: string, programme?: string): string {
  const cleanName = name.trim();
  const cleanProg = (programme ?? '').trim();
  return cleanProg ? `${cleanName} :: ${cleanProg}` : cleanName;
}

export async function fetchSchoolClasses(schoolId: string): Promise<SchoolClassRecord[]> {
  const id = resolveSchoolId(schoolId);
  if (!id) return [];

  if (schoolClassesTableAvailable !== false) {
    const { data, error } = await supabase
      .from('school_classes')
      .select('*')
      .eq('school_id', id)
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('name', { ascending: true });

    if (!error) {
      schoolClassesTableAvailable = true;
      return (data ?? []).map((c) => ({
        id: String(c.id),
        school_id: String(c.school_id),
        name: String(c.name),
        code: String(c.code ?? ''),
        programme: String(c.programme ?? ''),
        academic_year: String(c.academic_year ?? ''),
        display_order: Number(c.display_order ?? 0),
        storage: 'school_classes' as const,
      }));
    }
    if (isTableMissingError(error)) {
      schoolClassesTableAvailable = false;
    }
  }

  // Persistent live Postgres backing via `school_subjects` (scoped by `${schoolId}:classes`)
  const [subRes, stuRes] = await Promise.all([
    supabase
      .from('school_subjects')
      .select('id, school_id, name, created_at')
      .eq('school_id', classBucketKey(id))
      .order('name', { ascending: true }),
    supabase
      .from('student_accounts')
      .select('class_level')
      .eq('institution_id', id),
  ]);

  const byName = new Map<string, SchoolClassRecord>();
  for (const row of subRes.data ?? []) {
    const parsed = parseClassLabel(String(row.name ?? ''));
    if (!parsed.name) continue;
    byName.set(parsed.name.toLowerCase(), {
      id: String(row.id),
      school_id: id,
      name: parsed.name,
      code: '',
      programme: parsed.programme,
      academic_year: String(new Date().getFullYear()),
      display_order: 0,
      storage: 'school_subjects',
    });
  }

  // Include any class_level already stored on persisted students
  for (const s of stuRes.data ?? []) {
    const cls = String(s.class_level ?? '').trim();
    if (cls && !byName.has(cls.toLowerCase())) {
      byName.set(cls.toLowerCase(), {
        id: `derived_${cls.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        school_id: id,
        name: cls,
        code: '',
        programme: '',
        academic_year: String(new Date().getFullYear()),
        display_order: 1,
        storage: 'derived',
      });
    }
  }

  return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export async function createSchoolClass(input: {
  schoolId: string;
  name: string;
  code?: string;
  programme?: string;
  academicYear?: string;
}): Promise<{ data: SchoolClassRecord | null; error: string | null }> {
  const schoolId = resolveSchoolId(input.schoolId);
  const cleanName = input.name.trim();
  if (!cleanName) return { data: null, error: 'Class name is required.' };

  if (schoolClassesTableAvailable !== false) {
    const id = `cls_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const { data, error } = await supabase
      .from('school_classes')
      .insert({
        id,
        school_id: schoolId,
        name: cleanName,
        code: input.code?.trim() || null,
        programme: input.programme?.trim() || null,
        academic_year: input.academicYear?.trim() || String(new Date().getFullYear()),
        is_active: true,
      })
      .select('*');

    if (!error && data && data.length > 0) {
      schoolClassesTableAvailable = true;
      const row = data[0];
      return {
        data: {
          id: String(row.id),
          school_id: String(row.school_id),
          name: String(row.name),
          code: String(row.code ?? ''),
          programme: String(row.programme ?? ''),
          academic_year: String(row.academic_year ?? ''),
          display_order: Number(row.display_order ?? 0),
          storage: 'school_classes',
        },
        error: null,
      };
    }
    if (error && !isTableMissingError(error)) {
      return { data: null, error: error.message };
    }
    if (error && isTableMissingError(error)) {
      schoolClassesTableAvailable = false;
    } else if (!data || data.length === 0) {
      return {
        data: null,
        error: 'Database permission (RLS) rejected creating this class.',
      };
    }
  }

  // Persist directly into live Postgres `school_subjects` under `${schoolId}:classes`
  const storedName = formatClassLabel(cleanName, input.programme);
  const { data, error } = await supabase
    .from('school_subjects')
    .insert({
      school_id: classBucketKey(schoolId),
      name: storedName,
    })
    .select('id, name');

  if (error) return { data: null, error: error.message };
  if (!data || data.length === 0) {
    return {
      data: null,
      error:
        'Database permission (RLS) rejected creating this class. School Admin privileges are required.',
    };
  }
  const parsed = parseClassLabel(String(data[0].name));
  return {
    data: {
      id: String(data[0].id),
      school_id: schoolId,
      name: parsed.name,
      code: '',
      programme: parsed.programme,
      academic_year: String(new Date().getFullYear()),
      display_order: 0,
      storage: 'school_subjects',
    },
    error: null,
  };
}

export async function deleteSchoolClass(
  cls: Pick<SchoolClassRecord, 'id' | 'storage'>,
): Promise<{ error: string | null }> {
  if (cls.storage === 'derived') {
    return {
      error: 'This class is derived from existing students; reassign or remove those students first.',
    };
  }
  const table = cls.storage === 'school_classes' ? 'school_classes' : 'school_subjects';
  const { data, error } = await supabase.from(table).delete().eq('id', cls.id).select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return { error: 'Database permission (RLS) rejected deleting this class.' };
  }
  return { error: null };
}

// ─── Student Roster (`school_students` -> live Postgres `student_accounts`) ─

export interface StudentRosterRecord {
  id: string;
  school_id: string;
  student_name: string;
  class_level: string;
  email: string;
  matricule: string;
  parent_contact: string;
  gender: string;
  status: string;
  source: 'roster' | 'account' | 'user';
}

interface AccountExtraMeta {
  matricule?: string;
  parent_contact?: string;
  gender?: string;
}

function encodeAccountMeta(meta: AccountExtraMeta): string | null {
  const clean: AccountExtraMeta = {};
  if (meta.matricule?.trim()) clean.matricule = meta.matricule.trim();
  if (meta.parent_contact?.trim()) clean.parent_contact = meta.parent_contact.trim();
  if (meta.gender?.trim()) clean.gender = meta.gender.trim();
  if (Object.keys(clean).length === 0) return null;
  return JSON.stringify(clean);
}

function decodeAccountMeta(raw: unknown): AccountExtraMeta {
  if (typeof raw !== 'string' || !raw.trim()) return {};
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      return {
        matricule: typeof parsed.matricule === 'string' ? parsed.matricule : '',
        parent_contact:
          typeof parsed.parent_contact === 'string' ? parsed.parent_contact : '',
        gender: typeof parsed.gender === 'string' ? parsed.gender : '',
      };
    } catch {
      return { matricule: trimmed };
    }
  }
  return { matricule: trimmed };
}

function mapStudentAccountRow(row: Record<string, unknown>): StudentRosterRecord {
  const meta = decodeAccountMeta(row.payment_ref);
  return {
    id: String(row.account_id),
    school_id: String(row.institution_id ?? ''),
    student_name: String(row.student_name ?? ''),
    class_level: String(row.class_level ?? ''),
    email: String(row.email ?? ''),
    matricule: meta.matricule ?? '',
    parent_contact: meta.parent_contact ?? '',
    gender: meta.gender ?? '',
    status: String(row.status ?? 'unassigned'),
    source: 'account',
  };
}

export async function fetchSchoolStudents(
  schoolId: string,
  classLevel?: string,
): Promise<{ data: StudentRosterRecord[]; error: string | null }> {
  const id = resolveSchoolId(schoolId);
  if (!id) return { data: [], error: null };
  const map = new Map<string, StudentRosterRecord>();
  let fatalError: string | null = null;

  // 1. Try dedicated `school_students` if available
  if (schoolStudentsTableAvailable !== false) {
    let rosterQ = supabase.from('school_students').select('*').eq('school_id', id);
    if (classLevel && classLevel !== 'All') rosterQ = rosterQ.eq('class_level', classLevel);
    const rosterRes = await rosterQ.order('student_name', { ascending: true });

    if (!rosterRes.error) {
      schoolStudentsTableAvailable = true;
      for (const r of rosterRes.data ?? []) {
        map.set(String(r.id), {
          id: String(r.id),
          school_id: String(r.school_id),
          student_name: String(r.student_name ?? ''),
          class_level: String(r.class_level ?? ''),
          email: String(r.email ?? ''),
          matricule: String(r.matricule ?? ''),
          parent_contact: String(r.parent_contact ?? ''),
          gender: String(r.gender ?? ''),
          status: 'active',
          source: 'roster',
        });
      }
    } else if (isTableMissingError(rosterRes.error)) {
      schoolStudentsTableAvailable = false;
    } else {
      fatalError = rosterRes.error.message;
    }
  }

  // 2. Always load persistent `student_accounts` + registered `users` in this school
  let acctQ = supabase
    .from('student_accounts')
    .select(
      'account_id, institution_id, user_id, student_name, email, class_level, payment_ref, status, created_at',
    )
    .eq('institution_id', id);
  if (classLevel && classLevel !== 'All') acctQ = acctQ.eq('class_level', classLevel);

  let usersQ = supabase
    .from('users')
    .select('id, name, email, class_level, institution_id, role')
    .eq('institution_id', id)
    .eq('role', 'student');
  if (classLevel && classLevel !== 'All') usersQ = usersQ.eq('class_level', classLevel);

  const [acctRes, usersRes] = await Promise.all([
    acctQ.order('student_name', { ascending: true }),
    usersQ.order('name', { ascending: true }),
  ]);

  if (acctRes.error && !isTableMissingError(acctRes.error)) {
    fatalError = fatalError ?? acctRes.error.message;
  } else {
    for (const row of acctRes.data ?? []) {
      const rec = mapStudentAccountRow(row as Record<string, unknown>);
      if (!map.has(rec.id)) map.set(rec.id, rec);
    }
  }

  for (const u of usersRes.data ?? []) {
    const uid = String(u.id);
    if (!map.has(uid)) {
      map.set(uid, {
        id: uid,
        school_id: id,
        student_name: String(u.name ?? 'Student'),
        class_level: String(u.class_level ?? ''),
        email: String(u.email ?? ''),
        matricule: '',
        parent_contact: '',
        gender: '',
        status: 'activated',
        source: 'user',
      });
    }
  }

  return {
    data: Array.from(map.values()).sort((a, b) =>
      a.student_name.localeCompare(b.student_name),
    ),
    error: fatalError,
  };
}

export interface StudentInputRow {
  id?: string;
  student_name: string;
  class_level: string;
  email?: string;
  matricule?: string;
  parent_contact?: string;
  gender?: string;
}

/**
 * Shared persistent write path used by BOTH manual single-student entry AND
 * Excel bulk import. Always verifies persisted rows via `.select(...)` so it
 * NEVER reports false success.
 */
export async function upsertSchoolStudents(
  schoolId: string,
  rows: StudentInputRow[],
  actorUserId?: string | null,
): Promise<{ data: StudentRosterRecord[]; count: number; error: string | null }> {
  const sid = resolveSchoolId(schoolId);
  if (rows.length === 0) return { data: [], count: 0, error: null };

  // Validate required fields before hitting the network
  for (let i = 0; i < rows.length; i++) {
    if (!rows[i].student_name.trim() || rows[i].student_name.trim().length < 2) {
      return {
        data: [],
        count: 0,
        error: `Row ${i + 1}: Student full name must be at least 2 characters.`,
      };
    }
    if (!rows[i].class_level.trim()) {
      return {
        data: [],
        count: 0,
        error: `Row ${i + 1} (${rows[i].student_name}): Class level is required.`,
      };
    }
  }

  // 1. Try dedicated `school_students` if present
  if (schoolStudentsTableAvailable !== false) {
    const payload = rows.map((r, i) => ({
      id:
        r.id ||
        `stu_${Date.now()}_${i}_${r.student_name
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '')
          .slice(0, 12)}`,
      school_id: sid,
      student_name: r.student_name.trim(),
      class_level: r.class_level.trim(),
      matricule: r.matricule?.trim() || null,
      parent_contact: r.parent_contact?.trim() || null,
      gender: r.gender?.trim() || null,
      updated_at: new Date().toISOString(),
    }));

    const { data, error } = await supabase
      .from('school_students')
      .upsert(payload, { onConflict: 'id' })
      .select('*');

    if (!error) {
      schoolStudentsTableAvailable = true;
      if (!data || data.length === 0) {
        return {
          data: [],
          count: 0,
          error:
            'Database permission (RLS) rejected saving student records. Check your school role.',
        };
      }
      const mapped: StudentRosterRecord[] = data.map((r) => ({
        id: String(r.id),
        school_id: String(r.school_id),
        student_name: String(r.student_name ?? ''),
        class_level: String(r.class_level ?? ''),
        email: String(r.email ?? ''),
        matricule: String(r.matricule ?? ''),
        parent_contact: String(r.parent_contact ?? ''),
        gender: String(r.gender ?? ''),
        status: 'active',
        source: 'roster',
      }));
      return { data: mapped, count: mapped.length, error: null };
    }

    if (!isTableMissingError(error)) {
      return { data: [], count: 0, error: error.message };
    }
    schoolStudentsTableAvailable = false;
  }

  // 2. Live persistent Postgres fallback: `public.student_accounts`
  const acctRows = rows.map((r) => {
    const entry: Record<string, unknown> = {
      institution_id: sid,
      student_name: r.student_name.trim(),
      class_level: r.class_level.trim(),
      email: r.email?.trim() ? r.email.trim().toLowerCase() : null,
      payment_ref: encodeAccountMeta({
        matricule: r.matricule,
        parent_contact: r.parent_contact,
        gender: r.gender,
      }),
      status: 'unassigned',
      assigned_by: actorUserId ?? null,
    };
    if (r.id && /^[0-9a-f-]{36}$/i.test(r.id)) {
      entry.account_id = r.id;
    }
    return entry;
  });

  const { data, error } = await supabase
    .from('student_accounts')
    .upsert(acctRows, { onConflict: 'account_id' })
    .select(
      'account_id, institution_id, user_id, student_name, email, class_level, payment_ref, status, created_at',
    );

  if (error) return { data: [], count: 0, error: error.message };
  if (!data || data.length === 0) {
    return {
      data: [],
      count: 0,
      error:
        'Database permission (RLS) rejected saving to student_accounts. School Admin or Super Admin role is required.',
    };
  }

  const mapped = data.map((r) => mapStudentAccountRow(r as Record<string, unknown>));
  return { data: mapped, count: mapped.length, error: null };
}

export async function updateSchoolStudent(
  student: Pick<StudentRosterRecord, 'id' | 'source'>,
  patch: {
    student_name: string;
    class_level: string;
    email?: string;
    matricule?: string;
    parent_contact?: string;
    gender?: string;
  },
): Promise<{ data: StudentRosterRecord | null; error: string | null }> {
  const cleanName = patch.student_name.trim();
  const cleanClass = patch.class_level.trim();
  if (cleanName.length < 2) {
    return { data: null, error: 'Student full name must be at least 2 characters.' };
  }
  if (!cleanClass) {
    return { data: null, error: 'Class level is required.' };
  }

  if (student.source === 'roster') {
    const { data, error } = await supabase
      .from('school_students')
      .update({
        student_name: cleanName,
        class_level: cleanClass,
        matricule: patch.matricule?.trim() || null,
        parent_contact: patch.parent_contact?.trim() || null,
        gender: patch.gender?.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', student.id)
      .select('*');
    if (error) return { data: null, error: error.message };
    if (!data || data.length === 0) {
      return { data: null, error: 'Database permission (RLS) rejected updating this student.' };
    }
    const r = data[0];
    return {
      data: {
        id: String(r.id),
        school_id: String(r.school_id),
        student_name: String(r.student_name ?? ''),
        class_level: String(r.class_level ?? ''),
        email: String(r.email ?? ''),
        matricule: String(r.matricule ?? ''),
        parent_contact: String(r.parent_contact ?? ''),
        gender: String(r.gender ?? ''),
        status: 'active',
        source: 'roster',
      },
      error: null,
    };
  }

  if (student.source === 'account') {
    const { data, error } = await supabase
      .from('student_accounts')
      .update({
        student_name: cleanName,
        class_level: cleanClass,
        email: patch.email?.trim() ? patch.email.trim().toLowerCase() : null,
        payment_ref: encodeAccountMeta({
          matricule: patch.matricule,
          parent_contact: patch.parent_contact,
          gender: patch.gender,
        }),
      })
      .eq('account_id', student.id)
      .select(
        'account_id, institution_id, user_id, student_name, email, class_level, payment_ref, status, created_at',
      );
    if (error) return { data: null, error: error.message };
    if (!data || data.length === 0) {
      return {
        data: null,
        error:
          'Database permission (RLS) rejected updating this student record. School Admin role is required.',
      };
    }
    return {
      data: mapStudentAccountRow(data[0] as Record<string, unknown>),
      error: null,
    };
  }

  // Registered user account (`users` table)
  const { data, error } = await supabase
    .from('users')
    .update({
      name: cleanName,
      class_level: cleanClass,
    })
    .eq('id', student.id)
    .select('id, name, email, class_level, institution_id');
  if (error) return { data: null, error: error.message };
  if (!data || data.length === 0) {
    return {
      data: null,
      error: 'Database permission (RLS) rejected updating this registered user.',
    };
  }
  const u = data[0];
  return {
    data: {
      id: String(u.id),
      school_id: String(u.institution_id ?? ''),
      student_name: String(u.name ?? ''),
      class_level: String(u.class_level ?? ''),
      email: String(u.email ?? ''),
      matricule: '',
      parent_contact: '',
      gender: '',
      status: 'activated',
      source: 'user',
    },
    error: null,
  };
}

export async function deleteSchoolStudent(
  student: Pick<StudentRosterRecord, 'id' | 'source'>,
): Promise<{ error: string | null }> {
  if (student.source === 'user') {
    return {
      error:
        'Registered user accounts cannot be deleted from the roster. Manage them in Website Administration.',
    };
  }

  if (student.source === 'account') {
    const { data, error } = await supabase
      .from('student_accounts')
      .delete()
      .eq('account_id', student.id)
      .select('account_id');
    if (error) return { error: error.message };
    if (!data || data.length === 0) {
      return { error: 'Database permission (RLS) rejected deleting this student record.' };
    }
    return { error: null };
  }

  const { data, error } = await supabase
    .from('school_students')
    .delete()
    .eq('id', student.id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return { error: 'Database permission (RLS) rejected deleting this student record.' };
  }
  return { error: null };
}

// ─── School Calendar Events (`school_calendar_events`) ──────────────────────

export interface SchoolCalendarEvent {
  id: string;
  school_id: string;
  title: string;
  description: string;
  category: 'academic' | 'exam' | 'meeting' | 'sports' | 'holiday';
  start_date: string;
  end_date: string;
  location: string;
}

export async function fetchCalendarEvents(schoolId: string): Promise<SchoolCalendarEvent[]> {
  const sid = resolveSchoolId(schoolId);
  if (!sid) return [];
  const { data } = await supabase
    .from('school_calendar_events')
    .select('*')
    .eq('school_id', sid)
    .order('start_date', { ascending: true })
    .limit(100);

  return (data ?? []).map((e) => ({
    id: String(e.id),
    school_id: String(e.school_id),
    title: String(e.title ?? ''),
    description: String(e.description ?? ''),
    category: (e.category || 'academic') as SchoolCalendarEvent['category'],
    start_date: String(e.start_date ?? ''),
    end_date: String(e.end_date ?? e.start_date ?? ''),
    location: String(e.location ?? ''),
  }));
}

export async function createCalendarEvent(input: {
  schoolId: string;
  title: string;
  description?: string;
  category: SchoolCalendarEvent['category'];
  startDate: string;
  endDate?: string;
  location?: string;
  createdBy?: string | null;
}): Promise<{ error: string | null }> {
  const sid = resolveSchoolId(input.schoolId);
  const { data, error } = await supabase
    .from('school_calendar_events')
    .insert({
      school_id: sid,
      title: input.title.trim(),
      description: input.description?.trim() ?? '',
      category: input.category,
      start_date: input.startDate,
      end_date: input.endDate || input.startDate,
      location: input.location?.trim() || null,
      created_by: input.createdBy ?? null,
    })
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied creating calendar event.' };
  return { error: null };
}

export async function deleteCalendarEvent(id: string): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('school_calendar_events')
    .delete()
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied deleting calendar event.' };
  return { error: null };
}

// ─── Live Classroom (`classroom_sessions` & `classroom_resources`) ──────────

export interface ClassroomSessionRecord {
  id: string;
  school_id: string;
  class_level: string;
  subject: string;
  topic: string;
  teacher_id: string;
  teacher_name: string;
  status: 'prepared' | 'live' | 'ended';
  current_slide: number;
  slide_urls: string[];
  original_file: string | null;
  created_at: string;
}

export interface ClassroomResourceRecord {
  id: string;
  session_id: string;
  school_id: string;
  title: string;
  kind: string;
  url: string;
  visibility: 'teacher_only' | 'hidden' | 'released' | 'after_class';
  position: number;
}

export async function fetchClassroomSessions(schoolId: string): Promise<{
  data: ClassroomSessionRecord[];
  error: string | null;
}> {
  const sid = resolveSchoolId(schoolId);
  if (!sid) return { data: [], error: null };
  const { data, error } = await supabase
    .from('classroom_sessions')
    .select('*')
    .in('school_id', Array.from(new Set([sid, BRAND.id].filter(Boolean))))
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) return { data: [], error: error.message };
  return {
    data: (data ?? []).map((s) => ({
      id: String(s.id),
      school_id: String(s.school_id),
      class_level: String(s.class_level ?? ''),
      subject: String(s.subject ?? ''),
      topic: String(s.topic ?? ''),
      teacher_id: String(s.teacher_id ?? ''),
      teacher_name: String(s.teacher_name ?? ''),
      status: (s.status || 'prepared') as ClassroomSessionRecord['status'],
      current_slide: Number(s.current_slide ?? 0),
      slide_urls: Array.isArray(s.slide_urls) ? s.slide_urls.map(String) : [],
      original_file: s.original_file ? String(s.original_file) : null,
      created_at: String(s.created_at ?? ''),
    })),
    error: null,
  };
}

export async function createClassroomSession(input: {
  schoolId: string;
  classLevel: string;
  subject: string;
  topic: string;
  teacherId: string;
  teacherName: string;
  slideFiles?: File[];
}): Promise<{ data: ClassroomSessionRecord | null; error: string | null }> {
  const sid = resolveSchoolId(input.schoolId);
  const uploadedUrls: string[] = [];

  for (const file of input.slideFiles ?? []) {
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `classroom/${sid}/${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${cleanName}`;
    const { error: upErr } = await supabase.storage
      .from(APP_CONTENT_BUCKET)
      .upload(path, file, { upsert: false, contentType: file.type || undefined });
    if (upErr) return { data: null, error: `Slide upload failed: ${upErr.message}` };
    const { data: pub } = supabase.storage.from(APP_CONTENT_BUCKET).getPublicUrl(path);
    uploadedUrls.push(pub.publicUrl);
  }

  const { data, error } = await supabase
    .from('classroom_sessions')
    .insert({
      school_id: sid,
      class_level: input.classLevel.trim(),
      subject: input.subject.trim(),
      topic: input.topic.trim(),
      teacher_id: input.teacherId,
      teacher_name: input.teacherName,
      status: 'prepared',
      current_slide: 0,
      slide_urls: uploadedUrls,
      original_file: uploadedUrls[0] ?? null,
    })
    .select('*')
    .single();

  if (error || !data) {
    return { data: null, error: error?.message ?? 'Failed to create classroom session.' };
  }
  return {
    data: {
      id: String(data.id),
      school_id: String(data.school_id),
      class_level: String(data.class_level ?? ''),
      subject: String(data.subject ?? ''),
      topic: String(data.topic ?? ''),
      teacher_id: String(data.teacher_id ?? ''),
      teacher_name: String(data.teacher_name ?? ''),
      status: data.status as ClassroomSessionRecord['status'],
      current_slide: Number(data.current_slide ?? 0),
      slide_urls: Array.isArray(data.slide_urls) ? data.slide_urls.map(String) : [],
      original_file: data.original_file ? String(data.original_file) : null,
      created_at: String(data.created_at ?? ''),
    },
    error: null,
  };
}

export async function updateClassroomSession(
  id: string,
  patch: {
    status?: 'prepared' | 'live' | 'ended';
    current_slide?: number;
    slide_urls?: string[];
  },
): Promise<{ error: string | null }> {
  const extra: Record<string, unknown> = { ...patch };
  if (patch.status === 'live') extra.started_at = new Date().toISOString();
  if (patch.status === 'ended') extra.ended_at = new Date().toISOString();
  const { data, error } = await supabase
    .from('classroom_sessions')
    .update(extra)
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied updating classroom session.' };
  return { error: null };
}

export async function deleteClassroomSession(id: string): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('classroom_sessions')
    .delete()
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied deleting session.' };
  return { error: null };
}

export async function fetchClassroomResources(
  sessionId: string,
): Promise<ClassroomResourceRecord[]> {
  const { data } = await supabase
    .from('classroom_resources')
    .select('*')
    .eq('session_id', sessionId)
    .order('position', { ascending: true });

  return (data ?? []).map((r) => ({
    id: String(r.id),
    session_id: String(r.session_id),
    school_id: String(r.school_id),
    title: String(r.title ?? ''),
    kind: String(r.kind ?? 'document'),
    url: String(r.url ?? ''),
    visibility: (r.visibility || 'hidden') as ClassroomResourceRecord['visibility'],
    position: Number(r.position ?? 0),
  }));
}

export async function addClassroomResource(input: {
  sessionId: string;
  schoolId: string;
  title: string;
  file: File;
  visibility: ClassroomResourceRecord['visibility'];
}): Promise<{ error: string | null }> {
  const sid = resolveSchoolId(input.schoolId);
  const cleanName = input.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `classroom/${sid}/${input.sessionId}/${Date.now()}_${cleanName}`;
  const { error: upErr } = await supabase.storage
    .from(APP_CONTENT_BUCKET)
    .upload(path, input.file, { contentType: input.file.type || undefined });
  if (upErr) return { error: `Upload failed: ${upErr.message}` };
  const { data: pub } = supabase.storage.from(APP_CONTENT_BUCKET).getPublicUrl(path);
  const ext = cleanName.split('.').pop()?.toLowerCase() ?? '';
  const kind =
    ext === 'pdf'
      ? 'pdf'
      : /^(png|jpe?g|webp|gif)$/.test(ext)
        ? 'image'
        : /^(mp4|webm)$/.test(ext)
          ? 'video'
          : 'document';

  const { data, error } = await supabase
    .from('classroom_resources')
    .insert({
      session_id: input.sessionId,
      school_id: sid,
      title: input.title.trim() || input.file.name,
      kind,
      url: pub.publicUrl,
      visibility: input.visibility,
    })
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied attaching resource.' };
  return { error: null };
}

export async function updateClassroomResourceVisibility(
  id: string,
  visibility: ClassroomResourceRecord['visibility'],
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('classroom_resources')
    .update({
      visibility,
      released_at: visibility === 'released' ? new Date().toISOString() : null,
    })
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied updating visibility.' };
  return { error: null };
}

// ─── Marks & Grades (`school_marks`) ────────────────────────────────────────

export interface SchoolMarkRecord {
  id: string;
  school_id: string;
  student_id: string;
  class_level: string;
  subject: string;
  teacher_name: string;
  teacher_remark?: string;
  sequence: string;
  academic_year: string;
  score: number;
  max_score: number;
  graded_at: string | null;
}

export async function fetchSchoolMarks(params: {
  schoolId: string;
  classLevel?: string;
  studentId?: string;
  subject?: string;
  sequence?: string;
  academicYear?: string;
}): Promise<{ data: SchoolMarkRecord[]; error: string | null }> {
  const sid = resolveSchoolId(params.schoolId);
  if (!sid) return { data: [], error: null };
  let q = supabase.from('school_marks').select('*').eq('school_id', sid);
  if (params.studentId) q = q.eq('student_id', params.studentId);
  if (params.classLevel && params.classLevel !== 'All') q = q.eq('class_level', params.classLevel);
  if (params.subject && params.subject !== 'All') q = q.eq('subject', params.subject);
  if (params.sequence && params.sequence !== 'All') q = q.eq('sequence', params.sequence);
  if (params.academicYear) q = q.eq('academic_year', params.academicYear);

  const { data, error } = await q.order('subject', { ascending: true }).limit(1000);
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

export async function upsertSchoolMarksBatch(
  rows: Array<{
    school_id: string;
    student_id: string;
    class_level: string;
    subject: string;
    teacher_name: string;
    sequence: string;
    academic_year: string;
    score: number;
    max_score: number;
    graded_by: string | null;
  }>,
): Promise<{ count: number; error: string | null }> {
  if (rows.length === 0) return { count: 0, error: null };
  const payload = rows.map((r) => ({
    ...r,
    school_id: resolveSchoolId(r.school_id),
    graded_at: new Date().toISOString(),
  }));
  const { data, error } = await supabase
    .from('school_marks')
    .upsert(payload, { onConflict: 'student_id,subject,sequence,academic_year' })
    .select('id');
  if (error) return { count: 0, error: error.message };
  if (!data || data.length === 0) {
    return {
      count: 0,
      error: 'Database permission (RLS) rejected saving marks. Check your staff assignment.',
    };
  }
  return { count: data.length, error: null };
}

export async function updateSchoolMark(
  id: string,
  patch: { score: number; max_score: number; subject?: string },
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('school_marks')
    .update({ ...patch, graded_at: new Date().toISOString() })
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return { error: 'Database permission (RLS) rejected updating this mark.' };
  }
  return { error: null };
}

export async function deleteSchoolMark(id: string): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('school_marks')
    .delete()
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied deleting mark.' };
  return { error: null };
}

// ─── Homework (`homework`) ──────────────────────────────────────────────────

export interface HomeworkRecord {
  id: string;
  school_id: string;
  class_level: string;
  subject: string;
  teacher_id: string;
  title: string;
  description: string;
  homework_type: string;
  due_at: string;
  attachment_url: string | null;
  attachment_name: string | null;
  created_at: string;
}

export async function fetchHomeworkList(
  schoolId: string,
  classLevel?: string,
): Promise<{ data: HomeworkRecord[]; error: string | null }> {
  const sid = resolveSchoolId(schoolId);
  if (!sid) return { data: [], error: null };
  let q = supabase.from('homework').select('*').eq('school_id', sid);
  if (classLevel && classLevel !== 'All') q = q.eq('class_level', classLevel);
  const { data, error } = await q.order('due_at', { ascending: false }).limit(200);
  if (error) return { data: [], error: error.message };
  return {
    data: (data ?? []).map((h) => ({
      id: String(h.id),
      school_id: String(h.school_id),
      class_level: String(h.class_level ?? ''),
      subject: String(h.subject ?? ''),
      teacher_id: String(h.teacher_id ?? ''),
      title: String(h.title ?? ''),
      description: String(h.description ?? ''),
      homework_type: String(h.homework_type ?? 'assignment'),
      due_at: String(h.due_at ?? ''),
      attachment_url: h.attachment_url ? String(h.attachment_url) : null,
      attachment_name: h.attachment_name ? String(h.attachment_name) : null,
      created_at: String(h.created_at ?? ''),
    })),
    error: null,
  };
}

export async function createHomeworkBatch(
  rows: Array<{
    school_id: string;
    class_level: string;
    subject: string;
    teacher_id: string;
    title: string;
    description: string;
    homework_type: string;
    due_at: string;
    attachment_url?: string | null;
    attachment_name?: string | null;
  }>,
): Promise<{ count: number; error: string | null }> {
  if (rows.length === 0) return { count: 0, error: null };
  const payload = rows.map((r) => ({
    ...r,
    school_id: resolveSchoolId(r.school_id),
    required_materials: [],
    notify: true,
  }));
  const { data, error } = await supabase.from('homework').insert(payload).select('id');
  if (error) return { count: 0, error: error.message };
  if (!data || data.length === 0) {
    return {
      count: 0,
      error: 'Database permission (RLS) rejected saving homework.',
    };
  }
  return { count: data.length, error: null };
}

export async function updateHomeworkRecord(
  id: string,
  patch: {
    class_level: string;
    subject: string;
    title: string;
    description: string;
    homework_type: string;
    due_at: string;
  },
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('homework')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied updating homework.' };
  return { error: null };
}

export async function deleteHomeworkRecord(id: string): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('homework')
    .delete()
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied deleting homework.' };
  return { error: null };
}

// ─── School Timetable (`school_timetable_slots`) ────────────────────────────

export interface SchoolTimetableSlot {
  id: string;
  school_id: string;
  class_level: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  subject: string;
  teacher_name: string;
  room: string | null;
}

export async function fetchSchoolTimetable(
  schoolId: string,
  classLevel?: string,
): Promise<{ data: SchoolTimetableSlot[]; error: string | null }> {
  const sid = resolveSchoolId(schoolId);
  if (!sid) return { data: [], error: null };
  let q = supabase.from('school_timetable_slots').select('*').eq('school_id', sid);
  if (classLevel && classLevel !== 'All') q = q.eq('class_level', classLevel);
  const { data, error } = await q
    .order('day_of_week', { ascending: true })
    .order('start_time', { ascending: true })
    .limit(500);
  if (error) return { data: [], error: error.message };
  return {
    data: (data ?? []).map((s) => ({
      id: String(s.id),
      school_id: String(s.school_id),
      class_level: String(s.class_level ?? ''),
      day_of_week: Number(s.day_of_week ?? 1),
      start_time: String(s.start_time ?? '08:00'),
      end_time: String(s.end_time ?? '09:00'),
      subject: String(s.subject ?? ''),
      teacher_name: String(s.teacher_name ?? ''),
      room: s.room ? String(s.room) : null,
    })),
    error: null,
  };
}

export async function createTimetableSlotsBatch(
  rows: Array<{
    school_id: string;
    class_level: string;
    day_of_week: number;
    start_time: string;
    end_time: string;
    subject: string;
    teacher_name: string;
    room: string | null;
  }>,
): Promise<{ count: number; error: string | null }> {
  if (rows.length === 0) return { count: 0, error: null };
  const payload = rows.map((r) => ({
    ...r,
    school_id: resolveSchoolId(r.school_id),
  }));
  const { data, error } = await supabase
    .from('school_timetable_slots')
    .insert(payload)
    .select('id');
  if (error) return { count: 0, error: error.message };
  if (!data || data.length === 0) {
    return {
      count: 0,
      error: 'Database permission (RLS) rejected saving timetable periods.',
    };
  }
  return { count: data.length, error: null };
}

export async function updateTimetableSlot(
  id: string,
  patch: {
    class_level: string;
    day_of_week: number;
    start_time: string;
    end_time: string;
    subject: string;
    teacher_name: string;
    room: string | null;
  },
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('school_timetable_slots')
    .update(patch)
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied updating timetable slot.' };
  return { error: null };
}

export async function deleteTimetableSlot(id: string): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('school_timetable_slots')
    .delete()
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied deleting timetable slot.' };
  return { error: null };
}

// ─── Attendance (`attendance_records`) ──────────────────────────────────────

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface AttendanceRecord {
  id: string;
  school_id: string;
  class_level: string;
  subject: string;
  session_date: string;
  student_id: string;
  student_name: string;
  status: AttendanceStatus;
  note: string | null;
  recorded_by: string;
}

export async function fetchAttendanceRecords(params: {
  schoolId: string;
  classLevel?: string;
  sessionDate?: string;
  studentId?: string;
}): Promise<{ data: AttendanceRecord[]; error: string | null }> {
  const sid = resolveSchoolId(params.schoolId);
  if (!sid) return { data: [], error: null };
  let q = supabase
    .from('attendance_records')
    .select('*')
    .in('school_id', Array.from(new Set([sid, BRAND.id].filter(Boolean))));
  if (params.studentId) q = q.eq('student_id', params.studentId);
  if (params.classLevel && params.classLevel !== 'All') q = q.eq('class_level', params.classLevel);
  if (params.sessionDate) q = q.eq('session_date', params.sessionDate);
  const { data, error } = await q
    .order('session_date', { ascending: false })
    .order('student_name', { ascending: true })
    .limit(1000);
  if (error) return { data: [], error: error.message };
  return {
    data: (data ?? []).map((a) => ({
      id: String(a.id),
      school_id: String(a.school_id),
      class_level: String(a.class_level ?? ''),
      subject: String(a.subject ?? ''),
      session_date: String(a.session_date ?? ''),
      student_id: String(a.student_id ?? ''),
      student_name: String(a.student_name ?? ''),
      status: (a.status || 'present') as AttendanceStatus,
      note: a.note ? String(a.note) : null,
      recorded_by: String(a.recorded_by ?? ''),
    })),
    error: null,
  };
}

export async function upsertAttendanceBatch(
  rows: Array<{
    school_id: string;
    class_level: string;
    subject: string;
    session_date: string;
    student_id: string;
    student_name: string;
    status: AttendanceStatus;
    note?: string | null;
    recorded_by: string;
  }>,
): Promise<{ count: number; error: string | null }> {
  if (rows.length === 0) return { count: 0, error: null };
  const payload = rows.map((r) => ({
    ...r,
    school_id: resolveSchoolId(r.school_id),
    subject: r.subject ?? '',
    note: r.note?.trim() || null,
    updated_at: new Date().toISOString(),
  }));
  const { data, error } = await supabase
    .from('attendance_records')
    .upsert(payload, {
      onConflict: 'school_id,class_level,session_date,student_id,subject',
    })
    .select('id');
  if (error) return { count: 0, error: error.message };
  if (!data || data.length === 0) {
    return {
      count: 0,
      error: 'Database permission (RLS) rejected saving attendance records.',
    };
  }
  return { count: data.length, error: null };
}

// ─── Fees & Ledger (`fee_ledger`) ───────────────────────────────────────────

export interface FeeLedgerEntry {
  id: string;
  school_id: string;
  student_id: string;
  student_name: string;
  class_level: string;
  academic_year: string;
  term: string;
  entry_type: 'charge' | 'payment';
  amount: number;
  entry_date: string;
  reference: string;
  note: string | null;
  recorded_by: string;
}

export async function fetchFeeLedger(params: {
  schoolId: string;
  classLevel?: string;
  studentId?: string;
}): Promise<{ data: FeeLedgerEntry[]; error: string | null }> {
  const sid = resolveSchoolId(params.schoolId);
  if (!sid) return { data: [], error: null };
  let q = supabase
    .from('fee_ledger')
    .select('*')
    .in('school_id', Array.from(new Set([sid, BRAND.id].filter(Boolean))));
  if (params.studentId) q = q.eq('student_id', params.studentId);
  if (params.classLevel && params.classLevel !== 'All') q = q.eq('class_level', params.classLevel);
  const { data, error } = await q.order('entry_date', { ascending: false }).limit(1000);
  if (error) return { data: [], error: error.message };
  return {
    data: (data ?? []).map((f) => ({
      id: String(f.id),
      school_id: String(f.school_id),
      student_id: String(f.student_id ?? ''),
      student_name: String(f.student_name ?? ''),
      class_level: String(f.class_level ?? ''),
      academic_year: String(f.academic_year ?? ''),
      term: String(f.term ?? ''),
      entry_type: (f.entry_type === 'payment' ? 'payment' : 'charge') as 'charge' | 'payment',
      amount: Number(f.amount ?? 0),
      entry_date: String(f.entry_date ?? ''),
      reference: String(f.reference ?? ''),
      note: f.note ? String(f.note) : null,
      recorded_by: String(f.recorded_by ?? ''),
    })),
    error: null,
  };
}

export async function createFeeEntriesBatch(
  rows: Array<{
    school_id: string;
    student_id: string;
    student_name: string;
    class_level: string;
    academic_year: string;
    term: string;
    entry_type: 'charge' | 'payment';
    amount: number;
    entry_date: string;
    reference: string;
    note?: string | null;
    recorded_by: string;
  }>,
): Promise<{ count: number; error: string | null }> {
  if (rows.length === 0) return { count: 0, error: null };
  const payload = rows.map((r) => ({
    ...r,
    school_id: resolveSchoolId(r.school_id),
    note: r.note?.trim() || null,
  }));
  const { data, error } = await supabase.from('fee_ledger').insert(payload).select('id');
  if (error) return { count: 0, error: error.message };
  if (!data || data.length === 0) {
    return {
      count: 0,
      error: 'Database permission (RLS) rejected saving fee ledger entries.',
    };
  }
  return { count: data.length, error: null };
}

export async function updateFeeEntry(
  id: string,
  patch: {
    student_name: string;
    class_level: string;
    term: string;
    entry_type: 'charge' | 'payment';
    amount: number;
    entry_date: string;
    reference: string;
    note: string | null;
  },
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('fee_ledger')
    .update(patch)
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied updating fee entry.' };
  return { error: null };
}

export async function deleteFeeEntry(id: string): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('fee_ledger')
    .delete()
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Permission denied deleting fee entry.' };
  return { error: null };
}
