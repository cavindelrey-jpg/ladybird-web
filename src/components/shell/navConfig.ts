import type { IconName } from '../icons/NavIcons';
import type { UserRole } from '../../types/models';

export type AppNavDestination =
  | 'home'
  | 'academicCourses'
  | 'academicLibrary'
  | 'pastQuestions'
  | 'testsAndQuizzes'
  | 'magazine'
  | 'clubs'
  | 'messages'
  | 'dictionary'
  | 'bookmarks'
  | 'studyPlan'
  | 'myChild'
  | 'schoolConnect'
  | 'classLists'
  | 'marks'
  | 'reportCards'
  | 'examPapers'
  | 'homework'
  | 'timetable'
  | 'attendance'
  | 'fees'
  | 'announcements'
  | 'admin'
  | 'settings'
  | 'help';

export type ContextualPanelKind =
  | 'default'
  | 'library'
  | 'pastQuestions'
  | 'courses'
  | 'quizzes'
  | 'messages'
  | 'school'
  | 'none';

export interface NavItemConfig {
  id: AppNavDestination;
  label: string;
  pageTitle: string;
  subtitle?: string;
  path: string;
  icon: IconName;
  section: 'primary' | 'school' | 'admin' | 'footer';
  rightPanel: ContextualPanelKind;
}

export const NAV_ITEMS: NavItemConfig[] = [
  // Section 1: CFPMI (mirrors application_shell.dart lines 1352-1403)
  {
    id: 'home',
    label: 'Home',
    pageTitle: 'Home',
    path: '/',
    icon: 'home',
    section: 'primary',
    rightPanel: 'default',
  },
  {
    id: 'academicCourses',
    label: 'Courses',
    pageTitle: 'Academic Courses',
    subtitle: 'Explore courses, topics and subjects across all education levels',
    path: '/courses',
    icon: 'courses',
    section: 'primary',
    rightPanel: 'courses',
  },
  {
    id: 'academicLibrary',
    label: 'Library',
    pageTitle: 'Library Management',
    subtitle: 'Desktop File Explorer, Bulk Uploads & Question/Solution Pairing',
    path: '/library',
    icon: 'library',
    section: 'primary',
    rightPanel: 'none',
  },
  {
    id: 'pastQuestions',
    label: 'Past Questions',
    pageTitle: 'Past Questions',
    subtitle: 'GCE & National Examination Papers Repository with Paired Solutions',
    path: '/past-questions',
    icon: 'pastQuestions',
    section: 'primary',
    rightPanel: 'none',
  },
  {
    id: 'testsAndQuizzes',
    label: 'Tests & Quizzes',
    pageTitle: 'Tests & Quizzes',
    subtitle: 'Explore subjects, practice quizzes, and earn XP across all education levels',
    path: '/tests',
    icon: 'tests',
    section: 'primary',
    rightPanel: 'quizzes',
  },
  {
    id: 'magazine',
    label: 'Magazine',
    pageTitle: 'Academia Magazine',
    subtitle: 'Write. Share. Inspire.',
    path: '/magazine',
    icon: 'magazine',
    section: 'primary',
    rightPanel: 'default',
  },
  {
    id: 'clubs',
    label: 'Clubs & Groups',
    pageTitle: 'Study Groups & Clubs',
    subtitle: 'Join academic clubs, subject study groups, and campus communities',
    path: '/clubs',
    icon: 'clubs',
    section: 'primary',
    rightPanel: 'default',
  },
  {
    id: 'messages',
    label: 'Messages',
    pageTitle: 'Messages',
    subtitle: 'Direct conversations with classmates, study partners, and lecturers',
    path: '/messages',
    icon: 'messages',
    section: 'primary',
    rightPanel: 'messages',
  },
  {
    id: 'dictionary',
    label: 'Dictionary',
    pageTitle: 'Academia Dictionary',
    subtitle: 'Academic concepts, definitions, synonyms, and related disciplines',
    path: '/dictionary',
    icon: 'dictionary',
    section: 'primary',
    rightPanel: 'default',
  },
  {
    id: 'bookmarks',
    label: 'Saved & Bookmarks',
    pageTitle: 'Bookmarks & Saved Items',
    subtitle: 'Quick access to your bookmarked courses and articles',
    path: '/bookmarks',
    icon: 'bookmarks',
    section: 'primary',
    rightPanel: 'library',
  },
  {
    id: 'studyPlan',
    label: 'Study Planner',
    pageTitle: 'Personal Study Plan',
    subtitle: 'Plan your weekly study sessions, revision blocks, and practice goals',
    path: '/study-plan',
    icon: 'studyPlan',
    section: 'primary',
    rightPanel: 'default',
  },

  // Section 2: SCHOOL & CAMPUS (dynamically segmented by user role)
  {
    id: 'myChild',
    label: 'My Children',
    pageTitle: 'My Child & School Portal',
    subtitle: 'Read-only academic progress, report cards, attendance, and school notices',
    path: '/my-child',
    icon: 'user',
    section: 'school',
    rightPanel: 'school',
  },
  {
    id: 'schoolConnect',
    label: 'School Connect',
    pageTitle: 'School Connect',
    subtitle: 'School services, student roster, classes, calendar, and announcements',
    path: '/school-connect',
    icon: 'schoolConnect',
    section: 'school',
    rightPanel: 'school',
  },
  {
    id: 'classLists',
    label: 'Class Lists',
    pageTitle: 'Class Lists & Student Directory',
    subtitle: 'Class-first student rosters, admissions, and parent contacts',
    path: '/class-lists',
    icon: 'clubs',
    section: 'school',
    rightPanel: 'school',
  },
  {
    id: 'marks',
    label: 'Marks & Grades',
    pageTitle: 'Marks & Grades',
    subtitle: 'Term sequences, subject scores, and academic report summaries',
    path: '/marks',
    icon: 'marks',
    section: 'school',
    rightPanel: 'school',
  },
  {
    id: 'reportCards',
    label: 'Report Cards & Analytics',
    pageTitle: 'Report Cards & Academic Analytics',
    subtitle: 'Weighted report cards, 7 student analytics, class rankings, power-ranking awards & A4 PDF export',
    path: '/report-cards',
    icon: 'award',
    section: 'school',
    rightPanel: 'none',
  },
  {
    id: 'examPapers',
    label: 'Exam Papers',
    pageTitle: 'Exam Papers & Set Exam',
    subtitle: 'Build formatted exam papers with school letterhead and full-text past-question search',
    path: '/exam-papers',
    icon: 'pastQuestions',
    section: 'school',
    rightPanel: 'school',
  },
  {
    id: 'homework',
    label: 'Homework',
    pageTitle: 'Homework',
    subtitle: 'Assigned class tasks, project guidelines, and submission deadlines',
    path: '/homework',
    icon: 'homework',
    section: 'school',
    rightPanel: 'school',
  },
  {
    id: 'timetable',
    label: 'Timetable',
    pageTitle: 'Timetable',
    subtitle: 'Official class timetable and personal study schedule',
    path: '/timetable',
    icon: 'timetable',
    section: 'school',
    rightPanel: 'school',
  },
  {
    id: 'attendance',
    label: 'Attendance',
    pageTitle: 'Attendance',
    subtitle: 'Personal attendance records and session history',
    path: '/attendance',
    icon: 'attendance',
    section: 'school',
    rightPanel: 'school',
  },
  {
    id: 'fees',
    label: 'Fees & Ledger',
    pageTitle: 'Fees & Ledger',
    subtitle: 'Personal tuition statement and recorded payments',
    path: '/fees',
    icon: 'fees',
    section: 'school',
    rightPanel: 'school',
  },
  {
    id: 'announcements',
    label: 'Announcements',
    pageTitle: 'Daily Notices',
    subtitle: 'Official campus notices, schedules, and departmental bulletins',
    path: '/announcements',
    icon: 'announcements',
    section: 'school',
    rightPanel: 'school',
  },

  // Section 3: ADMINISTRATION (Desktop-First Website Admin Console)
  {
    id: 'admin',
    label: 'Admin Console',
    pageTitle: 'Website Administration',
    subtitle: 'Users, vouchers, announcements, institutions, and library governance',
    path: '/admin',
    icon: 'shield',
    section: 'admin',
    rightPanel: 'none',
  },

  // Footer Section (mirrors application_shell.dart lines 1468-1477)
  {
    id: 'settings',
    label: 'Settings',
    pageTitle: 'Settings',
    subtitle: 'Appearance, preferences, privacy policy, and account options',
    path: '/settings',
    icon: 'settings',
    section: 'footer',
    rightPanel: 'default',
  },
  {
    id: 'help',
    label: 'Help & Support',
    pageTitle: 'Help & Support',
    subtitle: 'Campus guidance, technical support, and institutional policies',
    path: '/help',
    icon: 'help',
    section: 'footer',
    rightPanel: 'default',
  },
];

