import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent,
} from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { AppIcon } from "../components/icons/NavIcons";
import {
  ExplorerTabBar,
  type ExplorerTab,
} from "../components/library/ExplorerTabBar";
import { DualPaneSecondary } from "../components/library/DualPaneSecondary";
import {
  ExplorerCommandPalette,
  type PaletteCommand,
} from "../components/library/ExplorerCommandPalette";
import { BRAND } from "../config/brand";
import { useAuth } from "../context/AuthContext";
import {
  categorizeAcademicContentBatch,
  copyAcademicContentBatch,
  createAcademicContent,
  createLibraryFolder,
  deleteAcademicContentBatch,
  deleteLibraryFolder,
  fetchLibraryData,
  fetchSavedContentIds,
  isTrashedItem,
  moveAcademicContentBatch,
  moveLibraryFolder,
  moveToTrashBatch,
  pairSolutionToContent,
  parseFilenameMetadata,
  renameLibraryFolder,
  restoreFromTrashBatch,
  runWithConcurrency,
  toggleSaveContent,
  TRASH_TAG,
  unpairSolutionFromContent,
  updateAcademicContent,
  uploadStorageFile,
  visibleTags,
} from "../api/libraryApi";
import {
  CONTENT_TYPE_LABELS,
  formatBytes,
  type AcademicContent,
  type ContentType,
  type LibraryFolder,
} from "../types/models";
import { BulkUploadModal } from "../components/library/BulkUploadModal";
import { ContentEditorModal } from "../components/library/ContentEditorModal";
import { FilePreviewModal } from "../components/library/FilePreviewModal";
import { LibraryBrowseView } from "../components/library/LibraryBrowseView";
import {
  UploadQueueTray,
  type BackgroundUploadJob,
} from "../components/library/UploadQueueTray";
import { PermanentDeleteModal } from "../components/library/PermanentDeleteModal";
import {
  BulkCategorizeModal,
  type BulkCategorizePatch,
} from "../components/library/BulkCategorizeModal";

interface LibraryPageProps {
  isPastQuestions?: boolean;
  adminMode?: boolean;
}

type SortKey = "newest" | "title" | "size" | "type" | "views";
type SortDir = "asc" | "desc";

interface ClipboardState {
  mode: "copy" | "cut";
  itemIds: string[];
}

interface ContextMenuState {
  x: number;
  y: number;
  kind: "item" | "folder" | "canvas";
  item?: AcademicContent;
  folder?: LibraryFolder;
}

const PINNED_STORAGE_KEY = `${BRAND.id}_library_pinned_folders`;
const INTERNAL_DRAG_MIME = "application/x-ladybird-library-ids";
const INTERNAL_FOLDER_DRAG_MIME = "application/x-ladybird-folder-id";

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return el.isContentEditable;
}

