import { useState, type FormEvent } from "react";
import { AppIcon } from "../icons/NavIcons";
import {
  createAcademicContent,
  parseFilenameMetadata,
  updateAcademicContent,
  uploadStorageFile,
} from "../../api/libraryApi";
import {
  CONTENT_TYPE_LABELS,
  type AcademicContent,
  type ContentType,
  type LibraryFolder,
} from "../../types/models";

interface ContentEditorModalProps {
  open: boolean;
  editingItem: AcademicContent | null;
  folders: LibraryFolder[];
  defaultFolderId: string | null;
  uploaderId: string | null;
  uploaderName: string;
  institutionId: string | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ContentEditorModal({
  open,
  editingItem,
  folders,
  defaultFolderId,
  uploaderId,
  uploaderName,
  institutionId,
  onClose,
  onSaved,
}: ContentEditorModalProps) {
  const [title, setTitle] = useState(editingItem?.title ?? "");
  const [description, setDescription] = useState(
    editingItem?.description ?? "",
  );
  const [contentType, setContentType] = useState<ContentType>(
    editingItem?.content_type ?? "pastPaper",
  );
  const [subject, setSubject] = useState(editingItem?.subject ?? "");
  const [level, setLevel] = useState(editingItem?.level ?? "");
  const [examBoard, setExamBoard] = useState(editingItem?.exam_board ?? "");
  const [year, setYear] = useState(
    editingItem?.year ? String(editingItem.year) : "",
  );
  const [folderId, setFolderId] = useState(
    editingItem?.folder_id ?? defaultFolderId ?? "",
  );
  const [tagsText, setTagsText] = useState(editingItem?.tags?.join(", ") ?? "");
  const [primaryFile, setPrimaryFile] = useState<File | null>(null);
  const [solutionFile, setSolutionFile] = useState<File | null>(null);
  const [solutionTitle, setSolutionTitle] = useState(
    editingItem?.solution_title ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handlePrimaryFilePick = (file: File | null) => {
    setPrimaryFile(file);
    if (file && !editingItem && !title.trim()) {
      const parsed = parseFilenameMetadata(file.name);
      setTitle(parsed.title);
      if (!subject && parsed.subject) setSubject(parsed.subject);
      if (!level && parsed.level) setLevel(parsed.level);
      if (!examBoard && parsed.examBoard) setExamBoard(parsed.examBoard);
      if (!year && parsed.year) setYear(String(parsed.year));
      setContentType(parsed.contentType);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Resource title is required.");
      return;
    }
    if (!editingItem && !primaryFile) {
      setError("Please select a file to upload.");
      return;
    }

    setSaving(true);
    setError(null);

    let fileUrl = editingItem?.file_url ?? null;
    let fileSize = editingItem?.file_size_bytes ?? null;

    if (primaryFile) {
      const up = await uploadStorageFile(primaryFile, "academic_content");
      if (up.error || !up.url) {
        setSaving(false);
        setError(up.error ?? "File upload failed");
        return;
      }
      fileUrl = up.url;
      fileSize = primaryFile.size;
    }

    let solUrl = editingItem?.solution_file_url ?? null;
    let solSize = editingItem?.solution_file_size_bytes ?? null;
    let solLabel = solutionTitle.trim() || editingItem?.solution_title || null;

    if (solutionFile) {
      const solUp = await uploadStorageFile(
        solutionFile,
        "academic_content/solutions",
      );
      if (solUp.error || !solUp.url) {
        setSaving(false);
        setError(solUp.error ?? "Solution PDF upload failed");
        return;
      }
      solUrl = solUp.url;
      solSize = solutionFile.size;
      if (!solLabel) solLabel = solutionFile.name.replace(/\.[^.]+$/, "");
    }

    const tags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const parsedYear = year.trim() ? Number(year.trim()) : null;

    if (editingItem) {
      const res = await updateAcademicContent(editingItem.id, {
        title: title.trim(),
        description: description.trim(),
        content_type: contentType,
        subject: subject.trim(),
        level: level.trim(),
        exam_board: examBoard.trim(),
        year: Number.isFinite(parsedYear) ? parsedYear : null,
        folder_id: folderId || null,
        tags,
        file_url: fileUrl,
        file_size_bytes: fileSize,
        solution_file_url: solUrl,
        solution_title: solLabel,
        solution_file_size_bytes: solSize,
      });
      setSaving(false);
      if (res.error) {
        setError(res.error);
        return;
      }
    } else {
      const res = await createAcademicContent({
        title: title.trim(),
        description: description.trim(),
        content_type: contentType,
        subject: subject.trim(),
        level: level.trim(),
        exam_board: examBoard.trim(),
        year: Number.isFinite(parsedYear) ? parsedYear : null,
        folder_id: folderId || null,
        institution_id: institutionId,
        uploaded_by: uploaderId,
        uploader_name: uploaderName,
        file_url: fileUrl,
        file_size_bytes: fileSize,
        tags,
        solution_file_url: solUrl,
        solution_title: solLabel,
        solution_file_size_bytes: solSize,
      });
      setSaving(false);
      if (res.error) {
        setError(res.error);
        return;
      }
    }

    onSaved();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[20px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl">
        <div
          className="flex items-center justify-between border-b border-white/10 px-6 py-4 text-white"
          style={{ backgroundColor: "var(--color-brand-bar)" }}
        >
          <h2 className="text-[15.5px] font-semibold">
            {editingItem ? "Edit Library Resource" : "Upload Library Resource"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10"
          >
            <AppIcon name="x" size={18} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto p-6"
        >
          {error && (
            <div className="rounded-[10px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-3.5 py-2.5 text-[12px] font-semibold text-[var(--color-red)]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-bold text-[var(--color-txt)]">
                Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. GCE Physics Paper 2 (2024)"
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)]"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-bold text-[var(--color-txt)]">
                Folder
              </label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)]"
              >
                <option value="">Unfiled (Root)</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.emoji ? `${f.emoji} ` : ""}
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-bold text-[var(--color-txt)]">
                Content Type
              </label>
              <select
                value={contentType}
                onChange={(e) => setContentType(e.target.value as ContentType)}
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)]"
              >
                {Object.entries(CONTENT_TYPE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-bold text-[var(--color-txt)]">
                Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Electrotechnics"
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-bold text-[var(--color-txt)]">
                Level / Class
              </label>
              <input
                type="text"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                placeholder="e.g. A-Level, Vocational"
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-bold text-[var(--color-txt)]">
                Exam Board / Series
              </label>
              <input
                type="text"
                value={examBoard}
                onChange={(e) => setExamBoard(e.target.value)}
                placeholder="e.g. GCE, Baccalauréat, BTS"
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-bold text-[var(--color-txt)]">
                Year
              </label>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2025"
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-bold text-[var(--color-txt)]">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief study notes or exam coverage summary..."
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-bold text-[var(--color-txt)]">
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="physics, gce, mechanics"
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-bold text-[var(--color-txt)]">
                {editingItem
                  ? "Replace Primary File (optional)"
                  : "Primary File *"}
              </label>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.epub"
                onChange={(e) =>
                  handlePrimaryFilePick(e.target.files?.[0] ?? null)
                }
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-2 text-[12px] text-[var(--color-txt)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-bold text-[var(--color-txt)]">
                Paired Solution / Marking Guide PDF
              </label>
              <input
                type="file"
                accept=".pdf"
                onChange={(e) => setSolutionFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-2 text-[12px] text-[var(--color-txt)]"
              />
            </div>

            {(solutionFile || editingItem?.solution_file_url) && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[12px] font-bold text-[var(--color-txt)]">
                  Solution Label
                </label>
                <input
                  type="text"
                  value={solutionTitle}
                  onChange={(e) => setSolutionTitle(e.target.value)}
                  placeholder="e.g. Official Marking Guide"
                  className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)]"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--color-border)] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-4 py-2 text-[12.5px] font-bold text-[var(--color-txt)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-[10px] px-5 py-2 text-[12.5px] font-bold disabled:opacity-50"
              style={{
                backgroundColor: "var(--color-shell-accent)",
                color: "var(--color-shell-accent-ink)",
              }}
            >
              {saving
                ? "Saving…"
                : editingItem
                  ? "Save Changes"
                  : "Upload Resource"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
