import type { AppUserProfile, UserRole } from '../types/models';

export type AppPermission =
  | 'platform_admin'
  | 'school_admin'
  | 'manage_students'
  | 'view_assigned_students'
  | 'record_marks'
  | 'view_marks'
  | 'view_report_cards'
  | 'record_attendance'
  | 'view_attendance'
  | 'manage_homework'
  | 'view_homework'
  | 'manage_timetable'
  | 'view_timetable'
  | 'manage_fees'
  | 'view_fees'
  | 'manage_school_config'
  | 'manage_teachers'
  | 'manage_library'
  | 'view_school_reports'
  | 'manage_announcements'
  | 'view_announcements'
  | 'manage_classroom'
  | 'view_classroom'
  | 'access_parent_portal'
  | 'access_student_portal';

export const ROLE_PERMISSIONS: Record<UserRole, AppPermission[]> = {
  guest: ['view_announcements'],
  student: [
    'access_student_portal',
    'view_marks',
    'view_report_cards',
    'view_attendance',
    'view_homework',
    'view_timetable',
    'view_fees',
    'view_announcements',
    'view_classroom',
  ],
  parent: [
    'access_parent_portal',
    'view_marks',
    'view_report_cards',
    'view_attendance',
    'view_homework',
    'view_timetable',
    'view_fees',
    'view_announcements',
  ],
  lecturer: [
    'view_assigned_students',
    'record_marks',
    'view_marks',
    'view_report_cards',
    'record_attendance',
    'view_attendance',
    'manage_homework',
    'view_homework',
    'view_timetable',
    'manage_library',
    'manage_announcements',
    'view_announcements',
    'manage_classroom',
    'view_classroom',
  ],
  department_admin: [
    'view_assigned_students',
    'record_marks',
    'view_marks',
    'view_report_cards',
    'record_attendance',
    'view_attendance',
    'manage_homework',
    'view_homework',
    'manage_timetable',
    'view_timetable',
    'manage_library',
    'view_school_reports',
    'manage_announcements',
    'view_announcements',
    'manage_classroom',
    'view_classroom',
  ],
  school_admin: [
    'school_admin',
    'manage_students',
    'view_assigned_students',
    'record_marks',
    'view_marks',
    'view_report_cards',
    'record_attendance',
    'view_attendance',
    'manage_homework',
    'view_homework',
    'manage_timetable',
    'view_timetable',
    'manage_fees',
    'view_fees',
    'manage_school_config',
    'manage_teachers',
    'manage_library',
    'view_school_reports',
    'manage_announcements',
    'view_announcements',
    'manage_classroom',
    'view_classroom',
  ],
  super_admin: [
    'platform_admin',
    'school_admin',
    'manage_students',
    'view_assigned_students',
    'record_marks',
    'view_marks',
    'view_report_cards',
    'record_attendance',
    'view_attendance',
    'manage_homework',
    'view_homework',
    'manage_timetable',
    'view_timetable',
    'manage_fees',
    'view_fees',
    'manage_school_config',
    'manage_teachers',
    'manage_library',
    'view_school_reports',
    'manage_announcements',
    'view_announcements',
    'manage_classroom',
    'view_classroom',
  ],
};

export function hasPermission(
  role: UserRole | undefined | null,
  permission: AppPermission,
): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

/**
 * Returns the explicit list of classes a teacher is assigned to, or `null` when
 * the user has school-wide authority (School Admin, Super Admin, Dept Admin) OR
 * when a teacher account has no explicit `teaching_assignments` rows configured yet.
 */
export function getAuthorizedClasses(
  profile: AppUserProfile | null | undefined,
): string[] | null {
  if (!profile) return [];
  if (
    profile.role === 'super_admin' ||
    profile.role === 'school_admin' ||
    profile.role === 'department_admin'
  ) {
    return null;
  }
  if (profile.role !== 'lecturer') return [];
  const set = new Set<string>();
  for (const a of profile.teaching_assignments ?? []) {
    if (a.classLevel?.trim()) set.add(a.classLevel.trim());
  }
  if (profile.class_master_of_class?.trim()) {
    set.add(profile.class_master_of_class.trim());
  }
  return set.size > 0 ? Array.from(set) : null;
}

export function canRecordMarksForClassAndSubject(
  profile: AppUserProfile | null | undefined,
  classLevel: string,
  subject?: string,
): boolean {
  if (!profile) return false;
  if (!hasPermission(profile.role, 'record_marks')) return false;
  if (
    profile.role === 'super_admin' ||
    profile.role === 'school_admin' ||
    profile.role === 'department_admin'
  ) {
    return true;
  }
  const assignments = profile.teaching_assignments ?? [];
  if (assignments.length === 0) {
    // Legacy teacher account without per-subject assignments: still constrained by class_master_of_class if present
    if (profile.class_master_of_class?.trim()) {
      return (
        profile.class_master_of_class.trim().toLowerCase() ===
        classLevel.trim().toLowerCase()
      );
    }
    return true;
  }
  const normClass = classLevel.trim().toLowerCase();
  const normSub = (subject ?? '').trim().toLowerCase();
  return assignments.some((a) => {
    const classMatch = a.classLevel.trim().toLowerCase() === normClass;
    if (!normSub) return classMatch;
    return classMatch && a.subject.trim().toLowerCase() === normSub;
  });
}

export function canAccessNavDestination(
  role: UserRole,
  destId: string,
  isPlatformOnlyPortal = false,
): boolean {
  if (isPlatformOnlyPortal) {
    // Academia Web: strictly platform learning/community + Super Admin console ONLY
    if (destId === 'admin') return hasPermission(role, 'platform_admin');
    if (
      destId === 'schoolConnect' ||
      destId === 'myChild' ||
      destId === 'classroom' ||
      destId === 'marks' ||
      destId === 'reportCards' ||
      destId === 'homework' ||
      destId === 'timetable' ||
      destId === 'attendance' ||
      destId === 'fees'
    ) {
      return false;
    }
    if (destId === 'messages' || destId === 'bookmarks' || destId === 'studyPlan') {
      return role !== 'guest';
    }
    return true;
  }

  // School portals (CFPMI, Ladybird, Green Hills)
  switch (destId) {
    case 'admin':
      return hasPermission(role, 'school_admin');
    case 'schoolConnect':
    case 'classLists':
      // School Administration & Staff Classes hub — NEVER shown to Guests, Parents, or Students!
      return hasPermission(role, 'view_assigned_students');
    case 'myChild':
      return role === 'parent';
    case 'classroom':
      return hasPermission(role, 'view_classroom');
    case 'marks':
      return hasPermission(role, 'view_marks');
    case 'reportCards':
      return hasPermission(role, 'view_report_cards');
    case 'examPapers':
      return hasPermission(role, 'record_marks');
    case 'homework':
      return hasPermission(role, 'view_homework');
    case 'timetable':
      return hasPermission(role, 'view_timetable');
    case 'attendance':
      return hasPermission(role, 'view_attendance');
    case 'fees':
      return hasPermission(role, 'view_fees');
    case 'announcements':
      return role !== 'guest';
    case 'messages':
    case 'bookmarks':
    case 'studyPlan':
      return role !== 'guest';
    case 'courses':
    case 'academicCourses':
    case 'academicLibrary':
    case 'pastQuestions':
    case 'testsAndQuizzes':
    case 'clubs':
      // Parents get a simplified, focused parent portal without student quiz/club clutter
      return role !== 'parent';
    default:
      return true;
  }
}
