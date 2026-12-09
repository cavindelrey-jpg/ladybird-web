import { useRef, useState, type DragEvent } from "react";
import { AppIcon } from "../icons/NavIcons";
import {
  createAcademicContent,
  parseFilenameMetadata,
  runWithConcurrency,
  uploadStorageFile,
} from "../../api/libraryApi";
import {
  CONTENT_TYPE_LABELS,
  formatBytes,
  type ContentType,
  type LibraryFolder,
} from "../../types/models";

interface QueueItem {
  localId: string;
  file: File;
  title: string;
  subject: string;
  level: string;
  examBoard: string;
  year: string;
  contentType: ContentType;
  pairedSolutionFile: File | null;
  pairingKey: string;
  status: "ready" | "uploading" | "done" | "error";
  errorMsg?: string;
}

interface BulkUploadModalProps {
  open: boolean;
  folders: LibraryFolder[];
  defaultFolderId: string | null;
  uploaderId: string | null;
  uploaderName: string;
  institutionId: string | null;
  onClose: () => void;
  onComplete: () => void;
}

export function BulkUploadModal({
  open,
  folders,
  defaultFolderId,
  uploaderId,
  uploaderName,
  institutionId,
  onClose,
  onComplete,
}: BulkUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [targetFolderId, setTargetFolderId] = useState<string>(
    defaultFolderId ?? "",
  );
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [unmatchedSolutions, setUnmatchedSolutions] = useState<
    Array<{ id: string; file: File; pairingKey: string }>
  >([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  if (!open) return null;

  const ingestFiles = (files: FileList | File[]) => {
    const incoming = Array.from(files);
    const nextItems: QueueItem[] = [...queue];
    const nextSolutions = [...unmatchedSolutions];

    const parsedIncoming = incoming.map((file) => ({
      file,
      meta: parseFilenameMetadata(file.name),
    }));

    // 1. Add primary documents first
    for (const { file, meta } of parsedIncoming) {
      if (meta.isSolution) continue;
      nextItems.push({
        localId: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        title: meta.title,
        subject: meta.subject,
        level: meta.level,
        examBoard: meta.examBoard,
        year: meta.year ? String(meta.year) : "",
        contentType: meta.contentType,
        pairedSolutionFile: null,
        pairingKey: meta.pairingKey,
        status: "ready",
      });
    }

    // 2. Attempt automatic pairing for Solution / Marking Guide PDFs
    for (const { file, meta } of parsedIncoming) {
      if (!meta.isSolution) continue;
      const match = nextItems.find(
        (item) =>
          !item.pairedSolutionFile &&
          item.pairingKey &&
          (item.pairingKey === meta.pairingKey ||
            (meta.subject &&
              meta.year &&
              item.subject.toLowerCase() === meta.subject.toLowerCase() &&
              item.year === String(meta.year))),
      );
      if (match) {
        match.pairedSolutionFile = file;
        match.contentType = "pastPaper";
      } else {
        nextSolutions.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          file,
          pairingKey: meta.pairingKey,
        });
      }
    }

    setQueue(nextItems);
    setUnmatchedSolutions(nextSolutions);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      ingestFiles(e.dataTransfer.files);
    }
  };

  const updateRow = (localId: string, patch: Partial<QueueItem>) => {
    setQueue((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, ...patch } : row)),
    );
  };

  const removeRow = (localId: string) => {
    setQueue((prev) => prev.filter((r) => r.localId !== localId));
  };

  const attachUnmatchedSolution = (rowId: string, solId: string) => {
    const sol = unmatchedSolutions.find((s) => s.id === solId);
    if (!sol) return;
    updateRow(rowId, {
      pairedSolutionFile: sol.file,
      contentType: "pastPaper",
    });
    setUnmatchedSolutions((prev) => prev.filter((s) => s.id !== solId));
  };

  const detachSolution = (row: QueueItem) => {
    if (!row.pairedSolutionFile) return;
    const solFile = row.pairedSolutionFile;
    updateRow(row.localId, { pairedSolutionFile: null });
    setUnmatchedSolutions((prev) => [
      ...prev,
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        file: solFile,
        pairingKey: row.pairingKey,
      },
    ]);
  };

  const promoteSolutionToStandalone = (solId: string) => {
    const sol = unmatchedSolutions.find((s) => s.id === solId);
    if (!sol) return;
    const meta = parseFilenameMetadata(sol.file.name);
    setQueue((prev) => [
      ...prev,
      {
        localId: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file: sol.file,
        title: meta.title,
        subject: meta.subject,
        level: meta.level,
        examBoard: meta.examBoard,
        year: meta.year ? String(meta.year) : "",
        contentType: "pastPaper",
        pairedSolutionFile: null,
        pairingKey: meta.pairingKey,
        status: "ready",
      },
    ]);
    setUnmatchedSolutions((prev) => prev.filter((s) => s.id !== solId));
  };

  const runBulkUpload = async (retryOnly = false) => {
    const targets = queue.filter((item) =>
      retryOnly ? item.status === "error" : item.status !== "done",
    );
    if (targets.length === 0 || uploading) return;
    setUploading(true);
    let succeeded = 0;

    // Upload up to 4 items concurrently; for paired past papers, upload main + solution in parallel!
    await runWithConcurrency(targets, 4, async (item) => {
      updateRow(item.localId, { status: "uploading", errorMsg: undefined });

      const [mainUp, solUp] = await Promise.all([
        uploadStorageFile(item.file, "academic_content"),
        item.pairedSolutionFile
          ? uploadStorageFile(
              item.pairedSolutionFile,
              "academic_content/solutions",
            )
          : Promise.resolve(null),
      ]);

      if (mainUp.error || !mainUp.url) {
        updateRow(item.localId, {
          status: "error",
          errorMsg: mainUp.error ?? "Primary file upload failed",
        });
        return;
      }

      if (item.pairedSolutionFile && (!solUp || solUp.error || !solUp.url)) {
        updateRow(item.localId, {
          status: "error",
          errorMsg: `Solution upload failed: ${solUp?.error ?? "Unknown error"}`,
        });
        return;
      }

      const solutionUrl = solUp?.url ?? null;
      const solutionTitle = item.pairedSolutionFile
        ? item.pairedSolutionFile.name.replace(/\.[^.]+$/, "")
        : null;
      const solutionSize = item.pairedSolutionFile
        ? item.pairedSolutionFile.size
        : null;

      const yearNum = item.year.trim() ? Number(item.year.trim()) : null;
      const created = await createAcademicContent({
        title: item.title,
        description: "",
        content_type: item.contentType,
        subject: item.subject,
        level: item.level,
        exam_board: item.examBoard,
        year: Number.isFinite(yearNum) ? yearNum : null,
        folder_id: targetFolderId || null,
        institution_id: institutionId,
        uploaded_by: uploaderId,
        uploader_name: uploaderName,
        file_url: mainUp.url,
        file_size_bytes: item.file.size,
        tags: [item.subject, item.level, item.examBoard].filter(Boolean),
        solution_file_url: solutionUrl,
        solution_title: solutionTitle,
        solution_file_size_bytes: solutionSize,
      });

      if (created.error) {
        updateRow(item.localId, { status: "error", errorMsg: created.error });
      } else {
        updateRow(item.localId, { status: "done" });
        succeeded++;
      }
    });

    setUploading(false);
    if (succeeded > 0) {
      onComplete();
    }
  };

  const pairedCount = queue.filter((q) => Boolean(q.pairedSolutionFile)).length;
  const pendingCount = queue.filter((q) => q.status !== "done").length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-upload-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-[1040px] flex-col overflow-hidden rounded-[20px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl">
        {/* Header */}
        <div
          className="flex items-center justify-between border-b border-white/10 px-6 py-4 text-white"
          style={{ backgroundColor: "var(--color-brand-bar)" }}
        >
          <div className="flex items-center gap-3">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-[10px]"
              style={{
                backgroundColor: "var(--color-shell-accent)",
                color: "var(--color-shell-accent-ink)",
              }}
            >
              <AppIcon name="upload" size={19} />
            </span>
            <div>
              <h2 id="bulk-upload-title" className="text-[16px] font-semibold">
                Bulk Upload &amp; Past-Paper Pairing Queue
              </h2>
              <p className="text-[11.5px] text-white/75">
                Drop PDFs, books, or marking guides — filenames are auto-parsed
                and Question + Solution PDFs pair automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            aria-label="Close bulk upload modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10"
          >
            <AppIcon name="x" size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {/* Target folder + Dropzone */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <label className="mb-1.5 block text-[12px] font-bold text-[var(--color-txt)]">
                Destination Folder
              </label>
              <select
                value={targetFolderId}
                onChange={(e) => setTargetFolderId(e.target.value)}
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2.5 text-[13px] text-[var(--color-txt)]"
              >
                <option value="">Unfiled (Root)</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.emoji ? `${f.emoji} ` : ""}
                    {f.name}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-[var(--color-txt-2)]">
                Tip: Include &ldquo;Solution&rdquo;, &ldquo;Marking
                Guide&rdquo;, or &ldquo;MS&rdquo; in answer filenames for
                automatic pairing.
              </p>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-[14px] border-2 border-dashed px-6 py-5 text-center transition-colors lg:col-span-8 ${
                isDragging
                  ? "border-[var(--color-shell-accent)] bg-[var(--color-gold-bg)]"
                  : "border-[var(--color-border)] bg-[var(--color-surf-2)] hover:border-[var(--color-primary)]"
              }`}
            >
              <AppIcon
                name="upload"
                size={24}
                className="text-[var(--color-primary)]"
              />
              <div className="mt-2 text-[13px] font-bold text-[var(--color-txt)]">
                Drag &amp; drop files here, or click to browse
              </div>
              <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
                Supports PDF, DOCX, PPTX, EPUB — batch multiple question papers
                &amp; solutions together
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.ppt,.pptx,.epub"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) ingestFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          {/* Unmatched Solutions Banner */}
          {unmatchedSolutions.length > 0 && (
            <div className="rounded-[12px] border border-[var(--color-shell-accent)]/40 bg-[var(--color-gold-bg)] p-3.5">
              <div className="flex items-center gap-2 text-[12.5px] font-bold text-[var(--color-gold-ink)]">
                <AppIcon name="link" size={15} />
                <span>
                  {unmatchedSolutions.length} Unpaired Solution / Marking Guide
                  PDF
                  {unmatchedSolutions.length === 1 ? "" : "s"} Detected
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {unmatchedSolutions.map((sol) => (
                  <div
                    key={sol.id}
                    className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-shell-accent)]/40 bg-[var(--color-surf)] px-2.5 py-1.5 text-[11.5px]"
                  >
                    <span className="max-w-[220px] truncate font-semibold text-[var(--color-txt)]">
                      {sol.file.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => promoteSolutionToStandalone(sol.id)}
                      className="text-[11px] font-bold text-[var(--color-primary)] hover:underline"
                    >
                      Upload Standalone
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Review Table */}
          {queue.length > 0 ? (
            <div className="overflow-x-auto rounded-[14px] border border-[var(--color-border)]">
              <table className="w-full min-w-[780px] border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surf-2)] text-[11px] font-bold text-[var(--color-txt-2)]">
                    <th className="px-3 py-2.5">Title &amp; File</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Subject</th>
                    <th className="px-3 py-2.5">Year</th>
                    <th className="px-3 py-2.5">Paired Solution</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {queue.map((row) => (
                    <tr key={row.localId} className="bg-[var(--color-surf)]">
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          value={row.title}
                          onChange={(e) =>
                            updateRow(row.localId, { title: e.target.value })
                          }
                          disabled={uploading || row.status === "done"}
                          className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[12px] font-semibold text-[var(--color-txt)]"
                        />
                        <div className="mt-1 text-[10.5px] text-[var(--color-muted)]">
                          {row.file.name} • {formatBytes(row.file.size)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={row.contentType}
                          onChange={(e) =>
                            updateRow(row.localId, {
                              contentType: e.target.value as ContentType,
                            })
                          }
                          disabled={uploading || row.status === "done"}
                          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11.5px] text-[var(--color-txt)]"
                        >
                          {Object.entries(CONTENT_TYPE_LABELS).map(
                            ([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ),
                          )}
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          value={row.subject}
                          placeholder="e.g. Physics"
                          onChange={(e) =>
                            updateRow(row.localId, { subject: e.target.value })
                          }
                          disabled={uploading || row.status === "done"}
                          className="w-[120px] rounded-md border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11.5px] text-[var(--color-txt)]"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          value={row.year}
                          placeholder="2025"
                          onChange={(e) =>
                            updateRow(row.localId, { year: e.target.value })
                          }
                          disabled={uploading || row.status === "done"}
                          className="w-[64px] rounded-md border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11.5px] text-[var(--color-txt)]"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        {row.pairedSolutionFile ? (
                          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-green-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-green)]">
                            <AppIcon name="link" size={12} />
                            <span className="max-w-[130px] truncate">
                              {row.pairedSolutionFile.name}
                            </span>
                            {!uploading && row.status !== "done" && (
                              <button
                                type="button"
                                onClick={() => detachSolution(row)}
                                title="Unpair solution"
                                className="ml-0.5 hover:text-[var(--color-red)]"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        ) : unmatchedSolutions.length > 0 ? (
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              if (e.target.value) {
                                attachUnmatchedSolution(
                                  row.localId,
                                  e.target.value,
                                );
                              }
                            }}
                            disabled={uploading || row.status === "done"}
                            className="max-w-[155px] rounded-md border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11px] text-[var(--color-txt-2)]"
                          >
                            <option value="">Pair solution…</option>
                            {unmatchedSolutions.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.file.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-[11px] text-[var(--color-muted)]">
                            None
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {row.status === "done" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-green-bg)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--color-green)]">
                            <AppIcon name="check" size={11} />
                            Uploaded
                          </span>
                        )}
                        {row.status === "uploading" && (
                          <span className="rounded-full bg-[var(--color-primary-bg)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--color-primary)]">
                            Uploading…
                          </span>
                        )}
                        {row.status === "ready" && (
                          <span className="rounded-full bg-[var(--color-surf-2)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--color-txt-2)]">
                            Ready
                          </span>
                        )}
                        {row.status === "error" && (
                          <span
                            title={row.errorMsg}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--color-red-bg)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--color-red)]"
                          >
                            <AppIcon name="alertCircle" size={11} />
                            Error
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => removeRow(row.localId)}
                          disabled={uploading}
                          className="rounded-md p-1 text-[var(--color-muted)] hover:bg-[var(--color-red-bg)] hover:text-[var(--color-red)]"
                          title="Remove from queue"
                        >
                          <AppIcon name="trash" size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-[14px] border border-dashed border-[var(--color-border)] py-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
              No files queued yet. Drop files above to start auto-parsing
              metadata and pairing past papers with marking guides.
            </div>
          )}
        </div>

        {/* Persistent Bottom Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] bg-[var(--color-surf-2)] px-6 py-3.5">
          <div className="text-[12px] font-medium text-[var(--color-txt-2)]">
            <strong className="text-[var(--color-txt)]">{queue.length}</strong>{" "}
            queued •{" "}
            <strong className="text-[var(--color-green)]">{pairedCount}</strong>{" "}
            paired with solutions
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={uploading}
              className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-2 text-[12.5px] font-bold text-[var(--color-txt)]"
            >
              Close
            </button>
            {queue.some((r) => r.status === "error") && !uploading && (
              <button
                type="button"
                onClick={() => void runBulkUpload(true)}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--color-red)]/40 bg-[var(--color-red-bg)] px-3.5 py-2 text-[12.5px] font-bold text-[var(--color-red)]"
              >
                <AppIcon name="refresh" size={14} />
                <span>Retry Failed</span>
              </button>
            )}
            <button
              type="button"
              disabled={uploading || pendingCount === 0}
              onClick={() => void runBulkUpload(false)}
              className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-[12.5px] font-bold transition-opacity hover:opacity-95 disabled:opacity-50"
              style={{
                backgroundColor: "var(--color-shell-accent)",
                color: "var(--color-shell-accent-ink)",
              }}
            >
              <AppIcon name="upload" size={15} />
              <span>
                {uploading
                  ? "Uploading Batch (4x Parallel)…"
                  : `Upload ${pendingCount} Resource${pendingCount === 1 ? "" : "s"}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
