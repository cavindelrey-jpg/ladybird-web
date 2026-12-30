import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AppIcon } from "../components/icons/NavIcons";
import { UserAvatar } from "../components/common/UserAvatar";
import { BRAND } from "../config/brand";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { formatRoleLabel } from "../types/models";
import {
  applyThemePreference,
  getThemePreference,
  usePortalLocale,
  type AppLanguage,
  type ThemePreference,
} from "../lib/i18n";

export function SettingsPage() {
  const { can, isAuthenticated, user, profile, openSignInModal, refreshProfile } = useAuth();
  const canOpenSchoolConnect = can("view_assigned_students");
  const { language, setLanguage, tr } = usePortalLocale();
  const [themePref, setThemePref] = useState<ThemePreference>(() => getThemePreference());
  const [voucherCode, setVoucherCode] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const [redeemFeedback, setRedeemFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const handleRedeemVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !user) {
      openSignInModal();
      return;
    }
    const clean = voucherCode.trim().toUpperCase();
    if (!clean) {
      setRedeemFeedback({ tone: "err", text: tr("Enter a voucher code.", "Saisissez un code.") });
      return;
    }
    setRedeeming(true);
    setRedeemFeedback(null);
    let errMsg: string | null = null;
    if (clean.startsWith("ACPR-")) {
      const { error } = await supabase.rpc("redeem_academia_premium_voucher", { p_code: clean });
      if (error) errMsg = error.message;
    } else {
      const primary = await supabase.rpc("redeem_academia_voucher", {
        p_code: clean,
        p_expected_prefix: BRAND.voucherPrefix,
      });
      if (primary.error) {
        const fallback = await supabase.rpc("redeem_academia_premium_voucher", { p_code: clean });
        if (fallback.error) errMsg = primary.error.message;
      }
    }
    setRedeeming(false);
    if (errMsg) {
      setRedeemFeedback({ tone: "err", text: errMsg });
      return;
    }
    setVoucherCode("");
    await refreshProfile();
    setRedeemFeedback({
      tone: "ok",
      text: tr("Account upgraded! Premium access is now active.", "Compte mis à niveau ! Accès Premium activé."),
    });
  };

  useEffect(() => {
    const sync = () => setThemePref(getThemePreference());
    window.addEventListener("portal-theme-change", sync);
    return () => window.removeEventListener("portal-theme-change", sync);
  }, []);

  const handleSelectTheme = (pref: ThemePreference) => {
    setThemePref(pref);
    applyThemePreference(pref);
  };

  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6">
      <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
        <h2 className="border-b border-[var(--color-txt)] pb-2 font-display text-[19px] font-semibold text-[var(--color-txt)]">
          {tr("Account & Portal Preferences", "Préférences du compte et du portail")}
        </h2>
        <div className="mt-3 divide-y divide-[var(--color-border)]">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <div className="text-[13px] font-medium text-[var(--color-txt)]">
                {tr("Appearance", "Apparence")}
              </div>
              <div className="text-[12px] text-[var(--color-txt-2)]">
                {themePref === "dark"
                  ? tr("Dark mode active", "Mode sombre activé")
                  : themePref === "system"
                    ? tr("Following system appearance", "Suit le thème du système")
                    : tr("Light mode active", "Mode clair activé")}
              </div>
            </div>
            <div className="inline-flex rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-1">
              {(
                [
                  ["light", tr("Light", "Clair")],
                  ["dark", tr("Dark", "Sombre")],
                  ["system", tr("System", "Système")],
                ] as Array<[ThemePreference, string]>
              ).map(([pref, label]) => {
                const active = themePref === pref;
                return (
                  <button
                    key={pref}
                    type="button"
                    onClick={() => handleSelectTheme(pref)}
                    className="rounded-[7px] px-3 py-1.5 text-[12px] font-semibold transition-colors"
                    style={
                      active
                        ? {
                            backgroundColor: "var(--color-btn-primary)",
                            color: "var(--color-btn-primary-ink)",
                          }
                        : { color: "var(--color-txt-2)" }
                    }
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <div className="text-[13px] font-medium text-[var(--color-txt)]">
                {tr("App Language", "Langue de l'application")}
              </div>
              <div className="text-[12px] text-[var(--color-txt-2)]">
                {tr("Switch instantly between English and Français", "Passez instantanément de l'anglais au français")}
              </div>
            </div>
            <div className="inline-flex rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-1">
              {(
                [
                  ["system", tr("System", "Système")],
                  ["en", "English"],
                  ["fr", "Français"],
                ] as Array<[AppLanguage, string]>
              ).map(([lang, label]) => {
                const active = language === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className="rounded-[7px] px-3 py-1.5 text-[12px] font-semibold transition-colors"
                    style={
                      active
                        ? {
                            backgroundColor: "var(--color-btn-primary)",
                            color: "var(--color-btn-primary-ink)",
                          }
                        : { color: "var(--color-txt-2)" }
                    }
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <Link
            to="/profile"
            className="flex items-center justify-between gap-3 py-3 no-underline transition-colors hover:opacity-85"
          >
            <div>
              <div className="text-[13px] font-medium text-[var(--color-txt)]">
                Profile &amp; Photo
              </div>
              <div className="text-[12px] text-[var(--color-txt-2)]">
                Update your display name, class level, bio, and profile picture
              </div>
            </div>
            <AppIcon
              name="chevronRight"
              size={16}
              className="text-[var(--color-muted)]"
            />
          </Link>

          {canOpenSchoolConnect ? (
            <Link
              to="/school-connect"
              className="flex items-center justify-between gap-3 py-3 no-underline transition-colors hover:opacity-85"
            >
              <div>
                <div className="text-[13px] font-medium text-[var(--color-txt)]">
                  Institution Code
                </div>
                <div className="font-mono-num text-[12px] text-[var(--color-txt-2)]">
                  {BRAND.appName} ({BRAND.voucherPrefix} voucher prefix)
                </div>
              </div>
              <AppIcon
                name="chevronRight"
                size={16}
                className="text-[var(--color-muted)]"
              />
            </Link>
          ) : (
            <div className="flex items-center justify-between gap-3 py-3">
              <div>
                <div className="text-[13px] font-medium text-[var(--color-txt)]">
                  Institution Code
                </div>
                <div className="font-mono-num text-[12px] text-[var(--color-txt-2)]">
                  {BRAND.appName} ({BRAND.voucherPrefix} voucher prefix)
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {!profile?.is_premium && (
        <section
          id="upgrade"
          className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold text-[var(--color-txt)]">
                {tr("Upgrade Account", "Mettre à niveau le compte")}
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--color-txt-2)]">
                {tr(
                  `Redeem an official voucher code (e.g. ${BRAND.voucherPrefix}-I-7K492X-G) to unlock full access immediately.`,
                  `Utilisez un code officiel (ex. ${BRAND.voucherPrefix}-I-7K492X-G) pour débloquer l'accès complet.`,
                )}
              </p>
            </div>
          </div>
          <form onSubmit={(e) => void handleRedeemVoucher(e)} className="mt-3 flex flex-wrap gap-2">
            <input
              value={voucherCode}
              onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
              placeholder={`${BRAND.voucherPrefix}-I-7K492X-G`}
              className="min-w-[200px] flex-1 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 font-mono text-[13px] font-semibold uppercase tracking-wider text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
            />
            <button
              type="submit"
              disabled={redeeming}
              className="rounded-[9px] px-4 py-2 text-[12.5px] font-bold transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{
                backgroundColor: "var(--color-btn-primary)",
                color: "var(--color-btn-primary-ink)",
              }}
            >
              {redeeming
                ? tr("Activating…", "Activation…")
                : tr("Activate Upgrade", "Activer")}
            </button>
          </form>
          {redeemFeedback && (
            <div
              className="mt-2.5 rounded-[8px] px-3 py-2 text-[12px] font-semibold"
              style={
                redeemFeedback.tone === "ok"
                  ? { backgroundColor: "var(--color-green-bg)", color: "var(--color-green)" }
                  : { backgroundColor: "var(--color-red-bg)", color: "var(--color-red)" }
              }
            >
              {redeemFeedback.text}
            </div>
          )}
        </section>
      )}

      <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
        <h2 className="text-[14px] font-semibold text-[var(--color-txt)]">
          Legal &amp; Compliance
        </h2>
        <div className="mt-3 flex flex-wrap gap-3">
          <a
            href="/privacy.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 text-[12.5px] font-medium text-[var(--color-txt)] no-underline transition-colors hover:bg-[var(--color-surf-3)]"
          >
            <AppIcon name="shield" size={15} className="text-[var(--color-muted)]" />
            <span>Privacy Policy</span>
          </a>
          <a
            href="/delete-account.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 text-[12.5px] font-medium text-[var(--color-red)] no-underline transition-colors hover:bg-[var(--color-red-bg)]"
          >
            <AppIcon name="user" size={15} />
            <span>Account Deletion Policy</span>
          </a>
        </div>
      </section>
    </div>
  );
}

export function HelpSupportPage() {
  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6">
      <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
        <h2 className="text-[15px] font-semibold text-[var(--color-txt)]">
          {BRAND.appName} Help &amp; Support
        </h2>
        <p className="mt-1 text-[12.5px] text-[var(--color-txt-2)]">
          {BRAND.fullName} — {BRAND.tagline}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            {
              title: "Student Sign-In & Vouchers",
              body: `Use your assigned ${BRAND.appName} voucher code (prefix ${BRAND.voucherPrefix}) or school account credentials.`,
            },
            {
              title: "Library & Past Papers",
              body: "Browse GCE and vocational technical examination archives in the protected online reader.",
            },
            {
              title: "Study Planner & Quizzes",
              body: "Plan weekly study blocks, practice timed quizzes, and track XP progress from the Study Planner and Tests tabs.",
            },
            {
              title: "School Administration",
              body: "Use School Connect, Marks, Homework, Timetable, Attendance, and Fees with Excel import/export.",
            },
          ].map((faq) => (
            <div
              key={faq.title}
              className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3.5"
            >
              <div className="text-[13px] font-bold text-[var(--color-txt)]">
                {faq.title}
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--color-txt-2)]">
                {faq.body}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function ProfilePage() {
  const {
    isAuthenticated,
    user,
    profile,
    role,
    canAccessAdmin,
    openSignInModal,
    signOut,
    updateProfilePhoto,
    updateProfileFields,
  } = useAuth();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [classDraft, setClassDraft] = useState("");
  const [bioDraft, setBioDraft] = useState("");

  const displayName =
    profile?.name || user?.email?.split("@")[0] || "Guest Learner";

  const startEdit = () => {
    setNameDraft(profile?.name ?? "");
    setClassDraft(profile?.class_level ?? "");
    setBioDraft(profile?.bio ?? "");
    setEditing(true);
    setStatusMsg(null);
  };

  const handlePhotoPick = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setStatusMsg({
        tone: "err",
        text: "Please select an image file (PNG, JPG, or WebP).",
      });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStatusMsg({ tone: "err", text: "Image must be smaller than 5 MB." });
      return;
    }
    setPhotoBusy(true);
    setStatusMsg(null);
    const res = await updateProfilePhoto(file);
    setPhotoBusy(false);
    if (res.error) {
      setStatusMsg({ tone: "err", text: res.error });
    } else {
      setStatusMsg({
        tone: "ok",
        text: "Profile picture updated successfully.",
      });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    const { error } = await updateProfileFields({
      name: nameDraft,
      class_level: classDraft,
      bio: bioDraft,
    });
    setSaving(false);
    if (error) {
      setStatusMsg({ tone: "err", text: error });
    } else {
      setEditing(false);
      setStatusMsg({ tone: "ok", text: "Profile saved to Supabase." });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      {statusMsg && (
        <div
          className="rounded-[12px] border px-4 py-2.5 text-[12.5px] font-semibold"
          style={
            statusMsg.tone === "ok"
              ? {
                  backgroundColor: "var(--color-green-bg)",
                  borderColor: "var(--color-green)",
                  color: "var(--color-green)",
                }
              : {
                  backgroundColor: "var(--color-red-bg)",
                  borderColor: "var(--color-red)",
                  color: "var(--color-red)",
                }
          }
        >
          {statusMsg.text}
        </div>
      )}

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
        <div className="flex items-center gap-4">
          <div className="relative">
            <UserAvatar
              name={displayName}
              photoUrl={profile?.photo_url}
              size={68}
            />
            {isAuthenticated && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handlePhotoPick(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload profile picture"
                  aria-label="Upload profile picture"
                  className="absolute -right-1 -bottom-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--color-surf)] bg-[var(--color-brand-bar)] text-[var(--color-brand-bar-accent)] shadow-sm hover:opacity-90 disabled:opacity-50"
                >
                  <AppIcon name="upload" size={13} />
                </button>
              </>
            )}
          </div>
          <div>
            <h2 className="text-[18px] font-semibold text-[var(--color-txt)]">
              {displayName}
            </h2>
            <p className="text-[12.5px] text-[var(--color-txt-2)]">
              {isAuthenticated
                ? `${formatRoleLabel(role)}${profile?.school_name ? ` • ${profile.school_name}` : ""}${profile?.class_level ? ` • ${profile.class_level}` : ""}${profile?.email ? ` • ${profile.email}` : ""}`
                : `${BRAND.appName} • ${BRAND.academicSession} Session`}
            </p>
            {profile?.bio && (
              <p className="mt-1 text-[12px] text-[var(--color-txt-2)]">
                {profile.bio}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAuthenticated && (
            <>
              <button
                type="button"
                disabled={photoBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12px] font-bold text-[var(--color-txt)]"
              >
                <AppIcon name="upload" size={14} />
                <span>{photoBusy ? "Uploading…" : "Change Photo"}</span>
              </button>
              <button
                type="button"
                onClick={startEdit}
                className="inline-flex items-center gap-1.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12px] font-bold text-[var(--color-txt)]"
              >
                <AppIcon name="edit" size={14} />
                <span>Edit Profile</span>
              </button>
            </>
          )}
          {canAccessAdmin && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt)] no-underline"
            >
              <AppIcon name="shield" size={14} />
              <span>Admin Console</span>
            </Link>
          )}
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-red)]"
            >
              <AppIcon name="logout" size={15} />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={openSignInModal}
              className="inline-flex items-center gap-1.5 rounded-[12px] px-4 py-2.5 text-[12.5px] font-bold"
              style={{
                backgroundColor: "var(--color-shell-accent)",
                color: "var(--color-shell-accent-ink)",
              }}
            >
              <AppIcon name="login" size={16} />
              <span>Sign In to Account</span>
            </button>
          )}
        </div>
      </section>

      {editing && isAuthenticated && (
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]"
        >
          <h3 className="text-[14px] font-semibold text-[var(--color-txt)]">
            Edit Account Profile
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                Full Name
              </label>
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                required
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                Class Level
              </label>
              <input
                type="text"
                value={classDraft}
                onChange={(e) => setClassDraft(e.target.value)}
                placeholder="e.g. Form 5, Upper Sixth, Level 2"
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
              Bio
            </label>
            <textarea
              rows={2}
              value={bioDraft}
              onChange={(e) => setBioDraft(e.target.value)}
              placeholder="Short academic bio or trade specialization..."
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-[10px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-[10px] px-4 py-2 text-[12px] font-bold"
              style={{
                backgroundColor: "var(--color-shell-accent)",
                color: "var(--color-shell-accent-ink)",
              }}
            >
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            label: "Total XP",
            value: String(
              profile?.lifetime_xp ??
                profile?.xp_balance ??
                profile?.xp_total ??
                0,
            ),
          },
          {
            label: "Learning Streak",
            value: `${profile?.streak_days ?? 0} days`,
          },
          {
            label: "Account Tier",
            value: (profile?.entitlement_tier ?? "free").toUpperCase(),
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 text-center"
          >
            <div className="text-[20px] font-semibold text-[var(--color-txt)]">
              {stat.value}
            </div>
            <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
              {stat.label}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

interface SearchHit {
  id: string;
  kind: "Courses" | "Library" | "Quizzes" | "Magazine" | "Clubs" | "Dictionary";
  title: string;
  subtitle: string;
  path: string;
}

export function SearchPage() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>("All");
  const [loading, setLoading] = useState(false);
  const [hits, setHits] = useState<SearchHit[]>([]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true);
        const pattern = `%${q}%`;
        const [contentRes, coursesRes, testsRes, magRes, clubsRes] =
          await Promise.all([
            supabase
              .from("academic_content")
              .select("id, title, subject, content_type, year")
              .or(`title.ilike.${pattern},subject.ilike.${pattern}`)
              .limit(12),
            supabase
              .from("courses")
              .select("id, title, level, category")
              .eq("published", true)
              .or(
                `title.ilike.${pattern},category.ilike.${pattern},topic.ilike.${pattern}`,
              )
              .limit(12),
            supabase
              .from("tests")
              .select("id, title, subject, category")
              .eq("published", true)
              .or(
                `title.ilike.${pattern},subject.ilike.${pattern},topic.ilike.${pattern}`,
              )
              .limit(12),
            supabase
              .from("magazine_articles")
              .select("id, title, category")
              .eq("published", true)
              .ilike("title", pattern)
              .limit(8),
            supabase
              .from("clubs")
              .select("id, name, category")
              .ilike("name", pattern)
              .limit(8),
          ]);

        if (!active) return;

        const next: SearchHit[] = [];
        for (const r of contentRes.data ?? []) {
          next.push({
            id: `lib-${r.id}`,
            kind: "Library",
            title: String(r.title ?? ""),
            subtitle:
              [r.subject, r.year].filter(Boolean).join(" • ") ||
              String(r.content_type ?? "Library"),
            path:
              r.content_type === "pastPaper" ? "/past-questions" : "/library",
          });
        }
        for (const c of coursesRes.data ?? []) {
          next.push({
            id: `crs-${c.id}`,
            kind: "Courses",
            title: String(c.title ?? ""),
            subtitle: [c.level, c.category].filter(Boolean).join(" • "),
            path: "/courses",
          });
        }
        for (const t of testsRes.data ?? []) {
          next.push({
            id: `tst-${t.id}`,
            kind: "Quizzes",
            title: String(t.title ?? ""),
            subtitle: [t.category, t.subject].filter(Boolean).join(" • "),
            path: "/tests",
          });
        }
        for (const m of magRes.data ?? []) {
          next.push({
            id: `mag-${m.id}`,
            kind: "Magazine",
            title: String(m.title ?? ""),
            subtitle: String(m.category ?? "Magazine"),
            path: `/magazine/${m.id}`,
          });
        }
        for (const cl of clubsRes.data ?? []) {
          next.push({
            id: `clb-${cl.id}`,
            kind: "Clubs",
            title: String(cl.name ?? ""),
            subtitle: String(cl.category ?? "Club"),
            path: "/clubs",
          });
        }

        setHits(next);
        setLoading(false);
      })();
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const filtered =
    filter === "All" ? hits : hits.filter((h) => h.kind === filter);

  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      <div className="flex items-center gap-2.5 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-2.5 shadow-xs focus-within:border-[var(--color-primary)]">
        <AppIcon
          name="search"
          size={18}
          className="text-[var(--color-muted)]"
        />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search courses, books, past papers, quizzes, articles, clubs..."
          className="w-full bg-transparent text-[13.5px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)]"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {["All", "Courses", "Library", "Quizzes", "Magazine", "Clubs"].map(
          (tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className="rounded-full border px-3.5 py-1.5 text-[12px] font-semibold"
              style={
                filter === tab
                  ? {
                      backgroundColor: "var(--color-btn-primary)",
                      borderColor: "var(--color-btn-primary)",
                      color: "var(--color-btn-primary-ink)",
                    }
                  : {
                      backgroundColor: "var(--color-surf)",
                      borderColor: "var(--color-border)",
                      color: "var(--color-txt-2)",
                    }
              }
            >
              {tab}
            </button>
          ),
        )}
      </div>

      {query.trim().length < 2 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Type at least 2 characters to search live records across{" "}
          {BRAND.appName}. For definitions, open the{" "}
          <Link
            to="/dictionary"
            className="font-bold text-[var(--color-primary)]"
          >
            Academia Dictionary
          </Link>
          .
        </div>
      ) : loading ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Searching database…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
          No matching records found for &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((hit) => (
            <Link
              key={hit.id}
              to={hit.path}
              className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-3 no-underline shadow-[var(--shadow-sm)] hover:border-[var(--color-primary)]/40"
            >
              <div className="min-w-0">
                <span className="inline-block rounded bg-[var(--color-primary-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
                  {hit.kind}
                </span>
                <div className="mt-1 truncate text-[13.5px] font-bold text-[var(--color-txt)]">
                  {hit.title}
                </div>
                <div className="truncate text-[11.5px] text-[var(--color-txt-2)]">
                  {hit.subtitle}
                </div>
              </div>
              <AppIcon
                name="chevronRight"
                size={16}
                className="shrink-0 text-[var(--color-muted)]"
              />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
