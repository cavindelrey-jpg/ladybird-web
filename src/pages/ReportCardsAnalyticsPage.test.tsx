import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { OfflineProvider } from '../context/OfflineContext';
import { AppRoutes } from '../router';
import type { AppUserProfile, LinkedChild, UserRole } from '../types/models';
import { DEFAULT_INSTITUTION_ID } from '../lib/schoolId';
import type { ReportCardRecord } from '../lib/academicAnalytics';

const { TEST_SCHOOL_ID, publishedRecordFixture, fetchReportCardRecordsMock } = vi.hoisted(() => {
  const schoolId = '446007a8-4389-40eb-bfa7-5452541b5a1f';
  const year = String(new Date().getFullYear());
  const publishedRec: ReportCardRecord = {
    id: 'rc-pub-1',
    school_id: schoolId,
    student_id: 'stu-1',
    class_level: 'Form 5 Science',
    period_key: 'term1',
    academic_year: year,
    workflow_status: 'published',
    version_number: 1,
    is_complete: true,
    validation_issues: [],
    class_teacher_name: 'Mr. Tabi',
    class_master_remark: 'Outstanding first term performance.',
    principal_remark: 'Keep up the excellence.',
    conduct_rating: 'Excellent',
    promotion_decision: 'Promoted',
    weighting_profile_label: 'Form 5 Exam Class Weighting',
    approved_by_name: 'Principal CFPMI',
    approved_at: '2026-10-19T10:00:00Z',
    published_by_name: 'Principal CFPMI',
    published_at: '2026-10-20T10:00:00Z',
    published_snapshot: {
      capturedAt: '2026-10-20T10:00:00Z',
      versionNumber: 1,
      studentId: 'stu-1',
      studentName: 'Amina Bello',
      matricule: 'CF-2026-001',
      classLevel: 'Form 5 Science',
      gender: 'F',
      periodKey: 'term1',
      academicYear: year,
      classTeacherName: 'Mr. Tabi',
      weightingLabel: 'Form 5 Exam Class Weighting',
      weightingSignature: 'form_5::subject_coefficients::pass=10::english=2,mathematics=4',
      passThresholdOn20: 10,
      subjects: [
        {
          subject: 'Mathematics',
          category: 'Core',
          coefficient: 4,
          isWeightExplicit: true,
          teacherName: 'Mr. Tabi',
          teacherRemark: 'Excellent mastery',
          scoreOn20: 17,
          rawScore: 17,
          rawMaxScore: 20,
          seq1On20: 17,
          seq2On20: null,
          term1On20: null,
          term2On20: null,
          term3On20: null,
          weightedScore: 68,
          grade: 'A',
          appreciation: 'Excellent',
          tone: 'emerald',
          passed: true,
          subjectRank: 1,
          subjectEvaluatedCount: 2,
          classAvgOn20: 12.5,
          classMinOn20: 8,
          classMaxOn20: 17,
          previousScoreOn20: null,
          deltaOn20: null,
        },
      ],
      totalCoefficient: 4,
      totalWeightedScore: 68,
      averageOn20: 17,
      averagePct: 85,
      grade: 'A',
      appreciation: 'Excellent',
      standing: 'Honour Roll — Distinction',
      tone: 'emerald',
      passed: true,
      rank: 1,
      totalRankedStudents: 2,
      classAverageOn20: 12.5,
      classHighestOn20: 17,
      classLowestOn20: 8,
      subjectsPassed: 1,
      subjectsFailed: 0,
      attendance: { present: 20, absent: 0, late: 0, excused: 0, total: 20, ratePct: 100 },
      conductRating: 'Excellent',
      promotionDecision: 'Promoted',
      classMasterRemark: 'Outstanding first term performance.',
      principalRemark: 'Keep up the excellence.',
    },
  };
  return {
    TEST_SCHOOL_ID: schoolId,
    publishedRecordFixture: publishedRec,
    fetchReportCardRecordsMock: vi.fn(),
  };
});

