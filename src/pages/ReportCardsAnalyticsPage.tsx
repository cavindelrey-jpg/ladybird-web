import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppIcon } from '../components/icons/NavIcons';
import { UserAvatar } from '../components/common/UserAvatar';
import { OfficialReportCard } from '../components/results/OfficialReportCard';
import { PerformanceAnalyticsPanel } from '../components/results/PerformanceAnalyticsPanel';
import { ClassBroadsheetTable } from '../components/results/ClassBroadsheetTable';
import { StudentSevenAnalytics } from '../components/results/StudentSevenAnalytics';
import { PowerRankingPanel } from '../components/results/PowerRankingPanel';
import { SelectionHopGroup } from '../components/ui/MicroInteractions';
import {
  computeSchoolPowerRanking,
  loadPowerRankingCoefficients,
  savePowerRankingCoefficients,
  type DifficultyCoefficientMap,
} from '../lib/powerRanking';
import { useAuth } from '../context/AuthContext';
import { useOffline } from '../context/OfflineContext';
import { loadUiPreferences, saveUiPreferences } from '../lib/offlineSync';
import {
  fetchAttendanceRecords,
  fetchSchoolClasses,
  fetchSchoolInfo,
  fetchSchoolStudents,
  type AttendanceRecord,
  type SchoolClassRecord,
  type SchoolInfo,
  type SchoolMarkRecord,
  type StudentRosterRecord,
} from '../api/schoolApi';
import {
  amendPublishedReportCard,
  approveReportCardsBatch,
  fetchAcademicYearMarks,
  fetchClassTeachersMap,
  fetchClassWeightingProfiles,
  fetchReportCardAmendments,
  fetchReportCardRecords,
  fetchSubjectCoefficients,
  publishReportCardsBatch,
  saveReportCardDraftRemarks,
  upsertClassWeightingProfile,
  upsertSubjectCoefficients,
} from '../api/resultsApi';
import {
  CANONICAL_SEQUENCES,
  TERM_DEFINITIONS,
  computeClassResults,
  computeSchoolAnalytics,
  createReportCardSnapshot,
  formatOrdinal,
  formatScore,
  getPeriodLabel,
  hydrateReportFromRecord,
  type CanonicalSequenceKey,
  type ClassLevelTier,
  type ClassWeightingProfile,
  type ConductRating,
  type GradeScale,
  type PeriodTrendPoint,
  type PromotionDecision,
  type ReportCardAmendmentRecord,
  type ReportCardRecord,
  type ReportPeriodKey,
  type ReportPeriodMode,
  type SubjectCoefficientConfig,
  type TermKey,
  type WeightingMethod,
} from '../lib/academicAnalytics';
import { CLASS_TIER_CATALOG, detectClassTier } from '../lib/weightingEngine';
import {
  downloadClassReportCardsPdfBundle,
  downloadReportCardPdf,
} from '../lib/reportCardPdf';

type ActiveTab = 'analytics' | 'broadsheet' | 'report-cards' | 'power-ranking';

const SUBJECT_CATEGORIES = [
  'Core',
  'Technical / Vocational',
  'Practical / Workshop',
  'Sciences',
  'General / Humanities',
  'Languages',
];

