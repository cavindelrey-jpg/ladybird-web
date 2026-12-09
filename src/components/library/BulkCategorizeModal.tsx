import { useState } from "react";
import { AppIcon } from "../icons/NavIcons";
import { CONTENT_TYPE_LABELS, type ContentType } from "../../types/models";

export interface BulkCategorizePatch {
  content_type?: ContentType;
  subject?: string;
  level?: string;
  exam_board?: string;
  year?: number | null;
}

interface BulkCategorizeModalProps {
  open: boolean;
  count: number;
  busy: boolean;
  onClose: () => void;
  onApply: (patch: BulkCategorizePatch) => void;
}

export function BulkCategorizeModal({
  open,
  count,
  busy,
  onClose,
  onApply,
}: BulkCategorizeModalProps) {
  const [contentType, setContentType] = useState<ContentType | "">("");
  const [subject, setSubject] = useState("");
  const [level, setLevel] = useState("");
  const [examBoard, setExamBoard] = useState("");
  const [year, setYear] = useState("");

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const patch: BulkCategorizePatch = {};
    if (contentType) patch.content_type = contentType;
    if (subject.trim()) patch.subject = subject.trim();
    if (level.trim()) patch.level = level.trim();
    if (examBoard.trim()) patch.exam_board = examBoard.trim();
    if (year.trim()) {
      const y = Number(year.trim());
      if (Number.isFinite(y)) patch.year = y;
    }
    if (Object.keys(patch).length === 0) return;
    onApply(patch);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bulk categorize resources"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={busy ? undefined : onClose}
    >
      <div
        className="w-full max-w-[460px] overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-brand-bar)] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <AppIcon
              name="layers"
              size={16}
              className="text-[var(--color-brand-bar-accent)]"
            />
            <h3 className="text-[14px] font-semibold">
              Bulk Categorize {count} Item{count === 1 ? "" : "s"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk categorize"
            className="rounded p-1 text-white/75 hover:bg-white/10 hover:text-white"
          >
            <AppIcon name="x" size={16} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-3 px-5 py-4 text-[12.5px]"
        >
          <p className="text-[11.5px] text-[var(--color-txt-2)]">
            Only fields you fill in will be updated across all selected items in
            a single batch query.
          </p>

          <div>
            <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
              Content Type
            </label>
            <select
              value={contentType}
              onChange={(e) =>
                setContentType(e.target.value as ContentType | "")
              }
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[var(--color-txt)]"
            >
              <option value="">Keep existing</option>
              {(Object.keys(CONTENT_TYPE_LABELS) as ContentType[]).map((t) => (
                <option key={t} value={t}>
                  {CONTENT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Physics"
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[var(--color-txt)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                Level
              </label>
              <input
                type="text"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                placeholder="e.g. A-Level"
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[var(--color-txt)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                Exam Board
              </label>
              <input
                type="text"
                value={examBoard}
                onChange={(e) => setExamBoard(e.target.value)}
                placeholder="e.g. GCE / CAP"
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[var(--color-txt)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                Year
              </label>
              <input
                type="number"
                min={1980}
                max={2035}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="e.g. 2025"
                className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[var(--color-txt)]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-[9px] px-4 py-2 text-[12px] font-semibold disabled:opacity-50"
              style={{
                backgroundColor: "var(--color-shell-accent)",
                color: "var(--color-shell-accent-ink)",
              }}
            >
              {busy ? "Applying…" : "Apply to Selected"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
