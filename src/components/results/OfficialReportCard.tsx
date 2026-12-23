import { useEffect, useMemo, useState } from 'react';
import { AppIcon } from '../icons/NavIcons';
import { BRAND } from '../../config/brand';
import type { SchoolInfo } from '../../api/schoolApi';
import {
  formatOrdinal,
  formatScore,
  getPeriodLabel,
  getPeriodShortLabel,
  scaleFrom20,
  type ClassPerformanceMetrics,
  type ConductRating,
  type GradeScale,
  type PromotionDecision,
  type ReportCardAmendmentRecord,
  type ReportPeriodMode,
  type StudentReportData,
} from '../../lib/academicAnalytics';
import { detectPowerRankingLevel } from '../../lib/powerRanking';
import {
  ActivityLogList,
  BottomSheet,
  Drawer,
  type ActivityLogEntry,
} from '../ui/RefinedPrimitives';

interface OfficialReportCardProps {
  report: StudentReportData;
  classMetrics?: ClassPerformanceMetrics | null;
  schoolInfo: SchoolInfo | null;
  scale: GradeScale;
  periodMode: ReportPeriodMode;
  amendments?: ReportCardAmendmentRecord[];
  powerRankInfo?: {
    schoolPowerRank: number;
    powerScore: number;
    difficultyCoefficient: number;
    awardTier: string;
  } | null;
  canEditRemarks?: boolean;
  canApproveOrPublish?: boolean;
  savingRemark?: boolean;
  downloadingPdf?: boolean;
  onSaveDraftRemark?: (payload: {
    class_teacher_name: string;
    class_master_remark: string;
    principal_remark: string;
    conduct_rating: ConductRating;
    promotion_decision: PromotionDecision;
  }) => Promise<void> | void;
  onApprove?: () => Promise<void> | void;
  onPublish?: () => Promise<void> | void;
  onOpenAmendModal?: () => void;
  onDownloadPdf?: () => Promise<void> | void;
  onPrint?: () => void;
  batchPrintMode?: boolean;
}

const CONDUCT_OPTIONS: ConductRating[] = [
  'Excellent',
  'Very Good',
  'Good',
  'Fair',
  'Needs Improvement',
];

const PROMOTION_OPTIONS: PromotionDecision[] = [
  'Pending',
  'Promoted',
  'Promoted on Trial',
  'Repeat',
];

export function gradeToneClasses(
  tone: 'emerald' | 'blue' | 'teal' | 'amber' | 'orange' | 'rose',
): string {
  switch (tone) {
    case 'emerald':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case 'blue':
      return 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30';
    case 'teal':
      return 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30';
    case 'amber':
      return 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30';
    case 'orange':
      return 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30';
    case 'rose':
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
  }
}

function buildDocumentSerial(report: StudentReportData): string {
  const cleanId = report.studentId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
  const per = getPeriodShortLabel(report.periodKey).replace(/\s+/g, '').toUpperCase();
  const ver = report.record?.version_number ?? 1;
  return `${BRAND.voucherPrefix}-${report.academicYear}-${per}-${cleanId || 'STU'}-V${ver}`;
}