vi.mock('../api/schoolApi', async () => {
  const actual = await vi.importActual<typeof import('../api/schoolApi')>(
    '../api/schoolApi',
  );
  return {
    ...actual,
    fetchSchoolInfo: vi.fn().mockResolvedValue({
      id: TEST_SCHOOL_ID,
      school_code: 'CF',
      school_name: "Centre de Formation Professionnelle des Métiers de l'Industrie",
      tagline: 'Professional Training & Academic Excellence',
      contact_email: 'info@cfpmischools.com',
      website_url: 'https://cfpmischools.com',
      country: 'Cameroon',
      logo_url: '/cfpmi_logo.png',
      banner_image: null,
    }),
    fetchSchoolClasses: vi.fn().mockResolvedValue([
      {
        id: 'cls-1',
        school_id: TEST_SCHOOL_ID,
        name: 'Form 5 Science',
        code: 'F5S',
        programme: 'Science',
        academic_year: String(new Date().getFullYear()),
        display_order: 1,
        storage: 'school_classes',
      },
    ]),
    fetchSchoolStudents: vi.fn().mockResolvedValue({
      data: [
        {
          id: 'stu-1',
          school_id: TEST_SCHOOL_ID,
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
          school_id: TEST_SCHOOL_ID,
          student_name: 'Brice Ngono',
          class_level: 'Form 5 Science',
          email: 'brice@cfpmi.edu',
          matricule: 'CF-2026-002',
          parent_contact: '+237 670 00 00 02',
          gender: 'M',
          status: 'active',
          source: 'roster',
        },
      ],
      error: null,
    }),
    fetchAttendanceRecords: vi.fn().mockResolvedValue({ data: [], error: null }),
    fetchHomeworkList: vi.fn().mockResolvedValue({ data: [], error: null }),
    fetchSchoolTimetable: vi.fn().mockResolvedValue({ data: [], error: null }),
    fetchFeeLedger: vi.fn().mockResolvedValue({ data: [], error: null }),
    fetchCalendarEvents: vi.fn().mockResolvedValue([]),
  };
});

