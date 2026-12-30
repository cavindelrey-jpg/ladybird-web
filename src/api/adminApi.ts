import { supabase } from '../lib/supabase';
import { toFriendlyError } from '../lib/friendlyError';
import type {
  AnnouncementRecord,
  AppUserProfile,
  InstitutionRecord,
  UserRole,
  VoucherRecord,
} from '../types/models';

const VOUCHER_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomSegment(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += VOUCHER_ALPHABET[bytes[i] % VOUCHER_ALPHABET.length];
  }
  return out;
}

export async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value.trim().toUpperCase());
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface AdminOverviewMetrics {
  totalUsers: number;
  totalResources: number;
  totalFolders: number;
  pastPapersCount: number;
  pairedSolutionsCount: number;
  unusedVouchers: number;
  totalAnnouncements: number;
  totalInstitutions: number;
}

export async function fetchAdminOverviewMetrics(): Promise<{
  data: AdminOverviewMetrics;
  error: string | null;
}> {
  const [usersRes, contentRes, foldersRes, schVRes, acVRes, annRes, instRes] =
    await Promise.all([
      supabase.from('users').select('id', { count: 'exact', head: true }),
      supabase
        .from('academic_content')
        .select('id, content_type, solution_file_url'),
      supabase.from('library_folders').select('id', { count: 'exact', head: true }),
      supabase
        .from('school_vouchers')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'unused'),
      supabase
        .from('academia_vouchers')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'unused'),
      supabase.from('announcements').select('id', { count: 'exact', head: true }),
      supabase.from('institutions').select('id', { count: 'exact', head: true }),
    ]);

  const contentRows = contentRes.data ?? [];
  const pastPapersCount = contentRows.filter(
    (r) => r.content_type === 'pastPaper',
  ).length;
  const pairedSolutionsCount = contentRows.filter(
    (r) => Boolean(r.solution_file_url),
  ).length;

  return {
    data: {
      totalUsers: usersRes.count ?? 0,
      totalResources: contentRows.length,
      totalFolders: foldersRes.count ?? 0,
      pastPapersCount,
      pairedSolutionsCount,
      unusedVouchers: (schVRes.count ?? 0) + (acVRes.count ?? 0),
      totalAnnouncements: annRes.count ?? 0,
      totalInstitutions: instRes.count ?? 0,
    },
    error: usersRes.error?.message ?? contentRes.error?.message ?? null,
  };
}

export async function fetchAdminUsers(): Promise<{
  data: AppUserProfile[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('users')
    .select(
      'id, email, name, role, school_role, institution_id, school_name, class_level, status, is_premium, entitlement_tier, photo_url, xp_total, streak_days, created_at',
    )
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) return { data: [], error: error.message };

  return {
    data: (data ?? []).map((u) => ({
      id: String(u.id),
      email: String(u.email ?? ''),
      name: String(u.name ?? u.email ?? 'User'),
      role: (u.role || 'student') as UserRole,
      school_role: u.school_role ? String(u.school_role) : null,
      institution_id: u.institution_id ? String(u.institution_id) : null,
      school_name: String(u.school_name ?? ''),
      class_level: String(u.class_level ?? ''),
      status: String(u.status ?? 'active'),
      is_premium: Boolean(u.is_premium),
      entitlement_tier: String(u.entitlement_tier ?? 'free'),
      photo_url: u.photo_url ? String(u.photo_url) : null,
      xp_total: Number(u.xp_total ?? 0),
      streak_days: Number(u.streak_days ?? 0),
      created_at: String(u.created_at ?? ''),
    })),
    error: null,
  };
}

export async function fetchInstitutions(): Promise<{
  data: InstitutionRecord[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('institutions')
    .select('id, school_code, school_name, suspended, created_at')
    .order('school_name', { ascending: true });

  if (error) return { data: [], error: error.message };
  return { data: (data ?? []) as InstitutionRecord[], error: null };
}

export async function toggleInstitutionSuspended(
  id: string,
  suspended: boolean,
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('institutions')
    .update({ suspended })
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return { error: 'Permission denied: could not update institution status.' };
  }
  return { error: null };
}

export async function fetchAllVouchers(): Promise<{
  data: VoucherRecord[];
  error: string | null;
}> {
  const [schoolRes, academiaRes] = await Promise.all([
    supabase
      .from('school_vouchers')
      .select('id, code, school_id, school_code, role, premium_tier, status, created_at, redeemed_at')
      .order('created_at', { ascending: false })
      .limit(150),
    supabase
      .from('academia_vouchers')
      .select('id, code, role, premium_tier, status, created_at, redeemed_at')
      .order('created_at', { ascending: false })
      .limit(150),
  ]);

  const combined: VoucherRecord[] = [
    ...(academiaRes.data ?? []).map((v) => ({
      id: String(v.id),
      code: String(v.code ?? v.id),
      scope: 'academia' as const,
      school_code: 'AC',
      role: String(v.role ?? 'user'),
      premium_tier: String(v.premium_tier ?? 'gold'),
      status: (v.status || 'unused') as VoucherRecord['status'],
      created_at: String(v.created_at ?? ''),
      redeemed_at: v.redeemed_at ? String(v.redeemed_at) : null,
    })),
    ...(schoolRes.data ?? []).map((v) => ({
      id: String(v.id),
      code: String(v.code ?? v.id),
      scope: 'school' as const,
      school_id: v.school_id ? String(v.school_id) : null,
      school_code: v.school_code ? String(v.school_code) : null,
      role: String(v.role ?? 'student'),
      premium_tier: String(v.premium_tier ?? 'gold'),
      status: (v.status || 'unused') as VoucherRecord['status'],
      created_at: String(v.created_at ?? ''),
      redeemed_at: v.redeemed_at ? String(v.redeemed_at) : null,
    })),
  ];

  combined.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return {
    data: combined,
    error: schoolRes.error?.message ?? academiaRes.error?.message ?? null,
  };
}

