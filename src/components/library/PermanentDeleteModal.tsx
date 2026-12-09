import { useEffect, useState } from "react";
import { AppIcon } from "../icons/NavIcons";
import { formatBytes, type AcademicContent } from "../../types/models";

interface PermanentDeleteModalProps {
  items: AcademicContent[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function PermanentDeleteModal({
  items,
  busy,
  onCancel,
  onConfirm,
}: PermanentDeleteModalProps) {
  const [confirmText, setConfirmText] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);

  // Reset confirmation inputs whenever the modal opens for a new set of items
  const itemKey = items.map((i) => i.id).join(",");
  useEffect(() => {
    setConfirmText("");
    setAcknowledged(items.length === 1);
  }, [itemKey, items.length]);

  if (items.length === 0) return null;

  const requiresTypedConfirm = items.length > 1;
  const totalBytes = items.reduce(
    (sum, i) =>
      sum + (i.file_size_bytes ?? 0) + (i.solution_file_size_bytes ?? 0),
    0,
  );
  const canSubmit =
    !busy &&
    (items.length === 1 ||
      (acknowledged && confirmText.trim().toUpperCase() === "DELETE"));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Permanent deletion confirmation"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      onClick={busy ? undefined : onCancel}
    >
      <div
        className="w-full max-w-[480px] overflow-hidden rounded-[16px] border border-[var(--color-red)]/40 bg-[var(--color-surf)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--color-red)]/25 bg-[var(--color-red-bg)] px-5 py-3.5 text-[var(--color-red)]">
          <AppIcon name="alertCircle" size={20} />
          <div>
            <h3 className="text-[14.5px] font-semibold">
              Permanently Delete {items.length} Resource
              {items.length === 1 ? "" : "s"}?
            </h3>
            <p className="text-[11.5px] opacity-90">
              Irreversible action • Cannot be undone or restored from Trash
            </p>
          </div>
        </div>

        <div className="space-y-3.5 px-5 py-4 text-[12.5px] text-[var(--color-txt)]">
          <p className="leading-relaxed text-[var(--color-txt-2)]">
            You are about to permanently remove{" "}
            <strong className="text-[var(--color-txt)]">
              {items.length} file{items.length === 1 ? "" : "s"}
            </strong>{" "}
            ({formatBytes(totalBytes)}) from both the Supabase database and the{" "}
            <code className="font-mono text-[11.5px]">app-content</code> storage
            bucket.
          </p>

          <div className="max-h-[120px] space-y-1 overflow-y-auto rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-2.5 text-[11.5px]">
            {items.slice(0, 12).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2"
              >
                <span className="truncate font-semibold">{item.title}</span>
                <span className="shrink-0 text-[10.5px] text-[var(--color-muted)]">
                  {formatBytes(item.file_size_bytes)}
                </span>
              </div>
            ))}
            {items.length > 12 && (
              <div className="pt-1 text-[10.5px] font-bold text-[var(--color-muted)]">
                + {items.length - 12} more item(s)
              </div>
            )}
          </div>

          {requiresTypedConfirm && (
            <>
              <label className="flex cursor-pointer items-start gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-2.5 text-[12px]">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I understand this permanently erases the selected records and
                  unreferenced storage files.
                </span>
              </label>

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                  Type{" "}
                  <code className="font-mono text-[var(--color-red)]">
                    DELETE
                  </code>{" "}
                  to confirm bulk permanent removal:
                </label>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 font-mono text-[12.5px] font-bold text-[var(--color-txt)] outline-none focus:border-[var(--color-red)]"
                />
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border)] bg-[var(--color-surf-2)] px-5 py-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 rounded-[9px] px-4 py-2 text-[12px] font-semibold text-white transition-opacity disabled:opacity-45"
            style={{ backgroundColor: "var(--color-red)" }}
          >
            <AppIcon name="trash" size={14} />
            <span>{busy ? "Deleting…" : "Delete Permanently"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