export function ReportCardsAnalyticsPage() {
  const {
    isAuthenticated,
    loading: authLoading,
    user,
    profile,
    isParent,
    linkedChildren,
    activeChild,
    setActiveChildId,
    authorizedClasses,
    can,
    effectiveSchoolId,
    openSignInModal,
  } = useAuth();

  const [searchParams, setSearchParams] = useSearchParams();
  const { isOnline, queueReportCardRemarkOffline } = useOffline();
  const isStaff = can('record_marks');
  const isAdminApprover = can('view_school_reports');

  const currentYear = String(new Date().getFullYear());
  const defaultTab: ActiveTab =
    searchParams.get('tab') === 'broadsheet' && isStaff
      ? 'broadsheet'
      : searchParams.get('tab') === 'power-ranking' && isStaff
        ? 'power-ranking'
        : searchParams.get('tab') === 'report-cards'
          ? 'report-cards'
          : isStaff
            ? 'analytics'
            : 'report-cards';

  const [activeTab, setActiveTab] = useState<ActiveTab>(defaultTab);
  const [schoolScope, setSchoolScope] = useState<'class' | 'school'>('class');
  const [periodMode, setPeriodMode] = useState<ReportPeriodMode>('term');
  const [selectedSeq, setSelectedSeq] = useState<CanonicalSequenceKey>('t1s1');
  const [selectedTerm, setSelectedTerm] = useState<TermKey>('term1');
  const [academicYear, setAcademicYear] = useState<string>(currentYear);
  const [scale, setScale] = useState<GradeScale>(
    () => loadUiPreferences().reportCardScale,
  );

  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo | null>(null);
  const [classes, setClasses] = useState<SchoolClassRecord[]>([]);
  const [students, setStudents] = useState<StudentRosterRecord[]>([]);
  const [marks, setMarks] = useState<SchoolMarkRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [classTeachers, setClassTeachers] = useState<Record<string, string>>({});
  const [weightingProfiles, setWeightingProfiles] = useState<
    ClassWeightingProfile[]
  >([]);
  const [coefficients, setCoefficients] = useState<SubjectCoefficientConfig[]>([]);
  const [records, setRecords] = useState<ReportCardRecord[]>([]);
  const [amendments, setAmendments] = useState<ReportCardAmendmentRecord[]>([]);

  const [selectedClass, setSelectedClass] = useState<string>(
    searchParams.get('class') || '',
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    searchParams.get('student') || '',
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Workflow action loading indicators
  const [savingRemark, setSavingRemark] = useState(false);
  const [approving, setApproving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [generatingBundlePdf, setGeneratingBundlePdf] = useState(false);
  const [generationStatusMsg, setGenerationStatusMsg] = useState<string | null>(
    null,
  );

  // Batch print preview mode
  const [batchPrintOpen, setBatchPrintOpen] = useState(false);

  // Class-Specific Weighting Configuration modal
  const [weightingModalOpen, setWeightingModalOpen] = useState(false);
  const [wTier, setWTier] = useState<ClassLevelTier>('custom');
  const [wProfileName, setWProfileName] = useState('');
  const [wMethod, setWMethod] = useState<WeightingMethod>('subject_coefficients');
  const [wPassThreshold, setWPassThreshold] = useState('10');
  const [wExcelThreshold, setWExcelThreshold] = useState('14');
  const [wReferenceSource, setWReferenceSource] = useState(
    'Golden Board / Golden Book Reference',
  );
  const [wNotes, setWNotes] = useState('');
  const [coeffDrafts, setCoeffDrafts] = useState<
    Array<{
      subject: string;
      coefficient: string;
      category: string;
      is_required: boolean;
    }>
  >([]);
  const [newCoeffSubject, setNewCoeffSubject] = useState('');
  const [newCoeffValue, setNewCoeffValue] = useState('2');
  const [newCoeffCategory, setNewCoeffCategory] = useState('Core');
  const [savingWeighting, setSavingWeighting] = useState(false);

  // Explicit Amendment Modal for already-released report cards
  const [amendModalOpen, setAmendModalOpen] = useState(false);
  const [amendReason, setAmendReason] = useState('');
  const [amendPrincipalRemark, setAmendPrincipalRemark] = useState('');
  const [amending, setAmending] = useState(false);

  // School-Wide Academic Power-Ranking Difficulty Coefficients
  const [powerCoeffs, setPowerCoeffs] = useState<DifficultyCoefficientMap>(() =>
    loadPowerRankingCoefficients(effectiveSchoolId || 'default'),
  );

  const periodKey: ReportPeriodKey =
    periodMode === 'annual'
      ? 'annual'
      : periodMode === 'term'
        ? selectedTerm
        : selectedSeq;

  const targetSchoolId =
    isParent && activeChild?.institution_id
      ? activeChild.institution_id
      : effectiveSchoolId;

  const loadAll = useCallback(async () => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    if (isParent && !activeChild) {
      setMarks([]);
      setAttendance([]);
      setRecords([]);
      setAmendments([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const singleStudentId = isStaff
      ? undefined
      : isParent
        ? activeChild?.student_id
        : user?.id;

    const [
      info,
      clsRaw,
      stuRes,
      marksRes,
      attRes,
      teachersMap,
      profilesRes,
      coeffRes,
      recsRes,
      amendRes,
    ] = await Promise.all([
      fetchSchoolInfo(targetSchoolId),
      fetchSchoolClasses(targetSchoolId),
      isStaff
        ? fetchSchoolStudents(targetSchoolId)
        : Promise.resolve({ data: [], error: null }),
      fetchAcademicYearMarks({
        schoolId: targetSchoolId,
        academicYear,
        studentId: singleStudentId,
      }),
      fetchAttendanceRecords({
        schoolId: targetSchoolId,
        studentId: singleStudentId,
      }),
      isStaff ? fetchClassTeachersMap(targetSchoolId) : Promise.resolve({}),
      fetchClassWeightingProfiles(targetSchoolId, academicYear),
      fetchSubjectCoefficients(targetSchoolId, academicYear),
      fetchReportCardRecords({
        schoolId: targetSchoolId,
        academicYear,
        studentId: singleStudentId,
        // CRITICAL: Students & Parents ONLY receive published/amended report cards!
        onlyPublished: !isStaff,
      }),
      fetchReportCardAmendments({
        schoolId: targetSchoolId,
        academicYear,
        studentId: singleStudentId,
      }),
    ]);

    const allowedSet =
      authorizedClasses !== null
        ? new Set(authorizedClasses.map((c) => c.toLowerCase()))
        : null;

    const clsList = allowedSet
      ? clsRaw.filter((c) => allowedSet.has(c.name.toLowerCase()))
      : clsRaw;
    const stuList = allowedSet
      ? stuRes.data.filter((s) => allowedSet.has(s.class_level.toLowerCase()))
      : stuRes.data;
    const marksList = allowedSet
      ? marksRes.data.filter((m) => allowedSet.has(m.class_level.toLowerCase()))
      : marksRes.data;

    setSchoolInfo(info);
    setClasses(clsList);
    setStudents(stuList);
    setMarks(marksList);
    setAttendance(attRes.data);
    setClassTeachers(teachersMap);
    setWeightingProfiles(profilesRes.data);
    setCoefficients(coeffRes.data);
    setRecords(recsRes.data);
    setAmendments(amendRes.data);

    if (marksRes.error) {
      setToast({ tone: 'err', text: marksRes.error });
    }

    if (isStaff) {
      const derivedClasses = Array.from(
        new Set([
          ...clsList.map((c) => c.name),
          ...stuList.map((s) => s.class_level).filter(Boolean),
          ...marksList.map((m) => m.class_level).filter(Boolean),
        ]),
      ).sort((a, b) => a.localeCompare(b));

      if (
        !selectedClass ||
        (derivedClasses.length > 0 &&
          !derivedClasses.some(
            (c) => c.toLowerCase() === selectedClass.toLowerCase(),
          ))
      ) {
        setSelectedClass(derivedClasses[0] || '');
      }
    }
    setLoading(false);
  }, [
    authLoading,
    isAuthenticated,
    isParent,
    activeChild,
    isStaff,
    user?.id,
    targetSchoolId,
    academicYear,
    authorizedClasses,
    selectedClass,
  ]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    for (const c of classes) if (c.name.trim()) set.add(c.name.trim());
    for (const s of students) if (s.class_level.trim()) set.add(s.class_level.trim());
    for (const m of marks) if (m.class_level.trim()) set.add(m.class_level.trim());
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [classes, students, marks]);

  // Compute live class bundle for Staff
  const classBundle = useMemo(() => {
    if (!isStaff || !selectedClass) return null;
    const teacherName = classTeachers[selectedClass.toLowerCase()] || '';
    return computeClassResults({
      classLevel: selectedClass,
      periodKey,
      academicYear,
      students,
      marks,
      attendance,
      weightingProfiles,
      coefficients,
      records,
      classTeacherName: teacherName,
      singleStudentMode: false,
    });
  }, [
    isStaff,
    selectedClass,
    classTeachers,
    periodKey,
    academicYear,
    students,
    marks,
    attendance,
    weightingProfiles,
    coefficients,
    records,
  ]);

  // Compute School-Wide Analytics for Administrators
  const schoolSummary = useMemo(() => {
    if (!isAdminApprover) return null;
    return computeSchoolAnalytics({
      classNames: availableClasses,
      periodKey,
      academicYear,
      students,
      marks,
      attendance,
      weightingProfiles,
      coefficients,
      records,
    });
  }, [
    isAdminApprover,
    availableClasses,
    periodKey,
    academicYear,
    students,
    marks,
    attendance,
    weightingProfiles,
    coefficients,
    records,
  ]);

  // Compute School-Wide Academic Power Ranking for End-of-Year Awards
  const powerRankingResult = useMemo(() => {
    if (!isStaff) return null;
    return computeSchoolPowerRanking({
      classNames: availableClasses,
      periodKey,
      academicYear,
      students,
      marks,
      attendance,
      weightingProfiles,
      coefficients,
      records,
      difficultyOverrides: powerCoeffs,
    });
  }, [
    isStaff,
    availableClasses,
    periodKey,
    academicYear,
    students,
    marks,
    attendance,
    weightingProfiles,
    coefficients,
    records,
    powerCoeffs,
  ]);

  // Published-only report card hydration for Students & Parents!
  const publishedPersonalReport = useMemo(() => {
    if (isStaff) return null;
    const targetId = isParent ? activeChild?.student_id : user?.id;
    if (!targetId) return null;
    const publishedRec = records.find(
      (r) =>
        r.student_id === targetId &&
        r.period_key === periodKey &&
        (r.workflow_status === 'published' || r.workflow_status === 'amended') &&
        r.published_snapshot !== null,
    );
    if (!publishedRec) return null;
    return hydrateReportFromRecord(publishedRec, null);
  }, [isStaff, isParent, activeChild, user?.id, records, periodKey]);

  // Published-only progression trend for Student / Parent personal analytics
  const publishedPersonalTrend = useMemo<PeriodTrendPoint[]>(() => {
    if (isStaff) return [];
    const targetId = isParent ? activeChild?.student_id : user?.id;
    if (!targetId) return [];
    return CANONICAL_SEQUENCES.map((seq) => {
      const rec = records.find(
        (r) =>
          r.student_id === targetId &&
          r.period_key === seq.key &&
          (r.workflow_status === 'published' || r.workflow_status === 'amended') &&
          r.published_snapshot,
      );
      if (!rec?.published_snapshot) {
        return {
          periodKey: seq.key,
          label: seq.label,
          shortLabel: seq.shortLabel,
          averageOn20: 0,
          passRatePct: 0,
          evaluatedCount: 0,
        };
      }
      const snap = rec.published_snapshot;
      return {
        periodKey: seq.key,
        label: seq.label,
        shortLabel: seq.shortLabel,
        averageOn20: snap.averageOn20,
        passRatePct: snap.passed ? 100 : 0,
        evaluatedCount: 1,
      };
    });
  }, [isStaff, isParent, activeChild, user?.id, records]);

  // Active live report + immutable snapshot hydration for Staff viewing a published card
  const activeLiveReport = useMemo(() => {
    if (!isStaff || !classBundle || classBundle.students.length === 0) return null;
    const match = classBundle.students.find(
      (s) => s.studentId === selectedStudentId,
    );
    return match ?? classBundle.students[0];
  }, [isStaff, classBundle, selectedStudentId]);

  const activeReport = useMemo(() => {
    if (!isStaff) return publishedPersonalReport;
    if (!activeLiveReport) return null;
    // CRITICAL (Section 7): Once published, render the immutable historical snapshot
    // so subsequent mark edits never silently alter an already-issued report card!
    if (
      activeLiveReport.record &&
      (activeLiveReport.record.workflow_status === 'published' ||
        activeLiveReport.record.workflow_status === 'amended') &&
      activeLiveReport.record.published_snapshot
    ) {
      return hydrateReportFromRecord(activeLiveReport.record, activeLiveReport);
    }
    return activeLiveReport;
  }, [isStaff, publishedPersonalReport, activeLiveReport]);

  const activePowerRankInfo = useMemo(() => {
    if (!powerRankingResult || !activeReport) return null;
    const found = powerRankingResult.students.find(
      (s) => s.studentId === activeReport.studentId,
    );
    if (!found) return null;
    return {
      schoolPowerRank: found.schoolPowerRank,
      powerScore: found.powerScore,
      difficultyCoefficient: found.difficultyCoefficient,
      awardTier: found.awardTier,
    };
  }, [powerRankingResult, activeReport]);

  const activeStudentAmendments = useMemo(() => {
    if (!activeReport) return [];
    return amendments.filter(
      (a) =>
        a.student_id === activeReport.studentId &&
        a.period_key === activeReport.periodKey,
    );
  }, [amendments, activeReport]);

  const activeStudentIndex = useMemo(() => {
    if (!classBundle || !activeReport) return -1;
    return classBundle.students.findIndex(
      (s) => s.studentId === activeReport.studentId,
    );
  }, [classBundle, activeReport]);

  const handleOpenStudentReport = (studentId: string) => {
    setSelectedStudentId(studentId);
    setActiveTab('report-cards');
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'report-cards');
      next.set('student', studentId);
      return next;
    });
  };

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tab);
      return next;
    });
  };

  // ── Workflow Actions ──────────────────────────────────────────────────────

  const handleSaveDraftRemark = async (payload: {
    class_teacher_name: string;
    class_master_remark: string;
    principal_remark: string;
    conduct_rating: ConductRating;
    promotion_decision: PromotionDecision;
  }) => {
    if (!activeLiveReport || !isStaff) return;
    if (!isOnline) {
      queueReportCardRemarkOffline({
        label: `Draft Remarks — ${activeLiveReport.studentName} (${getPeriodLabel(periodKey)})`,
        baseServerUpdatedAt: activeLiveReport.record?.updated_at ?? null,
        payload: {
          school_id: targetSchoolId,
          student_id: activeLiveReport.studentId,
          student_name: activeLiveReport.studentName,
          class_level: activeLiveReport.classLevel,
          period_key: periodKey,
          academic_year: academicYear,
          is_complete: activeLiveReport.isComplete,
          validation_issues: activeLiveReport.validationIssues,
          weighting_profile_label: activeLiveReport.weightingLabel,
          ...payload,
        },
      });
      setToast({
        tone: 'ok',
        text: `Saved locally (Pending Sync) for ${activeLiveReport.studentName}. Will synchronize automatically when internet returns.`,
      });
      return;
    }
    setSavingRemark(true);
    const res = await saveReportCardDraftRemarks(
      {
        school_id: targetSchoolId,
        student_id: activeLiveReport.studentId,
        class_level: activeLiveReport.classLevel,
        period_key: periodKey,
        academic_year: academicYear,
        is_complete: activeLiveReport.isComplete,
        validation_issues: activeLiveReport.validationIssues,
        weighting_profile_label: activeLiveReport.weightingLabel,
        existingRecord: activeLiveReport.record,
        ...payload,
      },
      user?.id ?? null,
    );
    setSavingRemark(false);
    if (res.error) {
      setToast({ tone: 'err', text: res.error });
      return;
    }
    setToast({
      tone: 'ok',
      text: `Saved draft remarks for ${activeLiveReport.studentName}.`,
    });
    await loadAll();
  };

  const handleApproveStudents = async (targets: typeof activeLiveReport[]) => {
    if (!isAdminApprover) return;
    const valid = targets.filter((t): t is NonNullable<typeof t> => Boolean(t));
    if (valid.length === 0) return;

    setApproving(true);
    const res = await approveReportCardsBatch({
      schoolId: targetSchoolId,
      academicYear,
      items: valid.map((st) => ({
        student_id: st.studentId,
        class_level: st.classLevel,
        period_key: periodKey,
        is_complete: st.isComplete,
        validation_issues: st.validationIssues,
        class_teacher_name: st.classTeacherName,
        weighting_profile_label: st.weightingLabel,
        existingRecord: st.record,
      })),
      actorUserId: user?.id ?? null,
      actorName: profile?.name || user?.email || 'Administrator',
    });
    setApproving(false);
    if (res.error) {
      setToast({ tone: 'err', text: res.error });
      return;
    }
    setToast({
      tone: 'ok',
      text: `Approved ${res.count} validated report card${
        res.count === 1 ? '' : 's'
      }.${
        res.skippedIncomplete > 0
          ? ` (${res.skippedIncomplete} incomplete record(s) held back.)`
          : ''
      }`,
    });
    await loadAll();
  };

  const handlePublishStudents = async (targets: typeof activeLiveReport[]) => {
    if (!isAdminApprover || !classBundle) return;
    const valid = targets.filter((t): t is NonNullable<typeof t> => Boolean(t));
    if (valid.length === 0) return;

    setPublishing(true);
    const res = await publishReportCardsBatch({
      schoolId: targetSchoolId,
      academicYear,
      items: valid.map((st) => ({
        student_id: st.studentId,
        class_level: st.classLevel,
        period_key: periodKey,
        is_complete: st.isComplete,
        weighting_profile_label: st.weightingLabel,
        snapshot: createReportCardSnapshot(st, classBundle.metrics),
        existingRecord: st.record,
      })),
      actorUserId: user?.id ?? null,
      actorName: profile?.name || user?.email || 'Administrator',
    });
    setPublishing(false);
    if (res.error) {
      setToast({ tone: 'err', text: res.error });
      return;
    }
    setToast({
      tone: 'ok',
      text: `Published ${res.count} official report card${
        res.count === 1 ? '' : 's'
      } with immutable historical snapshots.`,
    });
    await loadAll();
  };

  const handleConfirmAmendment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminApprover || !activeLiveReport?.record || !classBundle) return;
    setAmending(true);
    const nextVersion = (activeLiveReport.record.version_number || 1) + 1;
    const newSnapshot = createReportCardSnapshot(
      activeLiveReport,
      classBundle.metrics,
      {
        versionNumber: nextVersion,
        principalRemark:
          amendPrincipalRemark.trim() ||
          activeLiveReport.record.principal_remark,
      },
    );
    const res = await amendPublishedReportCard({
      existingRecord: activeLiveReport.record,
      newSnapshot,
      reason: amendReason,
      principalRemark:
        amendPrincipalRemark.trim() || activeLiveReport.record.principal_remark,
      actorUserId: user?.id ?? null,
      actorName: profile?.name || user?.email || 'Administrator',
    });
    setAmending(false);
    if (res.error) {
      setToast({ tone: 'err', text: res.error });
      return;
    }
    setAmendModalOpen(false);
    setAmendReason('');
    setAmendPrincipalRemark('');
    setToast({
      tone: 'ok',
      text: `Issued formal Amendment v${res.versionNumber} for ${activeLiveReport.studentName}. Previous snapshot preserved in audit history.`,
    });
    await loadAll();
  };

  // ── Weighting Profile Configuration Modal ─────────────────────────────────

  const openWeightingModal = () => {
    if (!selectedClass) return;
    const existingProfile = weightingProfiles.find(
      (p) => p.class_level.toLowerCase() === selectedClass.toLowerCase(),
    );
    const tier = existingProfile?.class_tier ?? detectClassTier(selectedClass);
    const tierLabel =
      CLASS_TIER_CATALOG.find((t) => t.tier === tier)?.label ?? 'Class';

    setWTier(tier);
    setWProfileName(
      existingProfile?.profile_name ||
        `${tierLabel} — ${selectedClass} Weighting`,
    );
    setWMethod(existingProfile?.weighting_method ?? 'subject_coefficients');
    setWPassThreshold(String(existingProfile?.pass_threshold_on_20 ?? 10));
    setWExcelThreshold(String(existingProfile?.excellence_threshold_on_20 ?? 14));
    setWReferenceSource(
      existingProfile?.reference_source || 'Golden Board / Golden Book Reference',
    );
    setWNotes(existingProfile?.notes ?? '');

    const subjMap = new Map<
      string,
      {
        subject: string;
        coefficient: string;
        category: string;
        is_required: boolean;
      }
    >();
    const reqSet = new Set(
      (existingProfile?.required_subjects ?? []).map((s) => s.toLowerCase()),
    );
    for (const c of coefficients) {
      if (c.class_level.toLowerCase() === selectedClass.toLowerCase()) {
        subjMap.set(c.subject.toLowerCase(), {
          subject: c.subject,
          coefficient: String(c.coefficient),
          category: c.category || 'Core',
          is_required: Boolean(c.is_required || reqSet.has(c.subject.toLowerCase())),
        });
      }
    }
    for (const m of marks) {
      if (m.class_level.toLowerCase() === selectedClass.toLowerCase()) {
        const key = m.subject.trim().toLowerCase();
        if (key && !subjMap.has(key)) {
          subjMap.set(key, {
            subject: m.subject.trim(),
            coefficient: '1',
            category: 'Core',
            is_required: reqSet.has(key),
          });
        }
      }
    }
    setCoeffDrafts(
      Array.from(subjMap.values()).sort((a, b) =>
        a.subject.localeCompare(b.subject),
      ),
    );
    setWeightingModalOpen(true);
  };

  const handleAddCustomCoeffRow = () => {
    const clean = newCoeffSubject.trim();
    if (!clean) return;
    if (
      coeffDrafts.some((d) => d.subject.toLowerCase() === clean.toLowerCase())
    ) {
      return;
    }
    setCoeffDrafts((prev) =>
      [
        ...prev,
        {
          subject: clean,
          coefficient: newCoeffValue || '1',
          category: newCoeffCategory || 'Core',
          is_required: true,
        },
      ].sort((a, b) => a.subject.localeCompare(b.subject)),
    );
    setNewCoeffSubject('');
  };

  const handleSaveWeightingConfiguration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass || !isAdminApprover) return;

    const passVal = Math.max(1, Math.min(20, Number(wPassThreshold) || 10));
    const excelVal = Math.max(
      passVal,
      Math.min(20, Number(wExcelThreshold) || 14),
    );

    const coeffEntries = coeffDrafts
      .map((d) => ({
        class_level: selectedClass,
        subject: d.subject,
        coefficient: Number(d.coefficient.replace(',', '.')) || 1,
        category: d.category,
        is_required: d.is_required,
      }))
      .filter((x) => x.subject.trim().length > 0 && x.coefficient > 0);

    const requiredSubjects = coeffEntries
      .filter((c) => c.is_required)
      .map((c) => c.subject);

    setSavingWeighting(true);
    const [profRes, coeffRes] = await Promise.all([
      upsertClassWeightingProfile(
        {
          school_id: targetSchoolId,
          class_level: selectedClass,
          academic_year: academicYear,
          class_tier: wTier,
          profile_name: wProfileName.trim() || `${selectedClass} Weighting`,
          weighting_method: wMethod,
          pass_threshold_on_20: passVal,
          excellence_threshold_on_20: excelVal,
          required_subjects: requiredSubjects,
          is_configured: true,
          reference_source: wReferenceSource.trim() || 'School Administration',
          notes: wNotes.trim(),
        },
        user?.id ?? null,
      ),
      coeffEntries.length > 0
        ? upsertSubjectCoefficients(
            targetSchoolId,
            academicYear,
            coeffEntries,
            user?.id ?? null,
          )
        : Promise.resolve({ count: 0, storage: 'supabase' as const, error: null }),
    ]);
    setSavingWeighting(false);

    if (profRes.error || coeffRes.error) {
      setToast({
        tone: 'err',
        text: profRes.error || coeffRes.error || 'Failed to save weighting rules.',
      });
      return;
    }

    setWeightingModalOpen(false);
    setToast({
      tone: 'ok',
      text: `Saved class-specific weighting profile for ${selectedClass}. Weighted averages & rankings updated.`,
    });
    await loadAll();
  };

  // ── PDF Downloads & Printing ──────────────────────────────────────────────

  const handleDownloadSinglePdf = async () => {
    if (!activeReport) return;
    setDownloadingPdf(true);
    setGenerationStatusMsg(`Generating A4 PDF for ${activeReport.studentName}…`);
    try {
      await downloadReportCardPdf({
        report: activeReport,
        classMetrics: isStaff ? classBundle?.metrics ?? null : null,
        schoolInfo,
        scale,
      });
      setToast({
        tone: 'ok',
        text: `Downloaded A4 PDF report card for ${activeReport.studentName}.`,
      });
    } catch (err) {
      setToast({
        tone: 'err',
        text: err instanceof Error ? err.message : 'PDF generation failed.',
      });
    } finally {
      setDownloadingPdf(false);
      setGenerationStatusMsg(null);
    }
  };

  const handleDownloadClassPdfBundle = async () => {
    if (!classBundle) return;
    // Prefer frozen published snapshot when a card is published; otherwise live draft
    const reports = classBundle.students
      .filter((s) => s.subjects.length > 0)
      .map((s) =>
        s.record &&
        (s.record.workflow_status === 'published' ||
          s.record.workflow_status === 'amended') &&
        s.record.published_snapshot
          ? hydrateReportFromRecord(s.record, s) ?? s
          : s,
      );
    if (reports.length === 0) return;

    setGeneratingBundlePdf(true);
    setGenerationStatusMsg(
      `Generating bulk A4 PDF bundle for ${classBundle.classLevel} (${reports.length} students)…`,
    );
    try {
      await downloadClassReportCardsPdfBundle({
        classLevel: classBundle.classLevel,
        reports,
        classMetrics: classBundle.metrics,
        schoolInfo,
        scale,
        academicYear,
      });
      setToast({
        tone: 'ok',
        text: `Downloaded complete class PDF bundle (${reports.length} report cards) for ${classBundle.classLevel}.`,
      });
    } catch (err) {
      setToast({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Bulk PDF generation failed.',
      });
    } finally {
      setGeneratingBundlePdf(false);
      setGenerationStatusMsg(null);
    }
  };

  const triggerPrint = () => {
    window.print();
  };

  const handleOpenBatchPrint = () => {
    setBatchPrintOpen(true);
    window.setTimeout(() => window.print(), 250);
  };

  // Batch Print View
  if (batchPrintOpen && classBundle) {
    const evaluatedCards = classBundle.students
      .filter((s) => s.subjects.length > 0)
      .map((s) =>
        s.record &&
        (s.record.workflow_status === 'published' ||
          s.record.workflow_status === 'amended') &&
        s.record.published_snapshot
          ? hydrateReportFromRecord(s.record, s) ?? s
          : s,
      );
    return (
      <div className="mx-auto max-w-[1040px] space-y-6 px-4 py-5 sm:px-6 sm:py-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div>
            <h2 className="text-[15px] font-bold text-[var(--color-txt)]">
              Batch Print Preview — {classBundle.classLevel} (
              {evaluatedCards.length} Report Card
              {evaluatedCards.length === 1 ? '' : 's'})
            </h2>
            <p className="text-[12px] text-[var(--color-txt-2)]">
              Each student&apos;s report card prints cleanly on its own A4 page.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={triggerPrint}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] px-4 text-[12.5px] font-semibold"
              style={{
                backgroundColor: 'var(--color-btn-primary)',
                color: 'var(--color-btn-primary-ink)',
              }}
            >
              <AppIcon name="fileText" size={14} />
              <span>Print All ({evaluatedCards.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setBatchPrintOpen(false)}
              className="inline-flex h-9 items-center rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 text-[12.5px] font-semibold text-[var(--color-txt)]"
            >
              Back to Workspace
            </button>
          </div>
        </div>

        <div className="space-y-6 print:space-y-0">
          {evaluatedCards.map((rep) => (
            <OfficialReportCard
              key={rep.studentId}
              report={rep}
              classMetrics={classBundle.metrics}
              schoolInfo={schoolInfo}
              scale={scale}
              periodMode={periodMode}
              batchPrintMode
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className="no-print flex items-center justify-between rounded-[12px] border px-4 py-2.5 text-[12.5px] font-semibold"
          style={
            toast.tone === 'ok'
              ? {
                  backgroundColor: 'var(--color-green-bg)',
                  borderColor: 'var(--color-green)',
                  color: 'var(--color-green)',
                }
              : {
                  backgroundColor: 'var(--color-red-bg)',
                  borderColor: 'var(--color-red)',
                  color: 'var(--color-red)',
                }
          }
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 font-bold"
          >
            ×
          </button>
        </div>
      )}

      {/* Generation Progress Banner */}
      {generationStatusMsg && (
        <div className="no-print flex items-center gap-2.5 rounded-[12px] border border-blue-500/30 bg-blue-500/10 px-4 py-2.5 text-[12.5px] font-semibold text-blue-700 dark:text-blue-300">
          <AppIcon name="refresh" size={14} className="animate-spin" />
          <span>{generationStatusMsg}</span>
        </div>
      )}

      {/* Scholar's Press Double-Ruled Header */}
      <header className="no-print press-double-rule flex flex-wrap items-end justify-between gap-4 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="press-detent press-detent-solid" aria-hidden="true" />
            <span className="press-index-label text-[var(--color-primary)]">
              {isStaff
                ? 'Report Cards, Academic Results & Analytics'
                : isParent
                  ? 'Parent Portal · Published Report Cards'
                  : 'Student Portal · Published Report Cards'}
            </span>
            <span className="text-[var(--color-border)]">/</span>
            <span className="font-mono-num text-[11.5px] text-[var(--color-muted)]">
              {getPeriodLabel(periodKey)} · {academicYear}
            </span>
          </div>
          <h1 className="mt-2 font-display text-[24px] font-semibold leading-tight tracking-[-0.02em] text-[var(--color-txt)] sm:text-[28px]">
            {isStaff
              ? 'Report Card & Academic Performance Management'
              : isParent
                ? `${activeChild?.student_name || 'Child'} — Official Report Card`
                : 'My Official Report Card & Analytics'}
          </h1>
          <p className="mt-1 max-w-[68ch] text-[13px] text-[var(--color-txt-2)]">
            {isStaff
              ? 'Configure class-specific weights, validate completeness, approve and publish frozen report cards, export A4 PDFs, and analyze class/school performance.'
              : 'View and download official published report cards and track academic progress across terms.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isStaff && (
            <Link
              to="/marks"
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 text-[12px] font-semibold text-[var(--color-txt)] no-underline hover:bg-[var(--color-surf-3)]"
            >
              <AppIcon name="edit" size={13} />
              <span>Marks Entry</span>
            </Link>
          )}
          <div
            role="group"
            aria-label="Grade display scale"
            className="inline-flex rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-0.5 text-[12px] font-semibold"
          >
            <button
              type="button"
              onClick={() => {
                setScale('20');
                saveUiPreferences({ reportCardScale: '20' });
              }}
              className={`rounded-[6px] px-2.5 py-1 transition-colors ${
                scale === '20'
                  ? 'bg-[var(--color-btn-primary)] text-[var(--color-btn-primary-ink)]'
                  : 'text-[var(--color-txt-2)] hover:text-[var(--color-txt)]'
              }`}
            >
              /20
            </button>
            <button
              type="button"
              onClick={() => {
                setScale('100');
                saveUiPreferences({ reportCardScale: '100' });
              }}
              className={`rounded-[6px] px-2.5 py-1 transition-colors ${
                scale === '100'
                  ? 'bg-[var(--color-btn-primary)] text-[var(--color-btn-primary-ink)]'
                  : 'text-[var(--color-txt-2)] hover:text-[var(--color-txt)]'
              }`}
            >
              /100 (%)
            </button>
          </div>
        </div>
      </header>

      {/* Parent Multi-Child Switcher */}
      {isParent && linkedChildren.length > 0 && (
        <div
          className="no-print rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-3.5"
          aria-label="Select child for report card"
        >
          <div className="mb-2 text-[11.5px] font-semibold text-[var(--color-muted)]">
            Viewing Academic Records For:
          </div>
          <div className="flex flex-wrap gap-2">
            {linkedChildren.map((child) => {
              const selected = activeChild?.student_id === child.student_id;
              return (
                <button
                  key={child.student_id}
                  type="button"
                  onClick={() => setActiveChildId(child.student_id)}
                  className={`flex items-center gap-2 rounded-[9px] border px-3 py-1.5 text-left transition-colors ${
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-bg)] text-[var(--color-txt)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surf-2)] text-[var(--color-txt-2)]'
                  }`}
                >
                  <UserAvatar
                    name={child.student_name}
                    photoUrl={child.photo_url}
                    size={26}
                  />
                  <div>
                    <div className="text-[12.5px] font-semibold leading-tight">
                      {child.student_name}
                    </div>
                    <div className="text-[11px] text-[var(--color-muted)]">
                      {child.class_level || 'Student'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Bar & Workspace Tabs */}
      <div className="no-print space-y-3 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {isStaff && (
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                Class / Scope
              </label>
              <select
                aria-label="Select class"
                value={schoolScope === 'school' ? '__ALL__' : selectedClass}
                onChange={(e) => {
                  if (e.target.value === '__ALL__') {
                    setSchoolScope('school');
                    handleSelectTab('analytics');
                  } else {
                    setSchoolScope('class');
                    setSelectedClass(e.target.value);
                  }
                }}
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] font-semibold text-[var(--color-txt)] outline-none"
              >
                {isAdminApprover && (
                  <option value="__ALL__">All Classes (School-Wide)</option>
                )}
                {availableClasses.length === 0 && (
                  <option value="">No classes found</option>
                )}
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
              Report Period Type
            </label>
            <select
              aria-label="Report period type"
              value={periodMode}
              onChange={(e) =>
                setPeriodMode(e.target.value as ReportPeriodMode)
              }
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] font-semibold text-[var(--color-txt)] outline-none"
            >
              <option value="term">Term Report (Term 1–3)</option>
              <option value="sequence">Sequence Report (Seq 1–6)</option>
              <option value="annual">Annual Cumulative Report</option>
            </select>
          </div>

          {periodMode === 'term' && (
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                Term
              </label>
              <select
                aria-label="Select term"
                value={selectedTerm}
                onChange={(e) => setSelectedTerm(e.target.value as TermKey)}
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] font-semibold text-[var(--color-txt)] outline-none"
              >
                {TERM_DEFINITIONS.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {periodMode === 'sequence' && (
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                Sequence
              </label>
              <select
                aria-label="Select sequence"
                value={selectedSeq}
                onChange={(e) =>
                  setSelectedSeq(e.target.value as CanonicalSequenceKey)
                }
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] font-semibold text-[var(--color-txt)] outline-none"
              >
                {CANONICAL_SEQUENCES.map((seq) => (
                  <option key={seq.key} value={seq.key}>
                    {seq.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
              Academic Year
            </label>
            <input
              aria-label="Academic year"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] font-semibold text-[var(--color-txt)] outline-none"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex h-[38px] w-full items-center justify-center gap-1.5 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 text-[12px] font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-3)]"
            >
              <AppIcon name="refresh" size={14} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Workspace Navigation Tabs (Selection Hop Micro-Interaction) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3">
          {isStaff ? (
            <>
              <SelectionHopGroup
                ariaLabel="Academic Results sections"
                value={activeTab}
                onChange={(next) => {
                  if (next === 'broadsheet' || next === 'report-cards') {
                    setSchoolScope('class');
                  }
                  handleSelectTab(next);
                }}
                options={[
                  {
                    value: 'analytics',
                    label: 'Performance Analytics',
                    icon: 'insights',
                  },
                  {
                    value: 'broadsheet',
                    label: 'Master Broadsheet',
                    icon: 'list',
                  },
                  {
                    value: 'report-cards',
                    label: 'Official Report Cards',
                    icon: 'award',
                  },
                  {
                    value: 'power-ranking',
                    label: 'Power Ranking Awards',
                    icon: 'star',
                    badge: powerRankingResult?.totalRanked || undefined,
                  },
                ]}
              />
              {isAdminApprover && selectedClass && schoolScope === 'class' && (
                <button
                  type="button"
                  onClick={openWeightingModal}
                  className="mi-square-pill inline-flex h-8 items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 text-[12px] font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-3)]"
                >
                  <AppIcon name="settings" size={13} />
                  <span>
                    Weighting:{' '}
                    {classBundle?.weightingConfig.isConfigured
                      ? classBundle.weightingConfig.tierLabel
                      : 'Configure'}
                  </span>
                </button>
              )}
            </>
          ) : (
            <SelectionHopGroup
              ariaLabel="Student report card views"
              value={activeTab === 'analytics' ? 'analytics' : 'report-cards'}
              onChange={(next) => handleSelectTab(next)}
              options={[
                {
                  value: 'report-cards',
                  label: 'Official Report Card & 7 Analytics',
                  icon: 'award',
                },
                {
                  value: 'analytics',
                  label: 'Progression Overview',
                  icon: 'insights',
                },
              ]}
            />
          )}
        </div>
      </div>

      {/* Staff Class Workflow & Weighting Validation Strip */}
      {isStaff && !loading && classBundle && schoolScope === 'class' && (
        <section className="no-print space-y-2.5 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className="font-bold text-[var(--color-txt)]">
                Release Pipeline ({classBundle.classLevel}):
              </span>
              <span className="rounded-full bg-[var(--color-surf-2)] px-2.5 py-0.5 font-semibold text-[var(--color-txt-2)]">
                1. Assessed: {classBundle.metrics.evaluatedStudents}/
                {classBundle.metrics.totalRosterStudents}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-semibold ${
                  classBundle.validationSummary.weightingConfigured
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                }`}
              >
                2. Weighting:{' '}
                {classBundle.validationSummary.weightingConfigured
                  ? 'Configured'
                  : 'Missing Config'}
              </span>
              <span className="rounded-full bg-teal-500/15 px-2.5 py-0.5 font-semibold text-teal-700 dark:text-teal-300">
                3. Complete: {classBundle.validationSummary.completeCount}
              </span>
              <span className="rounded-full bg-blue-500/15 px-2.5 py-0.5 font-semibold text-blue-700 dark:text-blue-300">
                4. Approved: {classBundle.validationSummary.approvedCount}
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                5. Published: {classBundle.validationSummary.publishedCount}
              </span>
              {classBundle.validationSummary.driftedCount > 0 && (
                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                  Drift Detected: {classBundle.validationSummary.driftedCount}
                </span>
              )}
            </div>

            {isAdminApprover && (
              <div className="flex flex-wrap items-center gap-2">
                {!classBundle.validationSummary.weightingConfigured && (
                  <button
                    type="button"
                    onClick={openWeightingModal}
                    className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-amber-500/40 bg-amber-500/12 px-3 text-[11.5px] font-bold text-amber-800 dark:text-amber-200"
                  >
                    Configure Class Weights
                  </button>
                )}
                <button
                  type="button"
                  disabled={
                    approving || !classBundle.validationSummary.canApproveAny
                  }
                  onClick={() => void handleApproveStudents(classBundle.students)}
                  className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-blue-500/40 bg-blue-500/12 px-3 text-[11.5px] font-bold text-blue-700 disabled:opacity-40 dark:text-blue-300"
                >
                  {approving ? 'Approving…' : 'Approve Validated'}
                </button>
                <button
                  type="button"
                  disabled={
                    publishing || !classBundle.validationSummary.canPublishAny
                  }
                  onClick={() => void handlePublishStudents(classBundle.students)}
                  className="inline-flex h-8 items-center gap-1 rounded-[8px] px-3 text-[11.5px] font-bold disabled:opacity-40"
                  style={{
                    backgroundColor: 'var(--color-shell-accent)',
                    color: 'var(--color-shell-accent-ink)',
                  }}
                >
                  {publishing ? 'Publishing…' : 'Publish Approved'}
                </button>
              </div>
            )}
          </div>

          {/* Explicit Missing Golden Board Weighting / Validation Documentation Notice */}
          {classBundle.validationSummary.blockingReasons.length > 0 && (
            <div className="rounded-[9px] border border-amber-500/35 bg-amber-500/8 px-3.5 py-2 text-[11.5px] text-amber-900 dark:text-amber-200">
              {classBundle.validationSummary.blockingReasons.map((reason, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <span className="font-bold">•</span>
                  <span>{reason}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Main Content */}
      {!isAuthenticated ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center">
          <h2 className="text-[15px] font-bold text-[var(--color-txt)]">
            Sign in to access Report Cards &amp; Academic Analytics
          </h2>
          <button
            type="button"
            onClick={openSignInModal}
            className="mt-3 rounded-[10px] px-4 py-2 text-[12.5px] font-bold"
            style={{
              backgroundColor: 'var(--color-shell-accent)',
              color: 'var(--color-shell-accent-ink)',
            }}
          >
            Sign In
          </button>
        </div>
      ) : loading ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[13px] text-[var(--color-muted)]">
          Loading academic records, weighting profiles &amp; performance analytics…
        </div>
      ) : isParent && !activeChild ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[13px] text-[var(--color-muted)]">
          No linked child profile found. Contact your school administrator to link
          your parent account.
        </div>
      ) : activeTab === 'analytics' ? (
        !isStaff && !publishedPersonalReport ? (
          <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
            <h3 className="text-[15px] font-bold text-[var(--color-txt)]">
              Performance Analytics Pending Official Publication
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-[12.5px] text-[var(--color-txt-2)]">
              Official results for {getPeriodLabel(periodKey)} ({academicYear})
              have not been approved and published by the school administration yet.
              Unpublished draft results are not exposed before official release.
            </p>
          </div>
        ) : (
          <PerformanceAnalyticsPanel
            mode={
              !isStaff
                ? 'personal'
                : schoolScope === 'school' && isAdminApprover
                  ? 'school'
                  : 'class'
            }
            scale={scale}
            classBundle={classBundle}
            schoolSummary={schoolSummary}
            personalReport={!isStaff ? publishedPersonalReport : null}
            personalTrend={!isStaff ? publishedPersonalTrend : []}
            onSelectStudent={isStaff ? handleOpenStudentReport : undefined}
            onSelectClass={(cls) => {
              setSelectedClass(cls);
              setSchoolScope('class');
            }}
          />
        )
      ) : activeTab === 'power-ranking' && isStaff && powerRankingResult ? (
        <PowerRankingPanel
          result={powerRankingResult}
          scale={scale}
          canTuneCoefficients={isAdminApprover}
          onUpdateCoefficients={(next) => {
            setPowerCoeffs(next);
            savePowerRankingCoefficients(targetSchoolId || 'default', next);
            setToast({
              tone: 'ok',
              text: 'Updated school-wide class difficulty coefficients for End-of-Year Power Rankings.',
            });
          }}
          onOpenStudentReport={(stuId, cls) => {
            setSelectedClass(cls);
            setSchoolScope('class');
            handleOpenStudentReport(stuId);
          }}
        />
      ) : activeTab === 'broadsheet' && isStaff && classBundle ? (
        <ClassBroadsheetTable
          bundle={classBundle}
          scale={scale}
          canApproveOrPublish={isAdminApprover}
          canConfigureWeighting={isAdminApprover}
          approving={approving}
          publishing={publishing}
          generatingBundlePdf={generatingBundlePdf}
          onOpenReportCard={handleOpenStudentReport}
          onOpenWeightingConfig={openWeightingModal}
          onApproveAll={() => void handleApproveStudents(classBundle.students)}
          onPublishAll={() => void handlePublishStudents(classBundle.students)}
          onDownloadBundlePdf={() => void handleDownloadClassPdfBundle()}
          onBatchPrint={handleOpenBatchPrint}
        />
      ) : (
        /* Official Report Card View */
        <div className="space-y-4">
          {isStaff && classBundle && classBundle.students.length > 0 && (
            <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="rc-student-select"
                  className="text-[12px] font-semibold text-[var(--color-txt-2)]"
                >
                  Student:
                </label>
                <select
                  id="rc-student-select"
                  value={activeReport?.studentId || ''}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="h-8 min-w-[220px] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 text-[12.5px] font-semibold text-[var(--color-txt)] outline-none"
                >
                  {classBundle.students.map((st) => (
                    <option key={st.studentId} value={st.studentId}>
                      {st.rank !== null ? `${formatOrdinal(st.rank)} — ` : ''}
                      {st.studentName}
                      {st.subjects.length > 0
                        ? ` (${st.averageOn20.toFixed(2)}/20 · ${st.workflowStatus})`
                        : ' (No marks)'}
                    </option>
                  ))}
                </select>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Previous student"
                    disabled={activeStudentIndex <= 0}
                    onClick={() => {
                      if (activeStudentIndex > 0) {
                        setSelectedStudentId(
                          classBundle.students[activeStudentIndex - 1].studentId,
                        );
                      }
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-[7px] border border-[var(--color-border)] bg-[var(--color-surf-2)] text-[var(--color-txt)] disabled:opacity-40"
                  >
                    <AppIcon name="chevronLeft" size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next student"
                    disabled={
                      activeStudentIndex < 0 ||
                      activeStudentIndex >= classBundle.students.length - 1
                    }
                    onClick={() => {
                      if (
                        activeStudentIndex >= 0 &&
                        activeStudentIndex < classBundle.students.length - 1
                      ) {
                        setSelectedStudentId(
                          classBundle.students[activeStudentIndex + 1].studentId,
                        );
                      }
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-[7px] border border-[var(--color-border)] bg-[var(--color-surf-2)] text-[var(--color-txt)] disabled:opacity-40"
                  >
                    <AppIcon name="chevronRight" size={15} />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={
                    generatingBundlePdf ||
                    classBundle.metrics.evaluatedStudents === 0
                  }
                  onClick={() => void handleDownloadClassPdfBundle()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 text-[12px] font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-3)] disabled:opacity-45"
                >
                  <AppIcon name="download" size={13} />
                  <span>
                    {generatingBundlePdf
                      ? 'Building PDF Bundle…'
                      : 'Class PDF Bundle'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={classBundle.metrics.evaluatedStudents === 0}
                  onClick={handleOpenBatchPrint}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 text-[12px] font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-3)] disabled:opacity-45"
                >
                  <AppIcon name="fileText" size={13} />
                  <span>Print Class Cards</span>
                </button>
              </div>
            </div>
          )}

          {activeReport ? (
            <div className="space-y-6">
              <OfficialReportCard
                report={activeReport}
                classMetrics={isStaff ? classBundle?.metrics : null}
                schoolInfo={schoolInfo}
                scale={scale}
                periodMode={periodMode}
                amendments={activeStudentAmendments}
                powerRankInfo={activePowerRankInfo}
                canEditRemarks={isStaff}
                canApproveOrPublish={isAdminApprover}
                savingRemark={savingRemark}
                downloadingPdf={downloadingPdf}
                onSaveDraftRemark={isStaff ? handleSaveDraftRemark : undefined}
                onApprove={
                  isAdminApprover && activeLiveReport
                    ? () => void handleApproveStudents([activeLiveReport])
                    : undefined
                }
                onPublish={
                  isAdminApprover && activeLiveReport
                    ? () => void handlePublishStudents([activeLiveReport])
                    : undefined
                }
                onOpenAmendModal={
                  isAdminApprover && activeLiveReport?.record
                    ? () => {
                        setAmendReason('');
                        setAmendPrincipalRemark(
                          activeLiveReport.record?.principal_remark ?? '',
                        );
                        setAmendModalOpen(true);
                      }
                    : undefined
                }
                onDownloadPdf={handleDownloadSinglePdf}
                onPrint={triggerPrint}
              />

              {/* 7 Meaningful Student Analytics directly beneath the Report Card */}
              <StudentSevenAnalytics
                report={activeReport}
                trendPoints={
                  isStaff
                    ? (classBundle?.sequenceTrend ?? [])
                    : publishedPersonalTrend
                }
                scale={scale}
                classAverageOn20={
                  isStaff
                    ? (classBundle?.metrics.averageOn20 ?? null)
                    : (activeReport.record?.published_snapshot
                        ?.classAverageOn20 ?? null)
                }
              />
            </div>
          ) : (
            <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
              <h3 className="text-[15px] font-bold text-[var(--color-txt)]">
                {isStaff
                  ? 'No Student Records Found for This Class'
                  : 'Official Report Card Pending Publication'}
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-[12.5px] text-[var(--color-txt-2)]">
                {isStaff
                  ? 'Add students to the class roster and record marks under Marks & Grades to preview, validate, approve, and publish report cards.'
                  : `Your official report card for ${getPeriodLabel(
                      periodKey,
                    )} (${academicYear}) has not been published yet. Once approved and released by the school administration, it will appear here with PDF download enabled.`}
              </p>
              {isStaff && (
                <Link
                  to="/marks"
                  className="mt-4 inline-flex h-9 items-center rounded-[9px] px-4 text-[12.5px] font-semibold no-underline"
                  style={{
                    backgroundColor: 'var(--color-shell-accent)',
                    color: 'var(--color-shell-accent-ink)',
                  }}
                >
                  Go to Marks &amp; Grades
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {/* Class-Specific Weighting Configuration Modal (Admin Only) */}
      {weightingModalOpen && isAdminApprover && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setWeightingModalOpen(false)}
        >
          <form
            onSubmit={(e) => void handleSaveWeightingConfiguration(e)}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-[680px] flex-col rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
          >
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-bold text-[var(--color-txt)]">
                  Class-Specific Weighting Rules — {selectedClass} ({academicYear})
                </h3>
                <p className="text-[11.5px] text-[var(--color-txt-2)]">
                  Configure weighting rules per class level (Upper Primary, Lower
                  Secondary, Form 4, Form 5, Upper Secondary). Original marks are
                  always preserved.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWeightingModalOpen(false)}
                className="rounded-md p-1 text-[var(--color-muted)] hover:bg-[var(--color-surf-2)]"
              >
                <AppIcon name="x" size={16} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                    Class Level Tier
                  </label>
                  <select
                    value={wTier}
                    onChange={(e) => setWTier(e.target.value as ClassLevelTier)}
                    className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-2 text-[12px] font-semibold text-[var(--color-txt)] outline-none"
                  >
                    {CLASS_TIER_CATALOG.map((t) => (
                      <option key={t.tier} value={t.tier}>
                        {t.label} — {t.description}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                    Weighting Method
                  </label>
                  <select
                    value={wMethod}
                    onChange={(e) =>
                      setWMethod(e.target.value as WeightingMethod)
                    }
                    className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-2 text-[12px] font-semibold text-[var(--color-txt)] outline-none"
                  >
                    <option value="subject_coefficients">
                      Subject-Specific Weights (Coefficients)
                    </option>
                    <option value="equal_unweighted">
                      Equal Unweighted (1.0 per subject)
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                    Profile Name
                  </label>
                  <input
                    required
                    value={wProfileName}
                    onChange={(e) => setWProfileName(e.target.value)}
                    className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 text-[12px] text-[var(--color-txt)] outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                    Pass Threshold (/20)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max="20"
                    value={wPassThreshold}
                    onChange={(e) => setWPassThreshold(e.target.value)}
                    className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 font-mono-num text-[12px] font-bold text-[var(--color-txt)] outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                    Honour Roll Threshold (/20)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="10"
                    max="20"
                    value={wExcelThreshold}
                    onChange={(e) => setWExcelThreshold(e.target.value)}
                    className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 font-mono-num text-[12px] font-bold text-[var(--color-txt)] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                    Reference Source (e.g. Golden Board / Golden Book)
                  </label>
                  <input
                    value={wReferenceSource}
                    onChange={(e) => setWReferenceSource(e.target.value)}
                    className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 text-[12px] text-[var(--color-txt)] outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--color-txt-2)]">
                    Configuration Notes
                  </label>
                  <input
                    value={wNotes}
                    onChange={(e) => setWNotes(e.target.value)}
                    placeholder="Optional notes or missing rule reference"
                    className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 text-[12px] text-[var(--color-txt)] outline-none"
                  />
                </div>
              </div>

              {/* Per-Subject Weights */}
              <div className="border-t border-[var(--color-border)] pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[12px] font-bold text-[var(--color-txt)]">
                    Subject Weights &amp; Required Subjects ({coeffDrafts.length})
                  </span>
                  <span className="text-[11px] text-[var(--color-muted)]">
                    Mark compulsory subjects as Required to flag missing marks
                  </span>
                </div>
                <div className="space-y-1.5">
                  {coeffDrafts.map((row, idx) => (
                    <div
                      key={row.subject}
                      className="grid grid-cols-12 items-center gap-2 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/60 px-2.5 py-1.5"
                    >
                      <div className="col-span-4 truncate text-[12px] font-semibold text-[var(--color-txt)]">
                        {row.subject}
                      </div>
                      <div className="col-span-3">
                        <select
                          value={row.category}
                          onChange={(e) =>
                            setCoeffDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, category: e.target.value }
                                  : item,
                              ),
                            )
                          }
                          className="w-full rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf)] px-1.5 py-1 text-[11px] text-[var(--color-txt)] outline-none"
                        >
                          {SUBJECT_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3 flex items-center gap-1">
                        <span className="text-[11px] text-[var(--color-muted)]">
                          Wt
                        </span>
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          max="20"
                          disabled={wMethod === 'equal_unweighted'}
                          value={
                            wMethod === 'equal_unweighted' ? '1' : row.coefficient
                          }
                          onChange={(e) =>
                            setCoeffDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, coefficient: e.target.value }
                                  : item,
                              ),
                            )
                          }
                          className="w-16 rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2 py-1 text-right font-mono-num text-[12px] font-bold text-[var(--color-txt)] outline-none disabled:opacity-50"
                        />
                      </div>
                      <label className="col-span-2 flex items-center justify-end gap-1 text-[11px] text-[var(--color-txt-2)]">
                        <input
                          type="checkbox"
                          checked={row.is_required}
                          onChange={(e) =>
                            setCoeffDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, is_required: e.target.checked }
                                  : item,
                              ),
                            )
                          }
                        />
                        <span>Req</span>
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              {/* Add subject row */}
              <div className="grid grid-cols-12 gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Add subject (e.g. Mathematics)"
                  value={newCoeffSubject}
                  onChange={(e) => setNewCoeffSubject(e.target.value)}
                  className="col-span-5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 text-[12px] text-[var(--color-txt)] outline-none"
                />
                <select
                  value={newCoeffCategory}
                  onChange={(e) => setNewCoeffCategory(e.target.value)}
                  className="col-span-3 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1.5 text-[11.5px] text-[var(--color-txt)] outline-none"
                >
                  {SUBJECT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="20"
                  value={newCoeffValue}
                  onChange={(e) => setNewCoeffValue(e.target.value)}
                  className="col-span-2 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1.5 text-right font-mono-num text-[12px] font-bold text-[var(--color-txt)] outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddCustomCoeffRow}
                  className="col-span-2 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] text-[12px] font-bold text-[var(--color-primary)] hover:bg-[var(--color-surf-3)]"
                >
                  + Add
                </button>
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2 border-t border-[var(--color-border)] pt-3">
              <button
                type="button"
                onClick={() => setWeightingModalOpen(false)}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingWeighting}
                className="rounded-[9px] px-4 py-2 text-[12px] font-bold disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--color-shell-accent)',
                  color: 'var(--color-shell-accent-ink)',
                }}
              >
                {savingWeighting
                  ? 'Saving…'
                  : 'Confirm & Save Weighting Rules'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Amendment Modal (for already-published report cards) */}
      {amendModalOpen &&
        isAdminApprover &&
        activeLiveReport &&
        activeLiveReport.record && (
          <div
            role="dialog"
            aria-modal="true"
            className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
            onClick={() => setAmendModalOpen(false)}
          >
            <form
              onSubmit={(e) => void handleConfirmAmendment(e)}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[520px] space-y-3.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
            >
              <div>
                <h3 className="text-[15px] font-bold text-[var(--color-txt)]">
                  Issue Formal Report Card Amendment —{' '}
                  {activeLiveReport.studentName}
                </h3>
                <p className="mt-0.5 text-[12px] text-[var(--color-txt-2)]">
                  The previously released snapshot (v
                  {activeLiveReport.record.version_number}) will be preserved in
                  the audit log. Version v
                  {activeLiveReport.record.version_number + 1} will capture the
                  latest validated marks.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3 text-[12px]">
                <div>
                  <div className="text-[11px] font-semibold text-[var(--color-muted)]">
                    Issued Snapshot (v{activeLiveReport.record.version_number})
                  </div>
                  <div className="mt-0.5 font-mono-num text-[15px] font-bold text-[var(--color-txt)]">
                    {formatScore(
                      activeLiveReport.record.published_snapshot?.averageOn20,
                    )}{' '}
                    / 20
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-[var(--color-muted)]">
                    Recalculated Live Average (v
                    {activeLiveReport.record.version_number + 1})
                  </div>
                  <div className="mt-0.5 font-mono-num text-[15px] font-bold text-indigo-700 dark:text-indigo-300">
                    {formatScore(activeLiveReport.averageOn20)} / 20
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                  Official Amendment Reason *
                </label>
                <textarea
                  required
                  rows={2}
                  value={amendReason}
                  onChange={(e) => setAmendReason(e.target.value)}
                  placeholder="e.g. Corrected Mathematics transcription error verified by Head of Department"
                  className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                  Updated Principal Comment (optional)
                </label>
                <textarea
                  rows={2}
                  value={amendPrincipalRemark}
                  onChange={(e) => setAmendPrincipalRemark(e.target.value)}
                  className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAmendModalOpen(false)}
                  className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={amending || !amendReason.trim()}
                  className="rounded-[9px] bg-indigo-600 px-4 py-2 text-[12px] font-bold text-white disabled:opacity-50"
                >
                  {amending
                    ? 'Issuing Amendment…'
                    : `Issue Amendment v${activeLiveReport.record.version_number + 1}`}
                </button>
              </div>
            </form>
          </div>
        )}
    </div>
  );
}
