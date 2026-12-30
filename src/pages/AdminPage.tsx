import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  deleteAnnouncement,
  fetchAdminOverviewMetrics,
  fetchAdminUsers,
  fetchAllVouchers,
  fetchAnnouncements,
  fetchInstitutions,
  mintAcademiaGoldVouchers,
  mintSchoolVouchers,
  publishAnnouncement,
  revokeVoucher,
  toggleInstitutionSuspended,
  type AdminOverviewMetrics,
} from "../api/adminApi";
import { fetchLibraryData, pairSolutionToContent } from "../api/libraryApi";
import { AppIcon, type IconName } from "../components/icons/NavIcons";
import { BRAND } from "../config/brand";
import { useAuth } from "../context/AuthContext";
import {
  CONTENT_TYPE_LABELS,
  formatBytes,
  formatRoleLabel,
  type AcademicContent,
  type AnnouncementRecord,
  type AppUserProfile,
  type InstitutionRecord,
  type LibraryFolder,
  type UserRole,
  type VoucherRecord,
} from "../types/models";

const ACADEMIA_ADMIN_URL =
  (import.meta.env.VITE_ACADEMIA_WEB_URL as string | undefined) ||
  "https://academia-web.web.app/admin";

type AdminTab =
  | "overview"
  | "audit"
  | "users"
  | "vouchers"
  | "announcements"
  | "institutions";

const ADMIN_TABS: Array<{ id: AdminTab; label: string; icon: IconName }> = [
  { id: "overview", label: "Overview", icon: "home" },
  { id: "audit", label: "Library Audit", icon: "layers" },
  { id: "users", label: "Users & Roles", icon: "clubs" },
  { id: "vouchers", label: "Voucher Desk", icon: "key" },
  { id: "announcements", label: "Announcements", icon: "announcements" },
  { id: "institutions", label: "Institutions", icon: "schoolConnect" },
];

