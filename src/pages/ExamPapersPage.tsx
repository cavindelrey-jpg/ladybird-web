import { useCallback, useEffect, useMemo, useState } from "react";
import { AppIcon } from "../components/icons/NavIcons";
import { PastQuestionsSearchPanel } from "../components/library/PastQuestionsSearchPanel";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { resolveSchoolId } from "../lib/schoolId";
import { fetchSchoolClasses, type SchoolClassRecord } from "../api/schoolApi";
import { fetchLibraryData } from "../api/libraryApi";
import {
  extractDocumentTextFromUrl,
  extractQuestionsFromText,
  type RankedSearchResult,
} from "../lib/documentSearch";
import type { AcademicContent } from "../types/models";
import { BRAND } from "../config/brand";

interface ExamQuestionItem {
  id: string;
  section: string;
  marks: number;
  prompt: string;
  options: string[];
  answerKey: string;
}

interface SchoolLetterhead {
  schoolName: string;
  motto: string;
  department: string;
  logoUrl: string;
}

interface ExamPaperRecord {
  id: string;
  school_id: string;
  title: string;
  exam_type: string;
  subject: string;
  class_level: string;
  academic_year: string;
  duration_minutes: number;
  examiner_id: string;
  examiner_name: string;
  instructions: string;
  questions: ExamQuestionItem[];
  updated_at: string;
}

const LOCAL_EXAMS_KEY = `${BRAND.id}_exam_papers_v1`;
const LOCAL_LETTERHEAD_KEY = `${BRAND.id}_exam_letterhead_v1`;