export async function mintAcademiaGoldVouchers(
  count: number,
  role: 'user' | 'superAdmin',
  createdByUid: string,
): Promise<{ data: VoucherRecord[]; error: string | null }> {
  const roleCode = role === 'superAdmin' ? 'SA' : 'I';
  const rows: Record<string, unknown>[] = [];
  const created: VoucherRecord[] = [];

  for (let i = 0; i < count; i++) {
    const code = `AC-${roleCode}-${randomSegment(6)}-G`;
    const hash = await sha256Hex(code);
    rows.push({
      id: code,
      code,
      code_hash: hash,
      role,
      premium_tier: 'gold',
      status: 'unused',
      created_by_uid: createdByUid,
    });
    created.push({
      id: code,
      code,
      scope: 'academia',
      school_code: 'AC',
      role,
      premium_tier: 'gold',
      status: 'unused',
      created_at: new Date().toISOString(),
    });
  }

  const { error } = await supabase.from('academia_vouchers').insert(rows);
  if (error) return { data: [], error: toFriendlyError(error.message) };
  return { data: created, error: null };
}

export async function mintSchoolVouchers(input: {
  schoolId: string;
  schoolCode: string;
  role: 'student' | 'teacher' | 'classMaster' | 'admin';
  tier: 'gold' | 'silver';
  count: number;
  createdBy: string;
}): Promise<{ data: VoucherRecord[]; error: string | null }> {
  const roleCodeMap: Record<typeof input.role, string> = {
    student: 'S',
    teacher: 'T',
    classMaster: 'CM',
    admin: 'A',
  };
  const tierCode = input.tier === 'gold' ? 'G' : 'S';
  const prefix = input.schoolCode.trim().toUpperCase();

  const rows: Record<string, unknown>[] = [];
  const created: VoucherRecord[] = [];

  for (let i = 0; i < input.count; i++) {
    const code = `${prefix}-${roleCodeMap[input.role]}-${randomSegment(6)}-${tierCode}`;
    const hash = await sha256Hex(code);
    rows.push({
      id: code,
      code,
      code_hash: hash,
      school_id: input.schoolId,
      school_code: prefix,
      role: input.role,
      premium_tier: input.tier,
      status: 'unused',
      created_by_uid: input.createdBy,
    });
    created.push({
      id: code,
      code,
      scope: 'school',
      school_id: input.schoolId,
      school_code: prefix,
      role: input.role,
      premium_tier: input.tier,
      status: 'unused',
      created_at: new Date().toISOString(),
    });
  }

  const { error } = await supabase.from('school_vouchers').insert(rows);
  if (error) return { data: [], error: toFriendlyError(error.message) };
  return { data: created, error: null };
}

export async function revokeVoucher(
  scope: 'school' | 'academia',
  id: string,
): Promise<{ error: string | null }> {
  const table = scope === 'academia' ? 'academia_vouchers' : 'school_vouchers';
  const { data, error } = await supabase
    .from(table)
    .update({ status: 'revoked' })
    .eq('id', id)
    .select('id');
  if (error) return { error: toFriendlyError(error.message) };
  if (!data || data.length === 0) {
    return { error: 'We could not revoke this voucher right now. Please check your permissions or try again.' };
  }
  return { error: null };
}

export async function fetchAnnouncements(): Promise<{
  data: AnnouncementRecord[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('announcements')
    .select('id, title, body, author_id, author_name, institution_id, created_at')
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) return { data: [], error: error.message };
  return { data: (data ?? []) as AnnouncementRecord[], error: null };
}

export async function publishAnnouncement(input: {
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  institutionId: string | null;
}): Promise<{ data: AnnouncementRecord | null; error: string | null }> {
  const { data, error } = await supabase
    .from('announcements')
    .insert({
      title: input.title.trim(),
      body: input.body.trim(),
      author_id: input.authorId,
      author_name: input.authorName,
      institution_id: input.institutionId,
    })
    .select('id, title, body, author_id, author_name, institution_id, created_at')
    .single();

  if (error) return { data: null, error: error.message };
  return { data: data as AnnouncementRecord, error: null };
}

export async function updateAnnouncement(
  id: string,
  patch: { title: string; body: string },
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('announcements')
    .update({
      title: patch.title.trim(),
      body: patch.body.trim(),
    })
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return { error: 'Permission denied: could not update announcement.' };
  }
  return { error: null };
}

export async function deleteAnnouncement(
  id: string,
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from('announcements')
    .delete()
    .eq('id', id)
    .select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return { error: 'Permission denied: could not delete announcement.' };
  }
  return { error: null };
}
