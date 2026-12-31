import { useMemo, useState } from "react";
import { AppIcon } from "../icons/NavIcons";
import { isTrashedItem } from "../../api/libraryApi";
import {
  CONTENT_TYPE_LABELS,
  formatBytes,
  type AcademicContent,
  type LibraryFolder,
} from "../../types/models";

interface DualPaneSecondaryProps {
  folders: LibraryFolder[];
  items: AcademicContent[];
  secondaryFolderId: string;
  selectedPrimaryCount: number;
  canWrite: boolean;
  onChangeFolder: (folderId: string) => void;
  onMoveSelectedHere: (targetFolderId: string | null) => void;
  onCopySelectedHere: (targetFolderId: string | null) => void;
  onPreviewItem: (item: AcademicContent) => void;
  onClose: () => void;
}

export function DualPaneSecondary({
  folders,
  items,
  secondaryFolderId,
  selectedPrimaryCount,
  canWrite,
  onChangeFolder,
  onMoveSelectedHere,
  onCopySelectedHere,
  onPreviewItem,
  onClose,
}: DualPaneSecondaryProps) {
  const [filter, setFilter] = useState("");

  const concreteTargetId =
    secondaryFolderId === "all" || secondaryFolderId === "unfiled"
      ? null
      : secondaryFolderId;

  const filteredItems = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return items.filter((item) => {
      if (isTrashedItem(item)) return false;
      if (secondaryFolderId === "unfiled" && item.folder_id !== null) {
        return false;
      }
      if (
        secondaryFolderId !== "all" &&
        secondaryFolderId !== "unfiled" &&
        item.folder_id !== secondaryFolderId
      ) {
        return false;
      }
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !(item.subject ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, secondaryFolderId, filter]);

  return (
    <section
      aria-label="Secondary explorer pane"
      className="hidden w-[340px] shrink-0 flex-col border-l border-[var(--color-border)] bg-[var(--color-surf)] xl:flex"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surf-2)]/50 px-3 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <AppIcon
            name="layers"
            size={14}
            className="shrink-0 text-[var(--color-primary)]"
          />
          <span className="truncate text-[12px] font-semibold text-[var(--color-txt)]">
            Split Pane
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close split pane"
          className="flex h-6 w-6 items-center justify-center rounded text-[var(--color-muted)] hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
        >
          <AppIcon name="x" size={13} />
        </button>
      </div>

      {/* Folder selector & quick filter */}
      <div className="space-y-2 border-b border-[var(--color-border)] p-2.5">
        <select
          aria-label="Secondary pane folder"
          value={secondaryFolderId}
          onChange={(e) => onChangeFolder(e.target.value)}
          className="h-8 w-full rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 text-[12px] font-medium text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
        >
          <option value="all">All Resources</option>
          <option value="unfiled">Unfiled</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>

        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter split pane…"
          className="h-7 w-full rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 text-[12px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
        />

        {canWrite && selectedPrimaryCount > 0 && (
          <div className="flex items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => onMoveSelectedHere(concreteTargetId)}
              className="flex-1 rounded-[6px] px-2.5 py-1.5 text-[11.5px] font-semibold transition-opacity hover:opacity-90"
              style={{
                backgroundColor: "var(--color-btn-primary)",
                color: "var(--color-btn-primary-ink)",
              }}
            >
              Move {selectedPrimaryCount} here
            </button>
            <button
              type="button"
              onClick={() => onCopySelectedHere(concreteTargetId)}
              className="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-3)]"
            >
              Copy
            </button>
          </div>
        )}
      </div>

      {/* File List */}
      <div className="flex-1 divide-y divide-[var(--color-border-2)] overflow-y-auto">
        {filteredItems.length === 0 ? (
          <div className="p-6 text-center text-[12px] text-[var(--color-muted)]">
            No files in this folder
          </div>
        ) : (
          filteredItems.slice(0, 120).map((item) => (
            <button
              key={item.id}
              type="button"
              onDoubleClick={() => onPreviewItem(item)}
              onClick={() => onPreviewItem(item)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-[var(--color-surf-2)]/70"
            >
              <div className="min-w-0">
                <div className="truncate text-[12.5px] font-medium text-[var(--color-txt)]">
                  {item.title}
                </div>
                <div className="truncate text-[11px] text-[var(--color-muted)]">
                  {CONTENT_TYPE_LABELS[item.content_type]}
                  {item.subject ? ` · ${item.subject}` : ""}
                </div>
              </div>
              <span className="shrink-0 font-mono-num text-[11px] text-[var(--color-muted)]">
                {formatBytes(item.file_size_bytes)}
              </span>
            </button>
          ))
        )}
      </div>

      {/* Footer count */}
      <div className="border-t border-[var(--color-border)] bg-[var(--color-surf-2)]/40 px-3 py-1.5 text-[11px] text-[var(--color-muted)]">
        {filteredItems.length} item{filteredItems.length === 1 ? "" : "s"}
      </div>
    </section>
  );
}
