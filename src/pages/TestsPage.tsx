import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppIcon } from "../components/icons/NavIcons";
import { useAuth } from "../context/AuthContext";
import { fetchLibraryData, runWithConcurrency } from "../api/libraryApi";
import {
  extractDocumentTextFromUrl,
  extractQuestionsFromText,
  rankPastQuestionResults,
  type RankedSearchResult,
} from "../lib/documentSearch";
import type { AcademicContent } from "../types/models";
import {
  createTestQuiz,
  fetchMyTestAttempts,
  fetchTests,
  submitTestAttempt,
  type QuizQuestion,
  type TestAttemptRecord,
  type TestRecord,
} from "../api/learningApi";

export function TestsPage() {
  const {
    isAuthenticated,
    user,
    profile,
    canTeach,
    effectiveSchoolId,
    openSignInModal,
  } = useAuth();

  const [tests, setTests] = useState<TestRecord[]>([]);
  const [attempts, setAttempts] = useState<TestAttemptRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string>("All");
  const [search, setSearch] = useState("");

  // Interactive Quiz Runner State
  const [activeQuiz, setActiveQuiz] = useState<TestRecord | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitNote, setSubmitNote] = useState<string | null>(null);

  // Create Quiz Modal (staff/admin)
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("Secondary");
  const [newSubject, setNewSubject] = useState("");
  const [newTopic, setNewTopic] = useState("");
  const [newDifficulty, setNewDifficulty] = useState<
    "easy" | "medium" | "hard"
  >("medium");
  const [newQuestions, setNewQuestions] = useState<QuizQuestion[]>([
    {
      id: "q1",
      prompt: "",
      options: ["", "", "", ""],
      correctIndex: 0,
      explanation: "",
    },
  ]);

  // Past-Question Library Search & Question Extractor (inside Create Quiz Modal)
  const [extractorOpen, setExtractorOpen] = useState(false);
  const [pqQuery, setPqQuery] = useState("");
  const [pqLoading, setPqLoading] = useState(false);
  const [pqLibraryItems, setPqLibraryItems] = useState<AcademicContent[] | null>(null);
  const [pqTextCache, setPqTextCache] = useState<Record<string, string>>({});
  const [pqResults, setPqResults] = useState<RankedSearchResult[]>([]);
  const [openedPaper, setOpenedPaper] = useState<{
    item: AcademicContent;
    text: string;
    extracted: QuizQuestion[];
    selectedIds: Set<string>;
  } | null>(null);

  const renderHighlighted = (text: string, terms: string[]): ReactNode => {
    const clean = terms.filter((t) => t.trim().length >= 2);
    if (clean.length === 0) return text;
    const escaped = clean.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const regex = new RegExp(`(${escaped.join("|")})`, "gi");
    const parts = text.split(regex);
    return parts.map((part, i) =>
      regex.test(part) ? (
        <mark
          key={i}
          className="rounded bg-amber-300/60 px-0.5 font-semibold text-slate-950"
        >
          {part}
        </mark>
      ) : (
        part
      ),
    );
  };

  const handleSearchPastQuestions = async () => {
    const q = pqQuery.trim();
    if (!q) return;
    setPqLoading(true);
    setOpenedPaper(null);
    let sourceItems = pqLibraryItems;
    if (!sourceItems) {
      const res = await fetchLibraryData();
      sourceItems = res.content;
      setPqLibraryItems(sourceItems);
    }
    const candidates = sourceItems.filter(
      (it) =>
        !(it.tags ?? []).includes("__trashed__") &&
        (it.content_type === "pastPaper" ||
          it.file_url?.toLowerCase().endsWith(".pdf") ||
          it.file_url?.toLowerCase().endsWith(".docx")),
    );
    // Instant metadata + .docx search (avoid downloading dozens of PDFs on search)
    const nextCache = { ...pqTextCache };
    const docxDocs = candidates
      .filter(
        (c) =>
          c.file_url?.toLowerCase().split("?")[0].endsWith(".docx") &&
          !(c.id in nextCache),
      )
      .slice(0, 8);
    if (docxDocs.length > 0) {
      await runWithConcurrency(docxDocs, 4, async (doc) => {
        nextCache[doc.id] = await extractDocumentTextFromUrl(doc.file_url);
      });
      setPqTextCache(nextCache);
    }
    setPqResults(rankPastQuestionResults(candidates, q, nextCache));
    setPqLoading(false);
  };

  const handleOpenPaperForExtraction = async (res: RankedSearchResult) => {
    setPqLoading(true);
    let fullText = res.extractedText || pqTextCache[res.item.id] || "";
    if (!fullText && res.item.file_url) {
      fullText = await extractDocumentTextFromUrl(res.item.file_url);
      setPqTextCache((prev) => ({ ...prev, [res.item.id]: fullText }));
    }
    const fallbackText =
      fullText ||
      [res.item.title, res.item.description].filter(Boolean).join("\n");
    const extracted = extractQuestionsFromText(fallbackText);
    setOpenedPaper({
      item: res.item,
      text: fallbackText,
      extracted,
      selectedIds: new Set(extracted.map((q) => q.id)),
    });
    setPqLoading(false);
  };

  const loadTests = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [tRes, aRes] = await Promise.all([
      fetchTests(),
      user?.id ? fetchMyTestAttempts(user.id) : Promise.resolve([]),
    ]);
    if (tRes.error) setError(tRes.error);
    setTests(tRes.data);
    setAttempts(aRes);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void loadTests();
  }, [loadTests, isAuthenticated]);

  const categories = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tests) {
      const cat = t.category || "General";
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [tests]);

  const subjectsInCategory = useMemo(() => {
    const set = new Set<string>();
    for (const t of tests) {
      if (!selectedCategory || t.category === selectedCategory) {
        if (t.subject) set.add(t.subject);
      }
    }
    return Array.from(set).sort();
  }, [tests, selectedCategory]);

  const visibleTests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tests.filter((t) => {
      if (selectedCategory && t.category !== selectedCategory) return false;
      if (selectedSubject !== "All" && t.subject !== selectedSubject)
        return false;
      if (!q) return true;
      return [t.title, t.subject, t.category, t.topic, t.description]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [tests, selectedCategory, selectedSubject, search]);

  const startQuiz = (quiz: TestRecord) => {
    setActiveQuiz(quiz);
    setQIdx(0);
    setAnswers({});
    setSubmitted(false);
    setSubmitNote(null);
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    setSubmitted(true);
    if (!user?.id) {
      setSubmitNote("Sign in to save your quiz score and earn XP.");
      return;
    }
    setSubmitting(true);
    const correctCount = activeQuiz.questions.reduce(
      (acc, q) => acc + (answers[q.id] === q.correctIndex ? 1 : 0),
      0,
    );
    const { error: err } = await submitTestAttempt({
      testId: activeQuiz.id,
      userId: user.id,
      responses: answers,
      correctCount,
      totalQuestions: activeQuiz.questions.length,
    });
    setSubmitting(false);
    if (err) {
      setSubmitNote(`Score graded locally, but could not save to DB: ${err}`);
    } else {
      setSubmitNote(`Attempt saved! Earned ${correctCount * 10} XP.`);
      const freshAttempts = await fetchMyTestAttempts(user.id);
      setAttempts(freshAttempts);
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) {
      openSignInModal();
      return;
    }
    const cleaned = newQuestions
      .map((q, idx) => ({
        ...q,
        id: `q${idx + 1}`,
        prompt: q.prompt.trim(),
        options: q.options.map((o) => o.trim()).filter(Boolean),
        explanation: q.explanation.trim(),
      }))
      .filter((q) => q.prompt && q.options.length >= 2);

    if (!newTitle.trim() || cleaned.length === 0) {
      setCreateErr(
        "Enter a quiz title and at least one question with 2+ options.",
      );
      return;
    }
    setCreateBusy(true);
    setCreateErr(null);
    const res = await createTestQuiz({
      title: newTitle,
      category: newCategory,
      subject: newSubject || "General",
      topic: newTopic || newSubject || "General",
      description: "",
      difficulty: newDifficulty,
      questions: cleaned,
      createdBy: user.id,
      createdByName: profile.name,
      institutionId: effectiveSchoolId,
    });
    setCreateBusy(false);
    if (res.error) {
      setCreateErr(res.error);
      return;
    }
    setCreateOpen(false);
    setNewTitle("");
    setNewSubject("");
    setNewTopic("");
    setNewQuestions([
      {
        id: "q1",
        prompt: "",
        options: ["", "", "", ""],
        correctIndex: 0,
        explanation: "",
      },
    ]);
    await loadTests();
  };

  // Interactive Quiz Runner view
  if (activeQuiz) {
    const questions = activeQuiz.questions;
    const currentQ = questions[qIdx];
    const correctCount = questions.reduce(
      (acc, q) => acc + (answers[q.id] === q.correctIndex ? 1 : 0),
      0,
    );
    const pct =
      questions.length > 0
        ? Math.round((correctCount / questions.length) * 100)
        : 0;

    return (
      <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveQuiz(null)}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
          >
            <AppIcon name="chevronLeft" size={15} />
            <span>Back to Quizzes</span>
          </button>
          <span className="rounded-full bg-[var(--color-primary-bg)] px-3 py-1 text-[11.5px] font-bold text-[var(--color-primary)]">
            {activeQuiz.subject} • {questions.length} Questions
          </span>
        </div>

        <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
          <h2 className="text-[17px] font-semibold text-[var(--color-txt)]">
            {activeQuiz.title}
          </h2>
          {questions.length === 0 ? (
            <p className="mt-3 text-[13px] text-[var(--color-txt-2)]">
              This quiz does not have any published questions yet.
            </p>
          ) : submitted ? (
            <div className="mt-4 space-y-4">
              <div className="rounded-[14px] bg-[var(--color-brand-bar)] p-5 text-center text-white">
                <div className="text-[32px] font-semibold text-[var(--color-brand-bar-accent)]">
                  {pct}%
                </div>
                <div className="text-[13px] font-bold">
                  {correctCount} of {questions.length} correct
                </div>
                {submitNote && (
                  <p className="mt-1.5 text-[12px] text-white/80">
                    {submitNote}
                  </p>
                )}
              </div>

              <div className="space-y-3">
                {questions.map((q, idx) => {
                  const chosen = answers[q.id];
                  const isCorrect = chosen === q.correctIndex;
                  return (
                    <div
                      key={q.id}
                      className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-[13px] font-bold text-[var(--color-txt)]">
                          {idx + 1}. {q.prompt}
                        </div>
                        <span
                          className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                          style={
                            isCorrect
                              ? {
                                  backgroundColor: "var(--color-green-bg)",
                                  color: "var(--color-green)",
                                }
                              : {
                                  backgroundColor: "var(--color-red-bg)",
                                  color: "var(--color-red)",
                                }
                          }
                        >
                          {isCorrect ? "Correct" : "Incorrect"}
                        </span>
                      </div>
                      <div className="mt-2 text-[12px] text-[var(--color-txt-2)]">
                        Your answer:{" "}
                        <strong>
                          {chosen !== undefined
                            ? q.options[chosen]
                            : "Unanswered"}
                        </strong>
                        {!isCorrect && (
                          <>
                            {" "}
                            • Correct answer:{" "}
                            <strong className="text-[var(--color-green)]">
                              {q.options[q.correctIndex]}
                            </strong>
                          </>
                        )}
                      </div>
                      {q.explanation && (
                        <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--color-txt-2)]">
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => startQuiz(activeQuiz)}
                  className="rounded-[10px] border border-[var(--color-border)] px-4 py-2 text-[12px] font-bold text-[var(--color-txt)]"
                >
                  Retake Quiz
                </button>
                <button
                  type="button"
                  onClick={() => setActiveQuiz(null)}
                  className="rounded-[10px] px-4 py-2 text-[12px] font-bold"
                  style={{
                    backgroundColor: "var(--color-shell-accent)",
                    color: "var(--color-shell-accent-ink)",
                  }}
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between text-[11.5px] font-bold text-[var(--color-txt-2)]">
                <span>
                  Question {qIdx + 1} of {questions.length}
                </span>
                <span>{Object.keys(answers).length} answered</span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surf-2)]">
                <div
                  className="h-full rounded-full transition-[width] duration-200"
                  style={{
                    width: `${((qIdx + 1) / questions.length) * 100}%`,
                    backgroundColor: "var(--color-shell-accent)",
                  }}
                />
              </div>

              <p className="text-[15px] font-bold leading-snug text-[var(--color-txt)]">
                {currentQ.prompt}
              </p>

              <div className="space-y-2">
                {currentQ.options.map((opt, optIdx) => {
                  const selected = answers[currentQ.id] === optIdx;
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          [currentQ.id]: optIdx,
                        }))
                      }
                      className="flex w-full items-center gap-3 rounded-[12px] border px-4 py-3 text-left text-[13px] font-semibold transition-colors"
                      style={
                        selected
                          ? {
                              backgroundColor: "var(--color-primary-bg)",
                              borderColor: "var(--color-primary)",
                              color: "var(--color-txt)",
                            }
                          : {
                              backgroundColor: "var(--color-surf-2)",
                              borderColor: "var(--color-border)",
                              color: "var(--color-txt)",
                            }
                      }
                    >
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
                        style={
                          selected
                            ? {
                                backgroundColor: "var(--color-brand-bar)",
                                color: "var(--color-brand-bar-accent)",
                              }
                            : {
                                backgroundColor: "var(--color-surf)",
                                color: "var(--color-txt-2)",
                              }
                        }
                      >
                        {String.fromCharCode(65 + optIdx)}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={qIdx === 0}
                  onClick={() => setQIdx((i) => Math.max(0, i - 1))}
                  className="rounded-[10px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt)] disabled:opacity-40"
                >
                  Previous
                </button>
                {qIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setQIdx((i) => Math.min(questions.length - 1, i + 1))
                    }
                    className="rounded-[10px] px-4 py-2 text-[12px] font-bold"
                    style={{
                      backgroundColor: "var(--color-btn-primary)",
                      color: "var(--color-btn-primary-ink)",
                    }}
                  >
                    Next Question
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSubmitQuiz()}
                    className="rounded-[10px] px-5 py-2 text-[12px] font-bold"
                    style={{
                    backgroundColor: "var(--color-shell-accent)",
                    color: "var(--color-shell-accent-ink)",
                  }}
                  >
                    {submitting ? "Submitting…" : "Submit Quiz"}
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      {/* Top Bar: Search + Create Quiz */}
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--color-txt)] pb-4">
        <div className="flex min-w-[240px] flex-1 items-center gap-2.5 border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2 focus-within:border-[var(--color-primary)]">
          <AppIcon
            name="search"
            size={15}
            className="text-[var(--color-muted)]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search quizzes by title, subject, or topic…"
            className="w-full bg-transparent text-[13.5px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)]"
          />
        </div>
        {canTeach && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 px-4 text-[12.5px] font-semibold transition-colors hover:bg-[var(--color-primary)]"
            style={{
              backgroundColor: "var(--color-btn-primary)",
              color: "var(--color-btn-primary-ink)",
            }}
          >
            <AppIcon name="plus" size={15} />
            <span>Create Quiz</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-[12px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-4 py-3 text-[12.5px] font-semibold text-[var(--color-red)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[13px] text-[var(--color-txt-2)]">
          Loading quizzes from Supabase…
        </div>
      ) : tests.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
          <h2 className="text-[15px] font-bold text-[var(--color-txt)]">
            No quizzes found
          </h2>
          <p className="mt-1 text-[12.5px] text-[var(--color-txt-2)]">
            {isAuthenticated
              ? "No quizzes are published yet in the database."
              : "Sign in to load published tests and practice quizzes."}
          </p>
        </div>
      ) : !selectedCategory && !search.trim() ? (
        /* Real Education/Category Grid derived directly from Supabase tests */
        <div className="grid grid-cols-1 gap-px border border-[var(--color-border)] bg-[var(--color-border)] sm:grid-cols-2 lg:grid-cols-3">
          {categories.map(([cat, count]) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                setSelectedSubject("All");
              }}
              className="group flex flex-col items-start bg-[var(--color-surf)] p-5 text-left transition-colors hover:bg-[var(--color-bg)]"
            >
              <span className="flex h-9 w-9 items-center justify-center border border-[var(--color-border)] bg-[var(--color-bg)] font-mono-num text-[14px] font-semibold text-[var(--color-txt)] group-hover:border-[var(--color-primary)] group-hover:text-[var(--color-primary)]">
                {cat.charAt(0).toUpperCase()}
              </span>
              <h2 className="mt-4 font-display text-[17px] font-semibold text-[var(--color-txt)]">
                {cat}
              </h2>
              <p className="mt-1 font-mono-num text-[12px] text-[var(--color-txt-2)]">
                {count} quiz{count === 1 ? "" : "zes"}
              </p>
              <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-[var(--color-primary-bg)] px-3 py-1 text-[11px] font-bold text-[var(--color-primary)]">
                <span>Open Quizzes</span>
                <AppIcon name="chevronRight" size={13} />
              </span>
            </button>
          ))}
        </div>
      ) : (
        /* Drill-down Quizzes List */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {selectedCategory && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory(null);
                    setSelectedSubject("All");
                  }}
                  className="inline-flex items-center gap-1 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
                >
                  <AppIcon name="chevronLeft" size={14} />
                  <span>All Categories</span>
                </button>
              )}
              <h2 className="text-[15px] font-semibold text-[var(--color-txt)]">
                {selectedCategory ?? "Search Results"} ({visibleTests.length})
              </h2>
            </div>
          </div>

          {subjectsInCategory.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {["All", ...subjectsInCategory].map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSelectedSubject(sub)}
                  className="rounded-full border px-3 py-1 text-[11.5px] font-semibold"
                  style={
                    selectedSubject === sub
                      ? {
                          backgroundColor: "var(--color-btn-primary)",
                          borderColor: "var(--color-btn-primary)",
                          color: "var(--color-btn-primary-ink)",
                        }
                      : {
                          backgroundColor: "var(--color-surf)",
                          borderColor: "var(--color-border)",
                          color: "var(--color-txt-2)",
                        }
                  }
                >
                  {sub}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {visibleTests.map((t) => {
              const myDone = attempts.some((a) => a.test_id === t.id);
              return (
                <article
                  key={t.id}
                  className="flex flex-col justify-between rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-[var(--color-primary-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
                        {t.subject}
                      </span>
                      <span className="rounded bg-[var(--color-surf-2)] px-2 py-0.5 text-[11px] font-semibold uppercase text-[var(--color-txt-2)]">
                        {t.difficulty}
                      </span>
                      {myDone && (
                        <span className="rounded bg-[var(--color-green-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-green)]">
                          Completed
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-[14px] font-bold text-[var(--color-txt)]">
                      {t.title}
                    </h3>
                    {t.topic && (
                      <p className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
                        Topic: {t.topic}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border)] pt-3">
                    <span className="text-[11px] font-semibold text-[var(--color-txt-2)]">
                      {t.questions.length} MCQ question
                      {t.questions.length === 1 ? "" : "s"}
                    </span>
                    <button
                      type="button"
                      onClick={() => startQuiz(t)}
                      className="inline-flex items-center gap-1 rounded-[9px] px-3.5 py-1.5 text-[12px] font-bold"
                      style={{
                    backgroundColor: "var(--color-shell-accent)",
                    color: "var(--color-shell-accent-ink)",
                  }}
                    >
                      <span>Start Quiz</span>
                      <AppIcon name="chevronRight" size={14} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Create Quiz Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={(e) => void handleCreateQuiz(e)}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full max-w-[640px] space-y-3 overflow-y-auto rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
                Create &amp; Publish Quiz
              </h3>
              <button
                type="button"
                onClick={() => setExtractorOpen((v) => !v)}
                className="rounded-[9px] border border-[var(--color-primary)]/40 bg-[var(--color-primary-bg)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-primary)]"
              >
                {extractorOpen
                  ? "Hide Past-Question Search"
                  : "Search & Extract from Past Questions"}
              </button>
            </div>
            {extractorOpen && (
              <div className="space-y-2.5 rounded-[12px] border border-[var(--color-primary)]/30 bg-[var(--color-surf-2)] p-3.5">
                <div className="text-[12px] font-bold text-[var(--color-txt)]">
                  Search Past-Question Library (PDFs, Word .docx &amp; topics)
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={pqQuery}
                    onChange={(e) => setPqQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSearchPastQuestions();
                      }
                    }}
                    placeholder="e.g. angular velocity, Simple harmonic motion, Newton's laws…"
                    className="min-w-[220px] flex-1 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[12px] text-[var(--color-txt)] outline-none"
                  />
                  <button
                    type="button"
                    disabled={pqLoading || !pqQuery.trim()}
                    onClick={() => void handleSearchPastQuestions()}
                    className="rounded-[9px] px-3.5 py-1.5 text-[12px] font-bold disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--color-btn-primary)",
                      color: "var(--color-btn-primary-ink)",
                    }}
                  >
                    {pqLoading ? "Searching…" : "Search Papers"}
                  </button>
                </div>

                {openedPaper ? (
                  <div className="space-y-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-[var(--color-txt)]">
                        {openedPaper.item.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOpenedPaper(null)}
                        className="text-[11px] font-bold text-[var(--color-primary)]"
                      >
                        ← Back to Results
                      </button>
                    </div>
                    <textarea
                      rows={4}
                      value={openedPaper.text}
                      onChange={(e) => {
                        const val = e.target.value;
                        const parsed = extractQuestionsFromText(val);
                        setOpenedPaper((prev) =>
                          prev
                            ? {
                                ...prev,
                                text: val,
                                extracted: parsed,
                                selectedIds: new Set(parsed.map((x) => x.id)),
                              }
                            : null,
                        );
                      }}
                      placeholder="Extracted document text (editable — paste or refine questions to re-parse)…"
                      className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-2 text-[11.5px] text-[var(--color-txt)] outline-none"
                    />
                    <div className="max-h-40 space-y-1.5 overflow-y-auto">
                      {openedPaper.extracted.map((eq) => {
                        const checked = openedPaper.selectedIds.has(eq.id);
                        return (
                          <label
                            key={eq.id}
                            className="flex cursor-pointer items-start gap-2 rounded-lg border border-[var(--color-border)] p-2 text-[11.5px]"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setOpenedPaper((prev) => {
                                  if (!prev) return null;
                                  const next = new Set(prev.selectedIds);
                                  if (next.has(eq.id)) next.delete(eq.id);
                                  else next.add(eq.id);
                                  return { ...prev, selectedIds: next };
                                })
                              }
                            />
                            <span className="text-[var(--color-txt)]">
                              {eq.prompt}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          const chosen = openedPaper.extracted.filter((q) =>
                            openedPaper.selectedIds.has(q.id),
                          );
                          if (chosen.length === 0) return;
                          setNewQuestions((prev) => {
                            const nonEmpty = prev.filter((q) => q.prompt.trim());
                            return [...nonEmpty, ...chosen];
                          });
                          if (!newSubject && openedPaper.item.subject) {
                            setNewSubject(openedPaper.item.subject);
                          }
                          setOpenedPaper(null);
                          setExtractorOpen(false);
                        }}
                        className="rounded-lg px-3 py-1.5 text-[11.5px] font-bold"
                        style={{
                          backgroundColor: "var(--color-shell-accent)",
                          color: "var(--color-shell-accent-ink)",
                        }}
                      >
                        Import Selected ({openedPaper.selectedIds.size})
                      </button>
                    </div>
                  </div>
                ) : pqResults.length > 0 ? (
                  <div className="max-h-52 space-y-2 overflow-y-auto">
                    {pqResults.map((r) => (
                      <div
                        key={r.item.id}
                        className="flex items-start justify-between gap-3 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] p-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12px] font-bold text-[var(--color-txt)]">
                            {renderHighlighted(r.item.title, r.matchedTerms)}
                          </div>
                          <div className="mt-0.5 line-clamp-2 text-[11px] text-[var(--color-txt-2)]">
                            {renderHighlighted(r.snippet, r.matchedTerms)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleOpenPaperForExtraction(r)}
                          className="shrink-0 rounded-lg bg-[var(--color-primary-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-primary)]"
                        >
                          Open &amp; Extract
                        </button>
                      </div>
                    ))}
                  </div>
                ) : pqQuery.trim() && !pqLoading ? (
                  <div className="text-[11.5px] text-[var(--color-muted)]">
                    No matching past-question documents found for &ldquo;{pqQuery.trim()}&rdquo;.
                  </div>
                ) : null}
              </div>
            )}
            {createErr && (
              <div className="rounded-lg bg-[var(--color-red-bg)] px-3 py-2 text-[12px] font-semibold text-[var(--color-red)]">
                {createErr}
              </div>
            )}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                required
                placeholder="Quiz Title *"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                placeholder="Category (e.g. GCE O-Level, Vocational)"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                required
                placeholder="Subject *"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <select
                value={newDifficulty}
                onChange={(e) =>
                  setNewDifficulty(e.target.value as "easy" | "medium" | "hard")
                }
                className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>

            <div className="space-y-3 pt-1">
              {newQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="space-y-2 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-bold text-[var(--color-txt)]">
                      Question {idx + 1}
                    </span>
                    {newQuestions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setNewQuestions((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="text-[11px] font-bold text-[var(--color-red)]"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    required
                    placeholder="Question text *"
                    value={q.prompt}
                    onChange={(e) =>
                      setNewQuestions((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, prompt: e.target.value }
                            : item,
                        ),
                      )
                    }
                    className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[12px] text-[var(--color-txt)] outline-none"
                  />
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {q.options.map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-1.5">
                        <input
                          type="radio"
                          name={`correct-${idx}`}
                          checked={q.correctIndex === optIdx}
                          onChange={() =>
                            setNewQuestions((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, correctIndex: optIdx }
                                  : item,
                              ),
                            )
                          }
                        />
                        <input
                          placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                          value={opt}
                          onChange={(e) =>
                            setNewQuestions((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      options: item.options.map((o, oi) =>
                                        oi === optIdx ? e.target.value : o,
                                      ),
                                    }
                                  : item,
                              ),
                            )
                          }
                          className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1.5 text-[12px] text-[var(--color-txt)] outline-none"
                        />
                      </div>
                    ))}
                  </div>
                  <input
                    placeholder="Explanation (shown after submission)"
                    value={q.explanation}
                    onChange={(e) =>
                      setNewQuestions((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, explanation: e.target.value }
                            : item,
                        ),
                      )
                    }
                    className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1.5 text-[11.5px] text-[var(--color-txt)] outline-none"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setNewQuestions((prev) => [
                    ...prev,
                    {
                      id: `q${prev.length + 1}`,
                      prompt: "",
                      options: ["", "", "", ""],
                      correctIndex: 0,
                      explanation: "",
                    },
                  ])
                }
                className="rounded-[9px] border border-dashed border-[var(--color-border)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-primary)]"
              >
                + Add Question
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createBusy}
                className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                style={{
              backgroundColor: "var(--color-shell-accent)",
              color: "var(--color-shell-accent-ink)",
            }}
              >
                {createBusy ? "Publishing…" : "Publish Quiz"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