function loadLocalExams(schoolId: string): ExamPaperRecord[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_EXAMS_KEY}_${schoolId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExamPaperRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalExams(schoolId: string, list: ExamPaperRecord[]) {
  try {
    localStorage.setItem(`${LOCAL_EXAMS_KEY}_${schoolId}`, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

function loadLetterhead(schoolId: string): SchoolLetterhead {
  try {
    const raw = localStorage.getItem(`${LOCAL_LETTERHEAD_KEY}_${schoolId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as SchoolLetterhead;
      return {
        ...parsed,
        logoUrl:
          parsed.logoUrl === "/logo.jpg" || parsed.logoUrl === "/academia_logo.png"
            ? ""
            : parsed.logoUrl || "",
      };
    }
  } catch {
    // ignore
  }
  return {
    schoolName: BRAND.fullName,
    motto: BRAND.tagline,
    department: "Office of Examinations & Academic Assessment",
    logoUrl: "",
  };
}

function saveLetterhead(schoolId: string, lh: SchoolLetterhead) {
  try {
    localStorage.setItem(`${LOCAL_LETTERHEAD_KEY}_${schoolId}`, JSON.stringify(lh));
  } catch {
    // ignore
  }
}

function makeBlankQuestion(index: number): ExamQuestionItem {
  return {
    id: `eq-${Date.now()}-${index}`,
    section: "Section A",
    marks: 5,
    prompt: "",
    options: [],
    answerKey: "",
  };
}

export function ExamPapersPage() {
  const { user, profile, effectiveSchoolId, openSignInModal } = useAuth();
  const sid = resolveSchoolId(effectiveSchoolId) || BRAND.id;

  const [view, setView] = useState<"list" | "compose" | "preview">("list");
  const [exams, setExams] = useState<ExamPaperRecord[]>([]);
  const [classes, setClasses] = useState<SchoolClassRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // Active exam being composed or previewed
  const [draft, setDraft] = useState<ExamPaperRecord | null>(null);

  // School Letterhead & Preview controls
  const [letterhead, setLetterhead] = useState<SchoolLetterhead>(() =>
    loadLetterhead(sid),
  );
  const [includeLetterhead, setIncludeLetterhead] = useState(true);
  const [showMarkingScheme, setShowMarkingScheme] = useState(false);
  const [letterheadModalOpen, setLetterheadModalOpen] = useState(false);

  // Past-Question Search modal (shared full-text search engine)
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pqItems, setPqItems] = useState<AcademicContent[] | null>(null);
  const [pqTextCache, setPqTextCache] = useState<Record<string, string>>({});
  const [openedPaper, setOpenedPaper] = useState<{
    item: AcademicContent;
    text: string;
    extracted: ExamQuestionItem[];
    selectedIds: Set<string>;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const localList = loadLocalExams(sid);
    const [clsList, dbRes] = await Promise.all([
      fetchSchoolClasses(sid),
      supabase
        .from("examinations")
        .select("*")
        .eq("school_id", sid)
        .order("updated_at", { ascending: false }),
    ]);
    setClasses(clsList);
    if (!dbRes.error && Array.isArray(dbRes.data)) {
      const mapped: ExamPaperRecord[] = dbRes.data.map((r: Record<string, unknown>) => ({
        id: String(r.id),
        school_id: String(r.school_id ?? sid),
        title: String(r.title ?? "Untitled Examination"),
        exam_type: String(r.examination_type ?? r.exam_type ?? "Examination"),
        subject: String(r.subject ?? ""),
        class_level: String(r.class_level ?? ""),
        academic_year: String(r.academic_year ?? BRAND.academicSession),
        duration_minutes: Number(r.duration_minutes ?? 90),
        examiner_id: String(r.examiner_id ?? ""),
        examiner_name: String(r.examiner_name ?? ""),
        instructions: String(r.instructions ?? ""),
        questions: Array.isArray(r.questions)
          ? (r.questions as ExamQuestionItem[])
          : [],
        updated_at: String(r.updated_at ?? new Date().toISOString()),
      }));
      const merged = new Map<string, ExamPaperRecord>();
      for (const item of localList) merged.set(item.id, item);
      for (const item of mapped) merged.set(item.id, item);
      setExams(
        Array.from(merged.values()).sort((a, b) =>
          b.updated_at.localeCompare(a.updated_at),
        ),
      );
    } else {
      setExams(localList);
    }
    setLoading(false);
  }, [sid]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const startNewExam = () => {
    if (!user || !profile) {
      openSignInModal();
      return;
    }
    const fresh: ExamPaperRecord = {
      id: `exam-${Date.now()}`,
      school_id: sid,
      title: "First Sequence Examination",
      exam_type: "Examination",
      subject: "",
      class_level: classes[0]?.name ?? "Form 5",
      academic_year: BRAND.academicSession,
      duration_minutes: 90,
      examiner_id: user.id,
      examiner_name: profile.name,
      instructions:
        "Answer ALL questions clearly. Show all working where applicable.",
      questions: [makeBlankQuestion(1)],
      updated_at: new Date().toISOString(),
    };
    setDraft(fresh);
    setView("compose");
  };

  const persistExam = async (paper: ExamPaperRecord) => {
    setSaving(true);
    const stamped: ExamPaperRecord = {
      ...paper,
      updated_at: new Date().toISOString(),
    };
    const nextList = [stamped, ...exams.filter((e) => e.id !== stamped.id)];
    setExams(nextList);
    saveLocalExams(sid, nextList);

    // Also persist to Supabase `examinations` table when available
    const { error } = await supabase.from("examinations").upsert({
      id: stamped.id,
      school_id: sid,
      title: stamped.title,
      examination_type: stamped.exam_type,
      subject: stamped.subject,
      class_level: stamped.class_level,
      academic_year: stamped.academic_year,
      duration_minutes: stamped.duration_minutes,
      examiner_id: stamped.examiner_id,
      examiner_name: stamped.examiner_name,
      instructions: stamped.instructions,
      questions: stamped.questions,
      updated_at: stamped.updated_at,
    });
    setSaving(false);
    setDraft(stamped);
    setToast({
      tone: "ok",
      text: error
        ? `Saved "${stamped.title}" locally (run examinations migration for cross-device DB sync).`
        : `Saved "${stamped.title}" to school records.`,
    });
  };

  const totalMarks = useMemo(
    () =>
      (draft?.questions ?? []).reduce(
        (sum, q) => sum + (Number.isFinite(q.marks) ? q.marks : 0),
        0,
      ),
    [draft?.questions],
  );

  const handleDownloadWord = (paper: ExamPaperRecord) => {
    const lhHtml = includeLetterhead
      ? `<div style="text-align:center;border-bottom:2px solid #0B1F3A;padding-bottom:10px;margin-bottom:14px;">
          <h2 style="margin:0;text-transform:uppercase;">${letterhead.schoolName}</h2>
          <p style="margin:2px 0;font-size:12px;font-style:italic;">${letterhead.motto}</p>
          <p style="margin:2px 0;font-size:12px;font-weight:bold;">${letterhead.department}</p>
        </div>`
      : "";
    const qsHtml = paper.questions
      .map(
        (q, i) => `
      <div style="margin-bottom:14px;">
        <p style="margin:0;"><strong>${i + 1}.</strong> ${q.prompt} <span style="float:right;">[${q.marks} marks]</span></p>
        ${
          q.options.filter(Boolean).length > 0
            ? `<ul style="list-style:none;padding-left:18px;margin:4px 0;">${q.options
                .filter(Boolean)
                .map((o, oi) => `<li>${String.fromCharCode(65 + oi)}) ${o}</li>`)
                .join("")}</ul>`
            : ""
        }
        ${
          showMarkingScheme && q.answerKey.trim()
            ? `<p style="margin:4px 0 0 18px;color:#087F5B;"><em>Answer / Marking Guide: ${q.answerKey}</em></p>`
            : ""
        }
      </div>`,
      )
      .join("");
    const html = `<html><head><meta charset="utf-8"><title>${paper.title}</title></head><body style="font-family:Georgia,serif;padding:24px;">
      ${lhHtml}
      <div style="text-align:center;margin-bottom:16px;">
        <h3 style="margin:0;">${paper.title}</h3>
        <p style="margin:4px 0;font-size:13px;">Subject: <strong>${paper.subject || "—"}</strong> · Class: <strong>${paper.class_level || "—"}</strong> · Duration: <strong>${paper.duration_minutes} mins</strong> · Total: <strong>${totalMarks} marks</strong></p>
        ${paper.instructions ? `<p style="margin-top:8px;font-size:12px;border:1px solid #cbd5e1;padding:8px;"><strong>Instructions:</strong> ${paper.instructions}</p>` : ""}
      </div>
      ${qsHtml}
    </body></html>`;
    const blob = new Blob([html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(paper.title || "exam_paper").replace(/[^a-zA-Z0-9_-]+/g, "_")}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenPastPaper = async (res: RankedSearchResult) => {
    let fullText =
      res.extractedText ||
      res.item.extracted_text ||
      pqTextCache[res.item.id] ||
      "";
    if (!fullText && res.item.file_url) {
      fullText = await extractDocumentTextFromUrl(res.item.file_url);
      setPqTextCache((prev) => ({ ...prev, [res.item.id]: fullText }));
    }
    const text =
      fullText ||
      [res.item.title, res.item.description].filter(Boolean).join("\n");
    const parsed = extractQuestionsFromText(text).map((q, idx) => ({
      id: `imp-${Date.now()}-${idx}`,
      section: "Section A",
      marks: 5,
      prompt: q.prompt,
      options: q.options.filter(Boolean),
      answerKey: "",
    }));
    setOpenedPaper({
      item: res.item,
      text,
      extracted: parsed,
      selectedIds: new Set(parsed.map((x) => x.id)),
    });
  };

  // ==================== PREVIEW & LETTERHEAD VIEW ====================
  if (view === "preview" && draft) {
    return (
      <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6">
        {/* Preview Toolbar (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-3 print:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setView("compose")}
              className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
            >
              <AppIcon name="chevronLeft" size={14} />
              <span>Back to Editor</span>
            </button>
            <button
              type="button"
              onClick={() => setLetterheadModalOpen(true)}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
            >
              Edit Letterhead &amp; Logo
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-1.5 text-[12px] font-semibold text-[var(--color-txt)]">
              <input
                type="checkbox"
                checked={includeLetterhead}
                onChange={(e) => setIncludeLetterhead(e.target.checked)}
              />
              <span>Letterhead</span>
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-[12px] font-semibold text-[var(--color-txt)]">
              <input
                type="checkbox"
                checked={showMarkingScheme}
                onChange={(e) => setShowMarkingScheme(e.target.checked)}
              />
              <span>Marking Scheme</span>
            </label>
            <button
              type="button"
              onClick={() => handleDownloadWord(draft)}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
            >
              Download Word (.doc)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-[9px] px-3.5 py-1.5 text-[12px] font-bold"
              style={{
                backgroundColor: "var(--color-shell-accent)",
                color: "var(--color-shell-accent-ink)",
              }}
            >
              Print / Save PDF
            </button>
          </div>
        </div>

        {/* Printable Exam Sheet */}
        <article className="rounded-[12px] border border-[var(--color-border)] bg-white p-8 text-slate-900 shadow-sm print:border-0 print:p-0 print:shadow-none">
          {includeLetterhead && (
            <header className="mb-5 flex items-center gap-4 border-b-2 border-[var(--color-navy)] pb-4">
              {letterhead.logoUrl && (
                <img
                  src={letterhead.logoUrl}
                  alt={letterhead.schoolName}
                  className="h-16 w-16 shrink-0 rounded-lg object-contain"
                />
              )}
              <div className="flex-1 text-center">
                <div className="text-lg font-bold uppercase tracking-wide text-[var(--color-navy)]">
                  {letterhead.schoolName}
                </div>
                {letterhead.motto && (
                  <div className="text-xs italic text-slate-600">
                    {letterhead.motto}
                  </div>
                )}
                {letterhead.department && (
                  <div className="mt-0.5 text-xs font-bold uppercase tracking-wider text-[var(--color-primary)]">
                    {letterhead.department}
                  </div>
                )}
              </div>
            </header>
          )}

          <div className="mb-6 text-center">
            <h1 className="text-xl font-bold uppercase text-slate-950">
              {draft.title || "Examination Paper"}
            </h1>
            <div className="mt-1.5 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs font-semibold text-slate-700">
              <span>Subject: {draft.subject || "—"}</span>
              <span>Class: {draft.class_level || "—"}</span>
              <span>Year: {draft.academic_year || "—"}</span>
              <span>Duration: {draft.duration_minutes} mins</span>
              <span>Total: {totalMarks} marks</span>
            </div>
            {draft.examiner_name && (
              <div className="mt-1 text-xs text-slate-500">
                Examiner: {draft.examiner_name}
              </div>
            )}
            {draft.instructions.trim() && (
              <div className="mt-3 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-left text-xs text-slate-800">
                <strong>INSTRUCTIONS:</strong> {draft.instructions}
              </div>
            )}
          </div>

          <ol className="space-y-5 pl-5 text-sm">
            {draft.questions.map((q) => (
              <li key={q.id} className="space-y-1.5">
                <div className="flex items-start justify-between gap-4">
                  <div className="whitespace-pre-wrap font-semibold text-slate-900">
                    {q.prompt || "(Empty question)"}
                  </div>
                  <span className="shrink-0 text-xs font-bold text-slate-600">
                    [{q.marks} {q.marks === 1 ? "mark" : "marks"}]
                  </span>
                </div>
                {q.options.filter(Boolean).length > 0 && (
                  <div className="grid grid-cols-1 gap-1 pl-2 text-xs text-slate-800 sm:grid-cols-2">
                    {q.options.map((opt, oi) =>
                      opt.trim() ? (
                        <div key={oi}>
                          {String.fromCharCode(65 + oi)}) {opt}
                        </div>
                      ) : null,
                    )}
                  </div>
                )}
                {showMarkingScheme && q.answerKey.trim() && (
                  <div className="rounded bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900">
                    <strong>Marking Guide:</strong> {q.answerKey}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </article>

        {/* Letterhead Editor Modal */}
        {letterheadModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 print:hidden"
            onClick={() => setLetterheadModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[480px] space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
            >
              <h3 className="text-[15px] font-bold text-[var(--color-txt)]">
                School Letterhead &amp; Logo
              </h3>
              <input
                placeholder="School Name"
                value={letterhead.schoolName}
                onChange={(e) =>
                  setLetterhead((p) => ({ ...p, schoolName: e.target.value }))
                }
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                placeholder="School Motto / Tagline"
                value={letterhead.motto}
                onChange={(e) =>
                  setLetterhead((p) => ({ ...p, motto: e.target.value }))
                }
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                placeholder="Department / Header Subtitle"
                value={letterhead.department}
                onChange={(e) =>
                  setLetterhead((p) => ({ ...p, department: e.target.value }))
                }
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                  Upload School Logo (optional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") {
                        setLetterhead((p) => ({
                          ...p,
                          logoUrl: reader.result as string,
                        }));
                      }
                    };
                    reader.readAsDataURL(f);
                  }}
                  className="w-full text-[12px] text-[var(--color-txt)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLetterheadModalOpen(false)}
                  className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    saveLetterhead(sid, letterhead);
                    setLetterheadModalOpen(false);
                  }}
                  className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                  style={{
                    backgroundColor: "var(--color-shell-accent)",
                    color: "var(--color-shell-accent-ink)",
                  }}
                >
                  Save Letterhead
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== SET EXAM COMPOSER VIEW ====================
  if (view === "compose" && draft) {
    return (
      <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6">
        {/* Composer Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setView("list")}
              className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
            >
              <AppIcon name="chevronLeft" size={14} />
              <span>All Exam Papers</span>
            </button>
            <div>
              <h1 className="text-[16px] font-bold text-[var(--color-txt)]">
                Set Exam Paper
              </h1>
              <div className="text-[11.5px] text-[var(--color-muted)]">
                {draft.questions.length} Questions · {totalMarks} Total Marks
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPickerOpen(true);
                if (!pqItems) {
                  void fetchLibraryData().then((res) =>
                    setPqItems(res.content),
                  );
                }
              }}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
            >
              Search Past Questions
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void persistExam(draft)}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 py-1.5 text-[12px] font-bold text-[var(--color-txt)]"
            >
              {saving ? "Saving…" : "Save Exam"}
            </button>
            <button
              type="button"
              onClick={() => {
                void persistExam(draft);
                setView("preview");
              }}
              className="rounded-[9px] px-4 py-1.5 text-[12px] font-bold"
              style={{
                backgroundColor: "var(--color-shell-accent)",
                color: "var(--color-shell-accent-ink)",
              }}
            >
              Preview &amp; Letterhead →
            </button>
          </div>
        </div>

        {toast && (
          <div className="rounded-[10px] bg-[var(--color-green-bg)] px-4 py-2 text-[12px] font-semibold text-[var(--color-green)]">
            {toast.text}
          </div>
        )}

        {/* Exam Metadata & Instructions Section */}
        <section className="space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4">
          <h2 className="text-[13.5px] font-bold text-[var(--color-txt)]">
            Examination Details &amp; Instructions
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              placeholder="Exam Title (e.g. First Sequence Exam) *"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none sm:col-span-2"
            />
            <select
              value={draft.exam_type}
              onChange={(e) => setDraft({ ...draft, exam_type: e.target.value })}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            >
              <option value="Examination">Examination</option>
              <option value="Test">Test</option>
              <option value="Mock">Mock Examination</option>
              <option value="Assignment">Assignment</option>
            </select>
            <input
              placeholder="Subject (e.g. Physics) *"
              value={draft.subject}
              onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <input
              list="exam-composer-classes"
              placeholder="Class Level (e.g. Form 5)"
              value={draft.class_level}
              onChange={(e) =>
                setDraft({ ...draft, class_level: e.target.value })
              }
              className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <datalist id="exam-composer-classes">
              {classes.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Year"
                value={draft.academic_year}
                onChange={(e) =>
                  setDraft({ ...draft, academic_year: e.target.value })
                }
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                type="number"
                min={10}
                placeholder="Mins"
                value={draft.duration_minutes}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    duration_minutes: Number(e.target.value) || 60,
                  })
                }
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
              Instructions to Candidates
            </label>
            <textarea
              rows={2}
              value={draft.instructions}
              onChange={(e) =>
                setDraft({ ...draft, instructions: e.target.value })
              }
              placeholder="e.g. Answer ALL questions in Section A and any TWO in Section B."
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
          </div>
        </section>

        {/* Questions List: Question 1, Question 2, Question 3... */}
        <section className="space-y-3">
          {draft.questions.map((q, idx) => (
            <div
              key={q.id}
              className="space-y-2.5 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[var(--color-primary-bg)] px-2.5 py-1 text-[12px] font-bold text-[var(--color-primary)]">
                    Question {idx + 1}
                  </span>
                  <input
                    value={q.section}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        questions: draft.questions.map((item, i) =>
                          i === idx ? { ...item, section: e.target.value } : item,
                        ),
                      })
                    }
                    placeholder="Section"
                    className="w-28 rounded-lg border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11.5px] font-semibold text-[var(--color-txt)]"
                  />
                  <div className="flex items-center gap-1 text-[11.5px] text-[var(--color-txt-2)]">
                    <input
                      type="number"
                      min={1}
                      value={q.marks}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          questions: draft.questions.map((item, i) =>
                            i === idx
                              ? { ...item, marks: Number(e.target.value) || 1 }
                              : item,
                          ),
                        })
                      }
                      className="w-14 rounded-lg border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-center text-[11.5px] font-bold text-[var(--color-txt)]"
                    />
                    <span>marks</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11.5px] font-bold">
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const arr = [...draft.questions];
                        [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                        setDraft({ ...draft, questions: arr });
                      }}
                      className="text-[var(--color-txt-2)] hover:text-[var(--color-txt)]"
                    >
                      ↑ Up
                    </button>
                  )}
                  {idx < draft.questions.length - 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const arr = [...draft.questions];
                        [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                        setDraft({ ...draft, questions: arr });
                      }}
                      className="text-[var(--color-txt-2)] hover:text-[var(--color-txt)]"
                    >
                      ↓ Down
                    </button>
                  )}
                  {draft.questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          questions: draft.questions.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-[var(--color-red)]"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>

              <textarea
                rows={3}
                placeholder={`Type Question ${idx + 1} here…`}
                value={q.prompt}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    questions: draft.questions.map((item, i) =>
                      i === idx ? { ...item, prompt: e.target.value } : item,
                    ),
                  })
                }
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none"
              />

              <input
                placeholder="Marking Guide / Answer Key (optional, shown when Marking Scheme is toggled)"
                value={q.answerKey}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    questions: draft.questions.map((item, i) =>
                      i === idx ? { ...item, answerKey: e.target.value } : item,
                    ),
                  })
                }
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[12px] text-[var(--color-txt)] outline-none"
              />
            </div>
          ))}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  questions: [
                    ...draft.questions,
                    makeBlankQuestion(draft.questions.length + 1),
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-[12.5px] font-bold"
              style={{
                backgroundColor: "var(--color-btn-primary)",
                color: "var(--color-btn-primary-ink)",
              }}
            >
              <AppIcon name="plus" size={15} />
              <span>Add Question</span>
            </button>
          </div>
        </section>

        {/* Optional Past-Question Search Modal */}
        {pickerOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
            onClick={() => setPickerOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85vh] w-full max-w-[820px] space-y-3 overflow-y-auto rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-bold text-[var(--color-txt)]">
                  Search Past Questions &amp; Import to Exam
                </h3>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="text-[12px] font-bold text-[var(--color-muted)]"
                >
                  Close
                </button>
              </div>

              {openedPaper ? (
                <div className="space-y-2.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-bold text-[var(--color-txt)]">
                      {openedPaper.item.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenedPaper(null)}
                      className="text-[11.5px] font-bold text-[var(--color-primary)]"
                    >
                      ← Results
                    </button>
                  </div>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto">
                    {openedPaper.extracted.map((eq) => (
                      <label
                        key={eq.id}
                        className="flex cursor-pointer items-start gap-2 rounded-lg bg-[var(--color-surf)] p-2 text-[12px]"
                      >
                        <input
                          type="checkbox"
                          checked={openedPaper.selectedIds.has(eq.id)}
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
                        <span>{eq.prompt}</span>
                      </label>
                    ))}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const chosen = openedPaper.extracted.filter((q) =>
                          openedPaper.selectedIds.has(q.id),
                        );
                        if (chosen.length === 0) return;
                        setDraft({
                          ...draft,
                          questions: [
                            ...draft.questions.filter((q) => q.prompt.trim()),
                            ...chosen,
                          ],
                        });
                        setOpenedPaper(null);
                        setPickerOpen(false);
                      }}
                      className="rounded-lg px-3.5 py-1.5 text-[12px] font-bold"
                      style={{
                        backgroundColor: "var(--color-shell-accent)",
                        color: "var(--color-shell-accent-ink)",
                      }}
                    >
                      Add Selected ({openedPaper.selectedIds.size})
                    </button>
                  </div>
                </div>
              ) : (
                <PastQuestionsSearchPanel
                  items={pqItems ?? []}
                  onUseInExam={(r) => void handleOpenPastPaper(r)}
                  onUseQuestionsInExam={(picked) => {
                    if (!draft || picked.length === 0) return;
                    const added: ExamQuestionItem[] = picked.map((p, idx) => ({
                      id: `pq-${Date.now()}-${idx}`,
                      section: "Section A",
                      marks: 5,
                      prompt: p.text.replace(/^…|…$/g, "").trim(),
                      options: [],
                      answerKey: "",
                    }));
                    setDraft({
                      ...draft,
                      questions: [
                        ...draft.questions.filter((q) => q.prompt.trim()),
                        ...added,
                      ],
                    });
                    setPickerOpen(false);
                  }}
                />
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== EXAM PAPERS LIST VIEW ====================
  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--color-txt)]">
            Exam Papers
          </h1>
          <p className="text-[12.5px] text-[var(--color-txt-2)]">
            Set examination papers, manage instructions and questions, customize your school letterhead, and preview or export for printing.
          </p>
        </div>
        <button
          type="button"
          onClick={startNewExam}
          className="inline-flex h-10 items-center gap-2 rounded-[10px] px-4 text-[13px] font-bold"
          style={{
            backgroundColor: "var(--color-shell-accent)",
            color: "var(--color-shell-accent-ink)",
          }}
        >
          <AppIcon name="plus" size={16} />
          <span>Set Exam Paper</span>
        </button>
      </div>

      {toast && (
        <div className="rounded-[10px] bg-[var(--color-green-bg)] px-4 py-2 text-[12px] font-semibold text-[var(--color-green)]">
          {toast.text}
        </div>
      )}

      {loading ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[13px] text-[var(--color-txt-2)]">
          Loading examination papers…
        </div>
      ) : exams.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center">
          <div className="text-[15px] font-bold text-[var(--color-txt)]">
            No exam papers set yet
          </div>
          <p className="mt-1 text-[12.5px] text-[var(--color-txt-2)]">
            Click &ldquo;Set Exam Paper&rdquo; to enter examination details, instructions, questions, and preview with your school letterhead.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {exams.map((exam) => (
            <div
              key={exam.id}
              className="flex flex-col justify-between rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]"
            >
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-[var(--color-primary)]">
                  <span>
                    {exam.exam_type} · {exam.class_level || "General"}
                  </span>
                  <span>{exam.questions.length} Questions</span>
                </div>
                <h2 className="mt-1 text-[15px] font-bold text-[var(--color-txt)]">
                  {exam.title}
                </h2>
                <div className="mt-1 text-[12px] text-[var(--color-txt-2)]">
                  {exam.subject || "General"} · {exam.academic_year} ·{" "}
                  {exam.duration_minutes} mins
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(exam);
                    setView("compose");
                  }}
                  className="rounded-lg bg-[var(--color-btn-primary)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-btn-primary-ink)]"
                >
                  Edit Questions
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraft(exam);
                    setView("preview");
                  }}
                  className="rounded-lg bg-[var(--color-primary-bg)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-primary)]"
                >
                  Preview &amp; Letterhead
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