export function getSchoolSectionTitle(role: UserRole): string {
  switch (role) {
    case 'parent':
      return 'My Child / School Portal';
    case 'student':
      return 'My School';
    case 'lecturer':
    case 'department_admin':
      return 'Teaching & Classes';
    default:
      return 'School & campus';
  }
}

export function getRoleNavLabel(item: NavItemConfig, role: UserRole): string {
  if (role === 'parent') {
    switch (item.id) {
      case 'myChild':
        return 'My Children';
      case 'marks':
        return "My Child's Marks";
      case 'reportCards':
        return "My Child's Report Card";
      case 'fees':
        return 'Fees Statement';
      default:
        return item.label;
    }
  }
  if (role === 'student') {
    switch (item.id) {
      case 'marks':
        return 'My Marks & Grades';
      case 'reportCards':
        return 'My Report Card';
      case 'attendance':
        return 'My Attendance';
      case 'fees':
        return 'My Fees';
      default:
        return item.label;
    }
  }
  if (role === 'lecturer' || role === 'department_admin') {
    switch (item.id) {
      case 'schoolConnect':
        return 'My Classes';
      case 'marks':
        return 'Marks Recording';
      default:
        return item.label;
    }
  }
  if (role === 'school_admin' || role === 'super_admin') {
    if (item.id === 'schoolConnect') return 'School Management';
    if (item.id === 'admin' && role === 'super_admin') return 'Platform Admin';
  }
  return item.label;
}

export function resolveNavFromPath(pathname: string): NavItemConfig {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const exact = NAV_ITEMS.find((item) => item.path === normalized);
  if (exact) return exact;
  const prefix = NAV_ITEMS.find(
    (item) => item.path !== '/' && normalized.startsWith(item.path + '/'),
  );
  if (prefix) return prefix;
  return NAV_ITEMS[0];
}