vi.mock('../api/resultsApi', () => ({
  fetchAcademicYearMarks: vi.fn().mockResolvedValue({
    data: [
      {
        id: 'm1',
        school_id: TEST_SCHOOL_ID,
        student_id: 'stu-1',
        class_level: 'Form 5 Science',
        subject: 'Mathematics',
        teacher_name: 'Mr. Tabi',
        sequence: 't1s1',
        academic_year: String(new Date().getFullYear()),
        score: 17,
        max_score: 20,
        graded_at: '2026-10-12T10:00:00Z',
      },
      {
        id: 'm2',
        school_id: TEST_SCHOOL_ID,
        student_id: 'stu-1',
        class_level: 'Form 5 Science',
        subject: 'English',
        teacher_name: 'Mrs. Akono',
        sequence: 't1s1',
        academic_year: String(new Date().getFullYear()),
        score: 15,
        max_score: 20,
        graded_at: '2026-10-12T10:00:00Z',
      },
      {
        id: 'm3',
        school_id: TEST_SCHOOL_ID,
        student_id: 'stu-2',
        class_level: 'Form 5 Science',
        subject: 'Mathematics',
        teacher_name: 'Mr. Tabi',
        sequence: 't1s1',
        academic_year: String(new Date().getFullYear()),
        score: 8,
        max_score: 20,
        graded_at: '2026-10-12T10:00:00Z',
      },
      {
        id: 'm4',
        school_id: TEST_SCHOOL_ID,
        student_id: 'stu-2',
        class_level: 'Form 5 Science',
        subject: 'English',
        teacher_name: 'Mrs. Akono',
        sequence: 't1s1',
        academic_year: String(new Date().getFullYear()),
        score: 16,
        max_score: 20,
        graded_at: '2026-10-12T10:00:00Z',
      },
    ],
    error: null,
  }),
  fetchClassTeachersMap: vi.fn().mockResolvedValue({
    'form 5 science': 'Mr. Tabi',
  }),
  fetchClassWeightingProfiles: vi.fn().mockResolvedValue({
    data: [
      {
        id: 'wp-1',
        school_id: TEST_SCHOOL_ID,
        class_level: 'Form 5 Science',
        academic_year: String(new Date().getFullYear()),
        class_tier: 'form_5',
        profile_name: 'Form 5 Exam Class Weighting',
        weighting_method: 'subject_coefficients',
        pass_threshold_on_20: 10,
        excellence_threshold_on_20: 14,
        required_subjects: ['Mathematics', 'English'],
        is_configured: true,
        reference_source: 'Golden Board',
        notes: '',
      },
    ],
    error: null,
  }),
  fetchSubjectCoefficients: vi.fn().mockResolvedValue({
    data: [
      {
        id: 'c1',
        school_id: TEST_SCHOOL_ID,
        class_level: 'Form 5 Science',
        subject: 'Mathematics',
        academic_year: String(new Date().getFullYear()),
        coefficient: 4,
        category: 'Core',
        is_required: true,
      },
      {
        id: 'c2',
        school_id: TEST_SCHOOL_ID,
        class_level: 'Form 5 Science',
        subject: 'English',
        academic_year: String(new Date().getFullYear()),
        coefficient: 2,
        category: 'Languages',
        is_required: true,
      },
    ],
    error: null,
  }),
  fetchReportCardRecords: fetchReportCardRecordsMock,
  fetchReportCardAmendments: vi.fn().mockResolvedValue({ data: [], error: null }),
  upsertClassWeightingProfile: vi.fn().mockResolvedValue({ storage: 'supabase', error: null }),
  upsertSubjectCoefficients: vi.fn().mockResolvedValue({ count: 2, storage: 'supabase', error: null }),
  saveReportCardDraftRemarks: vi.fn().mockResolvedValue({ storage: 'supabase', error: null }),
  approveReportCardsBatch: vi.fn().mockResolvedValue({
    count: 2,
    skippedIncomplete: 0,
    storage: 'supabase',
    error: null,
  }),
  publishReportCardsBatch: vi.fn().mockResolvedValue({
    count: 2,
    storage: 'supabase',
    error: null,
  }),
  amendPublishedReportCard: vi.fn().mockResolvedValue({
    versionNumber: 2,
    storage: 'supabase',
    error: null,
  }),
}));

