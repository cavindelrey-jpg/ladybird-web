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

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDark, setIsDark] = useState(() => {
    if (typeof document === "undefined") return false;
    return document.documentElement.getAttribute("data-theme") === "dark";
  });

  // Sync theme state when changed from SettingsPage
  useEffect(() => {
    const syncTheme = () => {
      setIsDark(document.documentElement.getAttribute("data-theme") === "dark");
    };
    window.addEventListener("portal-theme-change", syncTheme);
    return () => window.removeEventListener("portal-theme-change", syncTheme);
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

      {/* 1. Persistent Global Top Bar (60px, #081630) */}
      <GlobalTopBar
        pageTitle={activeTitle}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onToggleMobileMenu={() => setMobileOpen((prev) => !prev)}
      />

      {/* 2. Main 3-Column Body (Left Rail + Central Workspace + Contextual Right Sidebar) */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Permanent Left Navigation Rail */}
        <div className="hidden h-full shrink-0 lg:block">
          <GlobalSidebar
            currentDestination={activeDest}
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((prev) => !prev)}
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
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surf)] px-6 py-3">
              <div className="min-w-0">
                <div className="text-[12px] font-medium text-[var(--color-muted)]">
                  {BRAND.appName} / {activeTitle}
                </div>
                {activeSubtitle && (
                  <p className="mt-0.5 text-[13px] text-[var(--color-txt-2)]">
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

        {/* Contextual Right Sidebar (320px, visible at >= 1280px unless full-width workspace) */}
        {showRightPanel && activeRightPanel !== "none" && (
          <aside
            aria-label="Contextual sidebar"
            className="hidden w-[320px] shrink-0 overflow-y-auto border-l border-[var(--color-border)] bg-[var(--color-surf)] xl:block"
          >
            <RightContextualPanel kind={activeRightPanel} />
          </aside>
        )}
      </div>
    </div>
  );
}
