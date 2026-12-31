import { AppIcon } from "../icons/NavIcons";

export interface ExplorerTab {
  id: string;
  folderId: string;
  label: string;
}

interface ExplorerTabBarProps {
  tabs: ExplorerTab[];
  activeTabId: string;
  dualPaneOpen: boolean;
  onSelectTab: (tabId: string) => void;
  onAddTab: () => void;
  onCloseTab: (tabId: string) => void;
  onToggleDualPane: () => void;
  onOpenCommandPalette: () => void;
}

export function ExplorerTabBar({
  tabs,
  activeTabId,
  dualPaneOpen,
  onSelectTab,
  onAddTab,
  onCloseTab,
  onToggleDualPane,
  onOpenCommandPalette,
}: ExplorerTabBarProps) {
  return (
    <div
      role="tablist"
      aria-label="Explorer folder tabs"
      className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surf-2)]/70 px-2.5 py-1.5"
    >
      {/* Left: Scrollable browser-style folder tabs */}
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectTab(tab.id)}
              onMouseDown={(e) => {
                if (e.button === 1 && tabs.length > 1) {
                  e.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              className={`group flex h-7 max-w-[190px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[6px] border px-2.5 text-[12px] transition-colors ${
                isActive
                  ? "border-[var(--color-border)] bg-[var(--color-surf)] font-semibold text-[var(--color-txt)] shadow-[var(--shadow-sm)]"
                  : "border-transparent bg-transparent text-[var(--color-txt-2)] hover:bg-[var(--color-surf)]/60 hover:text-[var(--color-txt)]"
              }`}
            >
              <AppIcon
                name="folder"
                size={13}
                className={
                  isActive
                    ? "shrink-0 text-[var(--color-primary)]"
                    : "shrink-0 text-[var(--color-muted)]"
                }
              />
              <span className="truncate">{tab.label}</span>
              {tabs.length > 1 && (
                <button
                  type="button"
                  aria-label={`Close ${tab.label} tab`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  className="ml-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded text-[var(--color-muted)] opacity-60 hover:bg-[var(--color-surf-2)] hover:text-[var(--color-txt)] hover:opacity-100"
                >
                  <AppIcon name="x" size={11} />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={onAddTab}
          title="Open new folder tab"
          aria-label="Open new folder tab"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surf)] hover:text-[var(--color-txt)]"
        >
          <AppIcon name="plus" size={14} />
        </button>
      </div>

      {/* Right: RustyFiles-style Dual Pane & Command Palette controls */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleDualPane}
          title="Toggle Dual-Pane Split View (Ctrl+\)"
          aria-pressed={dualPaneOpen}
          className={`hidden h-7 items-center gap-1.5 rounded-[6px] border px-2.5 text-[11.5px] font-medium transition-colors lg:inline-flex ${
            dualPaneOpen
              ? "border-[var(--color-primary)]/40 bg-[var(--color-primary-bg)] text-[var(--color-primary)]"
              : "border-[var(--color-border)] bg-[var(--color-surf)] text-[var(--color-txt-2)] hover:text-[var(--color-txt)]"
          }`}
        >
          <AppIcon name="layers" size={13} />
          <span>Dual Pane</span>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          title="Open Command Palette (Ctrl+K)"
          className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 text-[11.5px] font-medium text-[var(--color-txt-2)] transition-colors hover:border-[var(--color-primary)]/40 hover:text-[var(--color-txt)]"
        >
          <AppIcon name="search" size={13} />
          <span className="hidden sm:inline">Commands</span>
          <kbd className="hidden rounded border border-[var(--color-border)] bg-[var(--color-surf-2)] px-1 text-[10px] font-semibold text-[var(--color-muted)] sm:inline">
            Ctrl+K
          </kbd>
        </button>
      </div>
    </div>
  );
}
