import { useEffect, useMemo, useState } from "react";
import { AppIcon, type IconName } from "../icons/NavIcons";
import type { LibraryFolder } from "../../types/models";

export interface PaletteCommand {
  id: string;
  label: string;
  hint?: string;
  icon: IconName;
  onRun: () => void;
}

interface ExplorerCommandPaletteProps {
  open: boolean;
  folders: LibraryFolder[];
  commands: PaletteCommand[];
  onJumpToFolder: (folderId: string) => void;
  onClose: () => void;
}

export function ExplorerCommandPalette({
  open,
  folders,
  commands,
  onJumpToFolder,
  onClose,
}: ExplorerCommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
    }
  }, [open]);

  const entries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const folderCmds: PaletteCommand[] = folders.map((f) => ({
      id: `folder:${f.id}`,
      label: f.name,
      hint: "Jump to folder",
      icon: "folder",
      onRun: () => onJumpToFolder(f.id),
    }));
    const all = [...commands, ...folderCmds];
    if (!q) return all.slice(0, 14);
    return all
      .filter(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          (c.hint ?? "").toLowerCase().includes(q),
      )
      .slice(0, 14);
  }, [commands, folders, query, onJumpToFolder]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Explorer command palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[12vh] backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--color-border)] px-3.5 py-3">
          <AppIcon name="search" size={16} className="text-[var(--color-muted)]" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => Math.min(entries.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && entries[activeIndex]) {
                e.preventDefault();
                entries[activeIndex].onRun();
                onClose();
              }
            }}
            placeholder="Type a command or jump to a folder…"
            className="w-full bg-transparent text-[13.5px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)]"
          />
          <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surf-2)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-1.5">
          {entries.length === 0 ? (
            <div className="px-3 py-6 text-center text-[12.5px] text-[var(--color-muted)]">
              No matching commands or folders
            </div>
          ) : (
            entries.map((entry, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    entry.onRun();
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-[8px] px-3 py-2 text-left text-[13px] transition-colors ${
                    active
                      ? "bg-[var(--color-primary-bg)] font-medium text-[var(--color-primary)]"
                      : "text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <AppIcon name={entry.icon} size={15} className="shrink-0" />
                    <span className="truncate">{entry.label}</span>
                  </span>
                  {entry.hint && (
                    <span className="shrink-0 text-[11px] text-[var(--color-muted)]">
                      {entry.hint}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