function loadPinnedFolders(): string[] {
  try {
    const raw = localStorage.getItem(PINNED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function LibraryPage({
  isPastQuestions = false,
  adminMode = false,
}: LibraryPageProps) {
  const { itemId: routeItemId } = useParams<{ itemId?: string }>();
  const navigate = useNavigate();
  const {
    isSignedIn,
    profile,
    effectiveSchoolId,
    canManageLibrary,
    canAccessAdmin,
    openSignInModal,
  } = useAuth();

  const [folders, setFolders] = useState<LibraryFolder[]>([]);
  const [items, setItems] = useState<AcademicContent[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const canvasListRef = useRef<HTMLDivElement>(null);
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
    additive: boolean;
    baseIds: Set<string>;
  } | null>(null);

  // Toast / Undo feedback
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "err" | "info";
    msg: string;
    undoItems?: AcademicContent[];
  } | null>(null);

  // Resizable panel widths (desktop-first)
  const [leftWidth, setLeftWidth] = useState(250);
  const [rightWidth, setRightWidth] = useState(310);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [pinnedFolderIds, setPinnedFolderIds] = useState<string[]>(() =>
    loadPinnedFolders(),
  );

  // Navigation, filter, sort & pagination
  const [activeFolderId, setActiveFolderId] = useState<string>(
    isPastQuestions ? "past-papers-filter" : "all",
  );
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<ContentType | "all">(
    isPastQuestions ? "pastPaper" : "all",
  );
  const [solutionFilter, setSolutionFilter] = useState<
    "all" | "paired" | "missing"
  >("all");
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [pageSize, setPageSize] = useState<number>(100);
  const [showShortcutsHelp, setShowShortcutsHelp] = useState(false);

  // RustyFiles-inspired workspace controls: Tabs, Dual-Pane Split, Command Palette
  const [tabs, setTabs] = useState<ExplorerTab[]>(() => [
    {
      id: "tab-initial",
      folderId: isPastQuestions ? "past-papers-filter" : "all",
      label: isPastQuestions ? "Past Papers" : "All Resources",
    },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>("tab-initial");
  const [dualPaneOpen, setDualPaneOpen] = useState(false);
  const [secondaryFolderId, setSecondaryFolderId] = useState<string>("all");
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  // Multi-selection, anchor (for Shift+Click), focus, inline rename
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [renamingItemId, setRenamingItemId] = useState<string | null>(null);
  const [renameItemDraft, setRenameItemDraft] = useState("");

  // Clipboard & Drag-and-drop state
  const [clipboard, setClipboard] = useState<ClipboardState | null>(null);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [canvasDragActive, setCanvasDragActive] = useState(false);
  const [draggingCount, setDraggingCount] = useState(0);

  // Context menu
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  // Modals & background upload queue
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    item: AcademicContent | null;
  }>({ open: false, item: null });
  const [previewState, setPreviewState] = useState<{
    item: AcademicContent | null;
    mode: "primary" | "solution";
  }>({ item: null, mode: "primary" });
  const [permDeleteItems, setPermDeleteItems] = useState<AcademicContent[]>([]);
  const [permDeleteBusy, setPermDeleteBusy] = useState(false);
  const [categorizeOpen, setCategorizeOpen] = useState(false);
  const [categorizeBusy, setCategorizeBusy] = useState(false);
  const [moveTargetId, setMoveTargetId] = useState("");

  // Folder inline create/rename
  const [creatingFolderParent, setCreatingFolderParent] = useState<
    string | null | undefined
  >(undefined);
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingFolder, setRenamingFolder] = useState<LibraryFolder | null>(
    null,
  );
  const [renameFolderDraft, setRenameFolderDraft] = useState("");

  // Background concurrent upload jobs
  const [uploadJobs, setUploadJobs] = useState<BackgroundUploadJob[]>([]);
  const quickUploadInputRef = useRef<HTMLInputElement>(null);
  const quickSolutionInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [pairingTargetId, setPairingTargetId] = useState<string | null>(null);

  const inTrashView = activeFolderId === "trash";

  const notify = useCallback(
    (
      tone: "ok" | "err" | "info",
      msg: string,
      undoItems?: AcademicContent[],
    ) => {
      setFeedback({ tone, msg, undoItems });
    },
    [],
  );

  // Load live data for both guests (public/permitted items) and signed-in members
  const refreshLibrary = useCallback(async () => {
    setLoading(true);
    const [res, saved] = await Promise.all([
      fetchLibraryData(),
      isSignedIn && profile?.id
        ? fetchSavedContentIds(profile.id)
        : Promise.resolve(new Set<string>()),
    ]);
    if (res.error) {
      notify("err", res.error);
    } else {
      setFolders(res.folders);
      setItems(res.content);
      setSavedIds(saved);
    }
    setLoading(false);
  }, [isSignedIn, profile?.id, notify]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void (async () => {
      const [res, saved] = await Promise.all([
        fetchLibraryData(),
        isSignedIn && profile?.id
          ? fetchSavedContentIds(profile.id)
          : Promise.resolve(new Set<string>()),
      ]);
      if (!active) return;
      if (res.error) {
        setFeedback({ tone: "err", msg: res.error });
        setLoading(false);
        return;
      }
      setFolders(res.folders);
      setItems(res.content);
      setSavedIds(saved);
      setLoading(false);
      if (routeItemId) {
        const target = res.content.find((i) => i.id === routeItemId);
        if (target) {
          setPreviewState({ item: target, mode: "primary" });
        }
      } else if (isPastQuestions) {
        const pp = res.folders.find(
          (f) => f.parent_id === null && f.name.toLowerCase().includes("past"),
        );
        if (pp) setActiveFolderId(pp.id);
      }
    })();
    return () => {
      active = false;
    };
  }, [isSignedIn, isPastQuestions, profile?.id, routeItemId]);

  // Realtime sync across tabs/sessions for uploads, moves, renames, and deletions
  useEffect(() => {
    const channel = supabase
      .channel("ladybird-library-live-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "academic_content" },
        () => {
          void refreshLibrary();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "library_folders" },
        () => {
          void refreshLibrary();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshLibrary]);

  // Left-mouse click-and-drag marquee / rubber-band selection
  useEffect(() => {
    if (!marquee) return;

    const onMouseMove = (e: globalThis.MouseEvent) => {
      setMarquee((prev) =>
        prev ? { ...prev, currentX: e.clientX, currentY: e.clientY } : null,
      );
      const dx = Math.abs(e.clientX - marquee.startX);
      const dy = Math.abs(e.clientY - marquee.startY);
      if (dx < 5 && dy < 5) return;

      const left = Math.min(marquee.startX, e.clientX);
      const right = Math.max(marquee.startX, e.clientX);
      const top = Math.min(marquee.startY, e.clientY);
      const bottom = Math.max(marquee.startY, e.clientY);

      const container = canvasListRef.current;
      if (!container) return;
      const next = new Set(marquee.additive ? marquee.baseIds : []);
      const els = container.querySelectorAll<HTMLElement>("[data-selectable-id]");
      els.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const intersects =
          rect.right >= left &&
          rect.left <= right &&
          rect.bottom >= top &&
          rect.top <= bottom;
        if (intersects) {
          const id = el.getAttribute("data-selectable-id");
          if (id) next.add(id);
        }
      });
      setSelectedIds(next);
    };

    const onMouseUp = () => {
      setMarquee(null);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [marquee]);

  const handleToggleBookmark = useCallback(
    async (item: AcademicContent) => {
      if (!isSignedIn || !profile?.id) {
        openSignInModal();
        return;
      }
      const currently = savedIds.has(item.id);
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (currently) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
      const { saved, error } = await toggleSaveContent(
        item.id,
        profile.id,
        currently,
      );
      if (error) {
        setSavedIds((prev) => {
          const next = new Set(prev);
          if (currently) next.add(item.id);
          else next.delete(item.id);
          return next;
        });
        notify("err", `Bookmark update failed: ${error}`);
        return;
      }
      notify(
        "ok",
        saved
          ? `Saved "${item.title}" to Bookmarks.`
          : `Removed "${item.title}" from Bookmarks.`,
      );
    },
    [isSignedIn, profile?.id, savedIds, openSignInModal, notify],
  );

  // Close context menu on outside click
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [contextMenu]);

  // Panel drag resizing handlers
  const startResizeLeft = (e: MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const initial = leftWidth;
    const onMove = (ev: globalThis.MouseEvent) => {
      setLeftWidth(
        Math.max(185, Math.min(420, initial + (ev.clientX - startX))),
      );
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const startResizeRight = (e: MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const initial = rightWidth;
    const onMove = (ev: globalThis.MouseEvent) => {
      setRightWidth(
        Math.max(250, Math.min(460, initial - (ev.clientX - startX))),
      );
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const togglePinFolder = (folderId: string) => {
    setPinnedFolderIds((prev) => {
      const next = prev.includes(folderId)
        ? prev.filter((id) => id !== folderId)
        : [...prev, folderId];
      try {
        localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const folderMap = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders],
  );

  const getDescendantIds = useCallback(
    (rootId: string): Set<string> => {
      const result = new Set<string>([rootId]);
      let added = true;
      while (added) {
        added = false;
        for (const f of folders) {
          if (f.parent_id && result.has(f.parent_id) && !result.has(f.id)) {
            result.add(f.id);
            added = true;
          }
        }
      }
      return result;
    },
    [folders],
  );

  const activeItems = useMemo(
    () => items.filter((i) => !isTrashedItem(i)),
    [items],
  );
  const trashedItems = useMemo(
    () => items.filter((i) => isTrashedItem(i)),
    [items],
  );

  const folderCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of folders) {
      const desc = getDescendantIds(f.id);
      counts.set(
        f.id,
        activeItems.filter((i) => i.folder_id && desc.has(i.folder_id)).length,
      );
    }
    return counts;
  }, [folders, activeItems, getDescendantIds]);

  const unfiledCount = useMemo(
    () => activeItems.filter((i) => !i.folder_id).length,
    [activeItems],
  );

  const breadcrumbTrail = useMemo(() => {
    if (
      activeFolderId === "all" ||
      activeFolderId === "unfiled" ||
      activeFolderId === "past-papers-filter" ||
      activeFolderId === "trash"
    ) {
      return [];
    }
    const chain: LibraryFolder[] = [];
    let curr = folderMap.get(activeFolderId);
    while (curr) {
      chain.unshift(curr);
      curr = curr.parent_id ? folderMap.get(curr.parent_id) : undefined;
    }
    return chain;
  }, [activeFolderId, folderMap]);

  const currentConcreteFolderId: string | null = useMemo(() => {
    if (
      activeFolderId === "all" ||
      activeFolderId === "unfiled" ||
      activeFolderId === "past-papers-filter" ||
      activeFolderId === "trash"
    ) {
      return null;
    }
    return activeFolderId;
  }, [activeFolderId]);

  const currentFolderLabel = useMemo(() => {
    if (activeFolderId === "all") return "All Resources";
    if (activeFolderId === "unfiled") return "Unfiled";
    if (activeFolderId === "past-papers-filter") return "Past Papers";
    if (activeFolderId === "trash") return "Trash / Recycle Bin";
    return folderMap.get(activeFolderId)?.name ?? "Library";
  }, [activeFolderId, folderMap]);

  // Keep the active browser-style explorer tab synced with the active folder
  useEffect(() => {
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTabId
          ? { ...t, folderId: activeFolderId, label: currentFolderLabel }
          : t,
      ),
    );
  }, [activeTabId, activeFolderId, currentFolderLabel]);

  const handleSelectTab = useCallback(
    (tabId: string) => {
      const target = tabs.find((t) => t.id === tabId);
      if (!target) return;
      setActiveTabId(tabId);
      setActiveFolderId(target.folderId);
      setSelectedIds(new Set());
    },
    [tabs],
  );

  const handleAddTab = useCallback(() => {
    const newId = `tab-${Date.now()}`;
    setTabs((prev) => [
      ...prev,
      { id: newId, folderId: "all", label: "All Resources" },
    ]);
    setActiveTabId(newId);
    setActiveFolderId("all");
    setSelectedIds(new Set());
  }, []);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        if (prev.length <= 1) return prev;
        const idx = prev.findIndex((t) => t.id === tabId);
        const next = prev.filter((t) => t.id !== tabId);
        if (tabId === activeTabId) {
          const fallback = next[Math.max(0, idx - 1)] ?? next[0];
          if (fallback) {
            setActiveTabId(fallback.id);
            setActiveFolderId(fallback.folderId);
          }
        }
        return next;
      });
    },
    [activeTabId],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const pool = inTrashView ? trashedItems : activeItems;
    const folderSet =
      !inTrashView &&
      activeFolderId !== "all" &&
      activeFolderId !== "unfiled" &&
      activeFolderId !== "past-papers-filter"
        ? getDescendantIds(activeFolderId)
        : null;

    const list = pool.filter((item) => {
      if (!inTrashView) {
        if (activeFolderId === "unfiled" && item.folder_id !== null)
          return false;
        if (
          activeFolderId === "past-papers-filter" &&
          item.content_type !== "pastPaper"
        ) {
          return false;
        }
        if (folderSet && (!item.folder_id || !folderSet.has(item.folder_id))) {
          return false;
        }
      }
      if (typeFilter !== "all" && item.content_type !== typeFilter)
        return false;
      if (solutionFilter === "paired" && !item.solution_file_url) return false;
      if (solutionFilter === "missing" && item.solution_file_url) return false;

      if (q) {
        const hay = [
          item.title,
          item.subject,
          item.level,
          item.exam_board,
          item.year ?? "",
          item.uploader_name,
          ...visibleTags(item.tags),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const mult = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      switch (sortBy) {
        case "title":
          return a.title.localeCompare(b.title) * mult;
        case "size":
          return ((a.file_size_bytes ?? 0) - (b.file_size_bytes ?? 0)) * mult;
        case "type":
          return a.content_type.localeCompare(b.content_type) * mult;
        case "views":
          return (a.views - b.views) * mult;
        case "newest":
        default:
          return a.upload_date.localeCompare(b.upload_date) * mult;
      }
    });

    return list;
  }, [
    inTrashView,
    trashedItems,
    activeItems,
    activeFolderId,
    typeFilter,
    solutionFilter,
    search,
    sortBy,
    sortDir,
    getDescendantIds,
  ]);

  const visibleItems = useMemo(
    () =>
      pageSize >= filteredItems.length
        ? filteredItems
        : filteredItems.slice(0, pageSize),
    [filteredItems, pageSize],
  );

  const selectedItems = useMemo(
    () => items.filter((i) => selectedIds.has(i.id)),
    [items, selectedIds],
  );

  const selectedTotalBytes = useMemo(
    () =>
      selectedItems.reduce((sum, item) => sum + (item.file_size_bytes || 0), 0),
    [selectedItems],
  );

  const inspectedItem = useMemo(() => {
    if (inspectedId) {
      const found = items.find((i) => i.id === inspectedId);
      if (found) return found;
    }
    if (selectedItems.length === 1) return selectedItems[0];
    return null;
  }, [items, inspectedId, selectedItems]);

  const guardWrite = useCallback((): boolean => {
    if (!isSignedIn) {
      openSignInModal();
      return false;
    }
    if (!canManageLibrary) {
      notify(
        "err",
        "Lecturer, School Admin, or Super Admin permissions are required to modify library files.",
      );
      return false;
    }
    return true;
  }, [isSignedIn, canManageLibrary, openSignInModal, notify]);

  // ==================== FAST CONCURRENT BACKGROUND UPLOADS ====================
  const enqueueBackgroundUpload = useCallback(
    async (files: File[], targetFolderId: string | null) => {
      if (files.length === 0) return;
      if (!guardWrite()) return;

      const folderName = targetFolderId
        ? (folderMap.get(targetFolderId)?.name ?? "Folder")
        : "Unfiled";

      // Auto-pair Question + Solution files if dropped together!
      const parsed = files.map((file) => ({
        file,
        meta: parseFilenameMetadata(file.name),
      }));
      const primaryEntries = parsed.filter((p) => !p.meta.isSolution);
      const solutionEntries = parsed.filter((p) => p.meta.isSolution);

      const solutionByPrimary = new Map<File, File>();
      const standaloneSolutions: Array<{
        file: File;
        meta: ReturnType<typeof parseFilenameMetadata>;
      }> = [];

      for (const sol of solutionEntries) {
        const match = primaryEntries.find(
          (p) =>
            !solutionByPrimary.has(p.file) &&
            p.meta.pairingKey &&
            (p.meta.pairingKey === sol.meta.pairingKey ||
              (sol.meta.subject &&
                sol.meta.year &&
                p.meta.subject.toLowerCase() ===
                  sol.meta.subject.toLowerCase() &&
                p.meta.year === sol.meta.year)),
        );
        if (match) {
          solutionByPrimary.set(match.file, sol.file);
        } else {
          standaloneSolutions.push(sol);
        }
      }

      const uploadTasks = [...primaryEntries, ...standaloneSolutions];
      const newJobs: BackgroundUploadJob[] = uploadTasks.map((entry) => ({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file: entry.file,
        targetFolderId,
        targetFolderName: folderName,
        status: "queued",
        progress: 0,
      }));

      setUploadJobs((prev) => [...newJobs, ...prev]);

      const createdRows: AcademicContent[] = [];

      await runWithConcurrency(newJobs, 4, async (job, idx) => {
        const entry = uploadTasks[idx];
        const pairedSol = solutionByPrimary.get(entry.file) ?? null;

        setUploadJobs((prev) =>
          prev.map((j) =>
            j.id === job.id ? { ...j, status: "uploading", progress: 25 } : j,
          ),
        );

        const [mainUp, solUp] = await Promise.all([
          uploadStorageFile(job.file, "academic_content"),
          pairedSol
            ? uploadStorageFile(pairedSol, "academic_content/solutions")
            : Promise.resolve(null),
        ]);

        if (mainUp.error || !mainUp.url) {
          setUploadJobs((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? {
                    ...j,
                    status: "error",
                    errorMsg: mainUp.error ?? "Storage upload failed",
                  }
                : j,
            ),
          );
          return;
        }

        const created = await createAcademicContent({
          title: entry.meta.title,
          description: "",
          content_type: pairedSol ? "pastPaper" : entry.meta.contentType,
          subject: entry.meta.subject,
          level: entry.meta.level,
          exam_board: entry.meta.examBoard,
          year: entry.meta.year,
          folder_id: targetFolderId,
          institution_id: profile?.institution_id ?? effectiveSchoolId,
          uploaded_by: profile?.id ?? null,
          uploader_name: profile?.name ?? "Staff",
          file_url: mainUp.url,
          file_size_bytes: job.file.size,
          tags: [
            entry.meta.subject,
            entry.meta.level,
            entry.meta.examBoard,
          ].filter(Boolean),
          solution_file_url: solUp?.url ?? null,
          solution_title: pairedSol
            ? pairedSol.name.replace(/\.[^.]+$/, "")
            : null,
          solution_file_size_bytes: pairedSol ? pairedSol.size : null,
        });

        if (created.error || !created.data) {
          setUploadJobs((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? {
                    ...j,
                    status: "error",
                    errorMsg: created.error ?? "Database insert failed",
                  }
                : j,
            ),
          );
          return;
        }

        createdRows.push(created.data);
        setItems((prev) => [created.data!, ...prev]);
        setUploadJobs((prev) =>
          prev.map((j) =>
            j.id === job.id ? { ...j, status: "done", progress: 100 } : j,
          ),
        );
      });

      if (createdRows.length > 0) {
        notify(
          "ok",
          `Uploaded ${createdRows.length} file${createdRows.length === 1 ? "" : "s"} into ${folderName}${
            solutionByPrimary.size > 0
              ? ` (${solutionByPrimary.size} solution${solutionByPrimary.size === 1 ? "" : "s"} auto-paired)`
              : ""
          }.`,
        );
      }
    },
    [guardWrite, folderMap, profile, notify],
  );

  const retryFailedUploads = useCallback(async () => {
    const failed = uploadJobs.filter((j) => j.status === "error");
    if (failed.length === 0) return;
    setUploadJobs((prev) => prev.filter((j) => j.status !== "error"));
    // Group by target folder
    const byFolder = new Map<string | null, File[]>();
    for (const j of failed) {
      const arr = byFolder.get(j.targetFolderId) ?? [];
      arr.push(j.file);
      byFolder.set(j.targetFolderId, arr);
    }
    for (const [fId, files] of byFolder.entries()) {
      await enqueueBackgroundUpload(files, fId);
    }
  }, [uploadJobs, enqueueBackgroundUpload]);

  // ==================== OPTIMISTIC FILE OPERATIONS ====================
  const handleMoveItems = useCallback(
    async (ids: string[], targetFolderId: string | null) => {
      if (ids.length === 0) return;
      if (!guardWrite()) return;
      const idSet = new Set(ids);
      const snapshot = items;
      // Optimistic update
      setItems((prev) =>
        prev.map((i) =>
          idSet.has(i.id) ? { ...i, folder_id: targetFolderId } : i,
        ),
      );
      const folderLabel = targetFolderId
        ? (folderMap.get(targetFolderId)?.name ?? "folder")
        : "Unfiled";

      const { error } = await moveAcademicContentBatch(ids, targetFolderId);
      if (error) {
        setItems(snapshot);
        notify("err", `Move failed (rolled back): ${error}`);
        return;
      }
      notify(
        "ok",
        `Moved ${ids.length} item${ids.length === 1 ? "" : "s"} to ${folderLabel}.`,
      );
    },
    [guardWrite, items, folderMap, notify],
  );

  const handleCopyItemsToFolder = useCallback(
    async (sourceIds: string[], targetFolderId: string | null) => {
      if (sourceIds.length === 0) return;
      if (!guardWrite()) return;
      const sourceItems = items.filter((i) => sourceIds.includes(i.id));
      if (sourceItems.length === 0) return;

      const { data, error } = await copyAcademicContentBatch(
        sourceItems,
        targetFolderId,
        { id: profile?.id ?? null, name: profile?.name ?? "Staff" },
      );
      if (error) {
        notify("err", `Copy failed: ${error}`);
        return;
      }
      setItems((prev) => [...data, ...prev]);
      setSelectedIds(new Set(data.map((d) => d.id)));
      const folderLabel = targetFolderId
        ? (folderMap.get(targetFolderId)?.name ?? "folder")
        : "Unfiled";
      notify(
        "ok",
        `Copied ${data.length} item${data.length === 1 ? "" : "s"} into ${folderLabel}.`,
      );
    },
    [guardWrite, items, profile, folderMap, notify],
  );

  const handleMoveToTrash = useCallback(
    async (targetItems: AcademicContent[]) => {
      if (targetItems.length === 0) return;
      if (!guardWrite()) return;
      const idSet = new Set(targetItems.map((i) => i.id));
      const snapshot = items;

      // Optimistic soft-delete
      setItems((prev) =>
        prev.map((i) =>
          idSet.has(i.id)
            ? {
                ...i,
                tags: Array.from(new Set([...(i.tags ?? []), TRASH_TAG])),
              }
            : i,
        ),
      );
      setSelectedIds(new Set());

      const { error, updatedIds } = await moveToTrashBatch(targetItems);
      if (error) {
        const okSet = new Set(updatedIds);
        setItems(
          snapshot.map((i) =>
            okSet.has(i.id)
              ? {
                  ...i,
                  tags: Array.from(new Set([...(i.tags ?? []), TRASH_TAG])),
                }
              : i,
          ),
        );
        notify("err", `Move to Trash failed: ${error}`);
        return;
      }
      notify(
        "ok",
        `Moved ${updatedIds.length} item${updatedIds.length === 1 ? "" : "s"} to Trash.`,
        targetItems,
      );
    },
    [guardWrite, items, notify],
  );

  const handleRestoreFromTrash = useCallback(
    async (targetItems: AcademicContent[]) => {
      if (targetItems.length === 0) return;
      if (!guardWrite()) return;
      const idSet = new Set(targetItems.map((i) => i.id));
      const snapshot = items;

      setItems((prev) =>
        prev.map((i) =>
          idSet.has(i.id) ? { ...i, tags: visibleTags(i.tags) } : i,
        ),
      );
      setSelectedIds(new Set());

      const { error, updatedIds } = await restoreFromTrashBatch(targetItems);
      if (error) {
        const okSet = new Set(updatedIds);
        setItems(
          snapshot.map((i) =>
            okSet.has(i.id) ? { ...i, tags: visibleTags(i.tags) } : i,
          ),
        );
        notify("err", `Restore failed: ${error}`);
        return;
      }
      notify(
        "ok",
        `Restored ${updatedIds.length} item${updatedIds.length === 1 ? "" : "s"} to their original folder.`,
      );
    },
    [guardWrite, items, notify],
  );

  const confirmPermanentDelete = useCallback(async () => {
    if (permDeleteItems.length === 0) return;
    if (!guardWrite()) return;

    const ids = permDeleteItems.map((i) => i.id);
    const idSet = new Set(ids);
    const snapshot = items;

    setPermDeleteBusy(true);
    // Optimistic removal
    setItems((prev) => prev.filter((i) => !idSet.has(i.id)));
    setSelectedIds(new Set());

    const { error, deletedIds, storageWarning } =
      await deleteAcademicContentBatch(ids, snapshot);
    setPermDeleteBusy(false);
    setPermDeleteItems([]);

    const deletedSet = new Set(deletedIds);
    if (error) {
      setItems(snapshot.filter((i) => !deletedSet.has(i.id)));
      notify("err", error);
      return;
    }
    notify(
      storageWarning ? "info" : "ok",
      storageWarning ??
        `Permanently deleted ${deletedIds.length} resource${deletedIds.length === 1 ? "" : "s"}.`,
    );
  }, [permDeleteItems, guardWrite, items, notify]);

  const handleBulkDownload = useCallback(
    async (targetItems: AcademicContent[]) => {
      if (!canManageLibrary) return;
      const downloadable = targetItems.filter(
        (i) => i.file_url && !i.file_url.startsWith("#"),
      );
      if (downloadable.length === 0) {
        notify("err", "None of the selected items have downloadable files.");
        return;
      }
      notify(
        "info",
        `Downloading ${downloadable.length} file${downloadable.length === 1 ? "" : "s"}…`,
      );
      let okCount = 0;
      for (const item of downloadable) {
        try {
          const resp = await fetch(item.file_url!);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const blob = await resp.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          const extMatch = item.file_url!.split("?")[0].match(/\.[a-z0-9]+$/i);
          const ext = extMatch ? extMatch[0] : ".pdf";
          a.href = url;
          a.download = `${item.title.replace(/[^a-z0-9._-]+/gi, "_")}${ext}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          okCount += 1;
        } catch {
          window.open(item.file_url!, "_blank", "noopener,noreferrer");
          okCount += 1;
        }
      }
      notify(
        "ok",
        `Triggered download for ${okCount} file${okCount === 1 ? "" : "s"}.`,
      );
    },
    [canManageLibrary, notify],
  );

  const handleBulkCategorize = useCallback(
    async (patch: BulkCategorizePatch) => {
      const ids = Array.from(selectedIds);
      if (ids.length === 0) return;
      if (!guardWrite()) return;
      const idSet = new Set(ids);
      const snapshot = items;

      setCategorizeBusy(true);
      setItems((prev) =>
        prev.map((i) => (idSet.has(i.id) ? { ...i, ...patch } : i)),
      );
      const { error } = await categorizeAcademicContentBatch(ids, patch);
      setCategorizeBusy(false);
      setCategorizeOpen(false);

      if (error) {
        setItems(snapshot);
        notify("err", `Bulk categorize failed (rolled back): ${error}`);
        return;
      }
      notify(
        "ok",
        `Updated metadata for ${ids.length} item${ids.length === 1 ? "" : "s"}.`,
      );
    },
    [selectedIds, guardWrite, items, notify],
  );

  const commitInlineRename = useCallback(async () => {
    if (!renamingItemId) return;
    const nextTitle = renameItemDraft.trim();
    const target = items.find((i) => i.id === renamingItemId);
    setRenamingItemId(null);
    if (!target || !nextTitle || nextTitle === target.title) return;
    if (!guardWrite()) return;

    const snapshot = items;
    setItems((prev) =>
      prev.map((i) => (i.id === target.id ? { ...i, title: nextTitle } : i)),
    );
    const { error } = await updateAcademicContent(target.id, {
      title: nextTitle,
    });
    if (error) {
      setItems(snapshot);
      notify("err", `Rename failed: ${error}`);
      return;
    }
    notify("ok", `Renamed to "${nextTitle}".`);
  }, [renamingItemId, renameItemDraft, items, guardWrite, notify]);

  const handlePasteLibraryClipboard = useCallback(
    async (destinationFolderId: string | null) => {
      if (!clipboard || clipboard.itemIds.length === 0) {
        notify(
          "info",
          "Clipboard is empty. Select files and press Ctrl+C or Ctrl+X first.",
        );
        return;
      }
      if (clipboard.mode === "cut") {
        await handleMoveItems(clipboard.itemIds, destinationFolderId);
        setClipboard(null);
      } else {
        await handleCopyItemsToFolder(clipboard.itemIds, destinationFolderId);
      }
    },
    [clipboard, handleMoveItems, handleCopyItemsToFolder, notify],
  );

  // ==================== SELECTION MECHANICS (Click, Ctrl+Click, Shift+Click) ====================
  const handleSelectRow = (item: AcademicContent, e: MouseEvent) => {
    const isToggle = e.ctrlKey || e.metaKey;
    const isRange = e.shiftKey;

    if (isRange && anchorId) {
      const list = visibleItems;
      const startIdx = list.findIndex((x) => x.id === anchorId);
      const endIdx = list.findIndex((x) => x.id === item.id);
      if (startIdx !== -1 && endIdx !== -1) {
        const [lo, hi] =
          startIdx < endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        const next = new Set(isToggle ? selectedIds : []);
        for (let idx = lo; idx <= hi; idx++) {
          next.add(list[idx].id);
        }
        setSelectedIds(next);
        setInspectedId(item.id);
        return;
      }
    }

    if (isToggle) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
      setAnchorId(item.id);
      setInspectedId(item.id);
      return;
    }

    setSelectedIds(new Set([item.id]));
    setAnchorId(item.id);
    setInspectedId(item.id);
  };

  const toggleCheckbox = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setAnchorId(id);
    setInspectedId(id);
  };

  // ==================== KEYBOARD SHORTCUTS & OS CLIPBOARD PASTE ====================
  useEffect(() => {
    const anyModalOpen =
      bulkOpen ||
      editorState.open ||
      Boolean(previewState.item) ||
      permDeleteItems.length > 0 ||
      categorizeOpen;

    const onKeyDown = (e: KeyboardEvent) => {
      // RustyFiles Command Palette (Ctrl+K / Cmd+K)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }

      // RustyFiles Dual-Pane Split Toggle (Ctrl+\ / Cmd+\)
      if ((e.ctrlKey || e.metaKey) && e.key === "\\") {
        e.preventDefault();
        setDualPaneOpen((prev) => !prev);
        return;
      }

      // RustyFiles DirectLook (Space bar toggles quick preview on selected item)
      if (
        e.key === " " &&
        !isEditableElement(e.target) &&
        !bulkOpen &&
        !editorState.open &&
        permDeleteItems.length === 0 &&
        !categorizeOpen &&
        !commandPaletteOpen
      ) {
        if (previewState.item) {
          e.preventDefault();
          setPreviewState({ item: null, mode: "primary" });
          return;
        }
        const targetItem = inspectedItem ?? selectedItems[0] ?? null;
        if (targetItem) {
          e.preventDefault();
          setPreviewState({ item: targetItem, mode: "primary" });
          return;
        }
      }

      if (anyModalOpen || commandPaletteOpen) return;

      // Always allow Escape to close menus / cancel rename / clear selection
      if (e.key === "Escape") {
        if (contextMenu) {
          setContextMenu(null);
          return;
        }
        if (renamingItemId) {
          setRenamingItemId(null);
          return;
        }
        if (showShortcutsHelp) {
          setShowShortcutsHelp(false);
          return;
        }
        if (selectedIds.size > 0) {
          setSelectedIds(new Set());
          return;
        }
        if (clipboard) {
          setClipboard(null);
        }
        return;
      }

      // Never hijack typing inside inputs/textareas/selects
      if (isEditableElement(e.target)) return;

      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === "a") {
        e.preventDefault();
        setSelectedIds(new Set(visibleItems.map((i) => i.id)));
        return;
      }

      if (mod && e.key.toLowerCase() === "c") {
        if (selectedIds.size > 0) {
          e.preventDefault();
          const ids = Array.from(selectedIds);
          setClipboard({ mode: "copy", itemIds: ids });
          notify(
            "info",
            `Copied ${ids.length} item${ids.length === 1 ? "" : "s"}. Navigate to any folder and press Ctrl+V to paste.`,
          );
        }
        return;
      }

      if (mod && e.key.toLowerCase() === "x") {
        if (selectedIds.size > 0) {
          e.preventDefault();
          const ids = Array.from(selectedIds);
          setClipboard({ mode: "cut", itemIds: ids });
          notify(
            "info",
            `Cut ${ids.length} item${ids.length === 1 ? "" : "s"}. Press Ctrl+V in destination folder to move.`,
          );
        }
        return;
      }

      if (mod && e.key.toLowerCase() === "v") {
        if (clipboard && clipboard.itemIds.length > 0) {
          e.preventDefault();
          void handlePasteLibraryClipboard(currentConcreteFolderId);
        }
        return;
      }

      if (e.key === "F2") {
        const target = inspectedItem ?? selectedItems[0];
        if (target && !inTrashView) {
          e.preventDefault();
          setRenamingItemId(target.id);
          setRenameItemDraft(target.title);
        }
        return;
      }

      if (e.key === "Delete" || (e.key === "Backspace" && mod)) {
        if (selectedItems.length > 0) {
          e.preventDefault();
          if (inTrashView || e.shiftKey) {
            if (guardWrite()) setPermDeleteItems(selectedItems);
          } else {
            void handleMoveToTrash(selectedItems);
          }
        }
        return;
      }

      if (e.key === "Enter") {
        const target = inspectedItem ?? selectedItems[0];
        if (target) {
          e.preventDefault();
          setPreviewState({ item: target, mode: "primary" });
        }
        return;
      }

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (visibleItems.length === 0) return;
        e.preventDefault();
        const currentIdx = inspectedId
          ? visibleItems.findIndex((x) => x.id === inspectedId)
          : -1;
        const delta = e.key === "ArrowDown" ? 1 : -1;
        const nextIdx =
          currentIdx === -1
            ? delta > 0
              ? 0
              : visibleItems.length - 1
            : Math.max(
                0,
                Math.min(visibleItems.length - 1, currentIdx + delta),
              );
        const nextItem = visibleItems[nextIdx];
        if (!nextItem) return;
        setInspectedId(nextItem.id);
        if (e.shiftKey) {
          setSelectedIds((prev) => new Set([...prev, nextItem.id]));
        } else {
          setSelectedIds(new Set([nextItem.id]));
          setAnchorId(nextItem.id);
        }
        return;
      }

      if (e.key === "/" || (mod && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    const onWindowPaste = (e: ClipboardEvent) => {
      if (anyModalOpen || isEditableElement(e.target)) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length > 0) {
        e.preventDefault();
        if (inTrashView) {
          notify(
            "err",
            "Cannot paste files into Trash. Switch to a library folder first.",
          );
          return;
        }
        void enqueueBackgroundUpload(files, currentConcreteFolderId);
        return;
      }
      if (!clipboard) {
        const text = e.clipboardData?.getData("text/plain");
        if (text) {
          notify(
            "info",
            "Clipboard contains plain text rather than a file. Copy a file from your computer or select library items with Ctrl+C.",
          );
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("paste", onWindowPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("paste", onWindowPaste);
    };
  }, [
    bulkOpen,
    editorState.open,
    previewState.item,
    permDeleteItems.length,
    categorizeOpen,
    contextMenu,
    renamingItemId,
    showShortcutsHelp,
    selectedIds,
    selectedItems,
    clipboard,
    visibleItems,
    inspectedId,
    inspectedItem,
    inTrashView,
    currentConcreteFolderId,
    handlePasteLibraryClipboard,
    handleMoveToTrash,
    enqueueBackgroundUpload,
    guardWrite,
    notify,
  ]);

  // ==================== DRAG & DROP HANDLERS ====================
  const isDescendantFolder = (
    ancestorId: string,
    candidateChildId: string | null,
  ): boolean => {
    let cur = candidateChildId;
    const seen = new Set<string>();
    while (cur && !seen.has(cur)) {
      if (cur === ancestorId) return true;
      seen.add(cur);
      const node = folders.find((f) => f.id === cur);
      cur = node?.parent_id ?? null;
    }
    return false;
  };

  const handleMoveFolder = async (
    folderId: string,
    targetParentId: string | null,
  ) => {
    if (!guardWrite()) return;
    const folder = folders.find((f) => f.id === folderId);
    if (!folder) return;
    if ((folder.parent_id ?? null) === targetParentId) return;
    if (isDescendantFolder(folderId, targetParentId)) {
      notify("err", "Cannot move a folder into itself or one of its subfolders.");
      return;
    }
    const prevParent = folder.parent_id;
    setFolders((prev) =>
      prev.map((f) =>
        f.id === folderId ? { ...f, parent_id: targetParentId } : f,
      ),
    );
    const { error } = await moveLibraryFolder(folderId, targetParentId);
    if (error) {
      setFolders((prev) =>
        prev.map((f) =>
          f.id === folderId ? { ...f, parent_id: prevParent } : f,
        ),
      );
      notify("err", error);
      return;
    }
    if (targetParentId) {
      setExpandedIds((prev) => new Set([...prev, targetParentId]));
    }
    const targetName = targetParentId
      ? folders.find((f) => f.id === targetParentId)?.name ?? "folder"
      : "Library Root";
    notify("ok", `Moved folder "${folder.name}" to ${targetName}.`);
  };

  const handleFolderDragStart = (
    e: DragEvent<HTMLElement>,
    folder: LibraryFolder,
  ) => {
    e.stopPropagation();
    e.dataTransfer.setData(INTERNAL_FOLDER_DRAG_MIME, folder.id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleItemDragStart = (
    e: DragEvent<HTMLElement>,
    item: AcademicContent,
  ) => {
    const idsToDrag = selectedIds.has(item.id)
      ? Array.from(selectedIds)
      : [item.id];
    if (!selectedIds.has(item.id)) {
      setSelectedIds(new Set([item.id]));
      setInspectedId(item.id);
    }
    setDraggingCount(idsToDrag.length);
    e.dataTransfer.setData(INTERNAL_DRAG_MIME, JSON.stringify(idsToDrag));
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDropOnFolder = (
    e: DragEvent<HTMLElement>,
    targetFolderId: string | null,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverFolderId(null);
    setCanvasDragActive(false);
    setDraggingCount(0);

    const draggedFolderId = e.dataTransfer.getData(INTERNAL_FOLDER_DRAG_MIME);
    if (draggedFolderId) {
      void handleMoveFolder(draggedFolderId, targetFolderId);
      return;
    }

    const internalRaw = e.dataTransfer.getData(INTERNAL_DRAG_MIME);
    if (internalRaw) {
      try {
        const ids = JSON.parse(internalRaw) as string[];
        if (Array.isArray(ids) && ids.length > 0) {
          void handleMoveItems(ids, targetFolderId);
        }
      } catch {
        // ignore invalid drag payload
      }
      return;
    }

    const osFiles = Array.from(e.dataTransfer.files ?? []);
    if (osFiles.length > 0) {
      void enqueueBackgroundUpload(osFiles, targetFolderId);
    }
  };

  const handleCanvasDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (inTrashView) return;
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      if (!canvasDragActive) setCanvasDragActive(true);
    }
  };

  const handleCanvasDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setCanvasDragActive(false);
    if (inTrashView) {
      notify("err", "Switch out of Trash before dropping files to upload.");
      return;
    }
    const osFiles = Array.from(e.dataTransfer.files ?? []);
    if (osFiles.length > 0) {
      void enqueueBackgroundUpload(osFiles, currentConcreteFolderId);
    }
  };

  // ==================== FOLDER CRUD ====================
  const handleCreateFolder = async () => {
    const name = newFolderName.trim();
    if (!name) return;
    if (!guardWrite()) return;
    const { data, error } = await createLibraryFolder({
      name,
      parentId: creatingFolderParent ?? null,
      createdBy: profile?.id ?? null,
    });
    if (error || !data) {
      notify("err", error ?? "Failed to create folder");
      return;
    }
    setFolders((prev) => [...prev, data]);
    if (creatingFolderParent) {
      setExpandedIds((prev) => new Set([...prev, creatingFolderParent]));
    }
    setCreatingFolderParent(undefined);
    setNewFolderName("");
    notify("ok", `Created folder "${data.name}".`);
  };

  const handleRenameFolder = async () => {
    if (!renamingFolder) return;
    const name = renameFolderDraft.trim();
    if (!name) return;
    if (!guardWrite()) return;
    const { error } = await renameLibraryFolder(renamingFolder.id, name);
    if (error) {
      notify("err", error);
      return;
    }
    setFolders((prev) =>
      prev.map((f) => (f.id === renamingFolder.id ? { ...f, name } : f)),
    );
    setRenamingFolder(null);
    setRenameFolderDraft("");
    notify("ok", `Renamed folder to "${name}".`);
  };

  const handleDeleteFolder = async (folder: LibraryFolder) => {
    if (!guardWrite()) return;
    if (
      !window.confirm(
        `Delete folder "${folder.name}"? Files inside will become Unfiled (not deleted).`,
      )
    ) {
      return;
    }
    const { error } = await deleteLibraryFolder(folder.id);
    if (error) {
      notify("err", error);
      return;
    }
    setFolders((prev) => prev.filter((f) => f.id !== folder.id));
    setItems((prev) =>
      prev.map((i) =>
        i.folder_id === folder.id ? { ...i, folder_id: null } : i,
      ),
    );
    if (activeFolderId === folder.id) setActiveFolderId("all");
    notify("ok", `Deleted folder "${folder.name}". Files moved to Unfiled.`);
  };

  // ==================== QUICK SOLUTION PAIR ====================
  const handleQuickSolutionChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    const targetId = pairingTargetId;
    e.target.value = "";
    setPairingTargetId(null);
    if (!file || !targetId) return;
    if (!guardWrite()) return;

    notify("info", `Uploading solution "${file.name}"…`);
    const { data, error } = await pairSolutionToContent(targetId, file);
    if (error || !data) {
      notify("err", error ?? "Failed to attach solution PDF");
      return;
    }
    setItems((prev) => prev.map((i) => (i.id === targetId ? data : i)));
    notify("ok", `Paired solution "${file.name}" with "${data.title}".`);
  };

  const handleUnpairSolution = async (item: AcademicContent) => {
    if (!guardWrite()) return;
    const snapshot = items;
    setItems((prev) =>
      prev.map((i) =>
        i.id === item.id
          ? {
              ...i,
              solution_file_url: null,
              solution_title: null,
              solution_file_size_bytes: null,
            }
          : i,
      ),
    );
    const { error } = await unpairSolutionFromContent(item.id);
    if (error) {
      setItems(snapshot);
      notify("err", error);
      return;
    }
    notify("ok", `Unpaired solution from "${item.title}".`);
  };

  // ==================== CONTEXT MENU OPENER ====================
  const openContextMenu = (
    e: MouseEvent,
    kind: ContextMenuState["kind"],
    payload?: { item?: AcademicContent; folder?: LibraryFolder },
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (kind === "item" && payload?.item && !selectedIds.has(payload.item.id)) {
      setSelectedIds(new Set([payload.item.id]));
      setInspectedId(payload.item.id);
      setAnchorId(payload.item.id);
    }
    const menuWidth = 225;
    const menuHeight = 360;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 12);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 12);
    setContextMenu({
      x: Math.max(8, x),
      y: Math.max(8, y),
      kind,
      item: payload?.item,
      folder: payload?.folder,
    });
  };

  // Recursive folder tree renderer with Drop Target support
  const renderFolderTree = (parentId: string | null, depth = 0) => {
    const children = folders.filter((f) => (f.parent_id ?? null) === parentId);
    if (children.length === 0) return null;

    return children.map((folder) => {
      const hasKids = folders.some((f) => f.parent_id === folder.id);
      const isExpanded = expandedIds.has(folder.id);
      const isActive = activeFolderId === folder.id;
      const isDragOver = dragOverFolderId === folder.id;
      const count = folderCounts.get(folder.id) ?? 0;

      return (
        <div key={folder.id}>
          <div
            draggable
            onDragStart={(e) => handleFolderDragStart(e, folder)}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = e.dataTransfer.types.includes("Files")
                ? "copy"
                : "move";
              if (dragOverFolderId !== folder.id)
                setDragOverFolderId(folder.id);
            }}
            onDragLeave={() => {
              if (dragOverFolderId === folder.id) setDragOverFolderId(null);
            }}
            onDrop={(e) => handleDropOnFolder(e, folder.id)}
            onContextMenu={(e) => openContextMenu(e, "folder", { folder })}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            className={`group flex items-center gap-1 rounded-[8px] py-1.5 pr-2 text-[12px] transition-colors ${
              isDragOver
                ? "bg-[var(--color-shell-accent)]/25 ring-2 ring-[var(--color-shell-accent)]"
                : isActive
                  ? "bg-[var(--color-brand-bar)] font-bold text-white"
                  : "text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpandedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(folder.id)) next.delete(folder.id);
                  else next.add(folder.id);
                  return next;
                });
              }}
              aria-label={`Toggle ${folder.name}`}
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded opacity-70 hover:opacity-100"
            >
              {hasKids ? (isExpanded ? "▾" : "▸") : ""}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveFolderId(folder.id);
                setSelectedIds(new Set());
              }}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <AppIcon
                name="folder"
                size={15}
                className={
                  isActive
                    ? "shrink-0 text-[var(--color-brand-bar-accent)]"
                    : "shrink-0 text-[var(--color-muted)]"
                }
              />
              <span className="truncate">{folder.name}</span>
            </button>

            <span
              className={`shrink-0 font-mono-num text-[11px] font-medium ${
                isActive ? "text-[var(--color-brand-bar-accent)]" : "text-[var(--color-muted)]"
              }`}
            >
              {count}
            </span>
          </div>

          {hasKids && isExpanded && renderFolderTree(folder.id, depth + 1)}
        </div>
      );
    });
  };

  const pinnedFolders = useMemo(
    () =>
      pinnedFolderIds
        .map((id) => folderMap.get(id))
        .filter((f): f is LibraryFolder => Boolean(f)),
    [pinnedFolderIds, folderMap],
  );

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortDir(key === "title" || key === "type" ? "asc" : "desc");
    }
  };

  if (!adminMode || !canAccessAdmin) {
    return (
      <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--color-bg)]">
        <LibraryBrowseView
          items={items}
          folders={folders}
          isPastQuestions={isPastQuestions}
          loading={loading}
          isSignedIn={isSignedIn}
          canAccessAdmin={canAccessAdmin}
          onOpenPreview={(item, mode = "primary") => {
            setPreviewState({ item, mode });
            const base = isPastQuestions ? "/past-questions" : "/library";
            navigate(`${base}/${item.id}`, { replace: true });
          }}
          onSignIn={openSignInModal}
        />
        <FilePreviewModal
          key={`${previewState.item?.id ?? "closed"}-${previewState.mode}`}
          item={previewState.item}
          initialMode={previewState.mode}
          isSaved={previewState.item ? savedIds.has(previewState.item.id) : false}
          onToggleSave={(it) => void handleToggleBookmark(it)}
          onClose={() => {
            setPreviewState({ item: null, mode: "primary" });
            if (routeItemId) {
              navigate(isPastQuestions ? "/past-questions" : "/library", {
                replace: true,
              });
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--color-bg)]">
      {/* Hidden native inputs for instant Upload & 1-click Solution Pairing */}
      <input
        ref={quickUploadInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length > 0) {
            void enqueueBackgroundUpload(files, currentConcreteFolderId);
          }
        }}
      />
      <input
        ref={quickSolutionInputRef}
        type="file"
        accept=".pdf,.doc,.docx"
        className="hidden"
        onChange={handleQuickSolutionChange}
      />

      {/* Guest Sign-In Strip (never shown while loading or to signed-in users) */}
      {!isSignedIn && !loading && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-shell-accent)]/40 bg-[var(--color-gold-bg)] px-4 py-2 text-[12px]">
          <div className="flex items-center gap-2 text-[var(--color-txt)]">
            <AppIcon name="shield" size={15} className="text-[var(--color-orange)]" />
            <span>
              Sign in with your {BRAND.appName} account to browse live library
              files, past papers, and paired solutions.
            </span>
          </div>
          <button
            type="button"
            onClick={openSignInModal}
            className="rounded-[8px] px-3 py-1 text-[11.5px] font-bold"
            style={{ backgroundColor: "var(--color-btn-primary)", color: "var(--color-btn-primary-ink)" }}
          >
            Sign In
          </button>
        </div>
      )}

      {/* Feedback / Undo Toast Bar */}
      {feedback && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-[12px] font-semibold"
          style={
            feedback.tone === "ok"
              ? {
                  backgroundColor: "var(--color-green-bg)",
                  borderColor: "var(--color-green)",
                  color: "var(--color-green)",
                }
              : feedback.tone === "err"
                ? {
                    backgroundColor: "var(--color-red-bg)",
                    borderColor: "var(--color-red)",
                    color: "var(--color-red)",
                  }
                : {
                    backgroundColor: "var(--color-primary-bg)",
                    borderColor: "var(--color-primary)",
                    color: "var(--color-primary)",
                  }
          }
        >
          <span>{feedback.msg}</span>
          <div className="flex items-center gap-3">
            {feedback.undoItems && feedback.undoItems.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const toRestore = feedback.undoItems!;
                  setFeedback(null);
                  void handleRestoreFromTrash(toRestore);
                }}
                className="rounded border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-txt)] shadow-xs"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-[11px] font-bold underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* ==================== RUSTYFILES TAB BAR ==================== */}
      <ExplorerTabBar
        tabs={tabs}
        activeTabId={activeTabId}
        dualPaneOpen={dualPaneOpen}
        onSelectTab={handleSelectTab}
        onAddTab={handleAddTab}
        onCloseTab={handleCloseTab}
        onToggleDualPane={() => setDualPaneOpen((prev) => !prev)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
      />

      {/* ==================== MAIN 3-PANE RESIZABLE EXPLORER ==================== */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT PANE: QUICK ACCESS + FOLDER TREE (Resizable on Desktop) */}
        <aside
          style={{ width: `${leftWidth}px` }}
          className="hidden shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-surf)] md:flex"
        >
          <div className="flex items-center justify-between border-b border-[var(--color-border)] px-3 py-2.5">
            <span className="text-[11px] font-semibold text-[var(--color-txt-2)]">
              Folder Tree
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (!guardWrite()) return;
                  setCreatingFolderParent(currentConcreteFolderId);
                  setNewFolderName("");
                }}
                title="Create new folder"
                className="rounded p-1 text-[var(--color-txt-2)] hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
              >
                <AppIcon name="folderPlus" size={15} />
              </button>
              <button
                type="button"
                onClick={() => void refreshLibrary()}
                title="Refresh folder tree"
                className="rounded p-1 text-[var(--color-txt-2)] hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
              >
                <AppIcon name="refresh" size={14} />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-2">
            {/* Smart Views */}
            <div className="space-y-0.5">
              {[
                {
                  id: "all",
                  label: "All Resources",
                  icon: "library" as const,
                  count: activeItems.length,
                },
                {
                  id: "past-papers-filter",
                  label: "Past Papers",
                  icon: "pastQuestions" as const,
                  count: activeItems.filter(
                    (i) => i.content_type === "pastPaper",
                  ).length,
                },
                {
                  id: "unfiled",
                  label: "Unfiled",
                  icon: "folder" as const,
                  count: unfiledCount,
                },
                {
                  id: "trash",
                  label: "Trash / Recycle Bin",
                  icon: "trash" as const,
                  count: trashedItems.length,
                },
              ].map((nav) => {
                const active = activeFolderId === nav.id;
                const isDropUnfiled =
                  nav.id === "unfiled" && dragOverFolderId === "__unfiled__";
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => {
                      setActiveFolderId(nav.id);
                      setSelectedIds(new Set());
                    }}
                    onDragOver={
                      nav.id === "unfiled"
                        ? (e) => {
                            e.preventDefault();
                            setDragOverFolderId("__unfiled__");
                          }
                        : undefined
                    }
                    onDragLeave={
                      nav.id === "unfiled"
                        ? () => setDragOverFolderId(null)
                        : undefined
                    }
                    onDrop={
                      nav.id === "unfiled"
                        ? (e) => handleDropOnFolder(e, null)
                        : undefined
                    }
                    className={`flex h-8 w-full items-center justify-between rounded-[8px] px-2.5 text-[13px] transition-colors ${
                      isDropUnfiled
                        ? "bg-[var(--color-shell-accent)]/25 ring-2 ring-[var(--color-shell-accent)]"
                        : active
                          ? "bg-[var(--color-brand-bar)] font-medium text-white"
                          : "text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <AppIcon
                        name={nav.icon}
                        size={15}
                        className={
                          active
                            ? "shrink-0 text-[var(--color-brand-bar-accent)]"
                            : "shrink-0 text-[var(--color-muted)]"
                        }
                      />
                      <span className="truncate">{nav.label}</span>
                    </span>
                    <span
                      className={`font-mono-num text-[11px] font-medium ${
                        active ? "text-[var(--color-brand-bar-accent)]" : "text-[var(--color-muted)]"
                      }`}
                    >
                      {nav.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Quick Access / Pinned Folders */}
            {pinnedFolders.length > 0 && (
              <div>
                <div className="mb-1 px-2 text-[11px] font-semibold text-[var(--color-muted)]">
                  Quick Access
                </div>
                <div className="space-y-0.5">
                  {pinnedFolders.map((folder) => {
                    const active = activeFolderId === folder.id;
                    return (
                      <button
                        key={`pin-${folder.id}`}
                        type="button"
                        onClick={() => setActiveFolderId(folder.id)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverFolderId(folder.id);
                        }}
                        onDragLeave={() => setDragOverFolderId(null)}
                        onDrop={(e) => handleDropOnFolder(e, folder.id)}
                        className={`flex w-full items-center justify-between rounded-[8px] px-2.5 py-1.5 text-[12px] ${
                          active
                            ? "bg-[var(--color-brand-bar)] font-bold text-white"
                            : "text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <span>⭐</span>
                          <span className="truncate">{folder.name}</span>
                        </span>
                        <span className="text-[11px] opacity-75">
                          {folderCounts.get(folder.id) ?? 0}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Inline New Folder Input */}
            {creatingFolderParent !== undefined && (
              <div className="rounded-[9px] border border-[var(--color-primary)] bg-[var(--color-surf-2)] p-2">
                <div className="mb-1 text-[11px] font-bold text-[var(--color-primary)]">
                  {creatingFolderParent
                    ? `Subfolder in ${folderMap.get(creatingFolderParent)?.name ?? "Folder"}`
                    : "New Root Folder"}
                </div>
                <input
                  autoFocus
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleCreateFolder();
                    if (e.key === "Escape") setCreatingFolderParent(undefined);
                  }}
                  placeholder="Folder name…"
                  className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surf)] px-2 py-1 text-[12px] text-[var(--color-txt)] outline-none"
                />
                <div className="mt-1.5 flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCreatingFolderParent(undefined)}
                    className="rounded px-2 py-0.5 text-[11px] font-semibold text-[var(--color-txt-2)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreateFolder()}
                    className="rounded bg-[var(--color-btn-primary)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-btn-primary-ink)]"
                  >
                    Create
                  </button>
                </div>
              </div>
            )}

            {/* Inline Rename Folder */}
            {renamingFolder && (
              <div className="rounded-[9px] border border-[var(--color-shell-accent)] bg-[var(--color-surf-2)] p-2">
                <div className="mb-1 text-[11px] font-bold text-[var(--color-orange)]">
                  Rename Folder
                </div>
                <input
                  autoFocus
                  type="text"
                  value={renameFolderDraft}
                  onChange={(e) => setRenameFolderDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleRenameFolder();
                    if (e.key === "Escape") setRenamingFolder(null);
                  }}
                  className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surf)] px-2 py-1 text-[12px] text-[var(--color-txt)] outline-none"
                />
                <div className="mt-1.5 flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRenamingFolder(null)}
                    className="rounded px-2 py-0.5 text-[11px] text-[var(--color-txt-2)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRenameFolder()}
                    className="rounded bg-[var(--color-shell-accent)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-shell-accent-ink)]"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}

            {/* Recursive Tree */}
            <div>
              <div className="mb-1 flex items-center justify-between px-2 text-[11px] font-semibold text-[var(--color-muted)]">
                <span>Folders ({folders.length})</span>
                <span className="font-normal normal-case">Drop files here</span>
              </div>
              <div className="space-y-0.5">{renderFolderTree(null, 0)}</div>
            </div>
          </div>

          {canAccessAdmin && (
            <div className="space-y-1.5 border-t border-[var(--color-border)] p-2.5">
              <Link
                to="/library"
                className="flex w-full items-center justify-center gap-1.5 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[11.5px] font-bold text-[var(--color-txt)] no-underline hover:bg-[var(--color-primary-bg)] hover:text-[var(--color-primary)]"
              >
                <AppIcon name="library" size={14} />
                <span>Public Browse View</span>
              </Link>
              <Link
                to="/admin"
                className="flex items-center justify-center gap-1.5 rounded-[9px] bg-[var(--color-surf-2)] px-3 py-2 text-[11.5px] font-bold text-[var(--color-txt)] no-underline hover:bg-[var(--color-primary-bg)] hover:text-[var(--color-primary)]"
              >
                <AppIcon name="shield" size={14} />
                <span>Website Administration</span>
              </Link>
            </div>
          )}
        </aside>

        {/* Left Resize Handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize folder tree panel"
          onMouseDown={startResizeLeft}
          className="hidden w-1.5 cursor-col-resize bg-transparent transition-colors hover:bg-[var(--color-shell-accent)]/50 md:block"
        />

        {/* ==================== CENTER PANE: DESKTOP FILE MANAGER ==================== */}
        <section
          className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--color-bg)]"
          onDragOver={handleCanvasDragOver}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setCanvasDragActive(false);
          }}
          onDrop={handleCanvasDrop}
          onContextMenu={(e) => openContextMenu(e, "canvas")}
        >
          {/* OS File Drag-and-Drop Overlay */}
          {canvasDragActive && (
            <div className="pointer-events-none absolute inset-3 z-30 flex flex-col items-center justify-center rounded-[12px] border-2 border-dashed border-[var(--color-brand-bar-accent)] bg-[var(--color-brand-bar)]/92 text-white backdrop-blur-[2px]">
              <AppIcon name="upload" size={38} className="text-[var(--color-brand-bar-accent)]" />
              <div className="mt-2 text-[16px] font-semibold">
                Drop files to upload immediately (4x parallel)
              </div>
              <div className="mt-1 text-[12.5px] text-white/80">
                Destination: <strong>{currentFolderLabel}</strong> • Matching
                Question + Marking Guide PDFs auto-pair!
              </div>
            </div>
          )}

          {/* Top Breadcrumbs + Primary Desktop Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-2.5">
            {/* Breadcrumb Bar (Drop targets to move files up!) */}
            <nav
              aria-label="Folder breadcrumbs"
              className="flex min-w-0 flex-wrap items-center gap-1 text-[12.5px] font-bold"
            >
              <button
                type="button"
                onClick={() => setActiveFolderId("all")}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverFolderId("__root__");
                }}
                onDragLeave={() => setDragOverFolderId(null)}
                onDrop={(e) => handleDropOnFolder(e, null)}
                className={`rounded px-2 py-0.5 hover:bg-[var(--color-surf-2)] ${
                  activeFolderId === "all"
                    ? "text-[var(--color-txt)]"
                    : "text-[var(--color-primary)]"
                }`}
              >
                Library
              </button>
              {activeFolderId === "trash" && (
                <>
                  <span className="text-[var(--color-muted)]">/</span>
                  <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--color-red-bg)] px-2 py-0.5 text-[var(--color-red)]">
                    <AppIcon name="trash" size={14} />
                    <span>Trash / Recycle Bin</span>
                  </span>
                </>
              )}
              {activeFolderId === "unfiled" && (
                <>
                  <span className="text-[var(--color-muted)]">/</span>
                  <span className="text-[var(--color-txt)]">Unfiled</span>
                </>
              )}
              {activeFolderId === "past-papers-filter" && (
                <>
                  <span className="text-[var(--color-muted)]">/</span>
                  <span className="text-[var(--color-txt)]">Past Papers</span>
                </>
              )}
              {breadcrumbTrail.map((crumb) => (
                <span key={crumb.id} className="inline-flex items-center gap-1">
                  <span className="text-[var(--color-muted)]">/</span>
                  <button
                    type="button"
                    onClick={() => setActiveFolderId(crumb.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverFolderId(crumb.id);
                    }}
                    onDragLeave={() => setDragOverFolderId(null)}
                    onDrop={(e) => handleDropOnFolder(e, crumb.id)}
                    className={`inline-flex items-center gap-1.5 rounded-[6px] px-2 py-0.5 hover:bg-[var(--color-surf-2)] ${
                      dragOverFolderId === crumb.id
                        ? "bg-[var(--color-shell-accent)]/30 ring-1 ring-[var(--color-shell-accent)]"
                        : "text-[var(--color-txt)]"
                    }`}
                  >
                    <AppIcon
                      name="folder"
                      size={14}
                      className="text-[var(--color-muted)]"
                    />
                    <span>{crumb.name}</span>
                  </button>
                </span>
              ))}
              <span className="ml-2 font-mono-num text-[12px] font-normal text-[var(--color-muted)]">
                {filteredItems.length} item
                {filteredItems.length === 1 ? "" : "s"}
              </span>
            </nav>

            {/* Streamlined Action Bar (1 primary + 1 secondary + compact utility icons) */}
            <div className="flex flex-wrap items-center gap-2">
              {!inTrashView && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (!guardWrite()) return;
                      quickUploadInputRef.current?.click();
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-medium transition-opacity hover:opacity-90"
                    style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
                  >
                    <AppIcon name="upload" size={15} />
                    <span>Upload</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!guardWrite()) return;
                      setBulkOpen(true);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 text-[13px] font-medium text-[var(--color-txt)] transition-colors hover:bg-[var(--color-surf-3)]"
                  >
                    <AppIcon
                      name="layers"
                      size={15}
                      className="text-[var(--color-muted)]"
                    />
                    <span>Bulk &amp; Pair</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!guardWrite()) return;
                      setEditorState({ open: true, item: null });
                    }}
                    title="Add single resource with metadata form"
                    aria-label="Add single resource"
                    className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] text-[var(--color-txt-2)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
                  >
                    <AppIcon name="plus" size={16} />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setShowShortcutsHelp((v) => !v)}
                title="Keyboard shortcuts"
                aria-label="Keyboard shortcuts"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] font-mono-num text-[12px] font-medium text-[var(--color-txt-2)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
              >
                ?
              </button>
              <button
                type="button"
                onClick={() => setInspectorOpen((v) => !v)}
                title={inspectorOpen ? "Hide inspector" : "Show inspector"}
                aria-label={inspectorOpen ? "Hide inspector" : "Show inspector"}
                className="hidden h-8 items-center rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 text-[12px] font-medium text-[var(--color-txt-2)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)] lg:inline-flex"
              >
                {inspectorOpen ? "Inspector" : "Show Inspector"}
              </button>
            </div>
          </div>

          {/* Search, Filters, Sort & View Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5">
                <AppIcon
                  name="search"
                  size={14}
                  className="text-[var(--color-muted)]"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title, subject, year… ( / )"
                  className="w-[210px] bg-transparent text-[12px] text-[var(--color-txt)] outline-none sm:w-[250px]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                    className="text-[var(--color-muted)] hover:text-[var(--color-txt)]"
                  >
                    <AppIcon name="x" size={14} />
                  </button>
                )}
              </div>

              <select
                aria-label="Filter by content type"
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as ContentType | "all")
                }
                className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--color-txt)]"
              >
                <option value="all">All Types</option>
                {(Object.keys(CONTENT_TYPE_LABELS) as ContentType[]).map(
                  (t) => (
                    <option key={t} value={t}>
                      {CONTENT_TYPE_LABELS[t]}
                    </option>
                  ),
                )}
              </select>

              <select
                aria-label="Filter by solution pairing"
                value={solutionFilter}
                onChange={(e) =>
                  setSolutionFilter(
                    e.target.value as "all" | "paired" | "missing",
                  )
                }
                className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--color-txt)]"
              >
                <option value="all">Solutions: All</option>
                <option value="paired">Has Paired Solution</option>
                <option value="missing">Missing Solution</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Sort resources"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--color-txt)]"
              >
                <option value="newest">Sort: Date</option>
                <option value="title">Sort: Name</option>
                <option value="size">Sort: Size</option>
                <option value="type">Sort: Type</option>
                <option value="views">Sort: Views</option>
              </select>

              <button
                type="button"
                onClick={() =>
                  setSortDir((d) => (d === "asc" ? "desc" : "asc"))
                }
                title={`Sort order: ${sortDir === "asc" ? "Ascending" : "Descending"}`}
                className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1.5 text-[11.5px] font-bold text-[var(--color-txt)]"
              >
                {sortDir === "asc" ? "↑ Asc" : "↓ Desc"}
              </button>

              <div className="flex rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  aria-label="List view"
                  className={`rounded-[6px] p-1 ${
                    viewMode === "table"
                      ? "bg-[var(--color-btn-primary)] text-[var(--color-btn-primary-ink)]"
                      : "text-[var(--color-txt-2)]"
                  }`}
                >
                  <AppIcon name="list" size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  aria-label="Grid view"
                  className={`rounded-[6px] p-1 ${
                    viewMode === "grid"
                      ? "bg-[var(--color-btn-primary)] text-[var(--color-btn-primary-ink)]"
                      : "text-[var(--color-txt-2)]"
                  }`}
                >
                  <AppIcon name="grid" size={14} />
                </button>
              </div>
            </div>
          </div>

          {/* Keyboard Shortcuts Popover Bar */}
          {showShortcutsHelp && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-brand-bar)] px-4 py-2 text-[11.5px] text-white">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>
                  <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[var(--color-brand-bar-accent)]">
                    Ctrl+A
                  </kbd>{" "}
                  Select All
                </span>
                <span>
                  <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[var(--color-brand-bar-accent)]">
                    Ctrl+Click / Shift+Click
                  </kbd>{" "}
                  Multi/Range Select
                </span>
                <span>
                  <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[var(--color-brand-bar-accent)]">
                    Ctrl+C / X / V
                  </kbd>{" "}
                  Copy / Cut / Paste (+ OS files)
                </span>
                <span>
                  <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[var(--color-brand-bar-accent)]">
                    F2
                  </kbd>{" "}
                  Rename
                </span>
                <span>
                  <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[var(--color-brand-bar-accent)]">
                    Enter
                  </kbd>{" "}
                  Preview
                </span>
                <span>
                  <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[var(--color-brand-bar-accent)]">
                    Del
                  </kbd>{" "}
                  Trash (Shift+Del: Permanent)
                </span>
                <span>
                  <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[var(--color-brand-bar-accent)]">
                    Esc
                  </kbd>{" "}
                  Clear
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowShortcutsHelp(false)}
                className="font-bold text-[var(--color-brand-bar-accent)]"
              >
                Close
              </button>
            </div>
          )}

          {/* Clipboard Active Bar */}
          {clipboard && clipboard.itemIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-primary)]/30 bg-[var(--color-primary-bg)] px-4 py-1.5 text-[12px] font-semibold text-[var(--color-primary)]">
              <span className="inline-flex items-center gap-2">
                <AppIcon name="copy" size={14} />
                <span>
                  {clipboard.itemIds.length} item
                  {clipboard.itemIds.length === 1 ? "" : "s"}{" "}
                  {clipboard.mode === "cut" ? "cut (ready to move)" : "copied"}{" "}
                  — press{" "}
                  <kbd className="kbd-cap border border-current">Ctrl+V</kbd> to
                  paste into{" "}
                  <strong className="font-semibold">
                    {currentFolderLabel}
                  </strong>
                </span>
              </span>
              <div className="flex items-center gap-2">
                {!inTrashView && (
                  <button
                    type="button"
                    onClick={() =>
                      void handlePasteLibraryClipboard(currentConcreteFolderId)
                    }
                    className="rounded bg-[var(--color-btn-primary)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-btn-primary-ink)]"
                  >
                    Paste Here
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setClipboard(null)}
                  className="text-[11px] font-bold underline"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Bulk Multi-Selection Toolbar */}
          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-brand-bar-accent)]/40 bg-[var(--color-brand-bar)] px-4 py-2 text-[12px] text-white">
              <div className="flex items-center gap-2.5">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
                >
                  {selectedIds.size} selected
                </span>
                <span className="text-[11.5px] text-white/75">
                  {formatBytes(
                    selectedItems.reduce(
                      (s, i) => s + (i.file_size_bytes ?? 0),
                      0,
                    ),
                  )}
                </span>
                {draggingCount > 0 && (
                  <span className="text-[11px] text-[var(--color-brand-bar-accent)]">
                    Dragging {draggingCount} item(s)…
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {inTrashView ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleRestoreFromTrash(selectedItems)}
                      className="rounded-[7px] px-2.5 py-1 text-[11.5px] font-bold"
                      style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
                    >
                      Restore Selected
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (guardWrite()) setPermDeleteItems(selectedItems);
                      }}
                      className="rounded-[7px] bg-[var(--color-red)] px-2.5 py-1 text-[11.5px] font-bold text-white"
                    >
                      Delete Permanently…
                    </button>
                  </>
                ) : (
                  <>
                    <select
                      aria-label="Bulk move target folder"
                      value={moveTargetId}
                      onChange={(e) => setMoveTargetId(e.target.value)}
                      className="rounded-[7px] border border-white/20 bg-white/10 px-2 py-1 text-[11.5px] text-white"
                    >
                      <option value="" className="text-black">
                        Move to folder…
                      </option>
                      <option value="__unfiled__" className="text-black">
                        Unfiled (Root)
                      </option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id} className="text-black">
                          {f.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!moveTargetId}
                      onClick={() => {
                        const dest =
                          moveTargetId === "__unfiled__" ? null : moveTargetId;
                        void handleMoveItems(Array.from(selectedIds), dest);
                        setMoveTargetId("");
                      }}
                      className="rounded-[7px] bg-white/15 px-2.5 py-1 text-[11.5px] font-bold hover:bg-white/25 disabled:opacity-40"
                    >
                      Move
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setClipboard({
                          mode: "copy",
                          itemIds: Array.from(selectedIds),
                        })
                      }
                      className="rounded-[7px] bg-white/15 px-2.5 py-1 text-[11.5px] font-bold hover:bg-white/25"
                    >
                      Copy
                    </button>
                    {canManageLibrary && (
                      <button
                        type="button"
                        onClick={() => void handleBulkDownload(selectedItems)}
                        className="rounded-[7px] bg-white/15 px-2.5 py-1 text-[11.5px] font-bold hover:bg-white/25"
                      >
                        Download
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (guardWrite()) setCategorizeOpen(true);
                      }}
                      className="rounded-[7px] bg-white/15 px-2.5 py-1 text-[11.5px] font-bold hover:bg-white/25"
                    >
                      Categorize
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMoveToTrash(selectedItems)}
                      className="rounded-[7px] bg-white/15 px-2.5 py-1 text-[11.5px] font-semibold text-rose-200 hover:bg-white/25"
                    >
                      Trash (Del)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (guardWrite()) setPermDeleteItems(selectedItems);
                      }}
                      className="rounded-[7px] bg-[var(--color-red)] px-2.5 py-1 text-[11.5px] font-bold text-white"
                    >
                      Permanent Delete…
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="ml-1 text-[11.5px] font-bold text-white/75 hover:text-white"
                >
                  Clear (Esc)
                </button>
              </div>
            </div>
          )}

          {/* Scrollable File Listing (Dense Table OR Grid View) with Left-Mouse Marquee Selection */}
          <div
            ref={canvasListRef}
            onMouseDown={(e) => {
              if (e.button !== 0 || inTrashView) return;
              const target = e.target as HTMLElement | null;
              if (
                target?.closest(
                  "button, input, a, select, textarea, [data-no-marquee]",
                )
              ) {
                return;
              }
              const additive = e.ctrlKey || e.metaKey || e.shiftKey;
              setMarquee({
                startX: e.clientX,
                startY: e.clientY,
                currentX: e.clientX,
                currentY: e.clientY,
                additive,
                baseIds: selectedIds,
              });
            }}
            className="relative min-h-0 flex-1 overflow-y-auto p-3"
          >
            {/* Marquee / Rubber-Band Selection Overlay */}
            {marquee &&
              (Math.abs(marquee.currentX - marquee.startX) >= 5 ||
                Math.abs(marquee.currentY - marquee.startY) >= 5) && (
                <div
                  className="pointer-events-none fixed z-40 rounded border border-[var(--color-primary)] bg-[var(--color-primary)]/15"
                  style={{
                    left: Math.min(marquee.startX, marquee.currentX),
                    top: Math.min(marquee.startY, marquee.currentY),
                    width: Math.abs(marquee.currentX - marquee.startX),
                    height: Math.abs(marquee.currentY - marquee.startY),
                  }}
                />
              )}

            {/* Interactive Subfolders in Current Directory (Draggable & Drop Targets) */}
            {!inTrashView && !search.trim() && (() => {
              const parentKey =
                activeFolderId === "all" || activeFolderId === "unfiled"
                  ? null
                  : activeFolderId === "past-papers-filter"
                    ? "__none__"
                    : activeFolderId;
              const subFolders =
                parentKey === "__none__"
                  ? []
                  : folders.filter((f) => (f.parent_id ?? null) === parentKey);
              if (subFolders.length === 0) return null;
              return (
                <div className="mb-3">
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                    Folders ({subFolders.length}) — double-click to open, drag to move
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                    {subFolders.map((folder) => {
                      const isDragOver = dragOverFolderId === folder.id;
                      const count = folderCounts.get(folder.id) ?? 0;
                      return (
                        <div
                          key={folder.id}
                          draggable
                          data-no-marquee
                          onDragStart={(e) => handleFolderDragStart(e, folder)}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (dragOverFolderId !== folder.id) {
                              setDragOverFolderId(folder.id);
                            }
                          }}
                          onDragLeave={() => {
                            if (dragOverFolderId === folder.id) {
                              setDragOverFolderId(null);
                            }
                          }}
                          onDrop={(e) => handleDropOnFolder(e, folder.id)}
                          onDoubleClick={() => {
                            setActiveFolderId(folder.id);
                            setSelectedIds(new Set());
                          }}
                          onContextMenu={(e) =>
                            openContextMenu(e, "folder", { folder })
                          }
                          className={`flex cursor-pointer select-none items-center gap-2.5 rounded-[10px] border px-3 py-2.5 transition-colors ${
                            isDragOver
                              ? "border-[var(--color-shell-accent)] bg-[var(--color-shell-accent)]/20 ring-1 ring-[var(--color-shell-accent)]"
                              : "border-[var(--color-border)] bg-[var(--color-surf)] hover:border-[var(--color-primary)]/50"
                          }`}
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary-bg)] text-[var(--color-primary)]">
                            {folder.emoji && folder.emoji !== "📁" ? (
                              <span className="text-base">{folder.emoji}</span>
                            ) : (
                              <AppIcon name="folder" size={16} />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[12.5px] font-semibold text-[var(--color-txt)]">
                              {folder.name}
                            </div>
                            <div className="text-[11px] text-[var(--color-muted)]">
                              {count} {count === 1 ? "item" : "items"}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {loading ? (
              <div className="p-8 text-center text-[13px] text-[var(--color-txt-2)]">
                Syncing live library…
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-[14px] border-2 border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center">
                <AppIcon
                  name={inTrashView ? "trash" : "upload"}
                  size={34}
                  className="text-[var(--color-muted)]"
                />
                <div className="mt-2.5 text-[14px] font-semibold text-[var(--color-txt)]">
                  {inTrashView
                    ? "Trash is empty"
                    : "No matching resources in this folder"}
                </div>
                <p className="mt-1 max-w-md text-[12px] text-[var(--color-txt-2)]">
                  {inTrashView
                    ? "Deleted files stay here until you restore them or permanently purge them."
                    : "Drag and drop files directly from your computer onto this pane, press Ctrl+V to paste files, or click Quick Upload."}
                </p>
              </div>
            ) : viewMode === "table" ? (
              <div className="overflow-x-auto rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)]">
                <table className="w-full min-w-[700px] border-collapse text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surf-2)] text-[11px] font-semibold text-[var(--color-txt-2)]">
                      <th className="w-9 px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label="Select all visible resources"
                          checked={
                            visibleItems.length > 0 &&
                            visibleItems.every((i) => selectedIds.has(i.id))
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds(
                                new Set(visibleItems.map((i) => i.id)),
                              );
                            } else {
                              setSelectedIds(new Set());
                            }
                          }}
                        />
                      </th>
                      <th className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => toggleSort("title")}
                          className="font-semibold uppercase hover:text-[var(--color-txt)]"
                        >
                          Name{" "}
                          {sortBy === "title"
                            ? sortDir === "asc"
                              ? "↑"
                              : "↓"
                            : ""}
                        </button>
                      </th>
                      <th className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => toggleSort("type")}
                          className="font-semibold uppercase hover:text-[var(--color-txt)]"
                        >
                          Type{" "}
                          {sortBy === "type"
                            ? sortDir === "asc"
                              ? "↑"
                              : "↓"
                            : ""}
                        </button>
                      </th>
                      <th className="px-3 py-2">Subject / Year</th>
                      <th className="px-3 py-2">Solution</th>
                      <th className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort("size")}
                          className="font-semibold uppercase hover:text-[var(--color-txt)]"
                        >
                          Size{" "}
                          {sortBy === "size"
                            ? sortDir === "asc"
                              ? "↑"
                              : "↓"
                            : ""}
                        </button>
                      </th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {visibleItems.map((item) => {
                      const isSelected = selectedIds.has(item.id);
                      const isCut =
                        clipboard?.mode === "cut" &&
                        clipboard.itemIds.includes(item.id);
                      const isRenaming = renamingItemId === item.id;

                      return (
                        <tr
                          key={item.id}
                          data-selectable-id={item.id}
                          draggable={!isRenaming && !inTrashView}
                          onDragStart={(e) => handleItemDragStart(e, item)}
                          onDragEnd={() => {
                            setDraggingCount(0);
                            setDragOverFolderId(null);
                          }}
                          onClick={(e) => handleSelectRow(item, e)}
                          onDoubleClick={() =>
                            setPreviewState({ item, mode: "primary" })
                          }
                          onContextMenu={(e) =>
                            openContextMenu(e, "item", { item })
                          }
                          className={`select-none transition-colors ${
                            isCut ? "opacity-50" : ""
                          } ${
                            isSelected
                              ? "bg-[var(--color-primary-bg)]"
                              : "hover:bg-[var(--color-surf-2)]/75"
                          }`}
                        >
                          <td
                            className="px-3 py-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Select ${item.title}`}
                              checked={isSelected}
                              onChange={() => toggleCheckbox(item.id)}
                            />
                          </td>
                          <td className="max-w-[300px] px-3 py-2">
                            {isRenaming ? (
                              <input
                                autoFocus
                                type="text"
                                value={renameItemDraft}
                                onChange={(e) =>
                                  setRenameItemDraft(e.target.value)
                                }
                                onClick={(e) => e.stopPropagation()}
                                onBlur={() => void commitInlineRename()}
                                onKeyDown={(e) => {
                                  e.stopPropagation();
                                  if (e.key === "Enter")
                                    void commitInlineRename();
                                  if (e.key === "Escape")
                                    setRenamingItemId(null);
                                }}
                                className="w-full rounded border border-[var(--color-primary)] bg-[var(--color-surf)] px-2 py-0.5 text-[12px] font-bold text-[var(--color-txt)] outline-none"
                              />
                            ) : (
                              <div className="min-w-0">
                                <div className="truncate font-bold text-[var(--color-txt)]">
                                  {item.title}
                                </div>
                                <div className="truncate text-[11px] text-[var(--color-muted)]">
                                  {item.folder_id
                                    ? (folderMap.get(item.folder_id)?.name ??
                                      "Folder")
                                    : "Unfiled"}
                                  {item.exam_board
                                    ? ` • ${item.exam_board}`
                                    : ""}
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-[11.5px] text-[var(--color-txt-2)]">
                            {CONTENT_TYPE_LABELS[item.content_type]}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-[11.5px] text-[var(--color-txt-2)]">
                            {[item.subject || "—", item.year]
                              .filter(Boolean)
                              .join(" • ")}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {item.solution_file_url ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPreviewState({ item, mode: "solution" });
                                }}
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--color-green-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-green)]"
                              >
                                <AppIcon name="check" size={11} />
                                Paired
                              </button>
                            ) : item.content_type === "pastPaper" &&
                              !inTrashView ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!guardWrite()) return;
                                  setPairingTargetId(item.id);
                                  quickSolutionInputRef.current?.click();
                                }}
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--color-gold-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-orange)] hover:opacity-85"
                              >
                                <AppIcon name="link" size={11} />
                                Pair Answer
                              </button>
                            ) : (
                              <span className="text-[11px] text-[var(--color-muted)]">
                                —
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap text-[11.5px] text-[var(--color-txt-2)]">
                            {formatBytes(item.file_size_bytes)}
                          </td>
                          <td
                            className="px-3 py-2 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewState({ item, mode: "primary" })
                                }
                                title="Preview (Enter)"
                                className="rounded p-1 text-[var(--color-txt-2)] hover:bg-[var(--color-surf-2)] hover:text-[var(--color-primary)]"
                              >
                                <AppIcon name="externalLink" size={13} />
                              </button>
                              {!inTrashView ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!guardWrite()) return;
                                    setRenamingItemId(item.id);
                                    setRenameItemDraft(item.title);
                                  }}
                                  title="Rename (F2)"
                                  className="rounded p-1 text-[var(--color-txt-2)] hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
                                >
                                  <AppIcon name="edit" size={13} />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleRestoreFromTrash([item])
                                  }
                                  className="rounded bg-[var(--color-green-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-green)]"
                                >
                                  Restore
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleItems.map((item) => {
                  const isSelected = selectedIds.has(item.id);
                  const isCut =
                    clipboard?.mode === "cut" &&
                    clipboard.itemIds.includes(item.id);

                  return (
                    <div
                      key={item.id}
                      data-selectable-id={item.id}
                      draggable={!inTrashView}
                      onDragStart={(e) => handleItemDragStart(e, item)}
                      onDragEnd={() => {
                        setDraggingCount(0);
                        setDragOverFolderId(null);
                      }}
                      onClick={(e) => handleSelectRow(item, e)}
                      onDoubleClick={() =>
                        setPreviewState({ item, mode: "primary" })
                      }
                      onContextMenu={(e) =>
                        openContextMenu(e, "item", { item })
                      }
                      className={`group flex cursor-pointer select-none flex-col rounded-[12px] border p-4 transition-colors ${
                        isCut ? "opacity-50" : ""
                      } ${
                        isSelected
                          ? "border-[var(--color-primary)] bg-[var(--color-primary-bg)] ring-1 ring-[var(--color-primary)]"
                          : "border-[var(--color-border)] bg-[var(--color-surf)] hover:border-[var(--color-primary)]/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-[6px] bg-[var(--color-surf-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-txt-2)]">
                          {CONTENT_TYPE_LABELS[item.content_type]}
                        </span>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleCheckbox(item.id)}
                        />
                      </div>
                      {(item.thumbnail_url ||
                        (item.file_url &&
                          /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(
                            item.file_url,
                          ))) && (
                        <div className="mt-2 h-24 w-full overflow-hidden rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)]">
                          <img
                            src={item.thumbnail_url || item.file_url || ""}
                            alt={item.title}
                            draggable={false}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      <div className="mt-2 line-clamp-2 text-[13px] font-medium text-[var(--color-txt)]">
                        {item.title}
                      </div>
                      <div className="mt-1 text-[12px] text-[var(--color-txt-2)]">
                        {[item.subject, item.exam_board, item.year]
                          .filter(Boolean)
                          .join(" · ") || "General"}
                      </div>
                      <div className="mt-auto flex items-center justify-between pt-3 font-mono-num text-[11.5px] text-[var(--color-muted)]">
                        <span>{formatBytes(item.file_size_bytes)}</span>
                        {item.solution_file_url && (
                          <span className="inline-flex items-center gap-1 font-sans text-[11.5px] font-medium text-[var(--color-green)]">
                            <AppIcon name="check" size={13} />
                            <span>Solution</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Footer for Large Libraries */}
            {filteredItems.length > 50 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3.5 py-2 text-[11.5px] text-[var(--color-txt-2)]">
                <span>
                  Showing <strong>{visibleItems.length}</strong> of{" "}
                  <strong>{filteredItems.length}</strong> items
                </span>
                <div className="flex items-center gap-2">
                  {visibleItems.length < filteredItems.length && (
                    <button
                      type="button"
                      onClick={() => setPageSize((s) => s + 100)}
                      className="rounded bg-[var(--color-btn-primary)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-btn-primary-ink)]"
                    >
                      Load +100 More
                    </button>
                  )}
                  <select
                    aria-label="Items per page"
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="rounded border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-1 text-[11px] text-[var(--color-txt)]"
                  >
                    <option value={50}>50 / page</option>
                    <option value={100}>100 / page</option>
                    <option value={250}>250 / page</option>
                    <option value={10000}>Show All</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Resize Handle */}
        {inspectorOpen && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize inspector panel"
            onMouseDown={startResizeRight}
            className="hidden w-1.5 cursor-col-resize bg-transparent transition-colors hover:bg-[var(--color-shell-accent)]/50 lg:block"
          />
        )}

        {/* ==================== RIGHT PANE: RESOURCE INSPECTOR ==================== */}
        {inspectorOpen && (
          <aside
            style={{ width: `${rightWidth}px` }}
            className="hidden shrink-0 flex-col border-l border-[var(--color-border)] bg-[var(--color-surf)] lg:flex"
          >
            <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-2.5">
              <span className="text-[11px] font-semibold text-[var(--color-txt-2)]">
                Resource Inspector
              </span>
              {selectedIds.size > 1 && (
                <span className="rounded-full bg-[var(--color-primary-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
                  {selectedIds.size} selected
                </span>
              )}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 text-[12px]">
              {selectedIds.size > 1 ? (
                <div className="space-y-3">
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3.5">
                    <div className="text-[14px] font-semibold text-[var(--color-txt)]">
                      {selectedIds.size} Resources Selected
                    </div>
                    <div className="mt-1 text-[11.5px] text-[var(--color-txt-2)]">
                      Combined size:{" "}
                      <strong>
                        {formatBytes(
                          selectedItems.reduce(
                            (sum, i) => sum + (i.file_size_bytes ?? 0),
                            0,
                          ),
                        )}
                      </strong>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {!inTrashView ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (guardWrite()) setCategorizeOpen(true);
                          }}
                          className="w-full rounded-[9px] bg-[var(--color-btn-primary)] px-3 py-2 text-[12px] font-bold text-[var(--color-btn-primary-ink)]"
                        >
                          Bulk Categorize…
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setClipboard({
                              mode: "copy",
                              itemIds: Array.from(selectedIds),
                            })
                          }
                          className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12px] font-bold text-[var(--color-txt)]"
                        >
                          Copy All (Ctrl+C)
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMoveToTrash(selectedItems)}
                          className="w-full rounded-[9px] border border-[var(--color-red)]/35 bg-[var(--color-red-bg)] px-3 py-2 text-[12px] font-bold text-[var(--color-red)]"
                        >
                          Move All to Trash (Del)
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void handleRestoreFromTrash(selectedItems)
                          }
                          className="w-full rounded-[9px] px-3 py-2 text-[12px] font-bold"
                          style={{
                            backgroundColor: "var(--color-shell-accent)",
                            color: "var(--color-shell-accent-ink)",
                          }}
                        >
                          Restore Selected
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (guardWrite()) setPermDeleteItems(selectedItems);
                          }}
                          className="w-full rounded-[9px] bg-[var(--color-red)] px-3 py-2 text-[12px] font-bold text-white"
                        >
                          Delete Permanently…
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ) : inspectedItem ? (
                <>
                  <div>
                    <span className="rounded bg-[var(--color-primary-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
                      {CONTENT_TYPE_LABELS[inspectedItem.content_type]}
                    </span>
                    <h3 className="mt-2 text-[14.5px] font-semibold leading-snug text-[var(--color-txt)]">
                      {inspectedItem.title}
                    </h3>
                    {inspectedItem.description && (
                      <p className="mt-1 text-[11.5px] text-[var(--color-txt-2)]">
                        {inspectedItem.description}
                      </p>
                    )}
                  </div>

                  {/* Primary Inspector Actions (Protected View Only — No Direct Download) */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewState({
                          item: inspectedItem,
                          mode: "primary",
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-[9px] bg-[var(--color-btn-primary)] px-3 py-2 text-[11.5px] font-bold text-[var(--color-btn-primary-ink)]"
                    >
                      <AppIcon name="shield" size={13} />
                      Read Securely
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleBookmark(inspectedItem)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[11.5px] font-bold text-[var(--color-txt)]"
                    >
                      <AppIcon name="bookmarks" size={13} />
                      {savedIds.has(inspectedItem.id) ? "Saved" : "Bookmark"}
                    </button>
                  </div>

                  {/* Metadata Table */}
                  <dl className="space-y-1.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3 text-[11.5px]">
                    {[
                      [
                        "Folder",
                        inspectedItem.folder_id
                          ? (folderMap.get(inspectedItem.folder_id)?.name ??
                            "Assigned")
                          : "Unfiled",
                      ],
                      ["Subject", inspectedItem.subject || "—"],
                      ["Level", inspectedItem.level || "—"],
                      ["Exam Board", inspectedItem.exam_board || "—"],
                      [
                        "Year",
                        inspectedItem.year ? String(inspectedItem.year) : "—",
                      ],
                      ["Size", formatBytes(inspectedItem.file_size_bytes)],
                      ["Uploader", inspectedItem.uploader_name],
                      [
                        "Engagement",
                        `${inspectedItem.views} views • ${inspectedItem.downloads} downloads`,
                      ],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2">
                        <dt className="text-[var(--color-muted)]">{k}</dt>
                        <dd className="truncate font-bold text-[var(--color-txt)]">
                          {v}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  {/* Paired Solution / Marking Guide */}
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[var(--color-txt-2)]">
                        Paired Solution / Guide
                      </span>
                      {inspectedItem.solution_file_url && (
                        <span className="text-[11px] font-bold text-[var(--color-green)]">
                          Attached
                        </span>
                      )}
                    </div>

                    {inspectedItem.solution_file_url ? (
                      <div className="mt-2 space-y-2">
                        <div className="truncate font-bold text-[var(--color-txt)]">
                          {inspectedItem.solution_title || "Solution PDF"}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewState({
                                item: inspectedItem,
                                mode: "solution",
                              })
                            }
                            className="flex-1 rounded-[7px] bg-[var(--color-green-bg)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--color-green)]"
                          >
                            Preview Solution
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleUnpairSolution(inspectedItem)
                            }
                            className="rounded-[7px] border border-[var(--color-border)] px-2 py-1.5 text-[11px] font-bold text-[var(--color-txt-2)] hover:text-[var(--color-red)]"
                          >
                            Unpair
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (!guardWrite()) return;
                          setPairingTargetId(inspectedItem.id);
                          quickSolutionInputRef.current?.click();
                        }}
                        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[11.5px] font-semibold"
                        style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
                      >
                        <AppIcon name="link" size={13} />
                        Attach Solution PDF
                      </button>
                    )}
                  </div>

                  {/* Secondary Inspector Actions */}
                  <div className="space-y-1.5 border-t border-[var(--color-border)] pt-3">
                    {!inTrashView ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (!guardWrite()) return;
                            setEditorState({ open: true, item: inspectedItem });
                          }}
                          className="flex w-full items-center gap-2 rounded-[8px] border border-[var(--color-border)] px-3 py-2 text-left text-[12px] font-medium text-[var(--color-txt)] transition-colors hover:bg-[var(--color-surf-2)]"
                        >
                          <AppIcon
                            name="edit"
                            size={14}
                            className="text-[var(--color-muted)]"
                          />
                          <span>Edit Full Metadata</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleMoveToTrash([inspectedItem])
                          }
                          className="flex w-full items-center gap-2 rounded-[8px] border border-[var(--color-red)]/25 px-3 py-2 text-left text-[12px] font-medium text-[var(--color-red)] transition-colors hover:bg-[var(--color-red-bg)]"
                        >
                          <AppIcon name="trash" size={14} />
                          <span>Move to Trash (Del)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (guardWrite())
                              setPermDeleteItems([inspectedItem]);
                          }}
                          className="flex w-full items-center gap-2 rounded-[8px] bg-[var(--color-red-bg)] px-3 py-2 text-left text-[12px] font-medium text-[var(--color-red)]"
                        >
                          <AppIcon name="alertCircle" size={14} />
                          <span>Delete Permanently…</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void handleRestoreFromTrash([inspectedItem])
                          }
                          className="w-full rounded-[8px] px-3 py-1.5 text-[11.5px] font-semibold"
                          style={{
                            backgroundColor: "var(--color-shell-accent)",
                            color: "var(--color-shell-accent-ink)",
                          }}
                        >
                          ↩ Restore to Original Folder
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (guardWrite())
                              setPermDeleteItems([inspectedItem]);
                          }}
                          className="w-full rounded-[8px] bg-[var(--color-red)] px-3 py-1.5 text-[11.5px] font-semibold text-white"
                        >
                          Delete Permanently…
                        </button>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <div className="py-10 text-center text-[12px] text-[var(--color-txt-2)]">
                  Click any file to inspect metadata, preview PDFs, or pair a
                  marking guide. Right-click any row for desktop context
                  actions.
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* ==================== RIGHT-CLICK CONTEXT MENU ==================== */}
      {contextMenu && (
        <div
          role="menu"
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-[225px] overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] py-1 text-[12px] shadow-[var(--shadow-lg)]"
        >
          {contextMenu.kind === "item" && contextMenu.item && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setPreviewState({ item: contextMenu.item!, mode: "primary" });
                  setContextMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
              >
                <span>Open / Preview</span>
                <span className="font-mono text-[11px] text-[var(--color-muted)]">
                  Enter
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  void handleToggleBookmark(contextMenu.item!);
                  setContextMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
              >
                <span>
                  {savedIds.has(contextMenu.item.id)
                    ? "Remove Bookmark"
                    : "Save Bookmark"}
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setInspectedId(contextMenu.item!.id);
                  setInspectorOpen(true);
                  setContextMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
              >
                <span>View Details</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  toggleCheckbox(contextMenu.item!.id);
                  setContextMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
              >
                <span>
                  {selectedIds.has(contextMenu.item.id)
                    ? "Deselect Item"
                    : "Select Item"}
                </span>
              </button>

              <div className="my-1 border-t border-[var(--color-border)]" />

              {!inTrashView ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setContextMenu(null);
                      if (!guardWrite()) return;
                      setRenamingItemId(contextMenu.item!.id);
                      setRenameItemDraft(contextMenu.item!.title);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
                  >
                    <span>Rename</span>
                    <span className="font-mono text-[11px] text-[var(--color-muted)]">
                      F2
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const ids = Array.from(selectedIds);
                      setClipboard({ mode: "copy", itemIds: ids });
                      notify("info", `Copied ${ids.length} item(s).`);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
                  >
                    <span>Copy</span>
                    <span className="font-mono text-[11px] text-[var(--color-muted)]">
                      Ctrl+C
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const ids = Array.from(selectedIds);
                      setClipboard({ mode: "cut", itemIds: ids });
                      notify("info", `Cut ${ids.length} item(s).`);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
                  >
                    <span>Cut</span>
                    <span className="font-mono text-[11px] text-[var(--color-muted)]">
                      Ctrl+X
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!clipboard}
                    onClick={() => {
                      setContextMenu(null);
                      void handlePasteLibraryClipboard(currentConcreteFolderId);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)] disabled:opacity-40"
                  >
                    <span>Paste Here</span>
                    <span className="font-mono text-[11px] text-[var(--color-muted)]">
                      Ctrl+V
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setContextMenu(null);
                      if (guardWrite()) setCategorizeOpen(true);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
                  >
                    <span>Categorize…</span>
                  </button>

                  {contextMenu.item.content_type === "pastPaper" &&
                    !contextMenu.item.solution_file_url && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          const id = contextMenu.item!.id;
                          setContextMenu(null);
                          if (!guardWrite()) return;
                          setPairingTargetId(id);
                          quickSolutionInputRef.current?.click();
                        }}
                        className="flex w-full items-center justify-between px-3 py-1.5 text-left font-bold text-[var(--color-orange)] hover:bg-[var(--color-gold-bg)]"
                      >
                        <span>Pair Solution PDF…</span>
                      </button>
                    )}

                  <div className="my-1 border-t border-[var(--color-border)]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const targets =
                        selectedItems.length > 0
                          ? selectedItems
                          : [contextMenu.item!];
                      setContextMenu(null);
                      void handleMoveToTrash(targets);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-red)] hover:bg-[var(--color-red-bg)]"
                  >
                    <span>Move to Trash</span>
                    <span className="font-mono text-[11px]">Del</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const targets =
                        selectedItems.length > 0
                          ? selectedItems
                          : [contextMenu.item!];
                      setContextMenu(null);
                      if (guardWrite()) setPermDeleteItems(targets);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-red)] hover:bg-[var(--color-red-bg)]"
                  >
                    <span>Delete Permanently…</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const targets =
                        selectedItems.length > 0
                          ? selectedItems
                          : [contextMenu.item!];
                      setContextMenu(null);
                      void handleRestoreFromTrash(targets);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left font-bold text-[var(--color-green)] hover:bg-[var(--color-green-bg)]"
                  >
                    <span>Restore to Folder</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const targets =
                        selectedItems.length > 0
                          ? selectedItems
                          : [contextMenu.item!];
                      setContextMenu(null);
                      if (guardWrite()) setPermDeleteItems(targets);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-red)] hover:bg-[var(--color-red-bg)]"
                  >
                    <span>Delete Permanently…</span>
                  </button>
                </>
              )}
            </>
          )}

          {contextMenu.kind === "folder" && contextMenu.folder && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  togglePinFolder(contextMenu.folder!.id);
                  setContextMenu(null);
                }}
                className="flex w-full items-center px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
              >
                {pinnedFolderIds.includes(contextMenu.folder.id)
                  ? "Unpin from Quick Access"
                  : "Pin to Quick Access"}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const f = contextMenu.folder!;
                  setContextMenu(null);
                  if (!guardWrite()) return;
                  setCreatingFolderParent(f.id);
                  setNewFolderName("");
                }}
                className="flex w-full items-center px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
              >
                New Subfolder…
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const f = contextMenu.folder!;
                  setContextMenu(null);
                  if (!guardWrite()) return;
                  setRenamingFolder(f);
                  setRenameFolderDraft(f.name);
                }}
                className="flex w-full items-center px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
              >
                Rename Folder
              </button>
              {clipboard && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const id = contextMenu.folder!.id;
                    setContextMenu(null);
                    void handlePasteLibraryClipboard(id);
                  }}
                  className="flex w-full items-center px-3 py-1.5 text-left font-semibold text-[var(--color-primary)] hover:bg-[var(--color-primary-bg)]"
                >
                  Paste into Folder
                </button>
              )}
              <div className="my-1 border-t border-[var(--color-border)]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const f = contextMenu.folder!;
                  setContextMenu(null);
                  void handleDeleteFolder(f);
                }}
                className="flex w-full items-center px-3 py-1.5 text-left font-semibold text-[var(--color-red)] hover:bg-[var(--color-red-bg)]"
              >
                Delete Folder
              </button>
            </>
          )}

          {contextMenu.kind === "canvas" && (
            <>
              {!inTrashView && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setContextMenu(null);
                      if (!guardWrite()) return;
                      quickUploadInputRef.current?.click();
                    }}
                    className="flex w-full items-center px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
                  >
                    Upload Files Here…
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!clipboard}
                    onClick={() => {
                      setContextMenu(null);
                      void handlePasteLibraryClipboard(currentConcreteFolderId);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)] disabled:opacity-40"
                  >
                    <span>Paste Here</span>
                    <span className="font-mono text-[11px] text-[var(--color-muted)]">
                      Ctrl+V
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setContextMenu(null);
                      if (!guardWrite()) return;
                      setCreatingFolderParent(currentConcreteFolderId);
                      setNewFolderName("");
                    }}
                    className="flex w-full items-center px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
                  >
                    New Folder…
                  </button>
                </>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSelectedIds(new Set(visibleItems.map((i) => i.id)));
                  setContextMenu(null);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
              >
                <span>Select All</span>
                <span className="font-mono text-[11px] text-[var(--color-muted)]">
                  Ctrl+A
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  void refreshLibrary();
                }}
                className="flex w-full items-center px-3 py-1.5 text-left font-semibold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
              >
                Refresh Library
              </button>
            </>
          )}
        </div>
      )}

      {/* ==================== MODALS & BACKGROUND UPLOAD TRAY ==================== */}
      {dualPaneOpen && (
        <div className="hidden border-t border-[var(--color-border)] bg-[var(--color-surf)] xl:block">
          <div className="flex max-h-[300px] overflow-hidden">
            <DualPaneSecondary
              folders={folders}
              items={items}
              secondaryFolderId={secondaryFolderId}
              selectedPrimaryCount={selectedIds.size}
              canWrite={canManageLibrary}
              onChangeFolder={setSecondaryFolderId}
              onMoveSelectedHere={(targetId) =>
                void handleMoveItems(Array.from(selectedIds), targetId)
              }
              onCopySelectedHere={(targetId) =>
                void handleCopyItemsToFolder(Array.from(selectedIds), targetId)
              }
              onPreviewItem={(it) =>
                setPreviewState({ item: it, mode: "primary" })
              }
              onClose={() => setDualPaneOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Desktop Status Bar */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] bg-[var(--color-surf-2)]/60 px-3 py-1.5 text-[11.5px] text-[var(--color-muted)]">
        <div className="flex items-center gap-3 font-mono-num">
          <span>
            {visibleItems.length} item{visibleItems.length === 1 ? "" : "s"}
          </span>
          {selectedIds.size > 0 && (
            <span className="font-semibold text-[var(--color-primary)]">
              {selectedIds.size} selected ({formatBytes(selectedTotalBytes)})
            </span>
          )}
        </div>
        <div className="hidden items-center gap-3 sm:flex">
          <span>Space · Quick Look</span>
          <span>Ctrl+K · Commands</span>
          <span>Ctrl+\ · Dual Pane</span>
        </div>
      </footer>

      <ExplorerCommandPalette
        open={commandPaletteOpen}
        folders={folders}
        commands={
          [
            {
              id: "cmd:new-tab",
              label: "Open New Folder Tab",
              hint: "Tab",
              icon: "plus",
              onRun: handleAddTab,
            },
            {
              id: "cmd:dual-pane",
              label: dualPaneOpen
                ? "Close Dual-Pane Split View"
                : "Open Dual-Pane Split View",
              hint: "Ctrl+\\",
              icon: "layers",
              onRun: () => setDualPaneOpen((p) => !p),
            },
            {
              id: "cmd:toggle-view",
              label:
                viewMode === "table"
                  ? "Switch to Grid View"
                  : "Switch to Table View",
              hint: "View",
              icon: viewMode === "table" ? "grid" : "list",
              onRun: () =>
                setViewMode((m) => (m === "table" ? "grid" : "table")),
            },
            {
              id: "cmd:upload",
              label: "Upload Files (Batch)",
              hint: "Upload",
              icon: "upload",
              onRun: () => {
                if (guardWrite()) setBulkOpen(true);
              },
            },
            {
              id: "cmd:new-folder",
              label: "Create New Folder",
              hint: "Folder",
              icon: "folderPlus",
              onRun: () => {
                if (!guardWrite()) return;
                setCreatingFolderParent(currentConcreteFolderId);
                setNewFolderName("");
              },
            },
            {
              id: "cmd:refresh",
              label: "Refresh Library",
              hint: "Sync",
              icon: "refresh",
              onRun: () => void refreshLibrary(),
            },
          ] satisfies PaletteCommand[]
        }
        onJumpToFolder={(fid) => {
          setActiveFolderId(fid);
          setSelectedIds(new Set());
        }}
        onClose={() => setCommandPaletteOpen(false)}
      />

      <BulkUploadModal
        open={bulkOpen}
        folders={folders}
        defaultFolderId={currentConcreteFolderId}
        uploaderId={profile?.id ?? null}
        uploaderName={profile?.name ?? "Staff"}
        institutionId={profile?.institution_id ?? effectiveSchoolId}
        onClose={() => setBulkOpen(false)}
        onComplete={() => {
          void refreshLibrary();
          notify("ok", "Batch upload completed and synced.");
        }}
      />

      <ContentEditorModal
        open={editorState.open}
        editingItem={editorState.item}
        folders={folders}
        defaultFolderId={currentConcreteFolderId}
        uploaderId={profile?.id ?? null}
        uploaderName={profile?.name ?? "Staff"}
        institutionId={profile?.institution_id ?? effectiveSchoolId}
        onClose={() => setEditorState({ open: false, item: null })}
        onSaved={() => {
          setEditorState({ open: false, item: null });
          void refreshLibrary();
        }}
      />

      <FilePreviewModal
        key={previewState.item?.id ?? "closed"}
        item={previewState.item}
        initialMode={previewState.mode}
        isSaved={previewState.item ? savedIds.has(previewState.item.id) : false}
        onToggleSave={(it) => void handleToggleBookmark(it)}
        onClose={() => setPreviewState({ item: null, mode: "primary" })}
      />

      <PermanentDeleteModal
        items={permDeleteItems}
        busy={permDeleteBusy}
        onCancel={() => setPermDeleteItems([])}
        onConfirm={() => void confirmPermanentDelete()}
      />

      <BulkCategorizeModal
        open={categorizeOpen}
        count={selectedIds.size}
        busy={categorizeBusy}
        onClose={() => setCategorizeOpen(false)}
        onApply={(patch) => void handleBulkCategorize(patch)}
      />

      <UploadQueueTray
        jobs={uploadJobs}
        onRetryFailed={() => void retryFailedUploads()}
        onClearCompleted={() =>
          setUploadJobs((prev) => prev.filter((j) => j.status !== "done"))
        }
        onDismissAll={() => setUploadJobs([])}
      />
    </div>
  );
}
