import { useRef, useState } from "react";
import { AppIcon } from "../icons/NavIcons";
import { uploadStorageFile } from "../../api/libraryApi";

export interface ArticleEditorValues {
  title: string;
  description: string;
  category: string;
  thumbnailUrl: string;
  tags: string[];
  body: string;
}

interface ArticleEditorModalProps {
  mode: "create" | "edit";
  initialValues?: Partial<ArticleEditorValues>;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: ArticleEditorValues) => Promise<void> | void;
}

const DEFAULT_CATEGORIES = [
  "Academic",
  "Campus Life",
  "Science & Tech",
  "Exam Tips",
  "Careers",
  "Opinion",
  "General",
];

export function ArticleEditorModal({
  mode,
  initialValues,
  saving,
  error,
  onClose,
  onSubmit,
}: ArticleEditorModalProps) {
  const [title, setTitle] = useState(initialValues?.title ?? "");
  const [description, setDescription] = useState(
    initialValues?.description ?? "",
  );
  const [category, setCategory] = useState(
    initialValues?.category ?? "Academic",
  );
  const [thumbnailUrl, setThumbnailUrl] = useState(
    initialValues?.thumbnailUrl ?? "",
  );
  const [tagsRaw, setTagsRaw] = useState(
    (initialValues?.tags ?? []).join(", "),
  );
  const [body, setBody] = useState(initialValues?.body ?? "");
  const [localError, setLocalError] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingInline, setUploadingInline] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const inlineImgInputRef = useRef<HTMLInputElement | null>(null);

  const insertSnippet = (before: string, after = "", placeholder = "") => {
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => `${prev}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const selected = body.slice(start, end) || placeholder;
    const next =
      body.slice(0, start) + before + selected + after + body.slice(end);
    setBody(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + before.length + selected.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleCoverUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setLocalError(
        "Please choose an image file (PNG, JPG, WebP) for the cover photo.",
      );
      return;
    }
    setUploadingCover(true);
    setLocalError(null);
    const res = await uploadStorageFile(file, "magazine/covers");
    setUploadingCover(false);
    if (res.error || !res.url) {
      setLocalError(res.error ?? "Failed to upload cover image.");
      return;
    }
    setThumbnailUrl(res.url);
  };

  const handleInlineImageUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setLocalError("Please choose an image file (PNG, JPG, WebP) to embed.");
      return;
    }
    setUploadingInline(true);
    setLocalError(null);
    const res = await uploadStorageFile(file, "magazine/inline");
    setUploadingInline(false);
    if (res.error || !res.url) {
      setLocalError(res.error ?? "Failed to upload inline image.");
      return;
    }
    const caption = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
    insertSnippet(`\n\n![${caption}](${res.url})\n\n`);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setLocalError("Please enter a headline for your article.");
      return;
    }
    if (!body.trim()) {
      setLocalError("Please write the article body before publishing.");
      return;
    }
    setLocalError(null);
    const tags = tagsRaw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    await onSubmit({
      title: title.trim(),
      description: description.trim(),
      category: category.trim() || "Academic",
      thumbnailUrl: thumbnailUrl.trim(),
      tags,
      body: body.trim(),
    });
  };

  const displayError = localError ?? error;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === "create" ? "Write Magazine Article" : "Edit Magazine Article"
      }
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleFormSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-[740px] flex-col overflow-hidden rounded-[18px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-brand-bar)] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <AppIcon name="magazine" size={18} />
            <div>
              <h3 className="text-[15px] font-semibold">
                {mode === "create"
                  ? "Write Magazine Article"
                  : "Edit Magazine Article"}
              </h3>
              <p className="text-[11px] text-white/70">
                Supports headings, subheadings, quotes, lists, bold/italic text,
                and images.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"
          >
            <AppIcon name="x" size={18} />
          </button>
        </div>

        {/* Scrollable Fields */}
        <div className="flex-1 space-y-3.5 overflow-y-auto p-5">
          {displayError && (
            <div className="flex items-start gap-2 rounded-[10px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-3.5 py-2.5 text-[12px] font-semibold text-[var(--color-red)]">
              <AppIcon
                name="alertCircle"
                size={15}
                className="mt-0.5 shrink-0"
              />
              <span>{displayError}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--color-txt-2)]">
              Headline *
            </label>
            <input
              required
              placeholder="e.g. How to Master GCE A-Level Physics Practicals"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 py-2.5 text-[14px] font-medium text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--color-txt-2)]">
              Subtitle / Standfirst
            </label>
            <input
              placeholder="A brief one-sentence summary shown below the headline and on the article card"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[var(--color-txt-2)]">
                Category
              </label>
              <input
                list="magazine-categories-list"
                placeholder="Academic, Science, Campus Life..."
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
              />
              <datalist id="magazine-categories-list">
                {DEFAULT_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[var(--color-txt-2)]">
                Tags (comma separated)
              </label>
              <input
                placeholder="GCE, Study Tips, Physics"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                className="w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
              />
            </div>
          </div>

          {/* Cover Image */}
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[var(--color-txt-2)]">
              Cover image (optional)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="url"
                placeholder="Paste image URL or upload a cover photo…"
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                className="min-w-0 flex-1 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
              />
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleCoverUpload(file);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                disabled={uploadingCover}
                onClick={() => coverInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]/40"
              >
                <AppIcon name="upload" size={14} />
                <span>{uploadingCover ? "Uploading…" : "Upload Cover"}</span>
              </button>
            </div>
            {thumbnailUrl && (
              <div className="mt-2 flex items-center gap-3 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-2">
                <img
                  src={thumbnailUrl}
                  alt="Article cover preview"
                  className="h-14 w-24 rounded-md object-cover"
                />
                <span className="min-w-0 flex-1 truncate text-[11.5px] text-[var(--color-txt-2)]">
                  {thumbnailUrl}
                </span>
                <button
                  type="button"
                  onClick={() => setThumbnailUrl("")}
                  className="rounded-md px-2 py-1 text-[11px] font-bold text-[var(--color-red)] hover:bg-[var(--color-red-bg)]"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          {/* Formatting Toolbar + Body */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="text-[12px] font-medium text-[var(--color-txt-2)]">
                Article body *
              </label>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    insertSnippet("\n## ", "\n", "Section Heading")
                  }
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]"
                >
                  H2
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet("\n### ", "\n", "Subheading")}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]"
                >
                  H3
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet("**", "**", "bold text")}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]"
                >
                  Bold
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet("*", "*", "italic text")}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11px] italic font-semibold text-[var(--color-txt)] hover:border-[var(--color-primary)]"
                >
                  Italic
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertSnippet("\n> ", "\n", "Key quote or takeaway")
                  }
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]"
                >
                  Quote
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet("\n- ", "", "List item")}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]"
                >
                  Bullets
                </button>
                <input
                  ref={inlineImgInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleInlineImageUpload(file);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingInline}
                  onClick={() => inlineImgInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11px] font-bold text-[var(--color-primary)] hover:border-[var(--color-primary)]"
                >
                  <AppIcon name="upload" size={11} />
                  <span>{uploadingInline ? "Uploading…" : "Insert Image"}</span>
                </button>
              </div>
            </div>
            <textarea
              ref={textareaRef}
              required
              rows={11}
              placeholder={
                "Write your article using clear paragraphs.\n\n## Section Heading\nUse **bold** or *italic* for emphasis, > for callout quotes, and - for bullet points."
              }
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 py-3 font-sans text-[13.5px] leading-relaxed text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border)] bg-[var(--color-surf)] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[9px] border border-[var(--color-border)] px-4 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || uploadingCover || uploadingInline}
            className="rounded-[9px] px-5 py-2 text-[12.5px] font-bold disabled:opacity-60"
            style={{
              backgroundColor: "var(--color-shell-accent)",
              color: "var(--color-shell-accent-ink)",
            }}
          >
            {saving
              ? mode === "create"
                ? "Publishing…"
                : "Saving…"
              : mode === "create"
                ? "Publish Article"
                : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
