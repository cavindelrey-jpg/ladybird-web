import { useMemo, useState } from 'react';
import { AppIcon } from '../icons/NavIcons';
import { BRAND } from '../../config/brand';
import { downloadExcelWorkbook } from '../../lib/excelUtils';
import {
  formatOrdinal,
  formatScore,
  getPeriodShortLabel,
  type GradeScale,
} from '../../lib/academicAnalytics';
import {
  DEFAULT_CLASS_DIFFICULTY_LEVELS,
  getDefaultDifficultyMap,
  type ClassDifficultyLevelSpec,
  type DifficultyCoefficientMap,
  type SchoolPowerRankingResult,
} from '../../lib/powerRanking';
import { TiltCard, ArrowRelay } from '../ui/MicroInteractions';
import { Drawer, FilterChip, RangeSlider } from '../ui/RefinedPrimitives';

interface PowerRankingPanelProps {
  result: SchoolPowerRankingResult;
  scale: GradeScale;
  canTuneCoefficients?: boolean;
  onUpdateCoefficients?: (next: DifficultyCoefficientMap) => void;
  onOpenStudentReport?: (studentId: string, classLevel: string) => void;
}

export function PowerRankingPanel({
  result,
  scale,
  canTuneCoefficients = false,
  onUpdateCoefficients,
  onOpenStudentReport,
}: PowerRankingPanelProps) {
  const [divisionFilter, setDivisionFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [minPowerFilter, setMinPowerFilter] = useState(0);
  const [tunerOpen, setTunerOpen] = useState(false);
  const [draftCoeffs, setDraftCoeffs] = useState<DifficultyCoefficientMap>(
    result.coefficientsUsed,
  );

  const divisions = useMemo(
    () =>
      Array.from(new Set(result.students.map((s) => s.division))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [result.students],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return result.students.filter((st) => {
      if (divisionFilter !== 'All' && st.division !== divisionFilter) {
        return false;
      }
      if (st.powerScore < minPowerFilter) return false;
      if (q) {
        const hay = `${st.studentName} ${st.classLevel} ${st.matricule}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [result.students, divisionFilter, minPowerFilter, search]);

  const handleExportAwardsExcel = () => {
    const headers = [
      'School Power Rank',
      'Student Name',
      'Matricule',
      'Class Level',
      'Division',
      'Raw Avg (/20)',
      'Class Difficulty Coeff',
      'Power-Rank Index',
      'Class Rank',
      'Division Rank',
      'Award Tier',
    ];
    const rows = filtered.map((s) => [
      formatOrdinal(s.schoolPowerRank),
      s.studentName,
      s.matricule,
      s.classLevel,
      s.division,
      s.rawAverageOn20,
      s.difficultyCoefficient,
      s.powerScore,
      s.classRank !== null ? `${formatOrdinal(s.classRank)}/${s.classSize}` : '—',
      formatOrdinal(s.divisionRank),
      s.awardTier,
    ]);
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_PowerRanking_Awards_${getPeriodShortLabel(
        result.periodKey,
      )}_${result.academicYear}.xlsx`,
      'PowerRanking',
      headers,
      rows,
    );
  };

  const openTuner = () => {
    setDraftCoeffs({ ...result.coefficientsUsed });
    setTunerOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Header Explanation + Controls */}
      <section className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="mi-brackets text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
              End-of-Year Academic Awards
            </span>
            <h2 className="mt-1 text-[18px] font-bold text-[var(--color-txt)]">
              School-Wide Academic Power-Ranking System
            </h2>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--color-txt-2)]">
              Fair cross-level awards ranking using{' '}
              <strong>Power Index = Weighted Average (/20) × Class Difficulty Coefficient</strong>.
              For example, an <strong>18.00/20 in Lower Sixth (×1.15 = 20.70)</strong>{' '}
              ranks above a <strong>19.00/20 in Form 1 (×0.88 = 16.72)</strong> to
              reflect true academic rigor across divisions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canTuneCoefficients && onUpdateCoefficients && (
              <button
                type="button"
                onClick={openTuner}
                className="mi-square-pill inline-flex h-9 items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 text-[12px] font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-3)]"
              >
                <AppIcon name="settings" size={14} />
                <span>Class Difficulty Coefficients</span>
              </button>
            )}
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportAwardsExcel}
              className="mi-square-pill inline-flex h-9 items-center gap-1.5 px-3.5 text-[12px] font-semibold disabled:opacity-45"
              style={{
                backgroundColor: 'var(--color-btn-primary)',
                color: 'var(--color-btn-primary-ink)',
              }}
            >
              <AppIcon name="download" size={14} />
              <span>Export Awards Sheet (.xlsx)</span>
            </button>
          </div>
        </div>
      </section>

      {/* Top 3 School Dux Podium */}
      {result.top3Overall.length > 0 && (
        <section className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {result.top3Overall.slice(0, 3).map((st) => {
            const medalTone =
              st.schoolPowerRank === 1
                ? 'border-amber-400/60 bg-amber-500/8'
                : st.schoolPowerRank === 2
                  ? 'border-slate-400/50 bg-slate-500/8'
                  : 'border-orange-500/40 bg-orange-500/8';
            return (
              <TiltCard
                key={st.studentId}
                className={`rounded-[14px] border p-4 ${medalTone}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-full bg-[var(--color-brand-bar)] px-2.5 py-0.5 font-mono-num text-[11px] font-bold text-white">
                    {formatOrdinal(st.schoolPowerRank)} · {st.awardTier}
                  </span>
                  <span className="font-mono-num text-[11px] font-semibold text-[var(--color-txt-2)]">
                    ×{st.difficultyCoefficient.toFixed(2)}
                  </span>
                </div>
                <div className="mt-3 text-[16px] font-bold text-[var(--color-txt)]">
                  {st.studentName}
                </div>
                <div className="text-[12px] text-[var(--color-txt-2)]">
                  {st.classLevel} · {st.division}
                </div>
                <div className="mt-3 flex items-baseline justify-between border-t border-[var(--color-border)] pt-2.5">
                  <div>
                    <div className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
                      Power Index
                    </div>
                    <div className="font-mono-num text-[20px] font-bold text-[var(--color-primary)]">
                      {formatScore(st.powerScore)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
                      Raw Avg
                    </div>
                    <div className="font-mono-num text-[14px] font-semibold text-[var(--color-txt)]">
                      {formatScore(
                        scale === '100'
                          ? st.rawAverageOn20 * 5
                          : st.rawAverageOn20,
                      )}
                      /{scale === '100' ? '100' : '20'}
                    </div>
                  </div>
                </div>
                {onOpenStudentReport && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenStudentReport(st.studentId, st.classLevel)
                    }
                    className="mt-2.5 text-[11.5px] font-semibold text-[var(--color-primary)]"
                  >
                    <ArrowRelay>Open Official Report Card</ArrowRelay>
                  </button>
                )}
              </TiltCard>
            );
          })}
        </section>
      )}

      {/* Division Champions Strip */}
      {result.divisionChampions.length > 0 && (
        <section className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <h3 className="mb-2.5 text-[13.5px] font-bold text-[var(--color-txt)]">
            Division Champions
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {result.divisionChampions.map((dc) => (
              <div
                key={dc.division}
                className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/65 p-3"
              >
                <div className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--color-muted)]">
                  {dc.division}
                </div>
                <div className="mt-1 truncate text-[13px] font-bold text-[var(--color-txt)]">
                  {dc.students.map((s) => s.studentName).join(' & ')}
                </div>
                <div className="mt-0.5 flex items-center justify-between text-[11.5px] text-[var(--color-txt-2)]">
                  <span>{dc.students[0]?.classLevel}</span>
                  <span className="font-mono-num font-bold text-[var(--color-primary)]">
                    Idx {formatScore(dc.powerScore)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filter Chips + Range Slider + Complete Leaderboard */}
      <section className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-sm)]">
        <div className="space-y-3 border-b border-[var(--color-border)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <FilterChip
                label="All Divisions"
                active={divisionFilter === 'All'}
                count={result.totalRanked}
                onClick={() => setDivisionFilter('All')}
              />
              {divisions.map((div) => (
                <FilterChip
                  key={div}
                  label={div}
                  active={divisionFilter === div}
                  count={result.students.filter((s) => s.division === div).length}
                  onClick={() => setDivisionFilter(div)}
                />
              ))}
            </div>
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
                placeholder="Search student or class…"
                className="h-8 w-52 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] pr-3 pl-8 text-[12px] text-[var(--color-txt)] outline-none"
              />
            </div>
          </div>

          <div className="max-w-xs">
            <RangeSlider
              label="Minimum Power-Rank Index Filter"
              value={minPowerFilter}
              min={0}
              max={Math.max(20, Math.ceil(result.highestPowerScore))}
              step={0.5}
              onChange={setMinPowerFilter}
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[var(--color-muted)]">
            No assessed students match the selected power-ranking filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead className="bg-[var(--color-surf-2)] text-[10.5px] font-bold uppercase tracking-wide text-[var(--color-txt-2)]">
                <tr className="border-b border-[var(--color-border)]">
                  <th className="px-3 py-2.5">Power Rank</th>
                  <th className="px-3 py-2.5">Student</th>
                  <th className="px-3 py-2.5">Class &amp; Division</th>
                  <th className="px-2.5 py-2.5 text-right">Raw Avg (/20)</th>
                  <th className="px-2.5 py-2.5 text-center">Class Coeff</th>
                  <th className="px-2.5 py-2.5 text-right">Power Index</th>
                  <th className="px-2.5 py-2.5 text-center">Class Pos</th>
                  <th className="px-3 py-2.5">End-of-Year Award</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filtered.map((st) => (
                  <tr
                    key={st.studentId}
                    className="transition-colors hover:bg-[var(--color-surf-2)]/50"
                  >
                    <td className="px-3 py-2.5 font-mono-num font-bold text-[var(--color-primary)]">
                      {formatOrdinal(st.schoolPowerRank)}
                    </td>
                    <td className="px-3 py-2.5">
                      {onOpenStudentReport ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenStudentReport(st.studentId, st.classLevel)
                          }
                          className="mi-pen-underline text-left font-semibold text-[var(--color-txt)]"
                        >
                          {st.studentName}
                        </button>
                      ) : (
                        <span className="font-semibold text-[var(--color-txt)]">
                          {st.studentName}
                        </span>
                      )}
                      {st.matricule && (
                        <div className="font-mono text-[10.5px] text-[var(--color-muted)]">
                          {st.matricule}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[var(--color-txt)]">
                        {st.classLevel}
                      </div>
                      <div className="text-[10.5px] text-[var(--color-muted)]">
                        {st.division}
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono-num font-semibold text-[var(--color-txt)]">
                      {formatScore(st.rawAverageOn20)}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono-num text-[var(--color-txt-2)]">
                      ×{st.difficultyCoefficient.toFixed(2)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono-num text-[13px] font-bold text-[var(--color-primary)]">
                      {formatScore(st.powerScore)}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono-num text-[var(--color-txt-2)]">
                      {st.classRank !== null
                        ? `${formatOrdinal(st.classRank)}/${st.classSize}`
                        : '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex rounded-full border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-txt)]">
                        {st.awardTier}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Class Difficulty Coefficient Calibration Drawer */}
      <Drawer
        open={tunerOpen}
        onClose={() => setTunerOpen(false)}
        title="Class-Level Difficulty Coefficients"
        subtitle="Calibrate relative academic rigor applied consistently across the school for End-of-Year Power Rankings."
        footer={
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setDraftCoeffs(getDefaultDifficultyMap())}
              className="rounded-[8px] border border-[var(--color-border)] px-3 py-1.5 text-[12px] font-semibold text-[var(--color-txt-2)] hover:text-[var(--color-txt)]"
            >
              Reset Standard Scale
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateCoefficients?.(draftCoeffs);
                setTunerOpen(false);
              }}
              className="rounded-[8px] px-4 py-1.5 text-[12px] font-bold"
              style={{
                backgroundColor: 'var(--color-shell-accent)',
                color: 'var(--color-shell-accent-ink)',
              }}
            >
              Apply School-Wide
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-primary-bg)]/50 p-3 text-[11.5px] text-[var(--color-txt)]">
            <strong>Live Benchmark Check:</strong> Form 1 (19/20) ={' '}
            <strong className="font-mono-num">
              {(19 * draftCoeffs.form_1).toFixed(2)}
            </strong>{' '}
            vs Lower Sixth (18/20) ={' '}
            <strong className="font-mono-num">
              {(18 * draftCoeffs.lower_sixth).toFixed(2)}
            </strong>
          </div>

          {DEFAULT_CLASS_DIFFICULTY_LEVELS.map(
            (spec: ClassDifficultyLevelSpec) => (
              <RangeSlider
                key={spec.key}
                label={`${spec.label} (${spec.division})`}
                value={draftCoeffs[spec.key]}
                min={0.65}
                max={1.4}
                step={0.01}
                unit="×"
                helper={spec.rationale}
                onChange={(val) =>
                  setDraftCoeffs((prev) => ({ ...prev, [spec.key]: val }))
                }
              />
            ),
          )}
        </div>
      </Drawer>
    </div>
  );
}
