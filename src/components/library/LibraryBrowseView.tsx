import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BRAND } from "../../config/brand";
import { AppIcon } from "../icons/NavIcons";
import {
  CONTENT_TYPE_LABELS,
  formatBytes,
  type AcademicContent,
  type LibraryFolder,
} from "../../types/models";

interface LibraryBrowseViewProps {
  items: AcademicContent[];
  folders: LibraryFolder[];
  isPastQuestions: boolean;
  loading: boolean;
  isSignedIn: boolean;
  canAccessAdmin: boolean;
  onOpenPreview: (item: AcademicContent, mode?: "primary" | "solution") => void;
  onSignIn: () => void;
}

function isImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(url);
}

export function LibraryBrowseView({
  items,
  folders,
  isPastQuestions,
  loading,
  isSignedIn,
  canAccessAdmin,
  onOpenPreview,
  onSignIn,
}: LibraryBrowseViewProps) {
  // Progressive Supabase folder navigation: null = Library root
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const didAutoFocusPastRef = useRef(false);

  const activeItems = useMemo(
    () => items.filter((i) => !(i.tags ?? []).includes("__trashed__")),
    [items],
  );

  // On /past-questions, auto-open the Supabase "Past..." root folder once if it exists
  useEffect(() => {
    if (!isPastQuestions || didAutoFocusPastRef.current || folders.length === 0) {
      return;
    }
    const pastRoot = folders.find(
      (f) =>
        (f.parent_id ?? null) === null && f.name.toLowerCase().includes("past"),
    );
    if (pastRoot) {
      didAutoFocusPastRef.current = true;
      setSelectedFolderId(pastRoot.id);
    }
  }, [isPastQuestions, folders]);

  const folderById = useMemo(() => {
    const map = new Map<string, LibraryFolder>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  // Breadcrumb path from root down to selectedFolderId
  const breadcrumbs = useMemo(() => {
    const chain: LibraryFolder[] = [];
    const seen = new Set<string>();
    let cur = selectedFolderId ? folderById.get(selectedFolderId) : undefined;
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      chain.unshift(cur);
      cur = cur.parent_id ? folderById.get(cur.parent_id) : undefined;
    }
    return chain;
  }, [selectedFolderId, folderById]);

  const currentFolder = selectedFolderId
    ? (folderById.get(selectedFolderId) ?? null)
    : null;

  // Subfolder & recursive item counts for each Supabase folder
  const folderStats = useMemo(() => {
    const childCount = new Map<string, number>();
    const directItemCount = new Map<string, number>();
    const childrenByParent = new Map<string, string[]>();

    for (const f of folders) {
      const pid = f.parent_id ?? "__root__";
      childCount.set(pid, (childCount.get(pid) ?? 0) + 1);
      const list = childrenByParent.get(pid) ?? [];
      list.push(f.id);
      childrenByParent.set(pid, list);
    }

    for (const item of activeItems) {
      if (item.folder_id) {
        directItemCount.set(
          item.folder_id,
          (directItemCount.get(item.folder_id) ?? 0) + 1,
        );
      }
    }

    const totalItemsMemo = new Map<string, number>();
    const countSubtree = (folderId: string, stack = new Set<string>()): number => {
      if (totalItemsMemo.has(folderId)) return totalItemsMemo.get(folderId)!;
      if (stack.has(folderId)) return 0;
      stack.add(folderId);
      let total = directItemCount.get(folderId) ?? 0;
      for (const cid of childrenByParent.get(folderId) ?? []) {
        total += countSubtree(cid, stack);
      }
      totalItemsMemo.set(folderId, total);
      return total;
    };

    for (const f of folders) countSubtree(f.id);

    return {
      subfolders: (id: string) => childCount.get(id) ?? 0,
      items: (id: string) => totalItemsMemo.get(id) ?? 0,
    };
  }, [folders, activeItems]);

  // Direct subfolders of currentFolder (displayed before files)
  const visibleSubfolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q) {
      return folders
        .filter((f) => f.name.toLowerCase().includes(q))
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
    }
    return folders
      .filter((f) => (f.parent_id ?? null) === selectedFolderId)
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  }, [folders, selectedFolderId, search]);

  // Resources inside currentFolder (or matching search across the library)
  const visibleResources = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q) {
      return activeItems
        .filter((item) => {
          const hay = [
            item.title,
            item.subject,
            item.level,
            item.exam_board,
            item.year ? String(item.year) : "",
            item.description,
          ]
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        })
        .slice(0, 120);
    }

    return activeItems.filter((item) => {
      if ((item.folder_id ?? null) !== selectedFolderId) return false;
      // On /past-questions at root when no "Past" folder was auto-focused, show pastPaper root items
      if (isPastQuestions && selectedFolderId === null) {
        return item.content_type === "pastPaper";
      }
      return true;
    });
  }, [activeItems, selectedFolderId, search, isPastQuestions]);

  const handleGoBack = () => {
    if (!currentFolder) return;
    setSelectedFolderId(currentFolder.parent_id ?? null);
  };

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col px-4 py-5 sm:px-6 sm:py-6">
      {/* Header + Breadcrumbs + Search */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-[var(--color-txt)]">
            {currentFolder
              ? currentFolder.name
              : isPastQuestions
                ? "Past Questions Archive"
                : "Library"}
          </h1>

          {/* Progressive Breadcrumb Trail */}
          <nav
            aria-label="Library folder path"
            className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12.5px] font-semibold"
          >
            {selectedFolderId !== null && (
              <button
                type="button"
                onClick={handleGoBack}
                className="mr-1 inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]"
              >
                ← Back
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedFolderId(null);
                setSearch("");
              }}
              className={`rounded-md px-1.5 py-0.5 transition-colors ${
                selectedFolderId === null && !search.trim()
                  ? "bg-[var(--color-primary-bg)] text-[var(--color-primary)]"
                  : "text-[var(--color-txt-2)] hover:text-[var(--color-txt)]"
              }`}
            >
              Library
            </button>
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <span key={crumb.id} className="inline-flex items-center gap-1.5">
                  <span className="text-[var(--color-muted)]">/</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFolderId(crumb.id);
                      setSearch("");
                    }}
                    className={`rounded-md px-1.5 py-0.5 transition-colors ${
                      isLast && !search.trim()
                        ? "bg-[var(--color-primary-bg)] text-[var(--color-primary)]"
                        : "text-[var(--color-txt-2)] hover:text-[var(--color-txt)]"
                    }`}
                  >
                    {crumb.name}
                  </button>
                </span>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-9 items-center gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 transition-colors focus-within:border-[var(--color-primary)]">
            <AppIcon
              name="search"
              size={15}
              className="text-[var(--color-muted)]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search folders, subjects, papers…"
              className="w-48 bg-transparent text-[12.5px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)] sm:w-64"
            />
          </div>

          {canAccessAdmin && (
            <Link
              to="/admin/library"
              className="inline-flex h-9 items-center rounded-[10px] px-3.5 text-[12px] font-bold no-underline transition-opacity hover:opacity-90"
              style={{
                backgroundColor: "var(--color-btn-primary)",
                color: "var(--color-btn-primary-ink)",
              }}
            >
              Admin Library Manager
            </Link>
          )}
        </div>
      </div>

      {!isSignedIn && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-2.5 text-[12.5px] text-[var(--color-txt-2)]">
          <span>
            Browsing public library resources. Sign in to save bookmarks or access member files.
          </span>
          <button
            type="button"
            onClick={onSignIn}
            className="rounded-[8px] px-3 py-1 text-[11.5px] font-bold"
            style={{
              backgroundColor: "var(--color-shell-accent)",
              color: "var(--color-shell-accent-ink)",
            }}
          >
            Sign In
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[13px] text-[var(--color-txt-2)]">
          Loading library archive…
        </div>
      ) : visibleSubfolders.length === 0 && visibleResources.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-10 text-center text-[13px] text-[var(--color-txt-2)]">
          {search.trim()
            ? `No folders or resources matched "${search.trim()}".`
            : "This folder is empty."}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Subfolders Section (Always displayed before contents) */}
          {visibleSubfolders.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[12px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                  Folders ({visibleSubfolders.length})
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {visibleSubfolders.map((folder) => {
                  const subCount = folderStats.subfolders(folder.id);
                  const fileCount = folderStats.items(folder.id);
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => {
                        setSelectedFolderId(folder.id);
                        setSearch("");
                      }}
                      className="group flex items-center gap-3.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 text-left shadow-[var(--shadow-sm)] transition-colors hover:border-[var(--color-primary)]/60 hover:bg-[var(--color-surf-2)]/35"
                    >
                      {folder.image_url ? (
                        <img
                          src={folder.image_url}
                          alt={folder.name}
                          className="h-14 w-14 shrink-0 rounded-[12px] border border-[var(--color-border)] object-cover"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px] bg-[var(--color-primary-bg)] text-[var(--color-primary)]">
                          {folder.emoji && folder.emoji !== "📁" ? (
                            <span className="text-2xl leading-none">{folder.emoji}</span>
                          ) : (
                            <AppIcon name="folder" size={26} />
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-bold text-[var(--color-txt)] group-hover:text-[var(--color-primary)]">
                          {folder.name}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] font-medium text-[var(--color-txt-2)]">
                          {subCount > 0 && (
                            <span>
                              {subCount} {subCount === 1 ? "folder" : "folders"}
                            </span>
                          )}
                          {subCount > 0 && <span>·</span>}
                          <span>
                            {fileCount} {fileCount === 1 ? "resource" : "resources"}
                          </span>
                        </div>
                      </div>
                      <AppIcon
                        name="chevronRight"
                        size={16}
                        className="shrink-0 text-[var(--color-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-primary)]"
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Resources inside current folder (or search matches) */}
          {visibleResources.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-[12px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                Resources ({visibleResources.length})
              </h2>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {visibleResources.map((item) => {
                  const thumb =
                    item.thumbnail_url ||
                    (isImageUrl(item.file_url) ? item.file_url : null);
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-sm)] transition-colors hover:border-[var(--color-primary)]/50"
                    >
                      {thumb && (
                        <div className="h-32 w-full overflow-hidden border-b border-[var(--color-border)] bg-[var(--color-surf-2)]">
                          <img
                            src={thumb}
                            alt={item.title}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--color-muted)]">
                            <span>{CONTENT_TYPE_LABELS[item.content_type]}</span>
                            <span>
                              {item.year ?? formatBytes(item.file_size_bytes)}
                            </span>
                          </div>
                          <h3 className="mt-1.5 line-clamp-2 text-[14px] font-bold text-[var(--color-txt)]">
                            {item.title}
                          </h3>
                          <div className="mt-1 text-[12px] text-[var(--color-txt-2)]">
                            {[item.level, item.subject, item.exam_board]
                              .filter(Boolean)
                              .join(" · ") || `${BRAND.appName} Resource`}
                          </div>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-3">
                          <button
                            type="button"
                            onClick={() => onOpenPreview(item, "primary")}
                            className="rounded-lg bg-[var(--color-btn-primary)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-btn-primary-ink)]"
                          >
                            Open
                          </button>
                          {item.solution_file_url && (
                            <button
                              type="button"
                              onClick={() => onOpenPreview(item, "solution")}
                              className="rounded-lg bg-[var(--color-primary-bg)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-primary)]"
                            >
                              Solution Guide
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
