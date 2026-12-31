import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppIcon } from "../icons/NavIcons";
import { UserAvatar } from "../common/UserAvatar";
import { BRAND } from "../../config/brand";
import { translateNavLabel, usePortalLocale } from "../../lib/i18n";
import { useAuth } from "../../context/AuthContext";
import { useOffline } from "../../context/OfflineContext";
import { fetchLibraryData } from "../../api/libraryApi";
import {
  CONTENT_TYPE_LABELS,
  formatRoleLabel,
  type AcademicContent,
} from "../../types/models";

interface GlobalTopBarProps {
  pageTitle: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onToggleMobileMenu: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  previousPath: string | null;
  nextPath: string | null;
  onGoBack: () => void;
  onGoForward: () => void;
}

export function GlobalTopBar({
  pageTitle,
  isDark,
  onToggleTheme,
  onToggleMobileMenu,
  canGoBack,
  canGoForward,
  previousPath,
  nextPath,
  onGoBack,
  onGoForward,
}: GlobalTopBarProps) {
  const { isSignedIn, profile, openSignInModal, openSignUpModal, signOut } =
    useAuth();
  const { isFrench, tr } = usePortalLocale();
  const {
    isOnline,
    isStandaloneDesktop,
    canInstallApp,
    installDesktopApp,
    queue,
    pendingCount,
    conflictCount,
    syncing,
    lastSyncedAt,
    syncNow,
    discardQueuedItem,
  } = useOffline();

  const [syncPanelOpen, setSyncPanelOpen] = useState(false);
  const navigate = useNavigate();
  const [quickQuery, setQuickQuery] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickIndex, setQuickIndex] = useState<AcademicContent[] | null>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!quickOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        searchWrapRef.current &&
        !searchWrapRef.current.contains(e.target as Node)
      ) {
        setQuickOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [quickOpen]);

  const ensureSearchIndex = () => {
    if (quickIndex !== null) return;
    setQuickIndex([]);
    void fetchLibraryData()
      .then((res) => setQuickIndex(res.content))
      .catch(() => setQuickIndex([]));
  };

  const quickResults = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q || !quickIndex) return [];
    return quickIndex
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          (item.subject ?? "").toLowerCase().includes(q) ||
          (item.level ?? "").toLowerCase().includes(q) ||
          String(item.year ?? "").includes(q),
      )
      .slice(0, 8);
  }, [quickQuery, quickIndex]);

  const displayName = isSignedIn ? profile?.name || "User" : "Guest";
  const roleLabel = isSignedIn ? formatRoleLabel(profile?.role) : "";

  const handleSignOut = async () => {
    window.dispatchEvent(new Event("cfpmi-user-signout"));
    await signOut();
  };

  return (
    <header
      data-shell-topbar="true"
      className="app-titlebar-drag sticky top-0 z-40 flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4"
      style={{
        backgroundColor: "var(--color-shell)",
        borderColor: "var(--color-shell-border)",
        color: "var(--color-shell-text)",
      }}
    >
      {/* Left: Mobile drawer + Intrinsic Desktop Back/Forward + Brand wordmark + Page Title */}
      <div className="app-titlebar-no-drag flex min-w-0 items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label="Toggle navigation"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-[var(--color-shell-icon)] transition-colors hover:bg-[var(--color-shell-raised)] lg:hidden"
        >
          <AppIcon name="menu" size={18} />
        </button>

        {/* Intrinsic Application History Controls (works seamlessly in Browser & Standalone Desktop PWA) */}
        <div
          role="group"
          aria-label="Application navigation history"
          className="inline-flex items-center gap-0.5 rounded-[8px] border p-0.5"
          style={{
            backgroundColor: "var(--color-shell-input)",
            borderColor: "var(--color-shell-input-border)",
          }}
        >
          <button
            type="button"
            onClick={onGoBack}
            disabled={!canGoBack}
            aria-label="Go back"
            title={
              previousPath
                ? `Back to ${previousPath} (Alt+Left)`
                : "No previous page"
            }
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--color-shell-icon)] transition-colors hover:bg-[var(--color-shell-raised)] hover:text-[var(--color-shell-text)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <AppIcon name="chevronLeft" size={16} />
          </button>
          <button
            type="button"
            onClick={onGoForward}
            disabled={!canGoForward}
            aria-label="Go forward"
            title={
              nextPath
                ? `Forward to ${nextPath} (Alt+Right)`
                : "No forward page"
            }
            className="hidden h-7 w-7 items-center justify-center rounded-[6px] text-[var(--color-shell-icon)] transition-colors hover:bg-[var(--color-shell-raised)] hover:text-[var(--color-shell-text)] disabled:cursor-not-allowed disabled:opacity-35 sm:flex"
          >
            <AppIcon name="chevronRight" size={16} />
          </button>
        </div>

        <Link
          to="/"
          className="flex shrink-0 items-center rounded-[8px] px-1 text-[var(--color-shell-text)] no-underline transition-opacity hover:opacity-90"
          title={`${BRAND.fullName} — ${BRAND.tagline}`}
        >
          <span className="text-[16px] font-bold tracking-[-0.015em] text-[var(--color-shell-text)]">
            {BRAND.appName}
          </span>
        </Link>

        <span
          className="hidden h-4 w-px sm:inline-block"
          style={{ backgroundColor: "var(--color-shell-border)" }}
          aria-hidden="true"
        />

        <h1 className="truncate text-[14.5px] font-medium text-[var(--color-shell-text)] opacity-90 sm:text-[15.5px]">
          {translateNavLabel(pageTitle, isFrench)}
        </h1>
      </div>

      {/* Right: Connection/Sync Status + Install PWA + Search + Theme + Auth */}
      <div className="app-titlebar-no-drag relative flex min-w-0 items-center gap-1.5 sm:gap-2">
        {/* Connection & Offline Sync Indicator */}
        <button
          type="button"
          onClick={() => setSyncPanelOpen((p) => !p)}
          aria-label="Connection and sync status"
          title={
            !isOnline
              ? "Offline mode — cached shell active; safe edits queued locally"
              : conflictCount > 0
                ? `${conflictCount} synchronization conflict(s) require review`
                : pendingCount > 0
                  ? `${pendingCount} queued change(s) pending sync`
                  : isStandaloneDesktop
                    ? "Online · Standalone Desktop App"
                    : `Online · Connected to ${BRAND.appName} Server`
          }
          className={`inline-flex h-8 items-center gap-1.5 rounded-[8px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
            !isOnline
              ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
              : conflictCount > 0
                ? "border-rose-400/50 bg-rose-500/20 text-rose-200"
                : pendingCount > 0 || syncing
                  ? "border-blue-400/50 bg-blue-500/20 text-blue-200"
                  : "border-transparent bg-transparent text-[var(--color-shell-icon)] hover:bg-[var(--color-shell-raised)]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              !isOnline
                ? "bg-amber-400"
                : conflictCount > 0
                  ? "bg-rose-400"
                  : pendingCount > 0 || syncing
                    ? "animate-pulse bg-blue-400"
                    : "bg-emerald-400"
            }`}
          />
          <span className="hidden sm:inline">
            {!isOnline
              ? pendingCount > 0
                ? `Offline (${pendingCount} queued)`
                : "Offline"
              : syncing
                ? "Syncing…"
                : conflictCount > 0
                  ? `Sync Conflict (${conflictCount})`
                  : pendingCount > 0
                    ? `Pending Sync (${pendingCount})`
                    : isStandaloneDesktop
                      ? "Desktop · Online"
                      : "Online"}
          </span>
        </button>

        {/* Sync & Offline Status Popover */}
        {syncPanelOpen && (
          <div
            role="dialog"
            aria-label="Offline and synchronization status"
            className="absolute top-12 right-0 z-50 w-[340px] max-w-[92vw] rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 text-[var(--color-txt)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2.5">
              <div>
                <div className="text-[13px] font-bold">
                  {isOnline
                    ? `Connected to ${BRAND.appName} Server`
                    : "Offline Mode Active"}
                </div>
                <div className="text-[11px] text-[var(--color-muted)]">
                  {isStandaloneDesktop
                    ? "Running in Standalone Desktop App mode"
                    : "Browser mode · App shell cached via Service Worker"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSyncPanelOpen(false)}
                aria-label="Close sync panel"
                className="rounded p-1 text-[var(--color-muted)] hover:bg-[var(--color-surf-2)]"
              >
                <AppIcon name="x" size={14} />
              </button>
            </div>

            <div className="mt-2.5 space-y-2 text-[11.5px] text-[var(--color-txt-2)]">
              <p>
                {isOnline
                  ? "All live school queries connect directly to Supabase under your active role permissions."
                  : "Static UI assets and previously visited application screens remain available offline. Sensitive marks, fees, and official records are not indiscriminately cached."}
              </p>

              {lastSyncedAt && (
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  Last synchronized: {new Date(lastSyncedAt).toLocaleTimeString()}
                </div>
              )}

              {queue.length === 0 ? (
                <div className="rounded-[8px] bg-[var(--color-surf-2)] px-3 py-2 text-[11.5px] text-[var(--color-muted)]">
                  No pending offline actions. Everything is synchronized.
                </div>
              ) : (
                <div className="max-h-56 space-y-2 overflow-y-auto pt-1">
                  {queue.map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-[8px] border p-2.5 text-[11.5px] ${
                        item.status === "conflict"
                          ? "border-rose-500/40 bg-rose-500/8"
                          : "border-[var(--color-border)] bg-[var(--color-surf-2)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--color-txt)]">
                          {item.label}
                        </span>
                        <span className="rounded-full bg-[var(--color-surf)] px-2 py-0.5 text-[11px] font-semibold uppercase">
                          {item.status.replace("_", " ")}
                        </span>
                      </div>
                      {item.conflictDetails && (
                        <div className="mt-1.5 space-y-1 text-[11px] text-rose-700 dark:text-rose-300">
                          <p>{item.conflictDetails.reason}</p>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => discardQueuedItem(item.id)}
                              className="rounded border border-[var(--color-border)] bg-[var(--color-surf)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-txt)]"
                            >
                              Keep Server Version
                            </button>
                            {item.conflictDetails.serverWorkflowStatus !==
                              "published" &&
                              item.conflictDetails.serverWorkflowStatus !==
                                "amended" && (
                                <button
                                  type="button"
                                  onClick={() => void syncNow(item.id)}
                                  className="rounded bg-amber-600 px-2 py-0.5 text-[11px] font-semibold text-white"
                                >
                                  Apply My Local Draft
                                </button>
                              )}
                          </div>
                        </div>
                      )}
                      {item.errorMessage && (
                        <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                          {item.errorMessage}
                        </p>
                      )}
                      {item.status !== "conflict" && (
                        <div className="mt-1.5 flex justify-end">
                          <button
                            type="button"
                            onClick={() => discardQueuedItem(item.id)}
                            className="text-[11px] font-semibold text-[var(--color-muted)] hover:text-rose-600"
                          >
                            Discard local draft
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {queue.length > 0 && isOnline && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void syncNow()}
                  className="w-full rounded-[8px] py-1.5 text-[12px] font-semibold disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--color-btn-primary)",
                    color: "var(--color-btn-primary-ink)",
                  }}
                >
                  {syncing ? "Synchronizing…" : "Synchronize Queued Changes"}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Desktop PWA Install Button (appears automatically when installable) */}
        {canInstallApp && (
          <button
            type="button"
            onClick={() => void installDesktopApp()}
            className="hidden h-8 items-center gap-1.5 rounded-[8px] border border-[var(--color-shell-accent)]/50 bg-[var(--color-shell-accent)]/15 px-2.5 text-[11.5px] font-semibold text-[var(--color-shell-accent)] hover:bg-[var(--color-shell-accent)]/25 xl:inline-flex"
          >
            <AppIcon name="download" size={13} />
            <span>Install App</span>
          </button>
        )}

        <div ref={searchWrapRef} className="relative hidden md:block">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (quickResults.length > 0) {
                const first = quickResults[0];
                setQuickOpen(false);
                setQuickQuery("");
                navigate(`/library/${first.id}`);
              } else if (quickQuery.trim()) {
                setQuickOpen(false);
                navigate(`/search?q=${encodeURIComponent(quickQuery.trim())}`);
              }
            }}
            className="flex h-9 w-[220px] items-center gap-2 rounded-[8px] border px-3 text-[13px] transition-colors focus-within:border-[var(--color-shell-accent)] xl:w-[280px]"
            style={{
              backgroundColor: "var(--color-shell-input)",
              borderColor: "var(--color-shell-input-border)",
            }}
          >
            <AppIcon
              name="search"
              size={15}
              className="shrink-0 text-[var(--color-shell-muted)]"
            />
            <input
              type="search"
              aria-label="Search"
              value={quickQuery}
              onFocus={() => {
                setQuickOpen(true);
                ensureSearchIndex();
              }}
              onChange={(e) => {
                setQuickQuery(e.target.value);
                setQuickOpen(true);
                ensureSearchIndex();
              }}
              placeholder={tr("Search library…", "Rechercher…")}
              className="w-full bg-transparent text-[13px] text-[var(--color-shell-text)] outline-none placeholder:text-[var(--color-shell-muted)]"
            />
          </form>

          {quickOpen && quickQuery.trim().length > 0 && (
            <div className="absolute top-11 right-0 z-50 w-[340px] max-w-[90vw] overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] text-[var(--color-txt)] shadow-2xl">
              {quickResults.length === 0 ? (
                <div className="p-3.5 text-[12.5px] text-[var(--color-muted)]">
                  No direct file match for &ldquo;{quickQuery.trim()}&rdquo;.{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setQuickOpen(false);
                      navigate(
                        `/search?q=${encodeURIComponent(quickQuery.trim())}`,
                      );
                    }}
                    className="font-semibold text-[var(--color-primary)] hover:underline"
                  >
                    Search all sections →
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[var(--color-border-2)]">
                  {quickResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setQuickOpen(false);
                        setQuickQuery("");
                        navigate(`/library/${item.id}`);
                      }}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--color-surf-2)]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-[var(--color-txt)]">
                          {item.title}
                        </div>
                        <div className="truncate text-[11.5px] text-[var(--color-muted)]">
                          {CONTENT_TYPE_LABELS[item.content_type]}
                          {item.subject ? ` · ${item.subject}` : ""}
                          {item.year ? ` · ${item.year}` : ""}
                        </div>
                      </div>
                      <AppIcon
                        name="chevronRight"
                        size={14}
                        className="shrink-0 text-[var(--color-muted)]"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <Link
          to="/search"
          aria-label="Search"
          className="flex h-9 w-9 items-center justify-center rounded-[8px] text-[var(--color-shell-icon)] no-underline transition-colors hover:bg-[var(--color-shell-raised)] md:hidden"
        >
          <AppIcon name="search" size={18} />
        </Link>

        <button
          type="button"
          onClick={onToggleTheme}
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          className="flex h-9 w-9 items-center justify-center rounded-[8px] text-[var(--color-shell-icon)] transition-colors hover:bg-[var(--color-shell-raised)] hover:text-[var(--color-shell-text)]"
        >
          <AppIcon name={isDark ? "sun" : "moon"} size={17} />
        </button>

        {!isSignedIn ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={openSignUpModal}
              className="hidden h-9 shrink-0 items-center rounded-[8px] border px-3.5 text-[13px] font-medium text-[var(--color-shell-text)] transition-colors hover:bg-[var(--color-shell-raised)] sm:inline-flex"
              style={{
                borderColor: "var(--color-shell-input-border)",
              }}
            >
              <span>Create Account</span>
            </button>
            <button
              type="button"
              onClick={openSignInModal}
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-[8px] px-4 text-[13px] font-semibold transition-opacity hover:opacity-90"
              style={{
                backgroundColor: "var(--color-shell-accent)",
                color: "var(--color-shell-accent-ink)",
              }}
            >
              <span>Sign In</span>
            </button>
          </div>
        ) : (
          <>
            <Link
              to="/profile"
              className="flex h-9 items-center gap-2 rounded-[8px] px-2 no-underline transition-colors hover:bg-[var(--color-shell-raised)]"
            >
              <UserAvatar
                name={displayName}
                photoUrl={profile?.photo_url}
                size={28}
              />
              <span className="hidden max-w-[130px] flex-col text-left leading-tight sm:flex">
                <span className="truncate text-[13px] font-medium text-[var(--color-shell-text)]">
                  {displayName}
                </span>
                <span className="truncate text-[11px] text-[var(--color-shell-muted)]">
                  {roleLabel}
                </span>
              </span>
            </Link>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              title="Sign Out"
              aria-label="Sign Out"
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-[var(--color-shell-muted)] transition-colors hover:bg-[var(--color-shell-raised)] hover:text-[var(--color-shell-text)] sm:inline-flex"
            >
              <AppIcon name="logout" size={16} />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
