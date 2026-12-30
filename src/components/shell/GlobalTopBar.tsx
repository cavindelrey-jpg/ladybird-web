import { useState } from "react";
import { Link } from "react-router-dom";
import { AppIcon } from "../icons/NavIcons";
import { UserAvatar } from "../common/UserAvatar";
import { BRAND } from "../../config/brand";
import { translateNavLabel, usePortalLocale } from "../../lib/i18n";
import { useAuth } from "../../context/AuthContext";
import { useOffline } from "../../context/OfflineContext";
import { formatRoleLabel } from "../../types/models";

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
  const { isSignedIn, profile, canAccessAdmin, openSignInModal, signOut } =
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

  const displayName = isSignedIn ? profile?.name || "User" : "Guest";
  const roleLabel = isSignedIn ? formatRoleLabel(profile?.role) : "";

  const handleSignOut = async () => {
    window.dispatchEvent(new Event("cfpmi-user-signout"));
    await signOut();
  };

  return (
    <header
      data-shell-topbar="true"
      className="app-titlebar-drag sticky top-0 z-40 flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surf)] px-3.5 text-[var(--color-txt)] sm:px-5"
    >
      {/* Left: Mobile drawer + Back/Forward detents + Pure Typographic Wordmark (zero logo) + Page Title */}
      <div className="app-titlebar-no-drag flex min-w-0 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label="Toggle navigation"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border border-[var(--color-border)] text-[var(--color-txt-2)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)] lg:hidden"
        >
          <AppIcon name="menu" size={17} />
        </button>

        {/* Intrinsic Application History Controls */}
        <div
          role="group"
          aria-label="Application navigation history"
          className="inline-flex items-center divide-x divide-[var(--color-border)] border border-[var(--color-border)] bg-[var(--color-bg)]"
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
            className="flex h-7 w-7 items-center justify-center text-[var(--color-txt-2)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)] disabled:cursor-not-allowed disabled:opacity-30"
          >
            <AppIcon name="chevronLeft" size={15} />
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
            className="hidden h-7 w-7 items-center justify-center text-[var(--color-txt-2)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)] disabled:cursor-not-allowed disabled:opacity-30 sm:flex"
          >
            <AppIcon name="chevronRight" size={15} />
          </button>
        </div>

        {/* Pure Typographic Wordmark — Zero Logo Image */}
        <Link
          to="/"
          className="group flex shrink-0 items-center gap-2 text-[var(--color-txt)] no-underline"
          title={`${BRAND.fullName} — ${BRAND.tagline}`}
        >
          <span className="press-detent press-detent-solid" aria-hidden="true" />
          <span className="font-display text-[17px] font-bold tracking-[0.04em] uppercase text-[var(--color-txt)]">
            {BRAND.appName}
          </span>
        </Link>

        <span
          className="hidden h-4 w-px bg-[var(--color-border)] sm:inline-block"
          aria-hidden="true"
        />

        <h1 className="truncate font-mono-num text-[12px] font-medium tracking-[0.04em] uppercase text-[var(--color-txt-2)]">
          {translateNavLabel(pageTitle, isFrench)}
        </h1>
      </div>

      {/* Right: Sync Status + Search + Admin + Theme + Auth */}
      <div className="app-titlebar-no-drag relative flex min-w-0 items-center gap-1.5 sm:gap-2">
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
          className={`inline-flex h-8 items-center gap-1.5 rounded-[2px] border px-2.5 font-mono-num text-[11px] font-medium transition-colors ${
            !isOnline
              ? "border-[var(--color-orange)]/50 bg-[var(--color-orange-bg)] text-[var(--color-orange)]"
              : conflictCount > 0
                ? "border-[var(--color-red)]/50 bg-[var(--color-red-bg)] text-[var(--color-red)]"
                : pendingCount > 0 || syncing
                  ? "border-[var(--color-primary)]/50 bg-[var(--color-primary-bg)] text-[var(--color-primary)]"
                  : "border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-txt-2)] hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 ${
              !isOnline
                ? "bg-[var(--color-orange)]"
                : conflictCount > 0
                  ? "bg-[var(--color-red)]"
                  : pendingCount > 0 || syncing
                    ? "animate-pulse bg-[var(--color-primary)]"
                    : "bg-[var(--color-green)]"
            }`}
          />
          <span className="hidden sm:inline">
            {!isOnline
              ? pendingCount > 0
                ? `Offline (${pendingCount})`
                : "Offline"
              : syncing
                ? "Syncing…"
                : conflictCount > 0
                  ? `Conflict (${conflictCount})`
                  : pendingCount > 0
                    ? `Pending (${pendingCount})`
                    : isStandaloneDesktop
                      ? "Desktop"
                      : "Online"}
          </span>
        </button>

        {/* Sync & Offline Status Popover */}
        {syncPanelOpen && (
          <div
            role="dialog"
            aria-label="Offline and synchronization status"
            className="absolute top-11 right-0 z-50 w-[340px] max-w-[92vw] rounded-[2px] border border-[var(--color-txt)]/25 bg-[var(--color-surf)] p-4 text-[var(--color-txt)] shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2.5">
              <div>
                <div className="text-[13px] font-semibold">
                  {isOnline
                    ? `Connected to ${BRAND.appName} Server`
                    : "Offline Mode Active"}
                </div>
                <div className="font-mono-num text-[11px] text-[var(--color-muted)]">
                  {isStandaloneDesktop
                    ? "Standalone Desktop App"
                    : "Browser · Service Worker active"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSyncPanelOpen(false)}
                aria-label="Close sync panel"
                className="flex h-7 w-7 items-center justify-center rounded-[2px] text-[var(--color-muted)] hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
              >
                <AppIcon name="x" size={14} />
              </button>
            </div>

            <div className="mt-3 space-y-2.5 text-[12px] text-[var(--color-txt-2)]">
              <p className="m-0 leading-relaxed">
                {isOnline
                  ? "All live school queries connect directly to Supabase under your active role permissions."
                  : "Static UI assets and previously visited screens remain available offline. Sensitive marks and fees are never cached."}
              </p>

              {lastSyncedAt && (
                <div className="font-mono-num text-[11px] text-[var(--color-green)]">
                  Last synchronized: {new Date(lastSyncedAt).toLocaleTimeString()}
                </div>
              )}

              {queue.length === 0 ? (
                <div className="border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-[11.5px] text-[var(--color-muted)]">
                  No pending offline actions. Everything is synchronized.
                </div>
              ) : (
                <div className="max-h-56 space-y-2 overflow-y-auto pt-1">
                  {queue.map((item) => (
                    <div
                      key={item.id}
                      className={`border p-2.5 text-[11.5px] ${
                        item.status === "conflict"
                          ? "border-[var(--color-red)]/40 bg-[var(--color-red-bg)]"
                          : "border-[var(--color-border)] bg-[var(--color-bg)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--color-txt)]">
                          {item.label}
                        </span>
                        <span className="border border-[var(--color-border)] bg-[var(--color-surf)] px-1.5 py-0.5 font-mono-num text-[11px] uppercase">
                          {item.status.replace("_", " ")}
                        </span>
                      </div>
                      {item.conflictDetails && (
                        <div className="mt-1.5 space-y-1.5 text-[11px] text-[var(--color-red)]">
                          <p className="m-0">{item.conflictDetails.reason}</p>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => discardQueuedItem(item.id)}
                              className="border border-[var(--color-border)] bg-[var(--color-surf)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-txt)]"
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
                                  className="bg-[var(--color-primary)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-shell-accent-ink)]"
                                >
                                  Apply My Local Draft
                                </button>
                              )}
                          </div>
                        </div>
                      )}
                      {item.errorMessage && (
                        <p className="mt-1 text-[11px] text-[var(--color-red)]">
                          {item.errorMessage}
                        </p>
                      )}
                      {item.status !== "conflict" && (
                        <div className="mt-1.5 flex justify-end">
                          <button
                            type="button"
                            onClick={() => discardQueuedItem(item.id)}
                            className="text-[11px] font-semibold text-[var(--color-muted)] hover:text-[var(--color-red)]"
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
                  className="w-full py-1.5 text-[12px] font-semibold disabled:opacity-50"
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

        {canInstallApp && (
          <button
            type="button"
            onClick={() => void installDesktopApp()}
            className="hidden h-8 items-center gap-1.5 border border-[var(--color-primary)]/45 bg-[var(--color-primary-bg)] px-2.5 text-[11.5px] font-semibold text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-[var(--color-shell-accent-ink)] xl:inline-flex"
          >
            <AppIcon name="download" size={13} />
            <span>Install App</span>
          </button>
        )}

        <Link
          to="/search"
          aria-label="Search"
          className="hidden h-8 w-[190px] items-center justify-between gap-2 border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 text-[12.5px] text-[var(--color-muted)] no-underline transition-colors hover:border-[var(--color-txt)]/40 hover:text-[var(--color-txt)] md:flex xl:w-[240px]"
        >
          <span className="flex items-center gap-2 truncate">
            <AppIcon name="search" size={14} className="shrink-0" />
            <span className="truncate">{tr("Search", "Rechercher")}</span>
          </span>
          <kbd className="kbd-cap bg-[var(--color-surf)] text-[var(--color-muted)]">
            /
          </kbd>
        </Link>

        <Link
          to="/search"
          aria-label="Search"
          className="flex h-8 w-8 items-center justify-center border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-txt-2)] no-underline transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)] md:hidden"
        >
          <AppIcon name="search" size={16} />
        </Link>

        {canAccessAdmin && (
          <Link
            to="/admin"
            className="hidden h-8 items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 text-[12px] font-semibold text-[var(--color-txt)] no-underline transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] lg:inline-flex"
          >
            <AppIcon
              name="shield"
              size={14}
              className="text-[var(--color-primary)]"
            />
            <span>Admin</span>
          </Link>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          className="flex h-8 w-8 items-center justify-center border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-txt-2)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)]"
        >
          <AppIcon name={isDark ? "sun" : "moon"} size={15} />
        </button>

        {!isSignedIn ? (
          <button
            type="button"
            onClick={openSignInModal}
            className="inline-flex h-8 shrink-0 items-center gap-2 px-3.5 text-[12.5px] font-semibold transition-colors hover:bg-[var(--color-primary)]"
            style={{
              backgroundColor: "var(--color-btn-primary)",
              color: "var(--color-btn-primary-ink)",
            }}
          >
            <span>Sign In</span>
          </button>
        ) : (
          <>
            <Link
              to="/profile"
              className="flex h-8 items-center gap-2 border border-transparent px-1.5 no-underline transition-colors hover:border-[var(--color-border)] hover:bg-[var(--color-bg)]"
            >
              <UserAvatar
                name={displayName}
                photoUrl={profile?.photo_url}
                size={24}
              />
              <span className="hidden max-w-[130px] flex-col text-left leading-tight sm:flex">
                <span className="truncate text-[12.5px] font-semibold text-[var(--color-txt)]">
                  {displayName}
                </span>
                <span className="truncate font-mono-num text-[11px] text-[var(--color-muted)]">
                  {roleLabel}
                </span>
              </span>
            </Link>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              title="Sign Out"
              aria-label="Sign Out"
              className="hidden h-8 w-8 shrink-0 items-center justify-center border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surf-2)] hover:text-[var(--color-red)] sm:inline-flex"
            >
              <AppIcon name="logout" size={14} />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