type AuditFilter = "all" | "missingSolution" | "unfiled" | "missingMeta";
type VoucherStatusFilter = "all" | "unused" | "redeemed" | "revoked";

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function downloadCsv(filename: string, headers: string[], rows: string[][]) {
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const csv = [
    headers.map(escape).join(","),
    ...rows.map((r) => r.map(escape).join(",")),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AdminPage() {
  const {
    user,
    profile,
    role,
    effectiveSchoolId,
    isAuthenticated,
    canManageLibrary,
    canAccessAdmin,
    isSuperAdmin,
    openSignInModal,
  } = useAuth();

  const visibleAdminTabs = useMemo(
    () =>
      ADMIN_TABS.filter((tab) =>
        tab.id === "institutions" ? isSuperAdmin : true,
      ),
    [isSuperAdmin],
  );

  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  // Live datasets
  const [metrics, setMetrics] = useState<AdminOverviewMetrics>({
    totalUsers: 0,
    totalResources: 0,
    totalFolders: 0,
    pastPapersCount: 0,
    pairedSolutionsCount: 0,
    unusedVouchers: 0,
    totalAnnouncements: 0,
    totalInstitutions: 0,
  });
  const [folders, setFolders] = useState<LibraryFolder[]>([]);
  const [resources, setResources] = useState<AcademicContent[]>([]);
  const [users, setUsers] = useState<AppUserProfile[]>([]);
  const [vouchers, setVouchers] = useState<VoucherRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [institutions, setInstitutions] = useState<InstitutionRecord[]>([]);

  // Audit filters + inline solution pairing
  const [auditFilter, setAuditFilter] =
    useState<AuditFilter>("missingSolution");
  const [auditSearch, setAuditSearch] = useState("");
  const [pairingTargetId, setPairingTargetId] = useState<string | null>(null);
  const [pairingBusyId, setPairingBusyId] = useState<string | null>(null);
  const pairFileInputRef = useRef<HTMLInputElement | null>(null);

  // Users filters
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<UserRole | "all">("all");

  // Voucher minting form & ledger filters
  const [voucherScope, setVoucherScope] = useState<"school" | "academia">(
    "school",
  );
  const [voucherSchoolId, setVoucherSchoolId] = useState("");
  const [voucherSchoolCode, setVoucherSchoolCode] = useState<string>(
    BRAND.voucherPrefix,
  );
  const [voucherSchoolRole, setVoucherSchoolRole] = useState<
    "student" | "teacher" | "classMaster" | "admin"
  >("student");
  const [voucherAcademiaRole, setVoucherAcademiaRole] = useState<
    "user" | "superAdmin"
  >("user");
  const [voucherTier, setVoucherTier] = useState<"gold" | "silver">("gold");
  const [voucherCount, setVoucherCount] = useState(5);
  const [minting, setMinting] = useState(false);
  const [justMinted, setJustMinted] = useState<VoucherRecord[]>([]);
  const [voucherStatusFilter, setVoucherStatusFilter] =
    useState<VoucherStatusFilter>("all");
  const [voucherSearch, setVoucherSearch] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Announcement composer
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [noticeInstitutionId, setNoticeInstitutionId] = useState<string>("");
  const [publishingNotice, setPublishingNotice] = useState(false);

  // Institutions filter
  const [institutionSearch, setInstitutionSearch] = useState("");

  const refreshAllData = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    const [metricsRes, libRes, usersRes, vouchersRes, annRes, instRes] =
      await Promise.all([
        fetchAdminOverviewMetrics(),
        fetchLibraryData(),
        fetchAdminUsers(),
        fetchAllVouchers(),
        fetchAnnouncements(),
        fetchInstitutions(),
      ]);

    setMetrics(metricsRes.data);
    setFolders(libRes.folders);
    setResources(libRes.content);
    setUsers(usersRes.data);
    setVouchers(vouchersRes.data);
    setAnnouncements(annRes.data);
    setInstitutions(instRes.data);

    if (instRes.data.length > 0 && !voucherSchoolId) {
      const preferred =
        instRes.data.find(
          (i) =>
            i.id === profile?.institution_id ||
            (i.school_code ?? "").toUpperCase() === BRAND.voucherPrefix,
        ) ?? instRes.data[0];
      setVoucherSchoolId(preferred.id);
      if (preferred.school_code) {
        setVoucherSchoolCode(preferred.school_code);
      }
    }

    setLoading(false);
  }, [isAuthenticated, profile?.institution_id, voucherSchoolId]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    void (async () => {
      const [metricsRes, libRes, usersRes, vouchersRes, annRes, instRes] =
        await Promise.all([
          fetchAdminOverviewMetrics(),
          fetchLibraryData(),
          fetchAdminUsers(),
          fetchAllVouchers(),
          fetchAnnouncements(),
          fetchInstitutions(),
        ]);
      if (!active) return;
      setMetrics(metricsRes.data);
      setFolders(libRes.folders);
      setResources(libRes.content);
      setUsers(usersRes.data);
      setVouchers(vouchersRes.data);
      setAnnouncements(annRes.data);
      setInstitutions(instRes.data);
      if (instRes.data.length > 0) {
        const preferred =
          instRes.data.find(
            (i) =>
              i.id === profile?.institution_id ||
              (i.school_code ?? "").toUpperCase() === BRAND.voucherPrefix,
          ) ?? instRes.data[0];
        setVoucherSchoolId((prev) => prev || preferred.id);
        if (preferred.school_code) {
          setVoucherSchoolCode(
            (prev) => prev || preferred.school_code || BRAND.voucherPrefix,
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [isAuthenticated, profile?.institution_id]);

  const folderNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of folders) {
      map.set(f.id, f.name);
    }
    return map;
  }, [folders]);

  // Audit stats & filtered list
  const auditStats = useMemo(() => {
    const missingSolution = resources.filter(
      (r) => r.content_type === "pastPaper" && !r.solution_file_url,
    ).length;
    const unfiled = resources.filter((r) => !r.folder_id).length;
    const missingMeta = resources.filter(
      (r) => !r.subject || (r.content_type === "pastPaper" && !r.year),
    ).length;
    return { missingSolution, unfiled, missingMeta };
  }, [resources]);

  const filteredAuditRows = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return resources.filter((item) => {
      if (auditFilter === "missingSolution") {
        if (item.content_type !== "pastPaper" || item.solution_file_url) {
          return false;
        }
      } else if (auditFilter === "unfiled") {
        if (item.folder_id) return false;
      } else if (auditFilter === "missingMeta") {
        if (item.subject && (item.content_type !== "pastPaper" || item.year)) {
          return false;
        }
      } else {
        const hasIssue =
          (item.content_type === "pastPaper" && !item.solution_file_url) ||
          !item.folder_id ||
          !item.subject;
        if (!hasIssue) return false;
      }

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.exam_board.toLowerCase().includes(q) ||
        String(item.year ?? "").includes(q)
      );
    });
  }, [resources, auditFilter, auditSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (!isSuperAdmin && effectiveSchoolId && u.institution_id !== effectiveSchoolId) {
        return false;
      }
      if (userRoleFilter !== "all" && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.school_name.toLowerCase().includes(q) ||
        u.class_level.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userRoleFilter, isSuperAdmin, effectiveSchoolId]);

  const filteredVouchers = useMemo(() => {
    const q = voucherSearch.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (!isSuperAdmin && effectiveSchoolId && v.school_id !== effectiveSchoolId) {
        return false;
      }
      if (voucherStatusFilter !== "all" && v.status !== voucherStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        v.code.toLowerCase().includes(q) ||
        (v.school_code ?? "").toLowerCase().includes(q) ||
        v.role.toLowerCase().includes(q)
      );
    });
  }, [vouchers, voucherStatusFilter, voucherSearch, isSuperAdmin, effectiveSchoolId]);

  const filteredInstitutions = useMemo(() => {
    const q = institutionSearch.trim().toLowerCase();
    if (!q) return institutions;
    return institutions.filter(
      (i) =>
        i.school_name.toLowerCase().includes(q) ||
        (i.school_code ?? "").toLowerCase().includes(q),
    );
  }, [institutions, institutionSearch]);

  const solutionCoveragePct =
    metrics.pastPapersCount > 0
      ? Math.round(
          (metrics.pairedSolutionsCount / metrics.pastPapersCount) * 100,
        )
      : 0;

  const copyText = async (text: string, label?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(label ?? text);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      setStatusBanner({
        tone: "error",
        text: "Clipboard access was blocked by the browser.",
      });
    }
  };

  const handlePairSolutionFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    const targetId = pairingTargetId;
    event.target.value = "";
    setPairingTargetId(null);
    if (!file || !targetId) return;

    setPairingBusyId(targetId);
    setStatusBanner(null);
    const { data, error } = await pairSolutionToContent(targetId, file);
    setPairingBusyId(null);

    if (error || !data) {
      setStatusBanner({
        tone: "error",
        text: error ?? "Failed to attach solution file.",
      });
      return;
    }

    setResources((prev) => prev.map((r) => (r.id === targetId ? data : r)));
    setMetrics((prev) => ({
      ...prev,
      pairedSolutionsCount: prev.pairedSolutionsCount + 1,
    }));
    setStatusBanner({
      tone: "ok",
      text: `Paired solution "${file.name}" with "${data.title}".`,
    });
  };

  const handleMintVouchers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openSignInModal();
      return;
    }
    const safeCount = Math.max(1, Math.min(50, Number(voucherCount) || 1));
    setMinting(true);
    setStatusBanner(null);

    if (voucherScope === "academia") {
      if (!isSuperAdmin) {
        setMinting(false);
        setStatusBanner({
          tone: "error",
          text: "Only Super Administrators can mint platform-wide Academia vouchers.",
        });
        return;
      }
      const { data, error } = await mintAcademiaGoldVouchers(
        safeCount,
        voucherAcademiaRole,
        user.id,
      );
      setMinting(false);
      if (error) {
        setStatusBanner({ tone: "error", text: error });
        return;
      }
      setJustMinted(data);
      setVouchers((prev) => [...data, ...prev]);
      setMetrics((prev) => ({
        ...prev,
        unusedVouchers: prev.unusedVouchers + data.length,
      }));
      setStatusBanner({
        tone: "ok",
        text: `Minted ${data.length} Academia Gold voucher${data.length === 1 ? "" : "s"}.`,
      });
      return;
    }

    const schoolId = isSuperAdmin
      ? voucherSchoolId || profile?.institution_id || ""
      : effectiveSchoolId;
    const schoolCode = (voucherSchoolCode || BRAND.voucherPrefix)
      .trim()
      .toUpperCase();
    if (!schoolId) {
      setMinting(false);
      setStatusBanner({
        tone: "error",
        text: "Select a target institution before minting school vouchers.",
      });
      return;
    }

    const { data, error } = await mintSchoolVouchers({
      schoolId,
      schoolCode,
      role: voucherSchoolRole,
      tier: voucherTier,
      count: safeCount,
      createdBy: user.id,
    });
    setMinting(false);
    if (error) {
      setStatusBanner({ tone: "error", text: error });
      return;
    }
    setJustMinted(data);
    setVouchers((prev) => [...data, ...prev]);
    setMetrics((prev) => ({
      ...prev,
      unusedVouchers: prev.unusedVouchers + data.length,
    }));
    setStatusBanner({
      tone: "ok",
      text: `Minted ${data.length} ${schoolCode} ${voucherTier} voucher${data.length === 1 ? "" : "s"}.`,
    });
  };

  const handleRevokeVoucher = async (v: VoucherRecord) => {
    if (!window.confirm(`Revoke voucher ${v.code}? This cannot be undone.`)) {
      return;
    }
    const { error } = await revokeVoucher(v.scope, v.id);
    if (error) {
      setStatusBanner({ tone: "error", text: error });
      return;
    }
    setVouchers((prev) =>
      prev.map((row) =>
        row.id === v.id && row.scope === v.scope
          ? { ...row, status: "revoked" }
          : row,
      ),
    );
    setMetrics((prev) => ({
      ...prev,
      unusedVouchers: Math.max(0, prev.unusedVouchers - 1),
    }));
    setStatusBanner({ tone: "ok", text: `Voucher ${v.code} revoked.` });
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openSignInModal();
      return;
    }
    if (!noticeTitle.trim() || !noticeBody.trim()) {
      setStatusBanner({
        tone: "error",
        text: "Both an announcement title and body are required.",
      });
      return;
    }

    setPublishingNotice(true);
    setStatusBanner(null);
    const { data, error } = await publishAnnouncement({
      title: noticeTitle,
      body: noticeBody,
      authorId: user.id,
      authorName: profile?.name ?? user.email ?? "Administrator",
      institutionId: isSuperAdmin
        ? noticeInstitutionId || profile?.institution_id || null
        : effectiveSchoolId,
    });
    setPublishingNotice(false);

    if (error || !data) {
      setStatusBanner({
        tone: "error",
        text: error ?? "Failed to publish announcement.",
      });
      return;
    }

    setAnnouncements((prev) => [data, ...prev]);
    setMetrics((prev) => ({
      ...prev,
      totalAnnouncements: prev.totalAnnouncements + 1,
    }));
    setNoticeTitle("");
    setNoticeBody("");
    setStatusBanner({
      tone: "ok",
      text: `Published notice "${data.title}".`,
    });
  };

  const handleDeleteAnnouncement = async (ann: AnnouncementRecord) => {
    if (!window.confirm(`Delete announcement "${ann.title}"?`)) return;
    const { error } = await deleteAnnouncement(ann.id);
    if (error) {
      setStatusBanner({ tone: "error", text: error });
      return;
    }
    setAnnouncements((prev) => prev.filter((a) => a.id !== ann.id));
    setMetrics((prev) => ({
      ...prev,
      totalAnnouncements: Math.max(0, prev.totalAnnouncements - 1),
    }));
    setStatusBanner({ tone: "ok", text: `Deleted "${ann.title}".` });
  };

  const handleToggleInstitution = async (inst: InstitutionRecord) => {
    const nextSuspended = !inst.suspended;
    const actionWord = nextSuspended ? "suspend" : "reactivate";
    if (
      !window.confirm(
        `Are you sure you want to ${actionWord} ${inst.school_name}?`,
      )
    ) {
      return;
    }
    const { error } = await toggleInstitutionSuspended(inst.id, nextSuspended);
    if (error) {
      setStatusBanner({ tone: "error", text: error });
      return;
    }
    setInstitutions((prev) =>
      prev.map((row) =>
        row.id === inst.id ? { ...row, suspended: nextSuspended } : row,
      ),
    );
    setStatusBanner({
      tone: "ok",
      text: `${inst.school_name} is now ${nextSuspended ? "Suspended" : "Active"}.`,
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-4 py-5 sm:px-6">
      {/* Hidden input for 1-click Solution PDF pairing from Library Audit */}
      <input
        ref={pairFileInputRef}
        type="file"
        accept=".pdf,.doc,.docx"
        className="hidden"
        onChange={handlePairSolutionFile}
      />

      {/* Scholar's Press Desktop Administration Masthead */}
      <header className="press-double-rule flex flex-wrap items-end justify-between gap-4 pb-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="press-detent press-detent-solid" aria-hidden="true" />
            <span className="press-index-label text-[var(--color-primary)]">
              Desktop Console
            </span>
            <span className="text-[var(--color-border)]">/</span>
            <span className="press-index-label">
              Session {BRAND.academicSession}
            </span>
          </div>
          <h2 className="mt-1.5 font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[var(--color-txt)]">
            {BRAND.appName} Website Administration
          </h2>
          <p className="mt-1 max-w-[68ch] text-[13px] text-[var(--color-txt-2)]">
            Live Supabase operations: library governance, past-paper solution
            audit, user roles, voucher desk, announcements, and institution
            controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={ACADEMIA_ADMIN_URL}
            target="_blank"
            rel="noreferrer"
            title="Switch to Academia Web Administration"
            className="inline-flex h-9 items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-[12px] font-semibold text-[var(--color-txt)] no-underline transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
          >
            <AppIcon name="externalLink" size={14} />
            <span>Academia Admin</span>
          </a>
          <Link
            to="/admin/library"
            className="inline-flex h-9 items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-[12px] font-semibold text-[var(--color-txt)] no-underline transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
          >
            <AppIcon name="library" size={14} />
            <span>Library Manager</span>
          </Link>
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => void refreshAllData()}
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 px-3.5 text-[12px] font-semibold transition-colors hover:bg-[var(--color-primary)] disabled:opacity-60"
              style={{
                backgroundColor: "var(--color-btn-primary)",
                color: "var(--color-btn-primary-ink)",
              }}
            >
              <AppIcon name="refresh" size={14} />
              <span>{loading ? "Syncing…" : "Sync Live Data"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={openSignInModal}
              className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-[12px] font-bold"
              style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
            >
              <AppIcon name="login" size={14} />
              <span>Admin Sign In</span>
            </button>
          )}
        </div>
      </header>

      {/* Role / Auth Gate Banner */}
      {!isAuthenticated ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--color-shell-accent)]/45 bg-[var(--color-gold-bg)] px-4 py-3 text-[12.5px]">
          <div className="flex items-center gap-2.5">
            <AppIcon
              name="alertCircle"
              size={18}
              className="shrink-0 text-[var(--color-orange)]"
            />
            <div className="text-[var(--color-txt)]">
              <strong>
                Administrator sign-in required for live Supabase data.
              </strong>{" "}
              Sign in with a{" "}
              <code className="font-mono text-[11.5px]">school_admin</code> or{" "}
              <code className="font-mono text-[11.5px]">super_admin</code>{" "}
              account to query users, mint vouchers, audit past papers, and
              publish notices.
            </div>
          </div>
          <button
            type="button"
            onClick={openSignInModal}
            className="rounded-[9px] px-3.5 py-1.5 text-[12px] font-bold"
            style={{ backgroundColor: "var(--color-btn-primary)", color: "var(--color-btn-primary-ink)" }}
          >
            Sign In Now
          </button>
        </div>
      ) : !canAccessAdmin ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] px-4 py-3 text-[12.5px]">
          <div className="flex items-center gap-2.5 text-[var(--color-txt-2)]">
            <AppIcon
              name="shield"
              size={17}
              className="shrink-0 text-[var(--color-primary)]"
            />
            <span>
              Signed in as{" "}
              <strong className="text-[var(--color-txt)]">
                {profile?.name ?? user?.email}
              </strong>{" "}
              ({formatRoleLabel(role)}). Supabase Row-Level Security restricts
              admin mutations to <strong>School Admin</strong> and{" "}
              <strong>Super Admin</strong> accounts.
            </span>
          </div>
          {canManageLibrary && (
            <Link
              to="/admin/library"
              className="rounded-[8px] bg-[var(--color-primary-bg)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-primary)] no-underline"
            >
              Go to Library Uploads
            </Link>
          )}
        </div>
      ) : null}

      {/* Feedback Banner */}
      {statusBanner && (
        <div
          className="flex items-center justify-between gap-3 rounded-[12px] border px-4 py-2.5 text-[12.5px] font-semibold"
          style={
            statusBanner.tone === "ok"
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
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-[11px] font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Horizontal Desktop Tab Bar */}
      <nav
        aria-label="Administration sections"
        className="flex flex-wrap items-center gap-1.5 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-1.5 shadow-[var(--shadow-sm)]"
      >
        {visibleAdminTabs.map((tab) => {
          const active = activeTab === tab.id;
          let badgeCount: number | null = null;
          if (tab.id === "audit" && auditStats.missingSolution > 0) {
            badgeCount = auditStats.missingSolution;
          } else if (tab.id === "vouchers" && metrics.unusedVouchers > 0) {
            badgeCount = metrics.unusedVouchers;
          }
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="inline-flex items-center gap-2 rounded-[10px] px-3.5 py-2 text-[12.5px] font-bold transition-colors"
              style={
                active
                  ? { backgroundColor: "var(--color-brand-bar)", color: "#FFFFFF" }
                  : { color: "var(--color-txt-2)" }
              }
            >
              <AppIcon
                name={tab.icon}
                size={15}
                className={active ? "text-[var(--color-brand-bar-accent)]" : ""}
              />
              <span>{tab.label}</span>
              {badgeCount !== null && (
                <span
                  className="rounded-full px-1.5 py-0.5 text-[11px] font-semibold"
                  style={
                    active
                      ? { backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }
                      : {
                          backgroundColor: "var(--color-surf-2)",
                          color: "var(--color-txt)",
                        }
                  }
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* ==================== TAB 1: OVERVIEW ==================== */}
      {activeTab === "overview" && (
        <div className="flex flex-col gap-4">
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {[
              {
                label: "Registered Users",
                value: metrics.totalUsers.toLocaleString(),
                hint: "public.users",
                icon: "clubs" as const,
                color: "var(--color-primary)",
                bg: "var(--color-primary-bg)",
              },
              {
                label: "Library Resources",
                value: metrics.totalResources.toLocaleString(),
                hint: `${metrics.totalFolders} folders`,
                icon: "library" as const,
                color: "var(--color-green)",
                bg: "var(--color-green-bg)",
              },
              {
                label: "Past Papers",
                value: metrics.pastPapersCount.toLocaleString(),
                hint: `${auditStats.missingSolution} without solution`,
                icon: "pastQuestions" as const,
                color: "#B45309",
                bg: "var(--color-gold-bg)",
              },
              {
                label: "Paired Solutions",
                value: `${metrics.pairedSolutionsCount} (${solutionCoveragePct}%)`,
                hint: "Answer PDF coverage",
                icon: "link" as const,
                color: "var(--color-purple)",
                bg: "var(--color-purple-bg)",
              },
              {
                label: "Unused Vouchers",
                value: metrics.unusedVouchers.toLocaleString(),
                hint: "School + Academia",
                icon: "key" as const,
                color: "var(--color-orange)",
                bg: "var(--color-orange-bg)",
              },
              {
                label: "Institutions & Notices",
                value: `${metrics.totalInstitutions} / ${metrics.totalAnnouncements}`,
                hint: "Schools / Bulletins",
                icon: "schoolConnect" as const,
                color: "var(--color-primary)",
                bg: "var(--color-primary-bg)",
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-[9px]"
                    style={{ backgroundColor: kpi.bg, color: kpi.color }}
                  >
                    <AppIcon name={kpi.icon} size={16} />
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--color-muted)]">
                    LIVE
                  </span>
                </div>
                <div className="mt-3 text-[20px] font-semibold tracking-[-0.02em] text-[var(--color-txt)]">
                  {kpi.value}
                </div>
                <div className="mt-0.5 text-[11.5px] font-bold text-[var(--color-txt-2)]">
                  {kpi.label}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                  {kpi.hint}
                </div>
              </div>
            ))}
          </section>

          {/* Desktop Action Workbench */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)] lg:col-span-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[14px] font-semibold text-[var(--color-txt)]">
                  Administrative Operations
                </h3>
                <span className="text-[11px] font-semibold text-[var(--color-txt-2)]">
                  Direct desktop workflows
                </span>
              </div>

              <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Link
                  to="/admin/library"
                  className="flex items-start gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3.5 no-underline transition-colors hover:border-[var(--color-primary)]/50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-primary-bg)] text-[var(--color-primary)]">
                    <AppIcon name="upload" size={18} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[var(--color-txt)]">
                      Bulk Upload &amp; Folder Explorer
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
                      Manage recursive folders, batch upload PDFs, and auto-pair
                      Question + Marking Guide files.
                    </p>
                  </div>
                </Link>

                <button
                  type="button"
                  onClick={() => setActiveTab("audit")}
                  className="flex items-start gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3.5 text-left transition-colors hover:border-[var(--color-primary)]/50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-gold-bg)] text-[var(--color-orange)]">
                    <AppIcon name="layers" size={18} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[var(--color-txt)]">
                      Audit Missing Solutions ({auditStats.missingSolution})
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
                      Identify past papers without answer keys or unfiled PDFs
                      and pair them in one click.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("vouchers")}
                  className="flex items-start gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3.5 text-left transition-colors hover:border-[var(--color-primary)]/50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-green-bg)] text-[var(--color-green)]">
                    <AppIcon name="key" size={18} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[var(--color-txt)]">
                      Mint &amp; Export Access Vouchers
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
                      Generate {BRAND.appName} school codes or Academia Gold platform
                      vouchers with CSV export.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("announcements")}
                  className="flex items-start gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3.5 text-left transition-colors hover:border-[var(--color-primary)]/50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-purple-bg)] text-[var(--color-purple)]">
                    <AppIcon name="announcements" size={18} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[var(--color-txt)]">
                      Publish Campus Noticeboard
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
                      Broadcast official schedules, exam notices, and updates to
                      all portal learners.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* System & Session Telemetry */}
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
              <h3 className="text-[14px] font-semibold text-[var(--color-txt)]">
                Session &amp; Backend Status
              </h3>
              <dl className="mt-3.5 space-y-2.5 text-[12px]">
                <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2">
                  <dt className="text-[var(--color-txt-2)]">Active Operator</dt>
                  <dd className="font-bold text-[var(--color-txt)]">
                    {isAuthenticated ? (profile?.name ?? user?.email) : "Guest"}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2">
                  <dt className="text-[var(--color-txt-2)]">Privilege Level</dt>
                  <dd className="rounded-full bg-[var(--color-primary-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
                    {formatRoleLabel(role)}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2">
                  <dt className="text-[var(--color-txt-2)]">
                    Institution Prefix
                  </dt>
                  <dd className="font-mono font-bold text-[var(--color-txt)]">
                    {BRAND.voucherPrefix}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2">
                  <dt className="text-[var(--color-txt-2)]">Storage Bucket</dt>
                  <dd className="font-mono text-[11.5px] font-bold text-[var(--color-green)]">
                    app-content
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[var(--color-txt-2)]">
                    Unfiled Resources
                  </dt>
                  <dd className="font-bold text-[var(--color-txt)]">
                    {auditStats.unfiled}
                  </dd>
                </div>
              </dl>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 2: LIBRARY AUDIT ==================== */}
      {activeTab === "audit" && (
        <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-sm)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: "missingSolution",
                    label: `Missing Solutions (${auditStats.missingSolution})`,
                  },
                  { id: "unfiled", label: `Unfiled (${auditStats.unfiled})` },
                  {
                    id: "missingMeta",
                    label: `Missing Metadata (${auditStats.missingMeta})`,
                  },
                  { id: "all", label: "All Flagged" },
                ] as Array<{ id: AuditFilter; label: string }>
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setAuditFilter(pill.id)}
                  className="rounded-full border px-3 py-1 text-[11.5px] font-bold transition-colors"
                  style={
                    auditFilter === pill.id
                      ? {
                          backgroundColor: "var(--color-btn-primary)",
                          borderColor: "var(--color-btn-primary)",
                          color: "var(--color-btn-primary-ink)",
                        }
                      : {
                          backgroundColor: "var(--color-surf-2)",
                          borderColor: "var(--color-border)",
                          color: "var(--color-txt-2)",
                        }
                  }
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5">
                <AppIcon
                  name="search"
                  size={14}
                  className="text-[var(--color-muted)]"
                />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter by title, subject, year…"
                  className="w-[210px] bg-transparent text-[12px] text-[var(--color-txt)] outline-none"
                />
              </div>
              <Link
                to="/admin/library"
                className="rounded-[10px] bg-[var(--color-primary-bg)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-primary)] no-underline"
              >
                Open Explorer
              </Link>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surf-2)] text-[11px] font-bold text-[var(--color-txt-2)]">
                  <th className="px-4 py-2.5">Resource Title</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Folder</th>
                  <th className="px-4 py-2.5">Subject / Exam / Year</th>
                  <th className="px-4 py-2.5">Solution Status</th>
                  <th className="px-4 py-2.5 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredAuditRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-[12.5px] text-[var(--color-txt-2)]"
                    >
                      {isAuthenticated
                        ? "No resources match this audit filter. Everything in this category looks clean."
                        : "Sign in as an administrator to run the live Library Content Audit."}
                    </td>
                  </tr>
                ) : (
                  filteredAuditRows.map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-[var(--color-surf-2)]/60"
                    >
                      <td className="px-4 py-3">
                        <div className="font-bold text-[var(--color-txt)]">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[var(--color-muted)]">
                          {formatBytes(item.file_size_bytes)} •{" "}
                          {item.uploader_name}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[var(--color-txt-2)]">
                        {CONTENT_TYPE_LABELS[item.content_type]}
                      </td>
                      <td className="px-4 py-3">
                        {item.folder_id ? (
                          <span className="text-[12px] text-[var(--color-txt)]">
                            {folderNameById.get(item.folder_id) ??
                              "Assigned Folder"}
                          </span>
                        ) : (
                          <span className="rounded-full bg-[var(--color-orange-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-orange)]">
                            Unfiled
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-[var(--color-txt-2)]">
                        {[
                          item.subject || "No subject",
                          item.exam_board,
                          item.year,
                        ]
                          .filter(Boolean)
                          .join(" • ")}
                      </td>
                      <td className="px-4 py-3">
                        {item.solution_file_url ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-green-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-green)]">
                            <AppIcon name="check" size={12} />
                            Paired
                          </span>
                        ) : item.content_type === "pastPaper" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-red-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-red)]">
                            Missing Answer
                          </span>
                        ) : (
                          <span className="text-[11px] text-[var(--color-muted)]">
                            N/A
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {item.file_url && (
                            <a
                              href={item.file_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--color-border)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-txt)] no-underline hover:bg-[var(--color-surf-2)]"
                            >
                              <AppIcon name="externalLink" size={12} />
                              PDF
                            </a>
                          )}
                          {canManageLibrary && !item.solution_file_url && (
                            <button
                              type="button"
                              disabled={pairingBusyId === item.id}
                              onClick={() => {
                                setPairingTargetId(item.id);
                                pairFileInputRef.current?.click();
                              }}
                              className="inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-[11px] font-bold disabled:opacity-60"
                              style={{
                                backgroundColor: "var(--color-shell-accent)",
                                color: "var(--color-shell-accent-ink)",
                              }}
                            >
                              <AppIcon name="link" size={12} />
                              {pairingBusyId === item.id
                                ? "Uploading…"
                                : "Pair Solution"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ==================== TAB 3: USERS & ROLES ==================== */}
      {activeTab === "users" && (
        <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-sm)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5">
                <AppIcon
                  name="search"
                  size={14}
                  className="text-[var(--color-muted)]"
                />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name, email, school…"
                  className="w-[240px] bg-transparent text-[12px] text-[var(--color-txt)] outline-none"
                />
              </div>

              <select
                aria-label="Filter users by role"
                value={userRoleFilter}
                onChange={(e) =>
                  setUserRoleFilter(e.target.value as UserRole | "all")
                }
                className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5 text-[12px] font-semibold text-[var(--color-txt)]"
              >
                <option value="all">All Roles ({filteredUsers.length})</option>
                {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                <option value="school_admin">School Admin</option>
                <option value="department_admin">Dept. Admin</option>
                <option value="lecturer">Teacher</option>
                <option value="parent">Parent</option>
                <option value="student">Student</option>
              </select>
            </div>

            <span className="text-[12px] font-semibold text-[var(--color-txt-2)]">
              Showing {filteredUsers.length} of {users.length} accounts
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surf-2)] text-[11px] font-bold text-[var(--color-txt-2)]">
                  <th className="px-4 py-2.5">Account</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">School / Institution</th>
                  <th className="px-4 py-2.5">Class</th>
                  <th className="px-4 py-2.5">Tier</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-[12.5px] text-[var(--color-txt-2)]"
                    >
                      {isAuthenticated
                        ? "No user records match the current filter."
                        : "Sign in as an administrator to view the user directory."}
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr
                      key={u.id}
                      className="transition-colors hover:bg-[var(--color-surf-2)]/60"
                    >
                      <td className="px-4 py-3">
                        <div className="font-bold text-[var(--color-txt)]">
                          {u.name}
                        </div>
                        <div className="text-[11px] text-[var(--color-muted)]">
                          {u.email}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-[var(--color-primary-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
                          {formatRoleLabel(u.role)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[var(--color-txt)]">
                        {u.school_name || "—"}
                      </td>
                      <td className="px-4 py-3 text-[var(--color-txt-2)]">
                        {u.class_level || "—"}
                      </td>
                      <td className="px-4 py-3">
                        {u.is_premium || u.entitlement_tier === "gold" ? (
                          <span
                            className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase"
                            style={{
                              backgroundColor: "var(--color-shell-accent)",
                              color: "var(--color-shell-accent-ink)",
                            }}
                          >
                            {u.entitlement_tier || "gold"}
                          </span>
                        ) : (
                          <span className="text-[11.5px] text-[var(--color-muted)]">
                            {u.entitlement_tier || "free"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-[var(--color-green-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-green)]">
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-[11.5px] text-[var(--color-txt-2)]">
                        {formatShortDate(u.created_at)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ==================== TAB 4: VOUCHER DESK ==================== */}
      {activeTab === "vouchers" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
          {/* Left: Voucher Minting Studio */}
          <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
            <div className="flex items-center gap-2">
              <AppIcon name="key" size={18} className="text-[var(--color-orange)]" />
              <h3 className="text-[14px] font-semibold text-[var(--color-txt)]">
                Mint Access Vouchers
              </h3>
            </div>
            <p className="mt-1 text-[11.5px] text-[var(--color-txt-2)]">
              Codes are hashed with SHA-256 and inserted directly into Supabase
              for immediate activation.
            </p>

            <form onSubmit={handleMintVouchers} className="mt-4 space-y-3">
              {/* Scope Toggle — Academia Gold platform vouchers restricted strictly to Super Admin */}
              {isSuperAdmin && (
                <div className="grid grid-cols-2 gap-1.5 rounded-[10px] bg-[var(--color-surf-2)] p-1">
                  <button
                    type="button"
                    onClick={() => setVoucherScope("school")}
                    className="rounded-[8px] py-1.5 text-[11.5px] font-bold transition-colors"
                    style={
                      voucherScope === "school"
                        ? { backgroundColor: "var(--color-btn-primary)", color: "var(--color-btn-primary-ink)" }
                        : { color: "var(--color-txt-2)" }
                    }
                  >
                    School ({BRAND.voucherPrefix})
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoucherScope("academia")}
                    title="Mint platform-wide Academia Gold vouchers"
                    className="rounded-[8px] py-1.5 text-[11.5px] font-bold transition-colors"
                    style={
                      voucherScope === "academia"
                        ? { backgroundColor: "var(--color-btn-primary)", color: "var(--color-btn-primary-ink)" }
                        : { color: "var(--color-txt-2)" }
                    }
                  >
                    Academia Gold
                  </button>
                </div>
              )}

              {voucherScope === "school" ? (
                <>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                      Target Institution
                    </label>
                    <select
                      value={isSuperAdmin ? voucherSchoolId : effectiveSchoolId}
                      disabled={!isSuperAdmin}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setVoucherSchoolId(nextId);
                        const match = institutions.find((i) => i.id === nextId);
                        if (match?.school_code) {
                          setVoucherSchoolCode(match.school_code);
                        }
                      }}
                      className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] disabled:opacity-75"
                    >
                      <option value="">Select institution…</option>
                      {institutions
                        .filter((inst) => isSuperAdmin || inst.id === effectiveSchoolId)
                        .map((inst) => (
                          <option key={inst.id} value={inst.id}>
                            {inst.school_name}{" "}
                            {inst.school_code ? `(${inst.school_code})` : ""}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                        Code Prefix
                      </label>
                      <input
                        type="text"
                        maxLength={4}
                        value={voucherSchoolCode}
                        onChange={(e) =>
                          setVoucherSchoolCode(e.target.value.toUpperCase())
                        }
                        className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 font-mono text-[12.5px] font-bold text-[var(--color-txt)]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                        Tier
                      </label>
                      <select
                        value={voucherTier}
                        onChange={(e) =>
                          setVoucherTier(e.target.value as "gold" | "silver")
                        }
                        className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)]"
                      >
                        <option value="gold">Gold (Full)</option>
                        <option value="silver">Silver (Standard)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                      Target Role
                    </label>
                    <select
                      value={voucherSchoolRole}
                      onChange={(e) =>
                        setVoucherSchoolRole(
                          e.target.value as
                            "student" | "teacher" | "classMaster" | "admin",
                        )
                      }
                      className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)]"
                    >
                      <option value="student">Student (-S-)</option>
                      <option value="teacher">Lecturer / Teacher (-T-)</option>
                      <option value="classMaster">Class Master (-CM-)</option>
                      <option value="admin">School Admin (-A-)</option>
                    </select>
                  </div>
                </>
              ) : (
                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                    Academia Platform Role
                  </label>
                  <select
                    value={voucherAcademiaRole}
                    onChange={(e) =>
                      setVoucherAcademiaRole(
                        e.target.value as "user" | "superAdmin",
                      )
                    }
                    className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)]"
                  >
                    <option value="user">Independent Learner (AC-I-…-G)</option>
                    <option value="superAdmin">Super Admin (AC-SA-…-G)</option>
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                  Quantity (1–50)
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={voucherCount}
                  onChange={(e) => setVoucherCount(Number(e.target.value))}
                  className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)]"
                />
              </div>

              <button
                type="submit"
                disabled={minting || !canAccessAdmin}
                className="w-full rounded-[10px] py-2.5 text-[12.5px] font-semibold transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                {minting
                  ? "Minting Vouchers…"
                  : `Generate ${voucherCount} Voucher${voucherCount === 1 ? "" : "s"}`}
              </button>
            </form>

            {/* Newly Minted Codes Batch Box */}
            {justMinted.length > 0 && (
              <div className="mt-4 rounded-[12px] border border-[var(--color-green)]/40 bg-[var(--color-green-bg)] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-semibold text-[var(--color-green)]">
                    Newly Minted ({justMinted.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          justMinted.map((v) => v.code).join("\n"),
                          "BATCH",
                        )
                      }
                      className="rounded-[7px] border border-[var(--color-primary)]/35 bg-[var(--color-primary-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-primary)] hover:opacity-85"
                    >
                      {copiedCode === "BATCH" ? "Copied!" : "Copy All"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          `vouchers-${new Date().toISOString().slice(0, 10)}.csv`,
                          ["Code", "Scope", "School", "Role", "Tier", "Status"],
                          justMinted.map((v) => [
                            v.code,
                            v.scope,
                            v.school_code ?? "",
                            v.role,
                            v.premium_tier,
                            v.status,
                          ]),
                        )
                      }
                      className="rounded-[7px] bg-[var(--color-btn-primary)] px-2 py-1 text-[11px] font-bold text-[var(--color-btn-primary-ink)]"
                    >
                      CSV
                    </button>
                  </div>
                </div>
                <pre className="mt-2 max-h-[140px] overflow-y-auto rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] p-2 font-mono text-[11.5px] font-bold text-[var(--color-txt)]">
                  {justMinted.map((v) => v.code).join("\n")}
                </pre>
              </div>
            )}
          </section>

          {/* Right: Voucher Ledger */}
          <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-sm)]">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--color-border)] px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    "all",
                    "unused",
                    "redeemed",
                    "revoked",
                  ] as VoucherStatusFilter[]
                ).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setVoucherStatusFilter(st)}
                    className="rounded-full border px-3 py-1 text-[11px] font-bold capitalize"
                    style={
                      voucherStatusFilter === st
                        ? {
                            backgroundColor: "var(--color-btn-primary)",
                            borderColor: "var(--color-btn-primary)",
                            color: "var(--color-btn-primary-ink)",
                          }
                        : {
                            backgroundColor: "var(--color-surf-2)",
                            borderColor: "var(--color-border)",
                            color: "var(--color-txt-2)",
                          }
                    }
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5">
                <AppIcon
                  name="search"
                  size={14}
                  className="text-[var(--color-muted)]"
                />
                <input
                  type="text"
                  value={voucherSearch}
                  onChange={(e) => setVoucherSearch(e.target.value)}
                  placeholder="Search code or prefix…"
                  className="w-[180px] bg-transparent text-[12px] text-[var(--color-txt)] outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[660px] border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surf-2)] text-[11px] font-bold text-[var(--color-txt-2)]">
                    <th className="px-4 py-2.5">Voucher Code</th>
                    <th className="px-4 py-2.5">Scope</th>
                    <th className="px-4 py-2.5">Role / Tier</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Created</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {filteredVouchers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-10 text-center text-[var(--color-txt-2)]"
                      >
                        {isAuthenticated
                          ? "No vouchers match this filter."
                          : "Sign in as an administrator to manage vouchers."}
                      </td>
                    </tr>
                  ) : (
                    filteredVouchers.map((v) => (
                      <tr
                        key={`${v.scope}-${v.id}`}
                        className="hover:bg-[var(--color-surf-2)]/60"
                      >
                        <td className="px-4 py-2.5 font-mono text-[12px] font-semibold text-[var(--color-txt)]">
                          {v.code}
                        </td>
                        <td className="px-4 py-2.5 text-[var(--color-txt-2)]">
                          {v.scope === "academia"
                            ? "Academia"
                            : v.school_code || "School"}
                        </td>
                        <td className="px-4 py-2.5 capitalize text-[var(--color-txt)]">
                          {v.role} •{" "}
                          <span className="font-bold text-[var(--color-orange)]">
                            {v.premium_tier}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize"
                            style={
                              v.status === "unused"
                                ? {
                                    backgroundColor: "var(--color-green-bg)",
                                    color: "var(--color-green)",
                                  }
                                : v.status === "redeemed"
                                  ? {
                                      backgroundColor:
                                        "var(--color-primary-bg)",
                                      color: "var(--color-primary)",
                                    }
                                  : {
                                      backgroundColor: "var(--color-red-bg)",
                                      color: "var(--color-red)",
                                    }
                            }
                          >
                            {v.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-[var(--color-txt-2)]">
                          {formatShortDate(v.created_at)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void copyText(v.code, v.id)}
                              className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--color-primary)]/35 bg-[var(--color-primary-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-primary)] hover:opacity-85"
                            >
                              <AppIcon name="copy" size={12} />
                              {copiedCode === v.id ? "Copied" : "Copy"}
                            </button>
                            {canAccessAdmin && v.status === "unused" && (
                              <button
                                type="button"
                                onClick={() => void handleRevokeVoucher(v)}
                                className="rounded-[7px] border border-[var(--color-red)]/30 px-2 py-1 text-[11px] font-bold text-[var(--color-red)] hover:bg-[var(--color-red-bg)]"
                              >
                                Revoke
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 5: ANNOUNCEMENTS ==================== */}
      {activeTab === "announcements" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
          <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
            <h3 className="text-[14px] font-semibold text-[var(--color-txt)]">
              Publish Official Announcement
            </h3>
            <p className="mt-1 text-[11.5px] text-[var(--color-txt-2)]">
              Broadcast exam schedules, campus directives, or new library
              additions.
            </p>

            <form
              onSubmit={handlePublishAnnouncement}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="e.g. GCE 2026 Past Papers & Marking Guides Added"
                  className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)]"
                />
              </div>

              {isSuperAdmin && (
                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                    Target Audience
                  </label>
                  <select
                    value={noticeInstitutionId}
                    onChange={(e) => setNoticeInstitutionId(e.target.value)}
                    className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)]"
                  >
                    <option value="">All Portal Users (Global)</option>
                    {institutions.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.school_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                  Message Body
                </label>
                <textarea
                  rows={5}
                  required
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  placeholder="Write clear details, dates, and instructions…"
                  className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)]"
                />
              </div>

              <button
                type="submit"
                disabled={publishingNotice || !canAccessAdmin}
                className="w-full rounded-[10px] py-2.5 text-[12.5px] font-semibold transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: "var(--color-btn-primary)", color: "var(--color-btn-primary-ink)" }}
              >
                {publishingNotice ? "Publishing…" : "Publish Announcement"}
              </button>
            </form>
          </section>

          <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-sm)]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[14px] font-semibold text-[var(--color-txt)]">
                Published Bulletin Board ({announcements.length})
              </h3>
            </div>

            {announcements.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-[var(--color-border)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
                {isAuthenticated
                  ? "No announcements published yet."
                  : "Sign in as an administrator to view and publish announcements."}
              </div>
            ) : (
              <div className="space-y-3">
                {announcements.map((ann) => (
                  <article
                    key={ann.id}
                    className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-[13.5px] font-semibold text-[var(--color-txt)]">
                          {ann.title}
                        </h4>
                        <div className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                          By {ann.author_name || "Administrator"} •{" "}
                          {formatShortDate(ann.created_at)}
                        </div>
                      </div>
                      {canAccessAdmin && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteAnnouncement(ann)}
                          className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--color-red)]/30 px-2.5 py-1 text-[11px] font-bold text-[var(--color-red)] hover:bg-[var(--color-red-bg)]"
                        >
                          <AppIcon name="trash" size={12} />
                          Delete
                        </button>
                      )}
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-[12.5px] leading-relaxed text-[var(--color-txt-2)]">
                      {ann.body}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 6: INSTITUTIONS (SUPER ADMIN ONLY) ==================== */}
      {activeTab === "institutions" && isSuperAdmin && (
        <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-sm)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-5 py-3.5">
            <div className="flex items-center gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-1.5">
              <AppIcon
                name="search"
                size={14}
                className="text-[var(--color-muted)]"
              />
              <input
                type="text"
                value={institutionSearch}
                onChange={(e) => setInstitutionSearch(e.target.value)}
                placeholder="Search school name or code…"
                className="w-[240px] bg-transparent text-[12px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <span className="text-[12px] font-semibold text-[var(--color-txt-2)]">
              {filteredInstitutions.length} registered institution
              {filteredInstitutions.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surf-2)] text-[11px] font-bold text-[var(--color-txt-2)]">
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Institution Name</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Created</th>
                  <th className="px-4 py-2.5 text-right">
                    Super Admin Control
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredInstitutions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-[var(--color-txt-2)]"
                    >
                      {isAuthenticated
                        ? "No institutions found."
                        : "Sign in as an administrator to manage institutions."}
                    </td>
                  </tr>
                ) : (
                  filteredInstitutions.map((inst) => (
                    <tr
                      key={inst.id}
                      className="hover:bg-[var(--color-surf-2)]/60"
                    >
                      <td className="px-4 py-3 font-mono text-[12px] font-semibold text-[var(--color-primary)]">
                        {inst.school_code || "—"}
                      </td>
                      <td className="px-4 py-3 font-bold text-[var(--color-txt)]">
                        {inst.school_name}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                          style={
                            inst.suspended
                              ? {
                                  backgroundColor: "var(--color-red-bg)",
                                  color: "var(--color-red)",
                                }
                              : {
                                  backgroundColor: "var(--color-green-bg)",
                                  color: "var(--color-green)",
                                }
                          }
                        >
                          {inst.suspended ? "Suspended" : "Active"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[var(--color-txt-2)]">
                        {formatShortDate(inst.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isSuperAdmin ? (
                          <button
                            type="button"
                            onClick={() => void handleToggleInstitution(inst)}
                            className="rounded-[8px] border border-[var(--color-border)] px-3 py-1 text-[11.5px] font-bold text-[var(--color-txt)] hover:bg-[var(--color-surf-2)]"
                          >
                            {inst.suspended ? "Reactivate" : "Suspend"}
                          </button>
                        ) : (
                          <span className="text-[11px] text-[var(--color-muted)]">
                            Super Admin only
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
