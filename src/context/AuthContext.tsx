import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { APP_CONTENT_BUCKET, supabase } from "../lib/supabase";
import { DEFAULT_INSTITUTION_ID, resolveSchoolId } from "../lib/schoolId";
import { BRAND } from "../config/brand";
import { toFriendlyError } from "../lib/friendlyError";
import {
  getAuthorizedClasses,
  hasPermission,
  type AppPermission,
} from "../lib/permissions";
import {
  ROLE_RANK,
  type AppUserProfile,
  type LinkedChild,
  type TeachingAssignment,
  type UserRole,
} from "../types/models";

export interface VerifiedVoucherInfo {
  code: string;
  type: "school" | "academia";
  role: string;
  schoolId: string | null;
  schoolName: string | null;
  premiumTier: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: AppUserProfile | null;
  role: UserRole;
  effectiveSchoolId: string;
  selectedSchoolId: string | null;
  setSelectedSchoolId: (schoolId: string | null) => void;
  linkedChildren: LinkedChild[];
  activeChild: LinkedChild | null;
  setActiveChildId: (studentId: string) => void;
  authorizedClasses: string[] | null;
  can: (permission: AppPermission) => boolean;
  loading: boolean;
  isSignedIn: boolean;
  isAuthenticated: boolean;
  isParent: boolean;
  isStudent: boolean;
  isTeacher: boolean;
  canManageLibrary: boolean;
  canTeach: boolean;
  canAccessAdmin: boolean;
  isSuperAdmin: boolean;
  signInModalOpen: boolean;
  signInModalMode: "signin" | "signup";
  openSignInModal: () => void;
  openSignUpModal: () => void;
  closeSignInModal: () => void;
  signInWithPassword: (
    email: string,
    password: string,
  ) => Promise<string | null>;
  validateVoucherCode: (rawCode: string) => Promise<{
    info: VerifiedVoucherInfo | null;
    error: string | null;
  }>;
  signUpWithPassword: (payload: {
    name: string;
    email: string;
    password: string;
    classLevel?: string;
    voucherCode?: string;
    verifiedVoucher?: VerifiedVoucherInfo | null;
  }) => Promise<{ error: string | null; requiresEmailConfirmation?: boolean }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfilePhoto: (
    file: File,
  ) => Promise<{ url: string | null; error: string | null }>;
  updateProfileFields: (patch: {
    name?: string;
    class_level?: string;
    bio?: string;
  }) => Promise<{ error: string | null }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function normalizeRole(raw: unknown): UserRole {
  const val = String(raw ?? "")
    .toLowerCase()
    .trim();
  if (
    val === "super_admin" ||
    val === "school_admin" ||
    val === "department_admin" ||
    val === "lecturer" ||
    val === "parent" ||
    val === "student"
  ) {
    return val;
  }
  if (val === "guardian") return "parent";
  if (val === "teacher" || val === "class_master" || val === "staff") {
    return "lecturer";
  }
  if (val === "admin" || val === "principal") {
    return "school_admin";
  }
  return "student";
}

function higherRole(a: UserRole, b: UserRole): UserRole {
  // Never silently downgrade an explicit parent into student when ranks tie at 1
  if (a === "parent" && b === "student") return "parent";
  if (b === "parent" && a === "student") return "parent";
  return (ROLE_RANK[b] ?? 0) > (ROLE_RANK[a] ?? 0) ? b : a;
}

function parseTeachingAssignments(raw: unknown): TeachingAssignment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const subject = String(obj.subject ?? "").trim();
      const classLevel = String(obj.classLevel ?? obj.class_level ?? "").trim();
      if (!subject && !classLevel) return null;
      return { subject, classLevel };
    })
    .filter((x): x is TeachingAssignment => Boolean(x));
}

export interface AuthProviderProps {
  children: ReactNode;
  initialProfileOverride?: AppUserProfile | null;
  initialLinkedChildrenOverride?: LinkedChild[];
}

