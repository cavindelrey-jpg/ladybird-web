import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppIcon } from "../icons/NavIcons";
import {
  runWithConcurrency,
  saveExtractedContentText,
  searchPastQuestionsInDatabase,
} from "../../api/libraryApi";
import {
  extractDocumentWithPagesFromUrl,
  rankPastQuestionResults,
  type ExtractedPage,
  type RankedSearchResult,
} from "../../lib/documentSearch";
import type { AcademicContent } from "../../types/models";

interface PastQuestionsSearchPanelProps {
  items: AcademicContent[];
  onOpenPaper?: (item: AcademicContent, page?: number | null) => void;
  onUseInExam?: (result: RankedSearchResult) => void;
  onUseQuestionsInExam?: (
    selected: { item: AcademicContent; text: string; page: number | null }[],
  ) => void;
  canIndexPapers?: boolean;
}

function highlightText(text: string, terms: string[]) {
  const cleanTerms = terms.filter((t) => t.trim().length >= 2);
  if (cleanTerms.length === 0) return text;
  const escaped = cleanTerms.map((t) =>
    t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark
        key={idx}
        className="rounded bg-amber-300/70 px-1 py-0.5 font-semibold text-slate-950"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export function PastQuestionsSearchPanel({
  items,
  onOpenPaper,
  onUseInExam,
  onUseQuestionsInExam,
  canIndexPapers = false,
}: PastQuestionsSearchPanelProps) {
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [boardFilter, setBoardFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");

  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<RankedSearchResult[]>([]);
  const [selectedMatches, setSelectedMatches] = useState<
    Record<string, { item: AcademicContent; text: string; page: number | null }>
  >({});

  const [textCache, setTextCache] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem("ladybird_pq_text_v1");
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });
  const [pagesCache, setPagesCache] = useState<Record<string, ExtractedPage[]>>(
    () => {
      try {
        const raw = localStorage.getItem("ladybird_pq_pages_v1");
        return raw ? (JSON.parse(raw) as Record<string, ExtractedPage[]>) : {};
      } catch {
        return {};
      }
    },
  );
  const [searchProgress, setSearchProgress] = useState<string | null>(null);
  const [indexingState, setIndexingState] = useState<{
    running: boolean;
    done: number;
    total: number;
  }>({ running: false, done: 0, total: 0 });

  const pastPapers = useMemo(
    () => items.filter((it) => !(it.tags ?? []).includes("__trashed__")),
    [items],
  );

  // Warm up localStorage / Supabase index in background as soon as papers load
  useEffect(() => {
    const unindexed = pastPapers.filter(
      (p) =>
        p.file_url &&
        !(p.extracted_text || textCache[p.id]) &&
        /\.(pdf|docx|txt)(\?|$)/i.test(p.file_url),
    );
    if (unindexed.length === 0) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void runWithConcurrency(unindexed, 3, async (doc) => {
        if (cancelled) return;
        const extracted = await extractDocumentWithPagesFromUrl(doc.file_url);
        if (cancelled || !extracted.text) return;
        setTextCache((prev) => {
          const next = { ...prev, [doc.id]: extracted.text };
          try {
            localStorage.setItem("ladybird_pq_text_v1", JSON.stringify(next));
          } catch {
            // ignore quota
          }
          return next;
        });
        setPagesCache((prev) => {
          const next = { ...prev, [doc.id]: extracted.pages };
          try {
            localStorage.setItem("ladybird_pq_pages_v1", JSON.stringify(next));
          } catch {
            // ignore quota
          }
          return next;
        });
        void saveExtractedContentText(doc.id, extracted.text, extracted.pages);
      });
    }, 400);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pastPapers]); // eslint-disable-line react-hooks/exhaustive-deps

  const filterOptions = useMemo(() => {
    const boards = new Set<string>();
    const levels = new Set<string>();
    const subjects = new Set<string>();
    const years = new Set<number>();
    for (const p of pastPapers) {
      if (p.exam_board) boards.add(p.exam_board);
      if (p.level) levels.add(p.level);
      if (p.subject) subjects.add(p.subject);
      if (p.year) years.add(p.year);
    }
    return {
      boards: Array.from(boards).sort(),
      levels: Array.from(levels).sort(),
      subjects: Array.from(subjects).sort(),
      years: Array.from(years).sort((a, b) => b - a),
    };
  }, [pastPapers]);

  const unindexedCount = useMemo(
    () =>
      pastPapers.filter(
        (p) =>
          p.file_url &&
          !(p.extracted_text || textCache[p.id]) &&
          /\.(pdf|docx|txt)(\?|$)/i.test(p.file_url),
      ).length,
    [pastPapers, textCache],
  );

  const runSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = query.trim();
    if (!q) return;

    setSearching(true);
    setSearchError(null);
    setSearchProgress(null);
    setHasSearched(true);

    try {
      // 1. Fast indexed database query first
      const dbRes = await searchPastQuestionsInDatabase(q, {
        examBoard: boardFilter || undefined,
        level: levelFilter || undefined,
        subject: subjectFilter || undefined,
        year: yearFilter ? Number(yearFilter) : undefined,
      });

      const localFiltered = pastPapers.filter((p) => {
        if (boardFilter && p.exam_board !== boardFilter) return false;
        if (levelFilter && p.level !== levelFilter) return false;
        if (subjectFilter && p.subject !== subjectFilter) return false;
        if (yearFilter && String(p.year ?? "") !== yearFilter) return false;
        return true;
      });

      const mergedMap = new Map<string, AcademicContent>();
      for (const p of localFiltered) mergedMap.set(p.id, p);
      for (const p of dbRes.data) mergedMap.set(p.id, p);
      const candidates = Array.from(mergedMap.values());

      // 2. Extract readable text for any unindexed PDF/DOCX/TXT candidates
      const nextText = { ...textCache };
      const nextPages = { ...pagesCache };
      const missing = candidates.filter(
        (c) =>
          c.file_url &&
          !(c.extracted_text || nextText[c.id]) &&
          /\.(pdf|docx|txt)(\?|$)/i.test(c.file_url),
      );

      if (missing.length > 0) {
        let doneCount = 0;
        setSearchProgress(`Extracting & searching 0/${missing.length} papers…`);
        await runWithConcurrency(missing, 4, async (doc) => {
          const extracted = await extractDocumentWithPagesFromUrl(doc.file_url);
          if (extracted.text) {
            nextText[doc.id] = extracted.text;
            nextPages[doc.id] = extracted.pages;
            void saveExtractedContentText(
              doc.id,
              extracted.text,
              extracted.pages,
            );
          }
          doneCount++;
          setSearchProgress(
            `Extracting & searching ${doneCount}/${missing.length} papers…`,
          );
        });
        setTextCache(nextText);
        setPagesCache(nextPages);
        try {
          localStorage.setItem("ladybird_pq_text_v1", JSON.stringify(nextText));
          localStorage.setItem("ladybird_pq_pages_v1", JSON.stringify(nextPages));
        } catch {
          // Ignore localStorage quota limits
        }
      }

      const ranked = rankPastQuestionResults(
        candidates,
        q,
        nextText,
        nextPages,
      );
      setResults(ranked);
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : "Failed to search past papers.",
      );
    } finally {
      setSearching(false);
      setSearchProgress(null);
    }
  };

  const handleIndexMissing = async () => {
    const missing = pastPapers.filter(
      (p) =>
        p.file_url &&
        !(p.extracted_text || textCache[p.id]) &&
        /\.(pdf|docx|txt)(\?|$)/i.test(p.file_url),
    );
    if (missing.length === 0) return;

    setIndexingState({ running: true, done: 0, total: missing.length });
    const nextText = { ...textCache };
    const nextPages = { ...pagesCache };
    let completed = 0;

    await runWithConcurrency(missing, 2, async (doc) => {
      const extracted = await extractDocumentWithPagesFromUrl(doc.file_url);
      if (extracted.text) {
        nextText[doc.id] = extracted.text;
        nextPages[doc.id] = extracted.pages;
        await saveExtractedContentText(doc.id, extracted.text, extracted.pages);
      }
      completed++;
      setIndexingState({ running: true, done: completed, total: missing.length });
    });

    setTextCache(nextText);
    setPagesCache(nextPages);
    setIndexingState({ running: false, done: completed, total: missing.length });
  };

  return (
    <section
      aria-label="Past Questions Full-Text Search"
      className="mb-6 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div>
          <h2 className="text-[15px] font-extrabold text-[var(--color-txt)]">
            Search Inside Past Examination Papers
          </h2>
          <p className="text-[12px] text-[var(--color-txt-2)]">
            Search questions, equations, and passages across the actual paper
            contents — filter by board, level, subject, and year.
          </p>
        </div>

        {canIndexPapers && unindexedCount > 0 && (
          <button
            type="button"
            disabled={indexingState.running}
            onClick={() => void handleIndexMissing()}
            className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]/50 disabled:opacity-50"
          >
            {indexingState.running
              ? `Indexing ${indexingState.done}/${indexingState.total}…`
              : `Index ${unindexedCount} Unindexed Paper${unindexedCount === 1 ? "" : "s"}`}
          </button>
        )}
      </div>

      <form onSubmit={(e) => void runSearch(e)} className="space-y-2.5">
        <div className="flex flex-wrap gap-2">
          <div className="flex min-w-[240px] flex-1 items-center gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 focus-within:border-[var(--color-primary)]">
            <AppIcon
              name="search"
              size={15}
              className="text-[var(--color-muted)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Search exact words or topics (e.g. "Frequency", "Waves", "Simple harmonic motion")…'
              className="w-full bg-transparent text-[13px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)]"
            />
          </div>
          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="rounded-[10px] px-4 py-2 text-[12.5px] font-bold transition disabled:opacity-50"
            style={{
              backgroundColor: "var(--color-shell-accent)",
              color: "var(--color-shell-accent-ink)",
            }}
          >
            {searching ? "Searching…" : "Search Papers"}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <select
            value={boardFilter}
            onChange={(e) => setBoardFilter(e.target.value)}
            aria-label="Filter by Exam Board"
            className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--color-txt)] outline-none"
          >
            <option value="">All Boards</option>
            {filterOptions.boards.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            aria-label="Filter by Level"
            className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--color-txt)] outline-none"
          >
            <option value="">All Levels</option>
            {filterOptions.levels.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter by Subject"
            className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--color-txt)] outline-none"
          >
            <option value="">All Subjects</option>
            {filterOptions.subjects.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="Filter by Year"
            className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--color-txt)] outline-none"
          >
            <option value="">All Years</option>
            {filterOptions.years.map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      </form>

      {searchProgress && (
        <div className="mt-2.5 text-[12px] font-semibold text-[var(--color-primary)]">
          {searchProgress}
        </div>
      )}

      {searchError && (
        <div className="mt-3 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-medium text-red-700">
          {searchError}
        </div>
      )}

      {hasSearched && !searching && (
        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between text-[12px] font-bold text-[var(--color-txt-2)]">
            <span>
              {results.length === 0
                ? `No occurrences of "${query.trim()}" found in indexed papers.`
                : `Found ${results.length} matching paper${results.length === 1 ? "" : "s"} for "${query.trim()}"`}
            </span>
            {hasSearched && (
              <button
                type="button"
                onClick={() => {
                  setHasSearched(false);
                  setResults([]);
                  setQuery("");
                }}
                className="text-[11.5px] font-semibold text-[var(--color-primary)] hover:underline"
              >
                Clear Search
              </button>
            )}
          </div>

          {results.map((res) => (
            <article
              key={res.item.id}
              className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-[14px] font-extrabold text-[var(--color-txt)]">
                    {res.item.title}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[var(--color-txt-2)]">
                    {res.item.exam_board && (
                      <span className="rounded bg-[var(--color-surf)] px-2 py-0.5 border border-[var(--color-border)]">
                        {res.item.exam_board}
                      </span>
                    )}
                    {res.item.level && (
                      <span className="rounded bg-[var(--color-surf)] px-2 py-0.5 border border-[var(--color-border)]">
                        {res.item.level}
                      </span>
                    )}
                    {res.item.subject && (
                      <span className="rounded bg-[var(--color-surf)] px-2 py-0.5 border border-[var(--color-border)]">
                        {res.item.subject}
                      </span>
                    )}
                    {res.item.year && (
                      <span className="rounded bg-[var(--color-surf)] px-2 py-0.5 border border-[var(--color-border)]">
                        {res.item.year}
                      </span>
                    )}
                    {res.pageNumber && (
                      <span className="rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-900">
                        Page {res.pageNumber}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenPaper) {
                        onOpenPaper(res.item, res.pageNumber);
                      } else {
                        navigate(`/past-questions/${res.item.id}`);
                      }
                    }}
                    className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]/50"
                  >
                    Open Original Paper
                  </button>
                </div>
              </div>

              {/* Matching questions / excerpts with per-question Use in Exam + mass selection */}
              <div className="mt-2.5 space-y-2">
                {(res.occurrences.length > 0
                  ? res.occurrences
                  : [{ page: res.pageNumber, snippet: res.snippet }]
                ).map((occ, idx) => {
                  const matchKey = `${res.item.id}::${idx}`;
                  const isSelected = Boolean(selectedMatches[matchKey]);
                  const canUse = Boolean(onUseQuestionsInExam || onUseInExam);
                  return (
                    <div
                      key={idx}
                      className={`rounded-[9px] border px-3 py-2.5 text-[12.5px] leading-relaxed transition ${
                        isSelected
                          ? "border-[var(--color-primary)] bg-[var(--color-primary-bg)]/40"
                          : "border-[var(--color-border)] bg-[var(--color-surf)]"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {canUse && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            aria-label={`Select question ${idx + 1} from ${res.item.title}`}
                            onChange={() => {
                              setSelectedMatches((prev) => {
                                const next = { ...prev };
                                if (next[matchKey]) {
                                  delete next[matchKey];
                                } else {
                                  next[matchKey] = {
                                    item: res.item,
                                    text: occ.snippet,
                                    page: occ.page,
                                  };
                                }
                                return next;
                              });
                            }}
                            className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[var(--color-primary)]"
                          />
                        )}
                        <div className="min-w-0 flex-1 text-[var(--color-txt-2)]">
                          {occ.page && (
                            <span className="mr-2 font-mono text-[11px] font-bold text-[var(--color-primary)]">
                              [p.{occ.page}]
                            </span>
                          )}
                          {highlightText(occ.snippet, res.matchedTerms)}
                        </div>
                      </div>

                      {canUse && (
                        <div className="mt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              if (onUseQuestionsInExam) {
                                onUseQuestionsInExam([
                                  {
                                    item: res.item,
                                    text: occ.snippet,
                                    page: occ.page,
                                  },
                                ]);
                              } else if (onUseInExam) {
                                onUseInExam(res);
                              }
                            }}
                            className="rounded-[7px] px-2.5 py-1 text-[11px] font-bold transition hover:opacity-90"
                            style={{
                              backgroundColor: "var(--color-shell-accent)",
                              color: "var(--color-shell-accent-ink)",
                            }}
                          >
                            Use in Exam
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </article>
          ))}

          {Object.keys(selectedMatches).length > 0 &&
            (onUseQuestionsInExam || onUseInExam) && (
              <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--color-primary)]/40 bg-[var(--color-surf)] px-4 py-2.5 shadow-lg">
                <span className="text-[12.5px] font-bold text-[var(--color-txt)]">
                  {Object.keys(selectedMatches).length} question
                  {Object.keys(selectedMatches).length === 1 ? "" : "s"}{" "}
                  selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedMatches({})}
                    className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-txt-2)]"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const picked = Object.values(selectedMatches);
                      if (onUseQuestionsInExam) {
                        onUseQuestionsInExam(picked);
                        setSelectedMatches({});
                      } else if (onUseInExam && picked[0]) {
                        const firstRes = results.find(
                          (r) => r.item.id === picked[0].item.id,
                        );
                        if (firstRes) onUseInExam(firstRes);
                        setSelectedMatches({});
                      }
                    }}
                    className="rounded-[8px] px-3.5 py-1.5 text-[12px] font-bold"
                    style={{
                      backgroundColor: "var(--color-shell-accent)",
                      color: "var(--color-shell-accent-ink)",
                    }}
                  >
                    Use Selected in Exam ({Object.keys(selectedMatches).length})
                  </button>
                </div>
              </div>
            )}
        </div>
      )}
    </section>
  );
}
