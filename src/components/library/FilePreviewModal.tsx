import { useEffect, useRef, useState } from "react";
import { AppIcon } from "../icons/NavIcons";
import { useAuth } from "../../context/AuthContext";
import { BRAND } from "../../config/brand";
import { recordContentView } from "../../api/libraryApi";
import {
  extractEpubChapters,
  type EpubChapter,
} from "../../lib/documentSearch";
import {
  CONTENT_TYPE_LABELS,
  formatBytes,
  type AcademicContent,
} from "../../types/models";

interface FilePreviewModalProps {
  item: AcademicContent | null;
  initialMode?: "primary" | "solution";
  isSaved?: boolean;
  onToggleSave?: (item: AcademicContent) => void;
  onClose: () => void;
}

interface PdfPageProxy {
  getViewport(params: { scale: number }): { width: number; height: number };
  render(params: {
    canvasContext: CanvasRenderingContext2D;
    viewport: { width: number; height: number };
  }): { promise: Promise<void>; cancel?: () => void };
}

interface PdfDocumentProxy {
  numPages: number;
  getPage(pageNum: number): Promise<PdfPageProxy>;
  destroy?: () => Promise<void>;
}

interface PdfJsModule {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(src: { data: ArrayBuffer }): {
    promise: Promise<PdfDocumentProxy>;
  };
}

let pdfjsPromise: Promise<PdfJsModule> | null = null;

function loadPdfJs(): Promise<PdfJsModule> {
  if (!pdfjsPromise) {
    const modulePath = "/vendor/pdfjs/pdf.min.mjs";
    pdfjsPromise = (
      import(/* @vite-ignore */ modulePath) as Promise<PdfJsModule>
    )
      .then((mod) => {
        if (mod.GlobalWorkerOptions) {
          mod.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
        }
        return mod;
      })
      .catch((err) => {
        // Clear cached rejected promise so subsequent retries succeed when connectivity returns
        pdfjsPromise = null;
        throw err;
      });
  }
  return pdfjsPromise;
}

function detectPreviewKind(
  url: string | null | undefined,
): "pdf" | "epub" | "image" | "video" | "other" {
  if (!url || url.startsWith("#")) return "other";
  const clean = url.split("?")[0].toLowerCase();
  if (clean.endsWith(".pdf")) return "pdf";
  if (clean.endsWith(".epub")) return "epub";
  if (/\.(png|jpe?g|gif|webp|svg|bmp)$/.test(clean)) return "image";
  if (/\.(mp4|webm|mov|ogg)$/.test(clean)) return "video";
  return "pdf";
}

