import { useMemo, useState } from 'react';
import { AppIcon } from '../icons/NavIcons';
import { BRAND } from '../../config/brand';
import { downloadExcelWorkbook } from '../../lib/excelUtils';
import {
  formatOrdinal,
  formatScore,
  getPeriodShortLabel,
  scaleFrom20,
  type ClassAnalyticsBundle,
  type GradeScale,
  type StudentReportData,
} from '../../lib/academicAnalytics';
import { gradeToneClasses } from './OfficialReportCard';

interface ClassBroadsheetTableProps {
  bundle: ClassAnalyticsBundle;
  scale: GradeScale;
  canApproveOrPublish?: boolean;
  canConfigureWeighting?: boolean;
  approving?: boolean;
  publishing?: boolean;
  generatingBundlePdf?: boolean;
  onOpenReportCard: (studentId: string) => void;
  onOpenWeightingConfig?: () => void;
  onApproveAll?: () => void;
  onPublishAll?: () => void;
  onDownloadBundlePdf?: () => void;
  onBatchPrint?: () => void;
}

type StandingFilter =
  | 'all'
  | 'honour'
  | 'passed'
  | 'at_risk'
  | 'incomplete'
  | 'published';
type SortMode = 'rank' | 'name' | 'delta';

export function ClassBroadsheetTable({
  bundle,
  scale,
  canApproveOrPublish = false,
  canConfigureWeighting = false,
  approving = false,
  publishing = false,
  generatingBundlePdf = false,
  onOpenReportCard,
  onOpenWeightingConfig,
  onApproveAll,
  onPublishAll,
  onDownloadBundlePdf,
  onBatchPrint,
}: ClassBroadsheetTableProps) {
  const [search, setSearch] = useState('');
  const [standingFilter, setStandingFilter] = useState<StandingFilter>('all');
  const [sortBy, setSortBy] = useState<SortMode>('rank');

  const maxDenom = scale === '100' ? 100 : 20;

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = bundle.students.filter((st) => {
      if (q) {
        const hay = `${st.studentName} ${st.matricule}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (standingFilter === 'honour') return st.isHonourRoll;
      if (standingFilter === 'passed') return st.passed;
      if (standingFilter === 'at_risk') return st.isAtRisk;
      if (standingFilter === 'incomplete') return !st.isComplete;
      if (standingFilter === 'published') {
        return (
          st.workflowStatus === 'published' || st.workflowStatus === 'amended'
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.studentName.localeCompare(b.studentName);
      if (sortBy === 'delta') {
        return (b.deltaOn20 ?? -999) - (a.deltaOn20 ?? -999);
      }
      if (a.rank !== null && b.rank !== null) {
        return a.rank - b.rank || a.studentName.localeCompare(b.studentName);
      }
      if (a.rank !== null) return -1;
      if (b.rank !== null) return 1;
      return a.studentName.localeCompare(b.studentName);
    });
  }, [bundle.students, search, standingFilter, sortBy]);

  const handleExportBroadsheet = () => {
    const subjects = bundle.subjectNames;
    const headers = [
      'Rank',
      'Student Name',
      'Matricule',
      ...subjects.map((s) => `${s} (/${maxDenom})`),
      'Total Weight',
      'Weighted Total',
      `Average (/${maxDenom})`,
      'Average (%)',
      'Grade',
      'Standing',
      'Completeness',
      'Workflow Status',
    ];

    const rows = filteredStudents.map((st: StudentReportData) => {
      const scoreBySubj = new Map(
        st.subjects.map((s) => [s.subject, scaleFrom20(s.scoreOn20, scale)]),
      );
      return [
        st.rank !== null ? formatOrdinal(st.rank) : '—',
        st.studentName,
        st.matricule || '',
        ...subjects.map((sub) => {
          const val = scoreBySubj.get(sub);
          return val !== undefined ? val : '';
        }),
        st.totalCoefficient,
        scaleFrom20(st.totalWeightedScore, scale),
        st.subjects.length > 0 ? scaleFrom20(st.averageOn20, scale) : '',
        st.subjects.length > 0 ? st.averagePct : '',
        st.subjects.length > 0 ? st.grade : '—',
        st.standing,
        st.isComplete ? 'Complete' : `Incomplete (${st.missingSubjects.join(', ') || 'check config'})`,
        st.workflowStatus.toUpperCase(),
      ];
    });

    const subjAvgMap = new Map(
      bundle.subjectAnalytics.map((sa) => [
        sa.subject,
        scaleFrom20(sa.averageOn20, scale),
      ]),
    );
    rows.push([
      'AVG',
      `CLASS AVERAGE (${bundle.classLevel})`,
      bundle.weightingConfig.profileName,
      ...subjects.map((sub) => subjAvgMap.get(sub) ?? ''),
      '',
      '',
      scaleFrom20(bundle.metrics.averageOn20, scale),
      bundle.metrics.averagePct,
      '',
      `Pass Rate: ${bundle.metrics.passRatePct}%`,
      '',
      '',
    ]);

    const safeClass = bundle.classLevel.replace(/\s+/g, '_') || 'Class';
    const safePeriod = getPeriodShortLabel(bundle.periodKey).replace(/\s+/g, '_');
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Broadsheet_${safeClass}_${safePeriod}_${bundle.academicYear}.xlsx`,
      'Broadsheet',
      headers,
      rows,
    );
  };

  return (
    <section className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-sm)]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <AppIcon
              name="search"
              size={14}
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[var(--color-muted)]"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student or matricule…"
              className="h-8 w-52 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] pr-3 pl-8 text-[12px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <select
            aria-label="Filter by academic standing"
            value={standingFilter}
            onChange={(e) => setStandingFilter(e.target.value as StandingFilter)}
            className="h-8 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 text-[12px] text-[var(--color-txt)] outline-none"
          >
            <option value="all">All Students ({bundle.students.length})</option>
            <option value="honour">
              Honour Roll ({bundle.metrics.honourRollCount})
            </option>
            <option value="passed">Passed ({bundle.metrics.passCount})</option>
            <option value="at_risk">
              At-Risk ({bundle.metrics.atRiskCount})
            </option>
            <option value="incomplete">
              Incomplete ({bundle.validationSummary.incompleteCount})
            </option>
            <option value="published">
              Published ({bundle.validationSummary.publishedCount})
            </option>
          </select>

          <select
            aria-label="Sort broadsheet"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
            className="h-8 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 text-[12px] text-[var(--color-txt)] outline-none"
          >
            <option value="rank">Sort by Rank</option>
            <option value="name">Sort by Name</option>
            <option value="delta">Sort by Most Improved</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canConfigureWeighting && onOpenWeightingConfig && (
            <button
              type="button"
              onClick={onOpenWeightingConfig}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 text-[12px] font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-3)]"
            >
              <AppIcon name="settings" size={13} />
              <span>Class Weighting</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportBroadsheet}
            disabled={bundle.students.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 text-[12px] font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-3)] disabled:opacity-45"
          >
            <AppIcon name="download" size={13} />
            <span>Export Broadsheet (.xlsx)</span>
          </button>
          {onDownloadBundlePdf && (
            <button
              type="button"
              onClick={onDownloadBundlePdf}
              disabled={generatingBundlePdf || bundle.metrics.evaluatedStudents === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 text-[12px] font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-3)] disabled:opacity-45"
            >
              <AppIcon name="download" size={13} />
              <span>
                {generatingBundlePdf ? 'Building PDF Bundle…' : 'Class PDF Bundle'}
              </span>
            </button>
          )}
          {onBatchPrint && (
            <button
              type="button"
              onClick={onBatchPrint}
              disabled={bundle.metrics.evaluatedStudents === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 text-[12px] font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-3)] disabled:opacity-45"
            >
              <AppIcon name="fileText" size={13} />
              <span>Print All Cards</span>
            </button>
          )}
          {canApproveOrPublish && onApproveAll && (
            <button
              type="button"
              onClick={onApproveAll}
              disabled={approving || !bundle.validationSummary.canApproveAny}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-blue-500/40 bg-blue-500/12 px-3 text-[12px] font-semibold text-blue-700 disabled:opacity-45 dark:text-blue-300"
            >
              <AppIcon name="check" size={13} />
              <span>{approving ? 'Approving…' : 'Approve Validated'}</span>
            </button>
          )}
          {canApproveOrPublish && onPublishAll && (
            <button
              type="button"
              onClick={onPublishAll}
              disabled={publishing || !bundle.validationSummary.canPublishAny}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-semibold disabled:opacity-45"
              style={{
                backgroundColor: 'var(--color-shell-accent)',
                color: 'var(--color-shell-accent-ink)',
              }}
            >
              <AppIcon name="checkCircle" size={13} />
              <span>{publishing ? 'Publishing…' : 'Publish Approved'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Broadsheet Table */}
      {filteredStudents.length === 0 ? (
        <div className="p-8 text-center text-[13px] text-[var(--color-muted)]">
          No students match the current filter.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead className="bg-[var(--color-surf-2)] text-[10.5px] font-bold uppercase tracking-wide text-[var(--color-txt-2)]">
              <tr className="border-b border-[var(--color-border)]">
                <th className="sticky left-0 z-10 bg-[var(--color-surf-2)] px-3 py-2.5">
                  Rank
                </th>
                <th className="px-3 py-2.5">Student</th>
                {bundle.subjectNames.map((subj) => {
                  const sa = bundle.subjectAnalytics.find(
                    (s) => s.subject === subj,
                  );
                  return (
                    <th
                      key={subj}
                      title={`${subj} (Weight ${sa?.coefficient ?? 1})`}
                      className="max-w-[110px] truncate px-2.5 py-2.5 text-right"
                    >
                      <div>{subj}</div>
                      <div className="text-[9.5px] font-normal text-[var(--color-muted)]">
                        Wt {formatScore(sa?.coefficient ?? 1)}
                      </div>
                    </th>
                  );
                })}
                <th className="px-2.5 py-2.5 text-right">Avg (/{maxDenom})</th>
                <th className="px-2 py-2.5 text-center">Grade</th>
                <th className="px-2.5 py-2.5">Workflow</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {filteredStudents.map((st) => {
                const subMap = new Map(st.subjects.map((s) => [s.subject, s]));
                const wfPill =
                  st.workflowStatus === 'amended'
                    ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : st.workflowStatus === 'published'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : st.workflowStatus === 'approved'
                        ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                        : st.isComplete
                          ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300';
                const wfLabel =
                  st.workflowStatus === 'amended'
                    ? `Amended v${st.record?.version_number ?? 2}`
                    : st.workflowStatus === 'published'
                      ? `Published v${st.record?.version_number ?? 1}`
                      : st.workflowStatus === 'approved'
                        ? 'Approved'
                        : st.isComplete
                          ? 'Validated'
                          : 'Incomplete';

                return (
                  <tr
                    key={st.studentId}
                    className="transition-colors hover:bg-[var(--color-surf-2)]/50"
                  >
                    <td className="sticky left-0 bg-[var(--color-surf)] px-3 py-2 font-mono-num font-bold text-[var(--color-txt)]">
                      {st.rank !== null ? formatOrdinal(st.rank) : '—'}
                    </td>
                    <td className="min-w-[160px] px-3 py-2">
                      <button
                        type="button"
                        onClick={() => onOpenReportCard(st.studentId)}
                        className="text-left font-semibold text-[var(--color-txt)] hover:text-[var(--color-primary)] hover:underline"
                      >
                        {st.studentName}
                      </button>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-[var(--color-muted)]">
                        {st.matricule && (
                          <span className="font-mono">{st.matricule}</span>
                        )}
                        {st.hasDriftFromPublished && (
                          <span className="rounded bg-amber-500/15 px-1 text-[9.5px] font-semibold text-amber-800 dark:text-amber-300">
                            Marks Changed
                          </span>
                        )}
                      </div>
                    </td>
                    {bundle.subjectNames.map((subj) => {
                      const item = subMap.get(subj);
                      return (
                        <td
                          key={subj}
                          className={`px-2.5 py-2 text-right font-mono-num ${
                            !item
                              ? 'text-[var(--color-muted)]'
                              : item.passed
                                ? 'font-medium text-[var(--color-txt)]'
                                : 'font-semibold text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {item
                            ? formatScore(scaleFrom20(item.scoreOn20, scale))
                            : '—'}
                        </td>
                      );
                    })}
                    <td className="px-2.5 py-2 text-right font-mono-num font-bold text-[var(--color-primary)]">
                      {st.subjects.length > 0
                        ? formatScore(scaleFrom20(st.averageOn20, scale))
                        : '—'}
                    </td>
                    <td className="px-2 py-2 text-center">
                      {st.subjects.length > 0 ? (
                        <span
                          className={`inline-flex rounded border px-1.5 py-0.5 text-[11px] font-bold ${gradeToneClasses(
                            st.tone,
                          )}`}
                        >
                          {st.grade}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-2.5 py-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${wfPill}`}
                      >
                        {wfLabel}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenReportCard(st.studentId)}
                        className="rounded-[7px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surf-3)]"
                      >
                        Report Card
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {bundle.metrics.evaluatedStudents > 0 && (
              <tfoot className="border-t-2 border-[var(--color-border)] bg-[var(--color-surf-2)]/80 font-bold">
                <tr>
                  <td className="px-3 py-2.5" colSpan={2}>
                    Class Subject Averages ({bundle.metrics.evaluatedStudents}{' '}
                    assessed)
                  </td>
                  {bundle.subjectNames.map((subj) => {
                    const sa = bundle.subjectAnalytics.find(
                      (s) => s.subject === subj,
                    );
                    return (
                      <td
                        key={subj}
                        className="px-2.5 py-2.5 text-right font-mono-num text-[var(--color-txt)]"
                      >
                        {sa
                          ? formatScore(scaleFrom20(sa.averageOn20, scale))
                          : '—'}
                      </td>
                    );
                  })}
                  <td className="px-2.5 py-2.5 text-right font-mono-num text-[var(--color-primary)]">
                    {formatScore(scaleFrom20(bundle.metrics.averageOn20, scale))}
                  </td>
                  <td className="px-2.5 py-2.5 text-center" colSpan={3}>
                    Pass: {formatScore(bundle.metrics.passRatePct)}% · Fail:{' '}
                    {formatScore(bundle.metrics.failRatePct)}%
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </section>
  );
}
