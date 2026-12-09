import { useState } from "react";
import { AppIcon } from "../icons/NavIcons";
import { formatBytes } from "../../types/models";

export interface BackgroundUploadJob {
  id: string;
  file: File;
  targetFolderId: string | null;
  targetFolderName: string;
  status: "queued" | "uploading" | "done" | "error";
  progress: number;
  errorMsg?: string;
}

interface UploadQueueTrayProps {
  jobs: BackgroundUploadJob[];
  onRetryFailed: () => void;
  onClearCompleted: () => void;
  onDismissAll: () => void;
}

export function UploadQueueTray({
  jobs,
  onRetryFailed,
  onClearCompleted,
  onDismissAll,
}: UploadQueueTrayProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (jobs.length === 0) return null;

  const doneCount = jobs.filter((j) => j.status === "done").length;
  const errCount = jobs.filter((j) => j.status === "error").length;
  const activeCount = jobs.filter(
    (j) => j.status === "queued" || j.status === "uploading",
  ).length;
  const pct = Math.round((doneCount / jobs.length) * 100);

  return (
    <aside
      aria-label="Background uploads"
      className="fixed right-5 bottom-5 z-40 w-[370px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 bg-[var(--color-brand-bar)] px-3.5 py-2.5 text-white">
        <div className="flex min-w-0 items-center gap-2">
          <AppIcon
            name={
              errCount > 0
                ? "alertCircle"
                : activeCount > 0
                  ? "upload"
                  : "check"
            }
            size={15}
            className={
              errCount > 0
                ? "text-[#F87171]"
                : activeCount > 0
                  ? "text-[var(--color-brand-bar-accent)]"
                  : "text-[#34D399]"
            }
          />
          <span className="truncate text-[12px] font-semibold">
            {activeCount > 0
              ? `Uploading ${doneCount}/${jobs.length} (4x parallel)`
              : errCount > 0
                ? `${doneCount} uploaded • ${errCount} failed`
                : `Uploaded ${doneCount} file${doneCount === 1 ? "" : "s"}`}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {errCount > 0 && (
            <button
              type="button"
              onClick={onRetryFailed}
              className="rounded px-2 py-0.5 text-[10.5px] font-bold"
              style={{
                backgroundColor: "var(--color-shell-accent)",
                color: "var(--color-shell-accent-ink)",
              }}
            >
              Retry ({errCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded px-1.5 py-0.5 text-[11px] font-bold text-white/80 hover:bg-white/10"
            title={collapsed ? "Expand upload queue" : "Collapse upload queue"}
          >
            {collapsed ? "▲" : "▼"}
          </button>
          {activeCount === 0 && (
            <button
              type="button"
              onClick={onDismissAll}
              aria-label="Close upload tray"
              className="rounded p-1 text-white/75 hover:bg-white/10 hover:text-white"
            >
              <AppIcon name="x" size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Overall Progress Bar */}
      <div className="h-1 w-full bg-[var(--color-surf-2)]">
        <div
          className="h-full transition-[width] duration-200"
          style={{
            width: `${pct}%`,
            backgroundColor:
              errCount > 0 ? "var(--color-red)" : "var(--color-shell-accent)",
          }}
        />
      </div>

      {!collapsed && (
        <div className="max-h-[240px] divide-y divide-[var(--color-border)] overflow-y-auto">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="flex items-center justify-between gap-2 px-3.5 py-2 text-[11.5px]"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold text-[var(--color-txt)]">
                  {job.file.name}
                </div>
                <div className="flex items-center gap-2 text-[10.5px] text-[var(--color-muted)]">
                  <span>{formatBytes(job.file.size)}</span>
                  <span>→ {job.targetFolderName}</span>
                </div>
                {job.errorMsg && (
                  <div className="mt-0.5 truncate text-[10.5px] font-semibold text-[var(--color-red)]">
                    {job.errorMsg}
                  </div>
                )}
              </div>

              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase"
                style={
                  job.status === "done"
                    ? {
                        backgroundColor: "var(--color-green-bg)",
                        color: "var(--color-green)",
                      }
                    : job.status === "error"
                      ? {
                          backgroundColor: "var(--color-red-bg)",
                          color: "var(--color-red)",
                        }
                      : job.status === "uploading"
                        ? {
                            backgroundColor: "var(--color-gold-bg)",
                            color: "#B45309",
                          }
                        : {
                            backgroundColor: "var(--color-surf-2)",
                            color: "var(--color-muted)",
                          }
                }
              >
                {job.status === "uploading" ? "Uploading…" : job.status}
              </span>
            </div>
          ))}
        </div>
      )}

      {!collapsed && doneCount > 0 && activeCount === 0 && (
        <div className="flex justify-end border-t border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5">
          <button
            type="button"
            onClick={onClearCompleted}
            className="text-[11px] font-bold text-[var(--color-primary)] hover:underline"
          >
            Clear completed
          </button>
        </div>
      )}
    </aside>
  );
}