export function FilePreviewModal({
  item,
  initialMode = "primary",
  isSaved = false,
  onToggleSave,
  onClose,
}: FilePreviewModalProps) {
  const { profile, user } = useAuth();
  const [overrideMode, setOverrideMode] = useState<
    "primary" | "solution" | null
  >(null);
  const mode = overrideMode ?? initialMode;

  // Protected PDF canvas state
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<PdfDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1.25);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [epubChapters, setEpubChapters] = useState<EpubChapter[]>([]);
  const [epubChapterIdx, setEpubChapterIdx] = useState(0);

  const activeUrl =
    item && mode === "solution" && item.solution_file_url
      ? item.solution_file_url
      : (item?.file_url ?? null);
  const activeTitle =
    item && mode === "solution" && item.solution_title
      ? item.solution_title
      : (item?.title ?? "");
  const activeSize =
    item && mode === "solution" && item.solution_file_size_bytes
      ? item.solution_file_size_bytes
      : (item?.file_size_bytes ?? null);
  const kind = detectPreviewKind(activeUrl);
  const hasRealUrl = Boolean(activeUrl && !activeUrl.startsWith("#"));

  // Reset mode override when opening a different item
  useEffect(() => {
    setOverrideMode(null);
    setPageNumber(1);
    setScale(1.25);
    setEpubChapters([]);
    setEpubChapterIdx(0);
    if (item?.id) {
      void recordContentView(item.id, user?.id ?? null);
    }
  }, [item?.id, user?.id]);

  // Load EPUB chapters when kind === "epub"
  useEffect(() => {
    if (!item || !hasRealUrl || kind !== "epub" || !activeUrl) return;
    let cancelled = false;
    setPdfLoading(true);
    setPdfError(null);
    fetch(activeUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`Could not load EPUB (HTTP ${res.status}).`);
        return res.arrayBuffer();
      })
      .then((buf) => extractEpubChapters(buf))
      .then((chapters) => {
        if (cancelled) return;
        setEpubChapters(chapters);
        setEpubChapterIdx(0);
        setPdfLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setPdfError(
          err instanceof Error ? err.message : "Could not parse EPUB book.",
        );
        setPdfLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [item, hasRealUrl, kind, activeUrl]);

  // Keyboard shortcuts: Escape closes; block Ctrl/Cmd+S and Ctrl/Cmd+P inside reader
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        ["s", "p"].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (kind === "pdf" && numPages > 0) {
        if (e.key === "ArrowRight" || e.key === "PageDown") {
          setPageNumber((p) => Math.min(numPages, p + 1));
        } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
          setPageNumber((p) => Math.max(1, p - 1));
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [item, onClose, kind, numPages]);

  // Load PDF bytes directly and parse via pdf.js (NO native iframe PDF download bar)
  useEffect(() => {
    if (!item || !hasRealUrl || kind !== "pdf" || !activeUrl) return;
    let cancelled = false;

    const load = async () => {
      setPdfLoading(true);
      setPdfError(null);
      setNumPages(0);
      setPageNumber(1);
      if (pdfDocRef.current?.destroy) {
        try {
          await pdfDocRef.current.destroy();
        } catch {
          // ignore
        }
        pdfDocRef.current = null;
      }

      try {
        const res = await fetch(activeUrl);
        if (!res.ok) {
          throw new Error(`Could not load document (HTTP ${res.status}).`);
        }
        const buffer = await res.arrayBuffer();
        if (cancelled) return;

        const pdfjs = await loadPdfJs();
        if (cancelled) return;

        const doc = await pdfjs.getDocument({ data: buffer }).promise;
        if (cancelled) {
          if (doc.destroy) await doc.destroy();
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          setPdfError(
            err instanceof Error
              ? err.message
              : "Unable to render this document in the protected viewer.",
          );
        }
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [item, hasRealUrl, kind, activeUrl]);

  // Render active page to canvas
  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || numPages === 0 || kind !== "pdf") return;

    let cancelled = false;
    let renderTask: { promise: Promise<void>; cancel?: () => void } | null =
      null;

    void (async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: scale * dpr });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch {
        // ignore cancelled render
      }
    })();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel?.();
      } catch {
        // ignore
      }
    };
  }, [numPages, pageNumber, scale, kind]);

  if (!item) return null;

  const watermarkText = `${BRAND.appName.toUpperCase()} PROTECTED VIEW · ${profile?.name || user?.email || "READ ONLY"}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Protected Reader: ${activeTitle}`}
      className="ladybird-protected-viewer fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-[2px] select-none sm:p-4"
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onClick={onClose}
    >
      <style>{`@media print { .ladybird-protected-viewer { display: none !important; } }`}</style>
      <div
        className="flex h-[90vh] w-full max-w-[1120px] flex-col overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — NO Download, NO Open-in-New-Tab */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-brand-bar)] px-5 py-3 text-white">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="rounded bg-white/15 px-2 py-0.5 text-[10.5px] font-bold text-[var(--color-brand-bar-accent)]">
                {CONTENT_TYPE_LABELS[item.content_type]}
              </span>
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                <AppIcon name="shield" size={11} />
                Protected Reader
              </span>
              <h3 className="truncate text-[14.5px] font-semibold">
                {activeTitle}
              </h3>
            </div>
            <div className="mt-0.5 text-[11px] text-white/70">
              {[
                item.subject,
                item.level,
                item.exam_board,
                item.year,
                formatBytes(activeSize),
              ]
                .filter(Boolean)
                .join(" • ")}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {item.solution_file_url && (
              <div className="flex rounded-[9px] bg-white/10 p-0.5 text-[11.5px] font-bold">
                <button
                  type="button"
                  onClick={() => setOverrideMode("primary")}
                  className="rounded-[7px] px-2.5 py-1 transition-colors"
                  style={
                    mode === "primary"
                      ? {
                          backgroundColor: "var(--color-shell-accent)",
                          color: "var(--color-shell-accent-ink)",
                        }
                      : { color: "#FFFFFF" }
                  }
                >
                  Question Paper
                </button>
                <button
                  type="button"
                  onClick={() => setOverrideMode("solution")}
                  className="rounded-[7px] px-2.5 py-1 transition-colors"
                  style={
                    mode === "solution"
                      ? {
                          backgroundColor: "var(--color-shell-accent)",
                          color: "var(--color-shell-accent-ink)",
                        }
                      : { color: "#FFFFFF" }
                  }
                >
                  Paired Solution
                </button>
              </div>
            )}

            {hasRealUrl && (
              <button
                type="button"
                onClick={() => {
                  const triggerDownload = (url: string, filename: string) => {
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = filename;
                    a.target = "_blank";
                    a.rel = "noopener noreferrer";
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                  };
                  if (item.file_url && !item.file_url.startsWith("#")) {
                    triggerDownload(item.file_url, item.title || "document.pdf");
                  }
                  if (
                    item.solution_file_url &&
                    !item.solution_file_url.startsWith("#")
                  ) {
                    window.setTimeout(() => {
                      triggerDownload(
                        item.solution_file_url!,
                        item.solution_title || `${item.title} - Solution.pdf`,
                      );
                    }, 350);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-white/20 bg-white/10 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-white/20"
              >
                <AppIcon name="download" size={14} />
                <span>
                  {item.solution_file_url ? "Download Paper & Answers" : "Download"}
                </span>
              </button>
            )}

            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(item)}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-white/20 bg-white/10 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-white/20"
              >
                <AppIcon name="bookmarks" size={14} />
                <span>{isSaved ? "Saved" : "Bookmark"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-[8px] p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
            >
              <AppIcon name="x" size={18} />
            </button>
          </div>
        </div>

        {/* Protected PDF Controls Bar */}
        {hasRealUrl && kind === "pdf" && numPages > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-2 text-[12px]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pageNumber <= 1}
                onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1 font-bold text-[var(--color-txt)] disabled:opacity-40"
              >
                <AppIcon name="chevronLeft" size={14} />
                <span>Prev</span>
              </button>
              <span className="px-2 font-bold text-[var(--color-txt)]">
                Page {pageNumber} / {numPages}
              </span>
              <button
                type="button"
                disabled={pageNumber >= numPages}
                onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1 font-bold text-[var(--color-txt)] disabled:opacity-40"
              >
                <span>Next</span>
                <AppIcon name="chevronRight" size={14} />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(2))))
                }
                className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1 font-bold text-[var(--color-txt)]"
              >
                −
              </button>
              <span className="w-12 text-center font-bold text-[var(--color-txt-2)]">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setScale((s) => Math.min(2.6, Number((s + 0.2).toFixed(2))))
                }
                className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1 font-bold text-[var(--color-txt)]"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => setScale(1.25)}
                className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-txt-2)]"
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {/* Viewer Body */}
        <div
          className="relative flex min-h-0 flex-1 items-start justify-center overflow-auto bg-[#1E293B] p-4"
          onContextMenu={(e) => e.preventDefault()}
        >
          {!hasRealUrl ? (
            <div className="my-auto max-w-md rounded-2xl bg-[var(--color-surf)] px-6 py-8 text-center shadow-lg">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary)]">
                <AppIcon name="fileText" size={24} />
              </div>
              <h4 className="text-[14px] font-semibold text-[var(--color-txt)]">
                No attached file on this record
              </h4>
              <p className="mt-1 text-[12px] text-[var(--color-txt-2)]">
                Edit this resource to attach a PDF, image, or document in the{" "}
                <code>app-content</code> storage bucket.
              </p>
            </div>
          ) : kind === "image" && activeUrl ? (
            <div className="relative my-auto">
              <img
                src={activeUrl}
                alt={activeTitle}
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="pointer-events-none max-h-[76vh] max-w-full rounded-lg object-contain shadow-xl"
              />
            </div>
          ) : kind === "video" && activeUrl ? (
            <video
              src={activeUrl}
              controls
              controlsList="nodownload noplaybackrate"
              disablePictureInPicture
              onContextMenu={(e) => e.preventDefault()}
              className="my-auto max-h-[76vh] max-w-full rounded-lg bg-black shadow-xl"
            />
          ) : pdfLoading ? (
            <div className="my-auto rounded-2xl bg-[var(--color-surf)] px-6 py-5 text-center shadow-lg">
              <div className="text-[13px] font-bold text-[var(--color-txt)]">
                Rendering protected document…
              </div>
              <p className="mt-1 text-[11.5px] text-[var(--color-txt-2)]">
                Direct download is disabled. Viewing securely inside{" "}
                {BRAND.appName}.
              </p>
            </div>
          ) : pdfError ? (
            <div className="my-auto max-w-md rounded-2xl bg-[var(--color-surf)] px-6 py-6 text-center shadow-lg">
              <div className="text-[13.5px] font-semibold text-[var(--color-red)]">
                Protected Reader could not render this file
              </div>
              <p className="mt-1.5 text-[12px] text-[var(--color-txt-2)]">
                {pdfError}
              </p>
            </div>
          ) : kind === "epub" && epubChapters.length > 0 ? (
            <div className="mx-auto my-2 w-full max-w-[760px] rounded-2xl bg-[var(--color-surf)] p-6 text-[var(--color-txt)] shadow-xl">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
                <div className="text-[13px] font-extrabold text-[var(--color-txt)]">
                  {epubChapters[epubChapterIdx]?.title}
                </div>
                <div className="flex items-center gap-2 text-[12px]">
                  <button
                    type="button"
                    disabled={epubChapterIdx <= 0}
                    onClick={() =>
                      setEpubChapterIdx((i) => Math.max(0, i - 1))
                    }
                    className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1 font-bold disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="font-bold text-[var(--color-txt-2)]">
                    {epubChapterIdx + 1} / {epubChapters.length}
                  </span>
                  <button
                    type="button"
                    disabled={epubChapterIdx >= epubChapters.length - 1}
                    onClick={() =>
                      setEpubChapterIdx((i) =>
                        Math.min(epubChapters.length - 1, i + 1),
                      )
                    }
                    className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1 font-bold disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
              <div className="space-y-3 text-[14.5px] leading-relaxed text-[var(--color-txt-2)]">
                {epubChapters[epubChapterIdx]?.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
            </div>
          ) : (
            <div className="relative inline-block shadow-2xl">
              <canvas
                ref={canvasRef}
                onContextMenu={(e) => e.preventDefault()}
                className="block rounded bg-white"
              />
              {/* Subtle protective watermark overlay */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-around overflow-hidden opacity-[0.11]"
              >
                {[0, 1, 2].map((idx) => (
                  <span
                    key={idx}
                    className="-rotate-25 whitespace-nowrap text-[20px] font-semibold tracking-[0.18em] text-[#081630]"
                  >
                    {watermarkText}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