export function AuthProvider({
  children,
  initialProfileOverride,
  initialLinkedChildrenOverride,
}: AuthProviderProps) {
  const hasTestOverride = initialProfileOverride !== undefined;
  const [session, setSession] = useState<Session | null>(() =>
    hasTestOverride && initialProfileOverride
      ? ({
          user: {
            id: initialProfileOverride.id,
            email: initialProfileOverride.email,
          },
        } as Session)
      : null,
  );
  const [profile, setProfile] = useState<AppUserProfile | null>(
    hasTestOverride ? (initialProfileOverride ?? null) : null,
  );
  const [linkedChildren, setLinkedChildren] = useState<LinkedChild[]>(
    initialLinkedChildrenOverride ?? [],
  );
  const [activeChildId, setActiveChildIdState] = useState<string | null>(() => {
    if (initialLinkedChildrenOverride?.[0]) {
      return initialLinkedChildrenOverride[0].student_id;
    }
    try {
      return sessionStorage.getItem("portal-active-child") || null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(!hasTestOverride);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [signInModalMode, setSignInModalMode] = useState<"signin" | "signup">(
    "signin",
  );
  const [selectedSchoolId, setSelectedSchoolIdState] = useState<string | null>(
    () => {
      try {
        return sessionStorage.getItem("portal-selected-school") || null;
      } catch {
        return null;
      }
    },
  );

  const setSelectedSchoolId = useCallback((id: string | null) => {
    const clean = id?.trim() || null;
    setSelectedSchoolIdState(clean);
    try {
      if (clean) sessionStorage.setItem("portal-selected-school", clean);
      else sessionStorage.removeItem("portal-selected-school");
    } catch {
      // ignore storage restrictions
    }
  }, []);

  const setActiveChildId = useCallback((studentId: string) => {
    const clean = studentId.trim();
    if (!clean) return;
    setActiveChildIdState(clean);
    try {
      sessionStorage.setItem("portal-active-child", clean);
    } catch {
      // ignore storage restrictions
    }
  }, []);

  const loadLinkedChildren = useCallback(async (parentUserId: string) => {
    try {
      const { data, error } = await supabase.rpc("get_linked_students", {
        p_parent_id: parentUserId,
      });
      if (!error && Array.isArray(data)) {
        const mapped: LinkedChild[] = (
          data as Array<Record<string, unknown>>
        ).map((row) => ({
          student_id: String(row.student_id ?? ""),
          student_name: String(row.student_name ?? "Student"),
          class_level: String(row.class_level ?? ""),
          institution_id: row.institution_id ? String(row.institution_id) : null,
          photo_url: row.photo_url ? String(row.photo_url) : null,
        }));
        setLinkedChildren(mapped);
        if (mapped.length > 0) {
          setActiveChildIdState((prev) =>
            prev && mapped.some((c) => c.student_id === prev)
              ? prev
              : mapped[0].student_id,
          );
        } else {
          setActiveChildIdState(null);
        }
        return;
      }
    } catch {
      // fallback below
    }
    setLinkedChildren([]);
  }, []);

  const loadUserProfile = useCallback(
    async (authUser: User) => {
      const userId = authUser.id;
      const fallbackEmail = authUser.email ?? "";
      const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
      const metaPhoto =
        (typeof meta.photo_url === "string" && meta.photo_url.trim()) ||
        (typeof meta.avatar_url === "string" && meta.avatar_url.trim()) ||
        (typeof meta.picture === "string" && meta.picture.trim()) ||
        null;

      try {
        const [userRes, membershipRes] = await Promise.all([
          supabase.from("users").select("*").eq("id", userId).maybeSingle(),
          supabase
            .from("school_memberships")
            .select("school_id, role, class_level")
            .eq("user_id", userId),
        ]);

        const data = userRes.data as Record<string, unknown> | null;
        const memberships = (membershipRes.data ?? []) as Array<{
          school_id?: string | null;
          role?: string | null;
          class_level?: string | null;
        }>;

        const primaryMembership =
          (DEFAULT_INSTITUTION_ID
            ? memberships.find(
                (m) => resolveSchoolId(m.school_id) === DEFAULT_INSTITUTION_ID,
              )
            : null) ?? memberships[0];

        if (userRes.error || !data) {
          const memRole = primaryMembership?.role
            ? normalizeRole(primaryMembership.role)
            : "student";
          setProfile({
            id: userId,
            email: fallbackEmail,
            name:
              (typeof meta.name === "string" && meta.name.trim()) ||
              (typeof meta.full_name === "string" && meta.full_name.trim()) ||
              (fallbackEmail
                ? fallbackEmail.split("@")[0]
                : `${BRAND.appName} User`),
            role: memRole,
            school_role: primaryMembership?.role
              ? String(primaryMembership.role)
              : null,
            institution_id: primaryMembership?.school_id
              ? String(primaryMembership.school_id)
              : null,
            school_name: "",
            class_level: primaryMembership?.class_level
              ? String(primaryMembership.class_level)
              : "",
            status: "active",
            is_premium: false,
            entitlement_tier: "free",
            photo_url: metaPhoto,
            bio: "",
            xp_total: 0,
            xp_balance: 0,
            lifetime_xp: 0,
            streak_days: 0,
            week_activity_dates: [],
            teaching_assignments: [],
            class_master_of_class: null,
            created_at: new Date().toISOString(),
          });
          if (memRole === "parent") await loadLinkedChildren(userId);
          else setLinkedChildren([]);
          return;
        }

        let resolvedRole = normalizeRole(data.role);
        if (data.school_role) {
          const sr = normalizeRole(data.school_role);
          // Parents NEVER inherit admin privileges simply from school association
          resolvedRole =
            resolvedRole === "parent" && sr === "parent"
              ? "parent"
              : higherRole(resolvedRole, sr);
        }
        if (primaryMembership?.role) {
          resolvedRole = higherRole(
            resolvedRole,
            normalizeRole(primaryMembership.role),
          );
        }

        const rawPhoto =
          (typeof data.photo_url === "string" && data.photo_url.trim()) ||
          (typeof data.avatar_url === "string" && data.avatar_url.trim()) ||
          metaPhoto;

        const xpBalance = Number(
          data.xp_balance ?? data.lifetime_xp ?? data.xp_total ?? 0,
        );
        const lifetimeXp = Number(
          data.lifetime_xp ?? data.xp_balance ?? data.xp_total ?? 0,
        );

        setProfile({
          id: String(data.id),
          email: String(data.email ?? fallbackEmail ?? ""),
          name: String(data.name ?? fallbackEmail?.split("@")[0] ?? "User"),
          role: resolvedRole,
          school_role: data.school_role
            ? String(data.school_role)
            : primaryMembership?.role
              ? String(primaryMembership.role)
              : null,
          institution_id: data.institution_id
            ? String(data.institution_id)
            : primaryMembership?.school_id
              ? String(primaryMembership.school_id)
              : null,
          school_name: String(data.school_name ?? ""),
          class_level: String(
            data.class_level ?? primaryMembership?.class_level ?? "",
          ),
          status: String(data.status ?? "active"),
          is_premium: Boolean(data.is_premium),
          entitlement_tier: String(data.entitlement_tier ?? "free"),
          photo_url: rawPhoto || null,
          bio: String(data.bio ?? ""),
          xp_total: lifetimeXp || xpBalance,
          xp_balance: xpBalance,
          lifetime_xp: lifetimeXp,
          streak_days: Number(data.streak_days ?? 0),
          week_activity_dates: Array.isArray(data.week_activity_dates)
            ? data.week_activity_dates.map(String)
            : [],
          teaching_assignments: parseTeachingAssignments(
            data.teaching_assignments,
          ),
          class_master_of_class: data.class_master_of_class
            ? String(data.class_master_of_class)
            : null,
          created_at: String(data.created_at ?? new Date().toISOString()),
        });

        if (resolvedRole === "parent") {
          await loadLinkedChildren(userId);
        } else {
          setLinkedChildren([]);
        }
      } catch {
        setProfile({
          id: userId,
          email: fallbackEmail,
          name: fallbackEmail
            ? fallbackEmail.split("@")[0]
            : `${BRAND.appName} User`,
          role: "student",
          school_role: null,
          institution_id: null,
          school_name: "",
          class_level: "",
          status: "active",
          is_premium: false,
          entitlement_tier: "free",
          photo_url: metaPhoto,
          bio: "",
          xp_total: 0,
          xp_balance: 0,
          lifetime_xp: 0,
          streak_days: 0,
          week_activity_dates: [],
          teaching_assignments: [],
          class_master_of_class: null,
          created_at: new Date().toISOString(),
        });
        setLinkedChildren([]);
      }
    },
    [loadLinkedChildren],
  );

  useEffect(() => {
    if (hasTestOverride) return;
    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        if (data.session?.user) {
          await loadUserProfile(data.session.user);
        } else {
          setProfile(null);
          setLinkedChildren([]);
        }
        if (mounted) setLoading(false);
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange(
      async (_event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession ?? null);
        if (nextSession?.user) {
          await loadUserProfile(nextSession.user);
        } else {
          setProfile(null);
          setLinkedChildren([]);
        }
        setLoading(false);
      },
    );

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [hasTestOverride, loadUserProfile]);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes("invalid login credentials")) {
          return "Incorrect email or password. Please check your details and try again.";
        }
        if (msg.includes("email not confirmed")) {
          return "Please confirm your email address using the link sent to your inbox, then sign in.";
        }
        return toFriendlyError(error.message);
      }
      if (data.user) {
        await loadUserProfile(data.user);
      }
      setSignInModalOpen(false);
      return null;
    },
    [loadUserProfile],
  );

  const validateVoucherCode = useCallback(
    async (
      rawCode: string,
    ): Promise<{
      info: VerifiedVoucherInfo | null;
      error: string | null;
    }> => {
      const clean = rawCode.trim().toUpperCase();
      if (!clean) {
        return { info: null, error: "Please enter your activation code." };
      }
      try {
        const { data, error } = await supabase.rpc("validate_voucher_code", {
          p_code: clean,
          p_expected_prefix: BRAND.voucherPrefix,
        });
        if (error) {
          return { info: null, error: toFriendlyError(error.message) };
        }
        const rows = Array.isArray(data)
          ? (data as Array<Record<string, unknown>>)
          : [];
        if (rows.length === 0) {
          return {
            info: null,
            error: "No active voucher found for that code. Double-check and try again.",
          };
        }
        const row = rows[0];
        const valid = Boolean(row.out_valid);
        const err = row.out_error ? String(row.out_error) : null;
        if (!valid || err) {
          return {
            info: null,
            error: err || "This code is invalid, revoked, or already used.",
          };
        }
        const rawType = String(row.out_voucher_type ?? "school").toLowerCase();
        return {
          info: {
            code: clean,
            type: rawType === "academia" ? "academia" : "school",
            role: String(row.out_role ?? "student"),
            schoolId: row.out_school_id ? String(row.out_school_id) : null,
            schoolName: row.out_school_name
              ? String(row.out_school_name)
              : BRAND.fullName,
            premiumTier: String(row.out_premium_tier ?? "gold"),
          },
          error: null,
        };
      } catch {
        return {
          info: null,
          error: "Could not verify the code right now. Check your internet connection.",
        };
      }
    },
    [],
  );

  const signUpWithPassword = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      classLevel?: string;
      voucherCode?: string;
      verifiedVoucher?: VerifiedVoucherInfo | null;
    }): Promise<{
      error: string | null;
      requiresEmailConfirmation?: boolean;
    }> => {
      const cleanName = payload.name.trim();
      const cleanEmail = payload.email.trim().toLowerCase();
      const cleanClass = (payload.classLevel ?? "").trim();
      const cleanVoucher = (
        payload.verifiedVoucher?.code ??
        payload.voucherCode ??
        ""
      )
        .trim()
        .toUpperCase();

      let signedInUser: User | null = null;
      let hasSession = false;

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: payload.password,
        options: {
          data: {
            name: cleanName,
            full_name: cleanName,
            class_level: cleanClass || undefined,
            school_id: DEFAULT_INSTITUTION_ID,
          },
        },
      });

      const isAlreadyExistsError =
        Boolean(error) &&
        (error!.message.toLowerCase().includes("already registered") ||
          error!.message.toLowerCase().includes("already exists") ||
          error!.status === 422);

      const isEmptyIdentitiesDuplicate =
        !error &&
        Boolean(data.user) &&
        Array.isArray(data.user?.identities) &&
        data.user!.identities.length === 0;

      if (isAlreadyExistsError || isEmptyIdentitiesDuplicate) {
        // Self-healing resume (same pattern as the mobile app):
        // If a previous signup dropped mid-network, verify ownership and resume activation.
        const resume = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: payload.password,
        });
        if (resume.error || !resume.data.user) {
          return {
            error:
              "An account with this email already exists. Switch to Sign In with your password or use a different email.",
          };
        }
        signedInUser = resume.data.user;
        hasSession = Boolean(resume.data.session);
      } else if (error) {
        return { error: toFriendlyError(error.message) };
      } else {
        signedInUser = data.user;
        hasSession = Boolean(data.session);
      }

      if (!signedInUser) {
        return { error: "Account creation failed. Please try again." };
      }

      if (!hasSession) {
        return { error: null, requiresEmailConfirmation: true };
      }

      // Self-heal profile row via atomic RPC (safe on retries)
      try {
        await supabase.rpc("ensure_user_profile", { p_name: cleanName });
      } catch {
        // Ignore if RPC is unavailable
      }

      // Redeem school or platform voucher (folding class level into school redemption)
      let voucherWarning: string | null = null;
      if (cleanVoucher) {
        const isSchoolCode =
          payload.verifiedVoucher?.type === "school" ||
          cleanVoucher.startsWith(`${BRAND.voucherPrefix}-`);

        if (isSchoolCode) {
          const schoolRes = await supabase.rpc("redeem_school_voucher", {
            p_code: cleanVoucher,
            p_expected_prefix: BRAND.voucherPrefix,
            p_class_level: cleanClass || null,
          });
          if (schoolRes.error) {
            const fallback = await supabase.rpc("redeem_academia_voucher", {
              p_code: cleanVoucher,
              p_expected_prefix: BRAND.voucherPrefix,
            });
            if (fallback.error) voucherWarning = schoolRes.error.message;
          }
        } else if (cleanVoucher.startsWith("ACPR-")) {
          const { error: vErr } = await supabase.rpc(
            "redeem_academia_premium_voucher",
            { p_code: cleanVoucher },
          );
          if (vErr) voucherWarning = vErr.message;
        } else {
          const primary = await supabase.rpc("redeem_academia_voucher", {
            p_code: cleanVoucher,
            p_expected_prefix: BRAND.voucherPrefix,
          });
          if (primary.error) {
            const fallback = await supabase.rpc(
              "redeem_academia_premium_voucher",
              { p_code: cleanVoucher },
            );
            if (fallback.error) voucherWarning = primary.error.message;
          }
        }
      }

      // Persist friendly name, optional class level, and default school association
      try {
        const patch: Record<string, unknown> = { name: cleanName };
        if (cleanClass) patch.class_level = cleanClass;
        if (!cleanVoucher) {
          patch.institution_id = DEFAULT_INSTITUTION_ID;
          patch.school_name = BRAND.fullName;
        }
        await supabase.from("users").update(patch).eq("id", signedInUser.id);
      } catch {
        // Non-blocking if RLS restricts direct institution updates
      }

      try {
        localStorage.setItem(
          `ladybird_welcome_pending_${signedInUser.id}`,
          "1",
        );
      } catch {
        // ignore storage errors
      }

      await loadUserProfile(signedInUser);
      if (voucherWarning) {
        return {
          error: `Account created and signed in, but the voucher could not be applied: ${toFriendlyError(voucherWarning)}`,
        };
      }

      setSignInModalOpen(false);
      return { error: null };
    },
    [loadUserProfile],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setLinkedChildren([]);
    setActiveChildIdState(null);
    setSelectedSchoolIdState(null);
    try {
      sessionStorage.removeItem("portal-active-child");
      sessionStorage.removeItem("portal-selected-school");
    } catch {
      // ignore
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session?.user) {
      await loadUserProfile(session.user);
    }
  }, [session, loadUserProfile]);

  const updateProfilePhoto = useCallback(
    async (
      file: File,
    ): Promise<{ url: string | null; error: string | null }> => {
      if (!session?.user) {
        return { url: null, error: "Please sign in first." };
      }
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `avatars/${session.user.id}/avatar_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from(APP_CONTENT_BUCKET)
        .upload(path, file, {
          upsert: true,
          contentType: file.type || "image/jpeg",
        });
      if (upErr) return { url: null, error: upErr.message };

      const { data: pub } = supabase.storage
        .from(APP_CONTENT_BUCKET)
        .getPublicUrl(path);
      const photoUrl = pub.publicUrl;

      const { data: updated, error: dbErr } = await supabase
        .from("users")
        .update({ photo_url: photoUrl })
        .eq("id", session.user.id)
        .select("id, photo_url");

      if (dbErr) {
        return {
          url: null,
          error: `Failed to save profile photo: ${dbErr.message}`,
        };
      }
      if (!updated || updated.length === 0) {
        return {
          url: null,
          error:
            "Could not update your user record (database permission rejected the update).",
        };
      }

      await supabase.auth.updateUser({
        data: { photo_url: photoUrl, avatar_url: photoUrl },
      });

      setProfile((prev) => (prev ? { ...prev, photo_url: photoUrl } : prev));
      return { url: photoUrl, error: null };
    },
    [session],
  );

  const updateProfileFields = useCallback(
    async (patch: {
      name?: string;
      class_level?: string;
      bio?: string;
    }): Promise<{ error: string | null }> => {
      if (!session?.user) return { error: "Please sign in first." };
      const clean: Record<string, unknown> = {};
      if (patch.name !== undefined) clean.name = patch.name.trim();
      if (patch.class_level !== undefined)
        clean.class_level = patch.class_level.trim();
      if (patch.bio !== undefined) clean.bio = patch.bio.trim();

      const { data: updated, error } = await supabase
        .from("users")
        .update(clean)
        .eq("id", session.user.id)
        .select("id");

      if (error) return { error: error.message };
      if (!updated || updated.length === 0) {
        return {
          error: "Profile update was rejected by database permissions.",
        };
      }

      await loadUserProfile(session.user);
      return { error: null };
    },
    [session, loadUserProfile],
  );

  const value = useMemo<AuthContextValue>(() => {
    const role: UserRole = profile?.role ?? "guest";
    const signedIn = Boolean(session?.user);
    const isSuperAdmin = role === "super_admin";
    const isParent = role === "parent";
    const isStudent = role === "student";
    const isTeacher = role === "lecturer" || role === "department_admin";

    const activeChild =
      isParent && linkedChildren.length > 0
        ? (linkedChildren.find((c) => c.student_id === activeChildId) ??
          linkedChildren[0])
        : null;

    // Strict per-website tenant isolation:
    // Dedicated school portals (e.g. ladybird-web) are ALWAYS scoped to their own
    // institution (DEFAULT_INSTITUTION_ID) so a multi-school or Super Admin account
    // never accidentally loads another school's (e.g. CFPMI's) class list or records.
    const effectiveSchoolId =
      BRAND.id !== "academia"
        ? DEFAULT_INSTITUTION_ID
        : resolveSchoolId(
            isSuperAdmin
              ? (selectedSchoolId ?? profile?.institution_id)
              : isParent
                ? (activeChild?.institution_id ?? profile?.institution_id)
                : profile?.institution_id,
          );

    const can = (permission: AppPermission) => hasPermission(role, permission);
    const canTeach = can("record_marks");
    const authorizedClasses = getAuthorizedClasses(profile);

    return {
      session,
      user: session?.user ?? null,
      profile,
      role,
      effectiveSchoolId,
      selectedSchoolId: isSuperAdmin ? selectedSchoolId : null,
      setSelectedSchoolId,
      linkedChildren,
      activeChild,
      setActiveChildId,
      authorizedClasses,
      can,
      loading,
      isSignedIn: signedIn,
      isAuthenticated: signedIn,
      isParent,
      isStudent,
      isTeacher,
      canManageLibrary: can("manage_library"),
      canTeach,
      canAccessAdmin:
        BRAND.id === "academia" ? can("platform_admin") : can("school_admin"),
      isSuperAdmin,
      signInModalOpen,
      signInModalMode,
      openSignInModal: () => {
        setSignInModalMode("signin");
        setSignInModalOpen(true);
      },
      openSignUpModal: () => {
        setSignInModalMode("signup");
        setSignInModalOpen(true);
      },
      closeSignInModal: () => setSignInModalOpen(false),
      signInWithPassword,
      validateVoucherCode,
      signUpWithPassword,
      signOut,
      refreshProfile,
      updateProfilePhoto,
      updateProfileFields,
    };
  }, [
    session,
    profile,
    selectedSchoolId,
    setSelectedSchoolId,
    linkedChildren,
    activeChildId,
    setActiveChildId,
    loading,
    signInModalOpen,
    signInModalMode,
    signInWithPassword,
    validateVoucherCode,
    signUpWithPassword,
    signOut,
    refreshProfile,
    updateProfilePhoto,
    updateProfileFields,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return {
      session: null,
      user: null,
      profile: null,
      role: "guest",
      effectiveSchoolId: DEFAULT_INSTITUTION_ID,
      selectedSchoolId: null,
      setSelectedSchoolId: () => {},
      linkedChildren: [],
      activeChild: null,
      setActiveChildId: () => {},
      authorizedClasses: [],
      can: (p) => hasPermission("guest", p),
      loading: false,
      isSignedIn: false,
      isAuthenticated: false,
      isParent: false,
      isStudent: false,
      isTeacher: false,
      canManageLibrary: false,
      canTeach: false,
      canAccessAdmin: false,
      isSuperAdmin: false,
      signInModalOpen: false,
      signInModalMode: "signin",
      openSignInModal: () => {},
      openSignUpModal: () => {},
      closeSignInModal: () => {},
      signInWithPassword: async () => "AuthProvider not mounted",
      validateVoucherCode: async () => ({
        info: null,
        error: "AuthProvider not mounted",
      }),
      signUpWithPassword: async () => ({ error: "AuthProvider not mounted" }),
      signOut: async () => {},
      refreshProfile: async () => {},
      updateProfilePhoto: async () => ({
        url: null,
        error: "AuthProvider not mounted",
      }),
      updateProfileFields: async () => ({ error: "AuthProvider not mounted" }),
    };
  }
  return ctx;
}
