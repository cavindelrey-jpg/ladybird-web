export type UserRole =
  | 'guest'
  | 'student'
  | 'parent'
  | 'lecturer'
  | 'department_admin'
  | 'school_admin'
  | 'super_admin';

export interface LinkedChild {
  student_id: string;
  student_name: string;
  class_level: string;
  institution_id: string | null;
  photo_url: string | null;
}

export interface TeachingAssignment {
  subject: string;
  classLevel: string;
}

export interface AppUserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  school_role: string | null;
  institution_id: string | null;
  school_name: string;
  class_level: string;
  status: string;
  is_premium: boolean;
  entitlement_tier: string;
  photo_url: string | null;
  bio?: string;
  xp_total: number;
  xp_balance?: number;
  lifetime_xp?: number;
  streak_days: number;
  week_activity_dates?: string[];
  teaching_assignments?: TeachingAssignment[];
  class_master_of_class?: string | null;
  created_at: string;
}

export type ContentType =
  | 'pastPaper'
  | 'note'
  | 'book'
  | 'assignment'
  | 'presentation'
  | 'researchPaper'
  | 'video';

export const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  pastPaper: 'Past Paper',
  note: 'Lecture Notes',
  book: 'Book / Manual',
  assignment: 'Assignment',
  presentation: 'Presentation',
  researchPaper: 'Research Paper',
  video: 'Video Lesson',
};

export interface LibraryFolder {
  id: string;
  parent_id: string | null;
  name: string;
  emoji: string;
  image_url: string;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AcademicContent {
  id: string;
  title: string;
  description: string;
  thumbnail_url: string | null;
  file_url: string | null;
  content_type: ContentType;
  subject: string;
  level: string;
  exam_board: string;
  year: number | null;
  folder_id: string | null;
  institution_id: string | null;
  uploaded_by: string | null;
  uploader_name: string;
  file_size_bytes: number | null;
  upload_date: string;
  tags: string[];
  views: number;
  downloads: number;
  solution_file_url: string | null;
  solution_title: string | null;
  solution_file_size_bytes: number | null;
  extracted_text?: string | null;
  extracted_pages?: { page: number; text: string }[] | null;
  extracted_at?: string | null;
}

export interface InstitutionRecord {
  id: string;
  school_code: string | null;
  school_name: string;
  suspended: boolean;
  created_at: string;
}

export interface VoucherRecord {
  id: string;
  code: string;
  scope: 'school' | 'academia';
  school_id?: string | null;
  school_code?: string | null;
  role: string;
  premium_tier: string;
  status: 'unused' | 'redeemed' | 'revoked';
  created_at: string;
  redeemed_at?: string | null;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  author_id: string | null;
  author_name: string;
  institution_id: string | null;
  created_at: string;
}

export const ROLE_RANK: Record<UserRole, number> = {
  guest: 0,
  student: 1,
  parent: 1,
  lecturer: 2,
  department_admin: 3,
  school_admin: 4,
  super_admin: 5,
};

export function hasMinRole(role: UserRole | undefined | null, min: UserRole): boolean {
  if (!role) return false;
  return (ROLE_RANK[role] ?? 0) >= (ROLE_RANK[min] ?? 0);
}

export function formatRoleLabel(role: UserRole | string | undefined): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'school_admin':
      return 'School Admin';
    case 'department_admin':
      return 'Dept. Admin';
    case 'lecturer':
      return 'Teacher';
    case 'parent':
      return 'Parent';
    case 'student':
      return 'Student';
    default:
      return 'Guest';
  }
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