export function OfficialReportCard({
  report,
  classMetrics,
  schoolInfo,
  scale,
  periodMode,
  amendments = [],
  powerRankInfo = null,
  canEditRemarks = false,
  canApproveOrPublish = false,
  savingRemark = false,
  downloadingPdf = false,
  onSaveDraftRemark,
  onApprove,
  onPublish,
  onOpenAmendModal,
  onDownloadPdf,
  onPrint,
  batchPrintMode = false,
}: OfficialReportCardProps) {
  const [editingRemarks, setEditingRemarks] = useState(false);
  const [auditDrawerOpen, setAuditDrawerOpen] = useState(false);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);

  const [classTeacherName, setClassTeacherName] = useState(
    report.record?.class_teacher_name || report.classTeacherName || '',
  );
  const [classMasterRemark, setClassMasterRemark] = useState(
    report.record?.class_master_remark ?? '',
  );
  const [principalRemark, setPrincipalRemark] = useState(
    report.record?.principal_remark ?? '',
  );
  const [conductRating, setConductRating] = useState<ConductRating>(
    report.record?.conduct_rating ?? 'Good',
  );
  const [promotionDecision, setPromotionDecision] = useState<PromotionDecision>(
    report.record?.promotion_decision ?? report.autoPromotion,
  );

  useEffect(() => {
    setClassTeacherName(
      report.record?.class_teacher_name || report.classTeacherName || '',
    );
    setClassMasterRemark(report.record?.class_master_remark ?? '');
    setPrincipalRemark(report.record?.principal_remark ?? '');
    setConductRating(report.record?.conduct_rating ?? 'Good');
    setPromotionDecision(
      report.record?.promotion_decision ?? report.autoPromotion,
    );
    setEditingRemarks(false);
    setAuditDrawerOpen(false);
  }, [
    report.studentId,
    report.periodKey,
    report.record,
    report.autoPromotion,
    report.classTeacherName,
  ]);

  const maxDenom = scale === '100' ? 100 : 20;
  const displayAvg = scaleFrom20(report.averageOn20, scale);
  const periodTitle = getPeriodLabel(report.periodKey);
  const status = report.workflowStatus;
  const isReleased = status === 'published' || status === 'amended';
  const versionNum = report.record?.version_number ?? 1;
  const serialNo = buildDocumentSerial(report);
  const levelSpec = detectPowerRankingLevel(report.classLevel);

  const activeConduct = report.record?.conduct_rating ?? 'Good';
  const activePromotion =
    report.record?.promotion_decision &&
    report.record.promotion_decision !== 'Pending'
      ? report.record.promotion_decision
      : report.autoPromotion;

  const autoClassMasterComment =
    report.subjects.length === 0
      ? 'No examination scores recorded for this evaluation period.'
      : report.averageOn20 >= 16
        ? 'Outstanding academic achievement. Exemplary discipline, intellectual rigor, and mastery.'
        : report.averageOn20 >= 14
          ? 'Very good performance across the curriculum. Consistent high standard demonstrated.'
          : report.averageOn20 >= 12
            ? 'Good overall results. Sustained focus will elevate performance to Honour Roll.'
            : report.averageOn20 >= report.passThresholdOn20
              ? 'Satisfactory passing standard. Targeted revision in weaker subjects is advised.'
              : 'Performance is below the institutional pass threshold. Structured remediation is strongly recommended.';

  const statusBadge =
    status === 'amended'
      ? {
          cls: 'border-indigo-500/30 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
          label: `Official Amended (v${versionNum})`,
        }
      : status === 'published'
        ? {
            cls: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
            label: `Official Published (v${versionNum})`,
          }
        : status === 'approved'
          ? {
              cls: 'border-blue-500/30 bg-blue-500/12 text-blue-700 dark:text-blue-300',
              label: 'Approved — Pending Release',
            }
          : report.isComplete
            ? {
                cls: 'border-teal-500/30 bg-teal-500/12 text-teal-700 dark:text-teal-300',
                label: 'Validated Draft',
              }
            : {
                cls: 'border-amber-500/30 bg-amber-500/12 text-amber-800 dark:text-amber-300',
                label: 'Incomplete Draft',
              };

  const auditLogs = useMemo<ActivityLogEntry[]>(() => {
    const logs: ActivityLogEntry[] = [];
    if (report.record?.approved_at) {
      logs.push({
        id: 'approved',
        timestamp: report.record.approved_at,
        category: 'workflow',
        title: 'Report Card Approved',
        detail: `Validated and approved for ${report.studentName} (${periodTitle}).`,
        actor: report.record.approved_by_name || 'Administrator',
      });
    }
    if (report.record?.published_at) {
      logs.push({
        id: 'published',
        timestamp: report.record.published_at,
        category: 'workflow',
        title: 'Official Release & Snapshot Frozen',
        detail: `Immutable academic snapshot locked and released to authorized viewers (Serial ${serialNo}).`,
        actor: report.record.published_by_name || 'Administrator',
      });
    }
    for (const am of amendments) {
      logs.push({
        id: am.id,
        timestamp: am.amended_at,
        category: 'amendment',
        title: `Formal Amendment v${am.version_number}`,
        detail: `${am.reason} — Average updated from ${formatScore(
          am.previous_snapshot.averageOn20,
        )}/20 to ${formatScore(am.amended_snapshot.averageOn20)}/20.`,
        actor: am.amended_by_name || 'Administrator',
      });
    }
    return logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [report.record, report.studentName, periodTitle, serialNo, amendments]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveDraftRemark) return;
    await onSaveDraftRemark({
      class_teacher_name: classTeacherName.trim(),
      class_master_remark: classMasterRemark.trim(),
      principal_remark: principalRemark.trim(),
      conduct_rating: conductRating,
      promotion_decision: promotionDecision,
    });
    setEditingRemarks(false);
  };

  const benchmarkAvg =
    report.record?.published_snapshot?.classAverageOn20 ??
    classMetrics?.averageOn20 ??
    null;
  const benchmarkHigh =
    report.record?.published_snapshot?.classHighestOn20 ??
    classMetrics?.highestOn20 ??
    null;
  const benchmarkLow =
    report.record?.published_snapshot?.classLowestOn20 ??
    classMetrics?.lowestOn20 ??
    null;

  return (
    <article
      className={`report-card-sheet overflow-hidden rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-lg)] print:rounded-none print:border-0 print:bg-white print:text-slate-950 print:shadow-none ${
        batchPrintMode ? 'print:break-after-page' : ''
      }`}
    >
      {/* Screen-Only Executive Action Toolbar */}
      {!batchPrintMode && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surf-2)]/80 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.cls}`}
            >
              <AppIcon
                name={isReleased ? 'checkCircle' : 'fileText'}
                size={12}
              />
              {statusBadge.label}
            </span>
            {report.isFrozenSnapshot && (
              <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surf)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-muted)]">
                Immutable Snapshot
              </span>
            )}
            {report.hasDriftFromPublished && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                <AppIcon name="alertCircle" size={12} />
                Marks changed since release — Amendment required
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEditRemarks && !isReleased && onSaveDraftRemark && (
              <button
                type="button"
                onClick={() => setEditingRemarks((prev) => !prev)}
                className="mi-square-pill inline-flex h-8 items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surf)] px-3 text-[12px] font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-3)]"
              >
                <AppIcon name="edit" size={13} />
                <span>
                  {editingRemarks ? 'Close Editor' : 'Remarks & Conduct'}
                </span>
              </button>
            )}

            {canApproveOrPublish &&
              !isReleased &&
              status !== 'approved' &&
              onApprove && (
                <button
                  type="button"
                  disabled={!report.isComplete}
                  onClick={() => void onApprove()}
                  className="mi-square-pill inline-flex h-8 items-center gap-1.5 border border-blue-500/40 bg-blue-500/12 px-3 text-[12px] font-semibold text-blue-700 disabled:opacity-45 dark:text-blue-300"
                >
                  <AppIcon name="check" size={13} />
                  <span>Approve</span>
                </button>
              )}

            {canApproveOrPublish && status === 'approved' && onPublish && (
              <button
                type="button"
                disabled={!report.isComplete}
                onClick={() => void onPublish()}
                className="mi-square-pill inline-flex h-8 items-center gap-1.5 px-3 text-[12px] font-semibold disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--color-shell-accent)',
                  color: 'var(--color-shell-accent-ink)',
                }}
              >
                <AppIcon name="checkCircle" size={13} />
                <span>Publish Official</span>
              </button>
            )}

            {canApproveOrPublish && isReleased && onOpenAmendModal && (
              <button
                type="button"
                onClick={onOpenAmendModal}
                className="mi-square-pill inline-flex h-8 items-center gap-1.5 border border-indigo-500/40 bg-indigo-500/12 px-3 text-[12px] font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
              >
                <AppIcon name="edit" size={13} />
                <span>Amend Released Card</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAuditDrawerOpen(true)}
              className="mi-square-pill hidden h-8 items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 text-[11.5px] font-semibold text-[var(--color-txt-2)] hover:text-[var(--color-txt)] sm:inline-flex"
            >
              <AppIcon name="clock" size={13} />
              <span>Audit Log ({auditLogs.length})</span>
            </button>

            {onDownloadPdf && (
              <button
                type="button"
                disabled={downloadingPdf || report.subjects.length === 0}
                onClick={() => void onDownloadPdf()}
                className="mi-square-pill inline-flex h-8 items-center gap-1.5 px-3 text-[12px] font-semibold disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--color-btn-primary)',
                  color: 'var(--color-btn-primary-ink)',
                }}
              >
                <AppIcon name="download" size={13} />
                <span>{downloadingPdf ? 'Generating…' : 'Download PDF'}</span>
              </button>
            )}

            {onPrint && (
              <button
                type="button"
                onClick={onPrint}
                className="mi-square-pill hidden h-8 items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surf)] px-3 text-[12px] font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-3)] sm:inline-flex"
              >
                <AppIcon name="fileText" size={13} />
                <span>{isReleased ? 'Reprint' : 'Print'}</span>
              </button>
            )}

            {/* Mobile Bottom Sheet Trigger */}
            <button
              type="button"
              onClick={() => setMobileActionsOpen(true)}
              aria-label="More report card actions"
              className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 text-[11.5px] font-semibold text-[var(--color-txt)] sm:hidden"
            >
              <span>More</span>
            </button>
          </div>
        </div>
      )}

      {/* Validation Issues Banner */}
      {!batchPrintMode && !isReleased && report.validationIssues.length > 0 && (
        <div className="no-print border-b border-amber-500/30 bg-amber-500/8 px-5 py-3 text-[12px]">
          <div className="font-bold text-amber-800 dark:text-amber-300">
            Validation Findings ({report.validationIssues.length})
          </div>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11.5px] text-[var(--color-txt-2)]">
            {report.validationIssues.map((issue, idx) => (
              <li key={idx}>
                <span
                  className={
                    issue.severity === 'error'
                      ? 'font-semibold text-rose-700 dark:text-rose-300'
                      : 'text-amber-800 dark:text-amber-300'
                  }
                >
                  [{issue.severity === 'error' ? 'Blocking' : 'Warning'}]
                </span>{' '}
                {issue.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Inline Draft Remarks Editor */}
      {editingRemarks && canEditRemarks && !isReleased && onSaveDraftRemark && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="no-print space-y-3 border-b border-[var(--color-border)] bg-[var(--color-primary-bg)]/50 px-5 py-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-[13px] font-bold text-[var(--color-txt)]">
              Draft Remarks, Class Teacher &amp; Conduct — {report.studentName}
            </h4>
            <span className="text-[11px] text-[var(--color-muted)]">
              {periodTitle} · {report.academicYear}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-txt-2)]">
                Class Teacher
              </label>
              <input
                type="text"
                value={classTeacherName}
                onChange={(e) => setClassTeacherName(e.target.value)}
                placeholder="e.g. Mr. Tabi"
                className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1.5 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-txt-2)]">
                Conduct &amp; Discipline
              </label>
              <select
                value={conductRating}
                onChange={(e) =>
                  setConductRating(e.target.value as ConductRating)
                }
                className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1.5 text-[12.5px] text-[var(--color-txt)] outline-none"
              >
                {CONDUCT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-txt-2)]">
                Promotion / Progression Decision
              </label>
              <select
                value={promotionDecision}
                onChange={(e) =>
                  setPromotionDecision(e.target.value as PromotionDecision)
                }
                className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1.5 text-[12.5px] text-[var(--color-txt)] outline-none"
              >
                {PROMOTION_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-txt-2)]">
                Class Master&apos;s Comments
              </label>
              <textarea
                rows={2}
                value={classMasterRemark}
                onChange={(e) => setClassMasterRemark(e.target.value)}
                placeholder={autoClassMasterComment}
                className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-txt-2)]">
                Head of Institution / Principal&apos;s Comments
              </label>
              <textarea
                rows={2}
                disabled={!canApproveOrPublish}
                value={principalRemark}
                onChange={(e) => setPrincipalRemark(e.target.value)}
                placeholder={
                  canApproveOrPublish
                    ? 'Enter Principal / Director comments…'
                    : 'Only School Admin / Department Head can edit Principal comments'
                }
                className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none disabled:opacity-60"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingRemarks(false)}
              className="rounded-[8px] border border-[var(--color-border)] px-3 py-1.5 text-[12px] font-semibold text-[var(--color-txt-2)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingRemark}
              className="rounded-[8px] px-4 py-1.5 text-[12px] font-semibold disabled:opacity-50"
              style={{
                backgroundColor: 'var(--color-shell-accent)',
                color: 'var(--color-shell-accent-ink)',
              }}
            >
              {savingRemark ? 'Saving…' : 'Save Draft Remarks'}
            </button>
          </div>
        </form>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          EXECUTIVE LETTERHEAD ACADEMIC DOCUMENT SHEET (Paper-First Framing)
         ═══════════════════════════════════════════════════════════════════════ */}
      <div className="p-4 sm:p-7 print:p-0">
        <div
          className="relative overflow-hidden rounded-[6px] border-2 border-[var(--color-primary)]/80 bg-[var(--color-surf)] p-5 sm:p-7 print:rounded-none print:border-2 print:border-slate-900 print:bg-white print:p-6"
          style={{
            boxShadow: 'inset 0 0 0 3px var(--color-surf), inset 0 0 0 4px var(--color-border)',
          }}
        >
          {/* Subtle Top Accent Ribbon */}
          <div
            aria-hidden="true"
            className="absolute top-0 right-0 left-0 h-1.5"
            style={{
              background: `linear-gradient(90deg, ${BRAND.primaryColor}, ${BRAND.accentColor}, ${BRAND.primaryColor})`,
            }}
          />

          {/* 3-Column Official Institutional Letterhead */}
          <header className="border-b-2 border-double border-[var(--color-border)] pt-2 pb-5 print:border-slate-800">
            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-12">
              {/* Left: Republic & Institution Authority */}
              <div className="text-center md:col-span-4 md:text-left">
                <div className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-[var(--color-muted)] print:text-slate-700">
                  Republic of Cameroon
                </div>
                <div className="text-[9px] italic text-[var(--color-muted)] print:text-slate-600">
                  Peace – Work – Fatherland
                </div>
                <div className="my-1 text-[9px] tracking-[0.3em] text-[var(--color-muted)]">
                  ••••••••
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-txt)] print:text-slate-950">
                  {schoolInfo?.school_name || BRAND.fullName}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--color-txt-2)] print:text-slate-700">
                  {[
                    schoolInfo?.contact_email,
                    schoolInfo?.website_url,
                    `Code: ${schoolInfo?.school_code || BRAND.voucherPrefix}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>

              {/* Center: Official Crest Emblem + Editorial Title */}
              <div className="flex flex-col items-center text-center md:col-span-4">
                <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--color-accent)] bg-white p-1.5 shadow-sm print:border-slate-700">
                  <img
                    src={schoolInfo?.logo_url || BRAND.logoPath}
                    alt={schoolInfo?.school_name || BRAND.appName}
                    className="h-full w-full object-contain"
                  />
                </span>
                <div className="mt-2 font-serif text-[19px] font-bold tracking-tight text-[var(--color-txt)] print:text-slate-950">
                  Academic Report Card
                </div>
                <div className="text-[10.5px] font-medium italic text-[var(--color-txt-2)] print:text-slate-700">
                  {schoolInfo?.tagline || BRAND.tagline}
                </div>
              </div>

              {/* Right: Document Metadata & Serial Reference */}
              <div className="text-center md:col-span-4 md:text-right">
                <div className="inline-block rounded-[4px] border border-[var(--color-primary)]/40 bg-[var(--color-primary-bg)] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-primary)] print:border-slate-800 print:bg-slate-100 print:text-slate-900">
                  {periodTitle}
                </div>
                <dl className="mt-2 space-y-0.5 text-[11px] text-[var(--color-txt-2)] print:text-slate-800">
                  <div>
                    Academic Year:{' '}
                    <strong className="font-mono-num text-[var(--color-txt)]">
                      {report.academicYear}
                    </strong>
                  </div>
                  <div>
                    Document Ref:{' '}
                    <strong className="font-mono text-[10.5px] text-[var(--color-txt)]">
                      {serialNo}
                    </strong>
                  </div>
                  <div>
                    Grading Scale:{' '}
                    <strong className="font-mono-num">
                      /{maxDenom} ({scale === '100' ? 'Percentage' : 'Cameroon /20'})
                    </strong>
                  </div>
                </dl>
              </div>
            </div>
          </header>

          {/* Structured Hairline-Ruled Student Dossier Table */}
          <section className="mt-5 overflow-hidden rounded-[6px] border border-[var(--color-border)] print:border-slate-400">
            <div className="grid grid-cols-1 divide-y divide-[var(--color-border)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4 print:grid-cols-4 print:divide-slate-300">
              <div className="bg-[var(--color-surf-2)]/50 p-3 print:bg-slate-50">
                <div className="text-[9.5px] font-bold uppercase tracking-widest text-[var(--color-muted)]">
                  Student Dossier
                </div>
                <div className="mt-1 font-serif text-[15px] font-bold text-[var(--color-txt)] print:text-slate-950">
                  {report.studentName}
                </div>
                <div className="mt-0.5 font-mono text-[10.5px] text-[var(--color-txt-2)]">
                  Reg No: {report.matricule || 'N/A'}
                  {report.gender ? ` · ${report.gender}` : ''}
                </div>
              </div>

              <div className="bg-[var(--color-surf-2)]/30 p-3 print:bg-white">
                <div className="text-[9.5px] font-bold uppercase tracking-widest text-[var(--color-muted)]">
                  Class &amp; Homeroom
                </div>
                <div className="mt-1 text-[14px] font-bold text-[var(--color-txt)] print:text-slate-950">
                  {report.classLevel || '—'}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--color-txt-2)]">
                  Teacher:{' '}
                  <strong>
                    {report.record?.class_teacher_name ||
                      report.classTeacherName ||
                      'Assigned Staff'}
                  </strong>
                </div>
              </div>

              <div className="bg-[var(--color-surf-2)]/50 p-3 print:bg-slate-50">
                <div className="text-[9.5px] font-bold uppercase tracking-widest text-[var(--color-muted)]">
                  Weighted Average
                </div>
                <div className="mt-1 font-mono-num text-[18px] font-bold text-[var(--color-primary)] print:text-slate-950">
                  {report.subjects.length > 0
                    ? `${formatScore(displayAvg)} / ${maxDenom}`
                    : '—'}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--color-txt-2)]">
                  {report.subjects.length > 0
                    ? `${formatScore(report.averagePct)}% · Grade ${report.grade} (${report.appreciation})`
                    : 'Awaiting marks'}
                </div>
              </div>

              <div className="bg-[var(--color-surf-2)]/30 p-3 print:bg-white">
                <div className="text-[9.5px] font-bold uppercase tracking-widest text-[var(--color-muted)]">
                  Rank &amp; Power Index
                </div>
                <div className="mt-1 font-mono-num text-[16px] font-bold text-[var(--color-txt)] print:text-slate-950">
                  {report.rank !== null
                    ? `${formatOrdinal(report.rank)} of ${report.totalRankedStudents}`
                    : '—'}
                </div>
                <div className="mt-0.5 text-[10.5px] text-[var(--color-txt-2)]">
                  {powerRankInfo
                    ? `School Power #${powerRankInfo.schoolPowerRank} (Idx ${formatScore(
                        powerRankInfo.powerScore,
                      )} · ×${powerRankInfo.difficultyCoefficient.toFixed(2)})`
                    : `${levelSpec.division} · Coeff ×${levelSpec.defaultCoefficient.toFixed(2)}`}
                </div>
              </div>
            </div>
          </section>

          {/* Weighting Configuration Disclosure Ribbon */}
          <div
            className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[5px] border px-3.5 py-2 text-[11px] ${
              report.isWeightingConfigured
                ? 'border-[var(--color-border)] bg-[var(--color-surf-2)]/60 text-[var(--color-txt-2)] print:border-slate-300 print:bg-slate-50'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200'
            }`}
          >
            <div>
              <strong className="text-[var(--color-txt)]">
                Weighting System Applied:
              </strong>{' '}
              {report.weightingLabel}
            </div>
            <span className="font-mono text-[10.5px]">
              Pass Threshold: ≥{' '}
              {formatScore(scaleFrom20(report.passThresholdOn20, scale))}/
              {maxDenom}
            </span>
          </div>

          {/* Academic Subject Performance Ledger */}
          <section className="mt-4 overflow-x-auto rounded-[6px] border border-[var(--color-border)] print:border-slate-500">
            {report.subjects.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[var(--color-muted)]">
                No marks have been recorded for {report.studentName} in{' '}
                {periodTitle} ({report.academicYear}) yet.
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-[12px]">
                <thead className="bg-[var(--color-brand-bar)] text-[10px] font-bold uppercase tracking-wider text-white print:bg-slate-900">
                  <tr>
                    <th className="px-3 py-2.5">Subject &amp; Instructor</th>
                    <th className="px-2 py-2.5 text-right">Max</th>
                    {periodMode === 'term' && (
                      <>
                        <th className="px-2 py-2.5 text-right">Seq 1</th>
                        <th className="px-2 py-2.5 text-right">Seq 2</th>
                      </>
                    )}
                    {periodMode === 'annual' && (
                      <>
                        <th className="px-2 py-2.5 text-right">T1</th>
                        <th className="px-2 py-2.5 text-right">T2</th>
                        <th className="px-2 py-2.5 text-right">T3</th>
                      </>
                    )}
                    <th className="px-2 py-2.5 text-right">
                      {periodMode === 'sequence'
                        ? `Mark (/${maxDenom})`
                        : `Avg (/${maxDenom})`}
                    </th>
                    <th className="px-2 py-2.5 text-center">Wt</th>
                    <th className="px-2 py-2.5 text-right">Weighted</th>
                    <th className="px-2 py-2.5 text-center">Grade</th>
                    {report.rank !== null && (
                      <>
                        <th className="px-2 py-2.5 text-center">Pos</th>
                        <th className="px-2 py-2.5 text-right">Class Avg</th>
                      </>
                    )}
                    <th className="px-2.5 py-2.5">Appreciation / Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] print:divide-slate-300">
                  {report.subjects.map((sub, idx) => {
                    const shownScore = scaleFrom20(sub.scoreOn20, scale);
                    const shownWeighted = scaleFrom20(sub.weightedScore, scale);
                    const shownClassAvg =
                      sub.classAvgOn20 !== null
                        ? scaleFrom20(sub.classAvgOn20, scale)
                        : null;

                    return (
                      <tr
                        key={sub.subject}
                        className={
                          idx % 2 === 1
                            ? 'bg-[var(--color-surf-2)]/35 print:bg-slate-50/70'
                            : ''
                        }
                      >
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-[var(--color-txt)] print:text-slate-950">
                            {sub.subject}
                          </div>
                          <div className="text-[10px] text-[var(--color-muted)]">
                            {[sub.category, sub.teacherName]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono-num text-[var(--color-muted)]">
                          {sub.rawMaxScore ?? maxDenom}
                        </td>
                        {periodMode === 'term' && (
                          <>
                            <td className="px-2 py-2.5 text-right font-mono-num text-[var(--color-txt-2)]">
                              {sub.seq1On20 !== null
                                ? formatScore(scaleFrom20(sub.seq1On20, scale))
                                : '—'}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono-num text-[var(--color-txt-2)]">
                              {sub.seq2On20 !== null
                                ? formatScore(scaleFrom20(sub.seq2On20, scale))
                                : '—'}
                            </td>
                          </>
                        )}
                        {periodMode === 'annual' && (
                          <>
                            <td className="px-2 py-2.5 text-right font-mono-num text-[var(--color-txt-2)]">
                              {sub.term1On20 !== null
                                ? formatScore(scaleFrom20(sub.term1On20, scale))
                                : '—'}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono-num text-[var(--color-txt-2)]">
                              {sub.term2On20 !== null
                                ? formatScore(scaleFrom20(sub.term2On20, scale))
                                : '—'}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono-num text-[var(--color-txt-2)]">
                              {sub.term3On20 !== null
                                ? formatScore(scaleFrom20(sub.term3On20, scale))
                                : '—'}
                            </td>
                          </>
                        )}
                        <td
                          className={`px-2 py-2.5 text-right font-mono-num font-bold ${
                            sub.passed
                              ? 'text-[var(--color-txt)] print:text-slate-950'
                              : 'text-rose-600 dark:text-rose-400 print:text-rose-700'
                          }`}
                        >
                          {formatScore(shownScore)}
                        </td>
                        <td className="px-2 py-2.5 text-center font-mono-num text-[var(--color-txt-2)]">
                          {formatScore(sub.coefficient)}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono-num font-semibold text-[var(--color-txt-2)]">
                          {formatScore(shownWeighted)}
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <span
                            className={`inline-flex min-w-[24px] justify-center rounded border px-1.5 py-0.5 text-[11px] font-bold ${gradeToneClasses(
                              sub.tone,
                            )}`}
                          >
                            {sub.grade}
                          </span>
                        </td>
                        {report.rank !== null && (
                          <>
                            <td className="px-2 py-2.5 text-center font-mono-num text-[var(--color-txt-2)]">
                              {sub.subjectRank !== null
                                ? formatOrdinal(sub.subjectRank)
                                : '—'}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono-num text-[var(--color-txt-2)]">
                              {shownClassAvg !== null
                                ? formatScore(shownClassAvg)
                                : '—'}
                            </td>
                          </>
                        )}
                        <td className="px-2.5 py-2.5 text-[11.5px] italic text-[var(--color-txt-2)]">
                          {sub.teacherRemark || sub.appreciation}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t-2 border-[var(--color-primary)]/40 bg-[var(--color-surf-2)]/90 font-bold print:border-slate-900 print:bg-slate-100">
                  <tr>
                    <td
                      className="px-3 py-2.5 uppercase tracking-wide text-[var(--color-txt)]"
                      colSpan={2}
                    >
                      Grand Total ({report.subjects.length} Subjects)
                    </td>
                    {periodMode === 'term' && <td colSpan={2} />}
                    {periodMode === 'annual' && <td colSpan={3} />}
                    <td className="px-2 py-2.5 text-right font-mono-num text-[13px] text-[var(--color-primary)] print:text-slate-950">
                      {formatScore(displayAvg)} / {maxDenom}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono-num">
                      {formatScore(report.totalCoefficient)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono-num">
                      {formatScore(scaleFrom20(report.totalWeightedScore, scale))}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <span
                        className={`inline-flex rounded border px-1.5 py-0.5 text-[11px] font-bold ${gradeToneClasses(
                          report.tone,
                        )}`}
                      >
                        {report.grade}
                      </span>
                    </td>
                    {report.rank !== null && (
                      <>
                        <td className="px-2 py-2.5 text-center font-mono-num">
                          {formatOrdinal(report.rank)}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono-num">
                          {benchmarkAvg !== null
                            ? formatScore(scaleFrom20(benchmarkAvg, scale))
                            : '—'}
                        </td>
                      </>
                    )}
                    <td className="px-2.5 py-2.5 text-[11px]">
                      {report.standing}
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}
          </section>

          {/* Summary Ledger: Benchmarks · Attendance · Council Decision */}
          <section className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/40 p-3.5 print:border-slate-400 print:bg-white">
              <h4 className="border-b border-[var(--color-border)] pb-1.5 text-[10px] font-bold uppercase tracking-widest text-[var(--color-muted)]">
                Class Benchmarks
              </h4>
              <dl className="mt-2 space-y-1.5 text-[11.5px]">
                <div className="flex justify-between">
                  <dt className="text-[var(--color-txt-2)]">Subjects Passed</dt>
                  <dd className="font-mono-num font-bold text-[var(--color-txt)]">
                    {report.subjectsPassed} / {report.subjects.length}
                  </dd>
                </div>
                {benchmarkAvg !== null && (
                  <>
                    <div className="flex justify-between">
                      <dt className="text-[var(--color-txt-2)]">Class Average</dt>
                      <dd className="font-mono-num font-semibold text-[var(--color-txt)]">
                        {formatScore(scaleFrom20(benchmarkAvg, scale))} /{' '}
                        {maxDenom}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[var(--color-txt-2)]">
                        Class High / Low
                      </dt>
                      <dd className="font-mono-num font-semibold text-[var(--color-txt)]">
                        {formatScore(scaleFrom20(benchmarkHigh ?? 0, scale))} /{' '}
                        {formatScore(scaleFrom20(benchmarkLow ?? 0, scale))}
                      </dd>
                    </div>
                  </>
                )}
                <div className="flex justify-between">
                  <dt className="text-[var(--color-txt-2)]">Percentage</dt>
                  <dd className="font-mono-num font-semibold text-[var(--color-txt)]">
                    {formatScore(report.averagePct)}%
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/40 p-3.5 print:border-slate-400 print:bg-white">
              <h4 className="border-b border-[var(--color-border)] pb-1.5 text-[10px] font-bold uppercase tracking-widest text-[var(--color-muted)]">
                Attendance &amp; Discipline
              </h4>
              <dl className="mt-2 space-y-1.5 text-[11.5px]">
                <div className="flex justify-between">
                  <dt className="text-[var(--color-txt-2)]">Days Present</dt>
                  <dd className="font-mono-num font-bold text-[var(--color-txt)]">
                    {report.attendance.present}
                    {report.attendance.late > 0
                      ? ` (+${report.attendance.late} late)`
                      : ''}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-txt-2)]">Days Absent</dt>
                  <dd className="font-mono-num text-[var(--color-txt)]">
                    {report.attendance.absent} unexcused ·{' '}
                    {report.attendance.excused} excused
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-txt-2)]">Attendance Rate</dt>
                  <dd className="font-mono-num font-semibold text-[var(--color-txt)]">
                    {report.attendance.total > 0
                      ? `${report.attendance.ratePct}%`
                      : 'No records'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-txt-2)]">Conduct</dt>
                  <dd className="font-semibold text-[var(--color-txt)]">
                    {activeConduct}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/40 p-3.5 print:border-slate-400 print:bg-white">
              <h4 className="border-b border-[var(--color-border)] pb-1.5 text-[10px] font-bold uppercase tracking-widest text-[var(--color-muted)]">
                Academic Council Decision
              </h4>
              <div className="mt-2 space-y-2 text-[11.5px]">
                <div>
                  <span className="text-[10.5px] text-[var(--color-txt-2)]">
                    Official Standing:
                  </span>
                  <div className="mt-1">
                    <span
                      className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-bold ${gradeToneClasses(
                        report.tone,
                      )}`}
                    >
                      {report.standing}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-2">
                  <span className="text-[var(--color-txt-2)]">
                    Progression
                  </span>
                  <span className="font-bold text-[var(--color-txt)]">
                    {activePromotion}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Official Comments, Signatures & Institutional Stamp Box */}
          <section className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-[6px] border border-[var(--color-border)] p-3.5 print:border-slate-400">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-muted)]">
                  Class Master&apos;s Observation
                </div>
                <p className="mt-1.5 font-serif text-[12px] leading-relaxed text-[var(--color-txt)] print:text-slate-900">
                  {report.record?.class_master_remark || autoClassMasterComment}
                </p>
              </div>
              <div className="mt-7 border-t border-dashed border-[var(--color-border)] pt-2 text-[10px] text-[var(--color-muted)]">
                {report.record?.class_teacher_name || report.classTeacherName
                  ? `${report.record?.class_teacher_name || report.classTeacherName} · Signature & Date`
                  : 'Class Teacher Signature & Date'}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-[6px] border border-[var(--color-border)] p-3.5 print:border-slate-400">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-muted)]">
                  Head of Institution / Principal
                </div>
                <p className="mt-1.5 font-serif text-[12px] leading-relaxed text-[var(--color-txt)] print:text-slate-900">
                  {report.record?.principal_remark ||
                    (report.passed
                      ? 'Commendable academic progress. Continue striving for distinction.'
                      : 'Parent consultation advised to establish a structured revision plan.')}
                </p>
              </div>
              <div className="mt-4 flex items-end justify-between gap-2">
                <div className="flex-1 border-t border-dashed border-[var(--color-border)] pt-2 text-[10px] text-[var(--color-muted)]">
                  Director&apos;s Signature
                </div>
                <div className="flex h-12 w-20 items-center justify-center rounded border border-dashed border-[var(--color-border)] text-center text-[8.5px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                  Official Stamp
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-[6px] border border-[var(--color-border)] p-3.5 print:border-slate-400">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-muted)]">
                  Parent / Guardian Visa
                </div>
                <p className="mt-1.5 text-[11.5px] italic text-[var(--color-muted)]">
                  Reviewed and acknowledged with student.
                </p>
              </div>
              <div className="mt-7 border-t border-dashed border-[var(--color-border)] pt-2 text-[10px] text-[var(--color-muted)]">
                Parent / Guardian Signature &amp; Date
              </div>
            </div>
          </section>

          {/* Document Verification & Grading Key Footer */}
          <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-double border-[var(--color-border)] pt-3 text-[10px] text-[var(--color-muted)] print:border-slate-400">
            <div>
              <strong>Grading Key (/20):</strong> A (16–20 Excellent) · B
              (14–15.99 Very Good) · C (12–13.99 Good) · D (10–11.99 Fair) · E
              (8–9.99 Weak) · F (&lt;8 Support)
            </div>
            <div className="font-mono">
              Ref: {serialNo}
              {report.record?.published_by_name
                ? ` · Released by ${report.record.published_by_name}`
                : ''}
            </div>
          </footer>
        </div>
      </div>

      {/* Audit & Amendment History Drawer */}
      <Drawer
        open={auditDrawerOpen}
        onClose={() => setAuditDrawerOpen(false)}
        title="Report Card Audit & Amendment Log"
        subtitle={`${report.studentName} · ${periodTitle} (${report.academicYear})`}
      >
        <ActivityLogList
          entries={auditLogs}
          emptyMessage="This report card is still in draft state. Approvals, official publication snapshots, and formal amendments will appear here."
        />
      </Drawer>

      {/* Mobile Bottom Sheet for Secondary Actions */}
      <BottomSheet
        open={mobileActionsOpen}
        onClose={() => setMobileActionsOpen(false)}
        title="Report Card Actions"
        subtitle={`${report.studentName} · ${serialNo}`}
      >
        <div className="space-y-2.5">
          {onDownloadPdf && (
            <button
              type="button"
              onClick={() => {
                setMobileActionsOpen(false);
                void onDownloadPdf();
              }}
              className="flex w-full items-center justify-between rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-4 py-3 text-[13px] font-semibold text-[var(--color-txt)]"
            >
              <span>Download Official A4 PDF</span>
              <AppIcon name="download" size={16} />
            </button>
          )}
          {onPrint && (
            <button
              type="button"
              onClick={() => {
                setMobileActionsOpen(false);
                onPrint();
              }}
              className="flex w-full items-center justify-between rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-4 py-3 text-[13px] font-semibold text-[var(--color-txt)]"
            >
              <span>{isReleased ? 'Reprint Report Card' : 'Print Preview'}</span>
              <AppIcon name="fileText" size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMobileActionsOpen(false);
              setAuditDrawerOpen(true);
            }}
            className="flex w-full items-center justify-between rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-4 py-3 text-[13px] font-semibold text-[var(--color-txt)]"
          >
            <span>View Approval &amp; Amendment Log ({auditLogs.length})</span>
            <AppIcon name="clock" size={16} />
          </button>
        </div>
      </BottomSheet>
    </article>
  );
}
