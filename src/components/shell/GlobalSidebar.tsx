import { Link } from "react-router-dom";
import { AppIcon } from "../icons/NavIcons";
import { BRAND } from "../../config/brand";
import { useAuth } from "../../context/AuthContext";
import {
  NAV_ITEMS,
  type AppNavDestination,
  type NavItemConfig,
} from "./navConfig";

interface GlobalSidebarProps {
  currentDestination: AppNavDestination;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigate?: () => void;
}

export function GlobalSidebar({
  currentDestination,
  collapsed,
  onToggleCollapse,
  onNavigate,
}: GlobalSidebarProps) {
  const { isSignedIn, signOut } = useAuth();

  const primaryItems = NAV_ITEMS.filter((i) => i.section === "primary");
  const schoolItems = NAV_ITEMS.filter((i) => i.section === "school");
  const adminItems = NAV_ITEMS.filter((i) => i.section === "admin");
  const footerItems = NAV_ITEMS.filter((i) => i.section === "footer");

  const renderItem = (item: NavItemConfig) => {
    const active = item.id === currentDestination;
    return (
      <Link
        key={item.id}
        to={item.path}
        onClick={onNavigate}
        title={collapsed ? item.label : undefined}
        className={`relative flex items-center rounded-[8px] no-underline transition-colors ${
          collapsed ? "mx-auto h-9 w-10 justify-center" : "h-9 gap-2.5 px-3"
        } ${
          active
            ? "bg-[var(--color-shell-active)] text-[var(--color-shell-active-text)]"
            : "text-[var(--color-shell-icon)] hover:bg-[var(--color-shell-raised)] hover:text-[var(--color-shell-text)]"
        }`}
      >
        {/* Signature detail: 2px brand accent left hairline on active navigation item */}
        {active && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 bottom-1.5 left-0 w-[2px] rounded-r bg-[var(--color-shell-accent)]"
          />
        )}
        <span className="flex h-4 w-4 shrink-0 items-center justify-center">
          <AppIcon
            name={item.icon}
            size={16}
            className={
              active
                ? "text-[var(--color-shell-accent)]"
                : "text-[var(--color-shell-muted)]"
            }
          />
        </span>
        {!collapsed && (
          <span
            className={`truncate text-[13.5px] leading-5 ${
              active ? "font-medium" : "font-normal"
            }`}
          >
            {item.label}
          </span>
        )}
      </Link>
    );
  };

  return (
    <aside
      aria-label="Primary navigation"
      className="flex h-full flex-col border-r select-none"
      style={{
        width: collapsed ? 64 : 252,
        backgroundColor: "var(--color-shell)",
        borderColor: "var(--color-shell-border)",
      }}
    >
      <div className={collapsed ? "px-3 pt-3 pb-2" : "px-3 pt-3 pb-2"}>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={`flex h-8 w-full items-center rounded-[8px] px-2 text-[var(--color-shell-muted)] transition-colors hover:bg-[var(--color-shell-raised)] hover:text-[var(--color-shell-text)] ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          <AppIcon
            name={collapsed ? "chevronRight" : "chevronLeft"}
            size={16}
          />
          {!collapsed && (
            <span className="text-[12px] font-normal text-[var(--color-shell-section)]">
              Collapse
            </span>
          )}
        </button>
      </div>

      <nav
        className={`flex-1 overflow-y-auto pb-4 ${collapsed ? "px-3" : "px-3"}`}
      >
        {!collapsed && (
          <div className="px-3 pt-2 pb-2 text-[12px] font-medium text-[var(--color-shell-section)]">
            {BRAND.appName}
          </div>
        )}
        <div className="flex flex-col gap-0.5">
          {primaryItems.map(renderItem)}
        </div>

        {!collapsed ? (
          <div className="px-3 pt-6 pb-2 text-[12px] font-medium text-[var(--color-shell-section)]">
            School &amp; campus
          </div>
        ) : (
          <div
            className="my-3 h-px w-full"
            style={{ backgroundColor: "var(--color-shell-border)" }}
          />
        )}
        <div className="flex flex-col gap-0.5">
          {schoolItems.map(renderItem)}
        </div>

        {!collapsed ? (
          <div className="px-3 pt-6 pb-2 text-[12px] font-medium text-[var(--color-shell-section)]">
            Administration
          </div>
        ) : (
          <div
            className="my-3 h-px w-full"
            style={{ backgroundColor: "var(--color-shell-border)" }}
          />
        )}
        <div className="flex flex-col gap-0.5">
          {adminItems.map(renderItem)}
        </div>
      </nav>

      <div
        className="border-t px-3 py-3"
        style={{ borderColor: "var(--color-shell-border)" }}
      >
        <div className="flex flex-col gap-0.5">
          {footerItems.map(renderItem)}
        </div>

        {isSignedIn && (
          <div className="mt-2">
            <button
              type="button"
              onClick={() => void signOut()}
              title="Sign Out"
              aria-label="Sign Out"
              className={`flex h-9 w-full items-center rounded-[8px] text-[13px] font-normal text-[var(--color-shell-muted)] transition-colors hover:bg-[var(--color-shell-raised)] hover:text-[var(--color-shell-text)] ${
                collapsed ? "justify-center" : "gap-2.5 px-3"
              }`}
            >
              <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                <AppIcon name="logout" size={16} />
              </span>
              {!collapsed && <span>Sign Out</span>}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
