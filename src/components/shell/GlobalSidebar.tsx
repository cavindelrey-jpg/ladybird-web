import { Link } from "react-router-dom";
import { AppIcon } from "../icons/NavIcons";
import { BRAND } from "../../config/brand";
import { translateNavLabel, usePortalLocale } from "../../lib/i18n";
import { useAuth } from "../../context/AuthContext";
import { canAccessNavDestination } from "../../lib/permissions";
import {
  getRoleNavLabel,
  getSchoolSectionTitle,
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
  const { isSignedIn, role, profile, signOut } = useAuth();
  const { isFrench, tr } = usePortalLocale();
  const showUpgradeCta =
    isSignedIn &&
    !profile?.is_premium &&
    role !== "super_admin" &&
    role !== "school_admin";
  const isPlatformOnly = BRAND.id === "academia";

  const primaryItems = NAV_ITEMS.filter(
    (i) =>
      i.section === "primary" &&
      canAccessNavDestination(role, i.id, isPlatformOnly),
  );
  const schoolItems = NAV_ITEMS.filter(
    (i) =>
      i.section === "school" &&
      canAccessNavDestination(role, i.id, isPlatformOnly),
  );
  const adminItems = NAV_ITEMS.filter(
    (i) =>
      i.section === "admin" &&
      canAccessNavDestination(role, i.id, isPlatformOnly),
  );
  const footerItems = NAV_ITEMS.filter((i) => i.section === "footer");

  const renderItem = (item: NavItemConfig) => {
    const active = item.id === currentDestination;
    const label = translateNavLabel(getRoleNavLabel(item, role), isFrench);
    return (
      <Link
        key={item.id}
        to={item.path}
        onClick={onNavigate}
        title={collapsed ? label : undefined}
        className={`group relative flex items-center no-underline transition-colors ${
          collapsed
            ? "mx-auto h-9 w-10 justify-center"
            : "h-[34px] gap-2.5 px-3"
        } ${
          active
            ? "border border-[var(--color-border)] bg-[var(--color-surf)] text-[var(--color-txt)]"
            : "border border-transparent text-[var(--color-txt-2)] hover:bg-[var(--color-shell-raised)] hover:text-[var(--color-txt)]"
        }`}
      >
        {!collapsed && (
          <span
            aria-hidden="true"
            className="press-detent"
            data-active={active ? "true" : "false"}
          />
        )}
        <span className="flex h-4 w-4 shrink-0 items-center justify-center">
          <AppIcon
            name={item.icon}
            size={15}
            className={
              active
                ? "text-[var(--color-primary)]"
                : "text-[var(--color-muted)] group-hover:text-[var(--color-txt)]"
            }
          />
        </span>
        {!collapsed && (
          <span
            className={`truncate text-[13.5px] leading-5 ${
              active ? "font-semibold" : "font-normal"
            }`}
          >
            {label}
          </span>
        )}
      </Link>
    );
  };

  return (
    <aside
      aria-label="Primary navigation"
      className="flex h-full flex-col border-r border-[var(--color-border)] bg-[var(--color-shell)] select-none"
      style={{
        width: collapsed ? 60 : 244,
      }}
    >
      <div className="flex items-center justify-between border-b border-[var(--color-border)] px-3 py-2">
        {!collapsed && (
          <span className="press-index-label">
            {BRAND.academicSession}
          </span>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={`flex h-7 items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surf)] px-2 text-[var(--color-muted)] transition-colors hover:text-[var(--color-txt)] ${
            collapsed ? "mx-auto w-8 justify-center px-0" : ""
          }`}
        >
          <AppIcon
            name={collapsed ? "chevronRight" : "chevronLeft"}
            size={14}
          />
          {!collapsed && (
            <span className="font-mono-num text-[11px]">Hide</span>
          )}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 pb-4">
        {primaryItems.length > 0 && (
          <>
            {!collapsed && (
              <div className="press-index-label px-2.5 pt-4 pb-1.5">
                {BRAND.appName}
              </div>
            )}
            <div className="flex flex-col gap-0.5">
              {primaryItems.map(renderItem)}
            </div>
          </>
        )}

        {schoolItems.length > 0 && (
          <>
            {!collapsed ? (
              <div className="mt-4 border-t border-[var(--color-border-2)] px-2.5 pt-4 pb-1.5">
                <span className="press-index-label">
                  {getSchoolSectionTitle(role)}
                </span>
              </div>
            ) : (
              <div className="my-3 h-px w-full bg-[var(--color-border)]" />
            )}
            <div className="flex flex-col gap-0.5">
              {schoolItems.map(renderItem)}
            </div>
          </>
        )}

        {adminItems.length > 0 && (
          <>
            {!collapsed ? (
              <div className="mt-4 border-t border-[var(--color-border-2)] px-2.5 pt-4 pb-1.5">
                <span className="press-index-label">Administration</span>
              </div>
            ) : (
              <div className="my-3 h-px w-full bg-[var(--color-border)]" />
            )}
            <div className="flex flex-col gap-0.5">
              {adminItems.map(renderItem)}
            </div>
          </>
        )}
      </nav>

      {showUpgradeCta && (
        <div className="px-2.5 pb-2">
          <Link
            to="/settings#upgrade"
            onClick={onNavigate}
            title={tr("Upgrade Account", "Mettre à niveau")}
            className={`flex items-center border border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-shell-accent-ink)] no-underline transition-opacity hover:opacity-90 ${
              collapsed
                ? "mx-auto h-9 w-10 justify-center"
                : "gap-2 px-3 py-2"
            }`}
          >
            <AppIcon name="key" size={14} className="shrink-0" />
            {!collapsed && (
              <span className="truncate text-[12px] font-semibold">
                {tr("Upgrade Account", "Mettre à niveau")}
              </span>
            )}
          </Link>
        </div>
      )}

      <div className="border-t border-[var(--color-border)] px-2.5 py-2.5">
        <div className="flex flex-col gap-0.5">
          {footerItems.map(renderItem)}
        </div>

        {isSignedIn && (
          <div className="mt-1">
            <button
              type="button"
              onClick={() => void signOut()}
              title="Sign Out"
              aria-label="Sign Out"
              className={`flex h-[34px] w-full items-center text-[13px] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-shell-raised)] hover:text-[var(--color-red)] ${
                collapsed ? "justify-center" : "gap-2.5 px-3"
              }`}
            >
              {!collapsed && <span className="press-detent" aria-hidden="true" />}
              <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                <AppIcon name="logout" size={15} />
              </span>
              {!collapsed && <span>Sign Out</span>}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
