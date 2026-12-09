import { Link } from "react-router-dom";
import { AppIcon } from "../icons/NavIcons";
import { UserAvatar } from "../common/UserAvatar";
import { BRAND } from "../../config/brand";
import { useAuth } from "../../context/AuthContext";
import { formatRoleLabel } from "../../types/models";

interface GlobalTopBarProps {
  pageTitle: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onToggleMobileMenu: () => void;
}

export function GlobalTopBar({
  pageTitle,
  isDark,
  onToggleTheme,
  onToggleMobileMenu,
}: GlobalTopBarProps) {
  const { isSignedIn, profile, canAccessAdmin, openSignInModal, signOut } =
    useAuth();

  const displayName = isSignedIn ? profile?.name || "User" : "Guest";
  const roleLabel = isSignedIn ? formatRoleLabel(profile?.role) : "";

  return (
    <header
      className="sticky top-0 z-40 flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4"
      style={{
        backgroundColor: "var(--color-shell)",
        borderColor: "var(--color-shell-border)",
        color: "var(--color-shell-text)",
      }}
    >
      {/* Left: Mobile drawer button + Brand crest + Current Page Title */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label="Toggle navigation"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-[var(--color-shell-icon)] transition-colors hover:bg-[var(--color-shell-raised)] lg:hidden"
        >
          <AppIcon name="menu" size={18} />
        </button>

        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 rounded-[8px] pr-1 text-[var(--color-shell-text)] no-underline"
          title={`${BRAND.fullName} — ${BRAND.tagline}`}
        >
          <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-[6px] border border-[var(--color-shell-border)] bg-white">
            <img
              src={BRAND.logoPath}
              alt={`${BRAND.appName} crest`}
              className="h-7 w-7 object-contain"
            />
          </span>
          <span className="hidden text-[15px] font-semibold text-[var(--color-shell-text)] sm:inline">
            {BRAND.appName}
          </span>
        </Link>

        <span
          className="hidden h-4 w-px sm:inline-block"
          style={{ backgroundColor: "var(--color-shell-border)" }}
          aria-hidden="true"
        />

        <h1 className="truncate text-[15px] font-medium text-[var(--color-shell-text)] opacity-90 sm:text-[16px]">
          {pageTitle}
        </h1>
      </div>

      {/* Right: Quiet Search + Theme + Single Auth Control */}
      <div className="flex min-w-0 items-center gap-2">
        <Link
          to="/search"
          aria-label="Search"
          className="hidden h-9 w-[240px] items-center justify-between gap-2 rounded-[8px] border px-3 text-[13px] text-[var(--color-shell-muted)] no-underline transition-colors hover:border-[var(--color-shell-accent)]/50 md:flex xl:w-[320px]"
          style={{
            backgroundColor: "var(--color-shell-input)",
            borderColor: "var(--color-shell-input-border)",
          }}
        >
          <span className="flex items-center gap-2 truncate">
            <AppIcon
              name="search"
              size={16}
              className="shrink-0 text-[var(--color-shell-muted)]"
            />
            <span className="truncate">Search</span>
          </span>
          <kbd className="kbd-cap border border-[var(--color-shell-input-border)] text-[var(--color-shell-muted)]">
            /
          </kbd>
        </Link>

        <Link
          to="/search"
          aria-label="Search"
          className="flex h-9 w-9 items-center justify-center rounded-[8px] text-[var(--color-shell-icon)] no-underline transition-colors hover:bg-[var(--color-shell-raised)] md:hidden"
        >
          <AppIcon name="search" size={18} />
        </Link>

        {canAccessAdmin && (
          <Link
            to="/admin"
            className="hidden h-9 items-center gap-2 rounded-[8px] border px-3 text-[13px] font-medium text-[var(--color-shell-text)] no-underline transition-colors hover:bg-[var(--color-shell-raised)] lg:inline-flex"
            style={{
              backgroundColor: "var(--color-shell-input)",
              borderColor: "var(--color-shell-input-border)",
            }}
          >
            <AppIcon
              name="shield"
              size={16}
              className="text-[var(--color-shell-accent)]"
            />
            <span>Admin</span>
          </Link>
        )}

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
          <button
            type="button"
            onClick={openSignInModal}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-[8px] px-4 text-[13px] font-medium transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--color-shell-accent)",
              color: "var(--color-shell-accent-ink)",
            }}
          >
            <span>Sign In</span>
          </button>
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
              <span className="hidden max-w-[140px] flex-col text-left leading-tight sm:flex">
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
              onClick={() => void signOut()}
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