function makeProfile(
  role: UserRole,
  overrides: Partial<AppUserProfile> = {},
): AppUserProfile {
  return {
    id: role === 'student' ? 'stu-1' : `user-${role}`,
    email: `${role}@cfpmi.edu`,
    name: role === 'student' ? 'Amina Bello' : `Test ${role}`,
    role,
    school_role: role,
    institution_id: DEFAULT_INSTITUTION_ID,
    school_name: 'CFPMI',
    class_level: role === 'student' ? 'Form 5 Science' : '',
    status: 'active',
    is_premium: false,
    entitlement_tier: 'free',
    photo_url: null,
    bio: '',
    xp_total: 0,
    xp_balance: 0,
    lifetime_xp: 0,
    streak_days: 0,
    week_activity_dates: [],
    teaching_assignments: [],
    class_master_of_class: null,
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

const LINKED_CHILDREN: LinkedChild[] = [
  {
    student_id: 'stu-1',
    student_name: 'Amina Bello',
    class_level: 'Form 5 Science',
    institution_id: DEFAULT_INSTITUTION_ID,
    photo_url: null,
  },
];

function renderRoute(
  path: string,
  profile: AppUserProfile | null,
  children: LinkedChild[] = [],
) {
  return render(
    <AuthProvider
      initialProfileOverride={profile}
      initialLinkedChildrenOverride={children}
    >
      <OfflineProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </OfflineProvider>
    </AuthProvider>,
  );
}

describe('ReportCardsAnalyticsPage — Workflow, Security & Analytics Verification', () => {
  beforeEach(() => {
    fetchReportCardRecordsMock.mockReset();
    fetchReportCardRecordsMock.mockResolvedValue({ data: [], error: null });
  });

  it('renders Analytics (Best in English & Math, Top 3), Broadsheet, Weighting Config, and Report Card for School Admin', async () => {
    renderRoute('/report-cards', makeProfile('school_admin'));

    await waitFor(() => {
      expect(screen.getByText('Class Average')).toBeInTheDocument();
    });

    expect(screen.getByText('Best Student in English')).toBeInTheDocument();
    expect(screen.getByText('Best Student in Mathematics')).toBeInTheDocument();
    expect(screen.getByText('At-Risk Intervention Watchlist')).toBeInTheDocument();

    // Switch to Master Broadsheet & Workflow
    fireEvent.click(
      screen.getByRole('tab', { name: /Master Broadsheet/i }),
    );
    await waitFor(() => {
      expect(screen.getByText('Export Broadsheet (.xlsx)')).toBeInTheDocument();
      expect(screen.getByText('Class PDF Bundle')).toBeInTheDocument();
    });

    // Switch to Power Ranking Awards tab
    fireEvent.click(
      screen.getByRole('tab', { name: /Power Ranking Awards/i }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(/School-Wide Academic Power-Ranking System/i),
      ).toBeInTheDocument();
    });

    // Switch back to Broadsheet and click Amina Bello to inspect Official Report Card + 7 Analytics
    fireEvent.click(
      screen.getByRole('tab', { name: /Master Broadsheet/i }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Amina Bello' }));
    await waitFor(() => {
      expect(screen.getByText('Academic Report Card')).toBeInTheDocument();
    });
    expect(screen.getByText(/Weighting System Applied:/i)).toBeInTheDocument();
    expect(screen.getByText(/7-Dimension Student Analytics/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download PDF/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Approve$/i })).toBeInTheDocument();
  }, 15000);

  it('strictly hides unpublished drafts from Students and exposes only officially published report cards', async () => {
    // 1. Unpublished state: student must NOT see draft scores
    fetchReportCardRecordsMock.mockResolvedValueOnce({ data: [], error: null });
    const { unmount } = renderRoute('/report-cards', makeProfile('student'));
    await waitFor(() => {
      expect(
        screen.getByText('Official Report Card Pending Publication'),
      ).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /^Approve$/i })).not.toBeInTheDocument();
    unmount();

    // 2. Published state: student sees frozen published report card read-only with PDF download
    fetchReportCardRecordsMock.mockResolvedValueOnce({
      data: [publishedRecordFixture],
      error: null,
    });
    renderRoute('/report-cards', makeProfile('student'));
    await waitFor(() => {
      expect(screen.getByText('Academic Report Card')).toBeInTheDocument();
    });
    expect(screen.getByText('Official Published (v1)')).toBeInTheDocument();
    expect(screen.getByText('Immutable Snapshot')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download PDF/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remarks & Conduct/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Amend Released Card/i })).not.toBeInTheDocument();
  });

  it('renders published Child Report Card for Parent read-only and blocks Guests', async () => {
    fetchReportCardRecordsMock.mockResolvedValueOnce({
      data: [publishedRecordFixture],
      error: null,
    });
    const { unmount } = renderRoute(
      '/report-cards',
      makeProfile('parent'),
      LINKED_CHILDREN,
    );
    await waitFor(() => {
      expect(screen.getByText('Academic Report Card')).toBeInTheDocument();
    });
    expect(screen.getByText('Viewing Academic Records For:')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Approve$/i })).not.toBeInTheDocument();
    unmount();

    renderRoute('/report-cards', null);
    expect(screen.getByText('Sign In Required')).toBeInTheDocument();
  });
});
