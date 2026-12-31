import { useEffect, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { GlobalTopBar } from "./GlobalTopBar";
import { GlobalSidebar } from "./GlobalSidebar";
import { RightContextualPanel } from "./RightContextualPanels";
import {
  resolveNavFromPath,
  type AppNavDestination,
  type ContextualPanelKind,
} from "./navConfig";
import { AppIcon } from "../icons/NavIcons";
import { BRAND } from "../../config/brand";
import { applyThemePreference, getThemePreference } from "../../lib/i18n";
import { useAppNavigationHistory } from "../../hooks/useAppNavigationHistory";
import { useOffline } from "../../context/OfflineContext";
import { loadUiPreferences, saveUiPreferences } from "../../lib/offlineSync";
import { Breadcrumbs } from "../ui/RefinedPrimitives";

interface ApplicationShellProps {
  children: ReactNode;
  pageTitle?: string;
  subtitle?: string;
  destination?: AppNavDestination;
  rightPanel?: ContextualPanelKind;
  showRightPanel?: boolean;
  headerActions?: ReactNode;
}

export function ApplicationShell({
  children,
  pageTitle,
  subtitle,
  destination,
  rightPanel,
  showRightPanel = true,
  headerActions,
}: ApplicationShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const resolved = resolveNavFromPath(location.pathname);
  const isArticleReadingView = /^\/magazine\/[^/]+/.test(location.pathname);
  const isFullHeightWorkspace =
    resolved.id === "academicLibrary" || resolved.id === "pastQuestions";

  const activeDest = destination ?? resolved.id;
  const activeTitle = pageTitle ?? resolved.pageTitle;
  const activeSubtitle =
    isArticleReadingView || isFullHeightWorkspace
      ? undefined
      : (subtitle ?? resolved.subtitle);
  const activeRightPanel = isArticleReadingView
    ? "none"
    : (rightPanel ?? resolved.rightPanel);

  const {
    canGoBack,
    canGoForward,
    previousPath,
    nextPath,
    goBack,
    goForward,
  } = useAppNavigationHistory();
  const { isOnline, pendingCount, conflictCount } = useOffline();

  const [collapsed, setCollapsed] = useState(
    () => loadUiPreferences().sidebarCollapsed,
  );
  const [rightCollapsed, setRightCollapsed] = useState(() => {
    try {
      return localStorage.getItem("ladybird_right_panel_collapsed") === "1";
    } catch {
      return false;
    }
  });
  const toggleRightCollapsed = () => {
    setRightCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("ladybird_right_panel_collapsed", next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDark, setIsDark] = useState(() => {
    if (typeof document === "undefined") return false;
    return document.documentElement.getAttribute("data-theme") === "dark";
  });

  // Sync theme state (including System preference) across SettingsPage and OS changes
  useEffect(() => {
    applyThemePreference(getThemePreference());
    const syncTheme = () => {
      setIsDark(document.documentElement.getAttribute("data-theme") === "dark");
    };
    const mq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    const onSystemChange = () => {
      if (getThemePreference() === "system") {
        applyThemePreference("system");
      }
    };
    window.addEventListener("portal-theme-change", syncTheme);
    mq?.addEventListener?.("change", onSystemChange);
    return () => {
      window.removeEventListener("portal-theme-change", syncTheme);
      mq?.removeEventListener?.("change", onSystemChange);
    };
  }, []);

  // Global "/" shortcut to open Search (respects active inputs & LibraryPage's local "/" handler)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isFullHeightWorkspace) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      navigate("/search");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullHeightWorkspace, navigate]);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    const val = next ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", val);
    try {
      localStorage.setItem(BRAND.themeStorageKey, val);
    } catch {
      // ignore storage failure
    }
    window.dispatchEvent(new Event("portal-theme-change"));
  };

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[var(--color-bg)] text-[var(--color-txt)]">
      {/* Skip to content link (WCAG accessibility — mirrors application_shell.dart lines 570-598) */}
      <a
        href="#main-workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-20 focus:z-50 focus:rounded-lg focus:bg-[var(--color-shell-accent)] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-[var(--color-shell-accent-ink)]"
      >
        Skip to content
      </a>

      {/* 1. Persistent Global Top Bar (56px, #081630) with Intrinsic Desktop Navigation */}
      <div className="no-print">
        <GlobalTopBar
          pageTitle={activeTitle}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onToggleMobileMenu={() => setMobileOpen((prev) => !prev)}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          previousPath={previousPath}
          nextPath={nextPath}
          onGoBack={goBack}
          onGoForward={goForward}
        />
      </div>

      {/* Offline / Conflict Persistent Banner (only shown when offline or sync conflicts exist) */}
      {(!isOnline || conflictCount > 0) && (
        <div
          role="status"
          className={`no-print flex flex-wrap items-center justify-between gap-2 border-b px-4 py-1.5 text-[12px] font-medium ${
            !isOnline
              ? "border-amber-500/30 bg-amber-500/12 text-amber-900 dark:text-amber-200"
              : "border-rose-500/30 bg-rose-500/12 text-rose-800 dark:text-rose-200"
          }`}
        >
          <span>
            {!isOnline
              ? `Offline mode: Application shell and cached sections remain usable.${
                  pendingCount > 0
                    ? ` ${pendingCount} local change(s) queued to sync automatically when online.`
                    : ""
                }`
              : `${conflictCount} offline sync conflict(s) detected — open the Sync Status indicator in the top bar to resolve.`}
          </span>
        </div>
      )}

      {/* 2. Main 3-Column Body (Left Rail + Central Workspace + Contextual Right Sidebar) */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden print:block print:overflow-visible">
        {/* Desktop Permanent Left Navigation Rail */}
        <div className="no-print hidden h-full shrink-0 lg:block">
          <GlobalSidebar
            currentDestination={activeDest}
            collapsed={collapsed}
            onToggleCollapse={() =>
              setCollapsed((prev) => {
                const next = !prev;
                saveUiPreferences({ sidebarCollapsed: next });
                return next;
              })
            }
          />
        </div>

        {/* Mobile / Tablet Slide-Over Drawer Overlay */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 flex h-full">
              <GlobalSidebar
                currentDestination={activeDest}
                collapsed={false}
                onToggleCollapse={() => setMobileOpen(false)}
                onNavigate={() => setMobileOpen(false)}
              />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="m-3 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-brand-bar)] text-white shadow-md"
              >
                <AppIcon name="x" size={18} />
              </button>
            </div>
          </div>
        )}

        {/* Central Scrollable Workspace */}
        <main
          id="main-workspace"
          className={`flex min-w-0 flex-1 flex-col bg-[var(--color-bg)] ${
            isFullHeightWorkspace ? "overflow-hidden" : "overflow-y-auto"
          }`}
        >
          {(activeSubtitle || headerActions) && activeDest !== "home" && (
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surf)] px-5 py-2.5 sm:px-6">
              <div className="min-w-0">
                <Breadcrumbs
                  items={[
                    { label: BRAND.appName, to: "/" },
                    { label: activeTitle },
                  ]}
                />
                {activeSubtitle && (
                  <p className="mt-0.5 text-[12.5px] text-[var(--color-muted)]">
                    {activeSubtitle}
                  </p>
                )}
              </div>
              {headerActions && (
                <div className="flex items-center gap-2">{headerActions}</div>
              )}
            </div>
          )}

          <div className={`min-h-0 flex-1 ${isFullHeightWorkspace ? "flex flex-col overflow-hidden" : ""}`}>
            {children}
          </div>
        </main>

        {/* Collapsible Contextual Right Sidebar */}
        {showRightPanel && activeRightPanel !== "none" && (
          rightCollapsed ? (
            <div className="hidden shrink-0 flex-col items-center border-l border-[var(--color-border)] bg-[var(--color-bg)] py-3 px-1 xl:flex">
              <button
                type="button"
                onClick={toggleRightCollapsed}
                title="Expand right panel"
                aria-label="Expand right panel"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] text-[var(--color-txt-2)] shadow-[var(--shadow-sm)] transition-colors hover:border-[var(--color-primary)]/40 hover:text-[var(--color-txt)]"
              >
                <AppIcon name="chevronLeft" size={16} />
              </button>
            </div>
          ) : (
            <aside
              aria-label="Contextual sidebar"
              className="hidden w-[312px] shrink-0 overflow-y-auto border-l border-[var(--color-border)] bg-[var(--color-bg)] xl:block"
            >
              <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-2">
                <span className="text-[11.5px] font-semibold text-[var(--color-muted)]">
                  Overview
                </span>
                <button
                  type="button"
                  onClick={toggleRightCollapsed}
                  title="Collapse right panel"
                  aria-label="Collapse right panel"
                  className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surf)] hover:text-[var(--color-txt)]"
                >
                  <AppIcon name="chevronRight" size={15} />
                </button>
              </div>
              <RightContextualPanel kind={activeRightPanel} />
            </aside>
          )
        )}
      </div>
    </div>
  );
}
