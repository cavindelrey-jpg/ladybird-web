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
import {
  hasMinRole,
  ROLE_RANK,
  type AppUserProfile,
  type TeachingAssignment,
  type UserRole,
} from "../types/models";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: AppUserProfile | null;
  role: UserRole;
  effectiveSchoolId: string;
  selectedSchoolId: string | null;
  setSelectedSchoolId: (schoolId: string | null) => void;
  loading: boolean;
  isSignedIn: boolean;
  isAuthenticated: boolean;
  canManageLibrary: boolean;
  canTeach: boolean;
  canAccessAdmin: boolean;
  isSuperAdmin: boolean;
  signInModalOpen: boolean;
  openSignInModal: () => void;
  closeSignInModal: () => void;
  signInWithPassword: (
    email: string,
    password: string,
  ) => Promise<string | null>;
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

function normalizeRole(raw: unknown): UserRole {
  const val = String(raw ?? "")
    .toLowerCase()
    .trim();
  if (
    val === "super_admin" ||
    val === "school_admin" ||
    val === "department_admin" ||
    val === "lecturer" ||
    val === "student"
  ) {
    return val;
  }
  if (val === "teacher" || val === "class_master" || val === "staff") {
    return "lecturer";
  }
  if (val === "admin" || val === "principal") {
    return "school_admin";
  }
  return "student";
}

function higherRole(a: UserRole, b: UserRole): UserRole {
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AppUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [selectedSchoolId, setSelectedSchoolIdState] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem("portal-selected-school") || null;
    } catch {
      return null;
    }
  });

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

  const loadUserProfile = useCallback(async (authUser: User) => {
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
            (fallbackEmail ? fallbackEmail.split("@")[0] : `${BRAND.appName} User`),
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
          created_at: new Date().toISOString(),
        });
        return;
      }

      let resolvedRole = normalizeRole(data.role);
      if (data.school_role) {
        resolvedRole = higherRole(
          resolvedRole,
          normalizeRole(data.school_role),
        );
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
        created_at: String(data.created_at ?? new Date().toISOString()),
      });
    } catch {
      setProfile({
        id: userId,
        email: fallbackEmail,
        name: fallbackEmail ? fallbackEmail.split("@")[0] : `${BRAND.appName} User`,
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
        created_at: new Date().toISOString(),
      });
    }
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        setSession(data.session ?? null);
        if (data.session?.user) {
          await loadUserProfile(data.session.user);
        } else {
          setProfile(null);
        }
        if (active) setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!active) return;
        setSession(nextSession);
        if (nextSession?.user) {
          void loadUserProfile(nextSession.user);
        } else {
          setProfile(null);
        }
      },
    );

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadUserProfile]);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) return error.message;
      if (data.user) {
        await loadUserProfile(data.user);
      }
      setSignInModalOpen(false);
      return null;
    },
    [loadUserProfile],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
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
        return {
          url: null,
          error: "You must be signed in to update your profile picture.",
        };
      }
      const ext =
        file.name
          .split(".")
          .pop()
          ?.toLowerCase()
          .replace(/[^a-z0-9]/g, "") || "jpg";
      const path = `avatars/${session.user.id}/${Date.now()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from(APP_CONTENT_BUCKET)
        .upload(path, file, {
          cacheControl: "3600",
          upsert: true,
          contentType: file.type || "image/jpeg",
        });

      if (uploadErr) {
        return {
          url: null,
          error: `Storage upload failed: ${uploadErr.message}`,
        };
      }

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
    const role = profile?.role ?? "guest";
    const signedIn = Boolean(session?.user);
    const effectiveSchoolId = resolveSchoolId(
      selectedSchoolId ?? profile?.institution_id,
    );
    const canTeach = hasMinRole(role, "lecturer");
    return {
      session,
      user: session?.user ?? null,
      profile,
      role,
      effectiveSchoolId,
      selectedSchoolId,
      setSelectedSchoolId,
      loading,
      isSignedIn: signedIn,
      isAuthenticated: signedIn,
      canManageLibrary: canTeach,
      canTeach,
      canAccessAdmin: hasMinRole(role, "school_admin"),
      isSuperAdmin: role === "super_admin",
      signInModalOpen,
      openSignInModal: () => setSignInModalOpen(true),
      closeSignInModal: () => setSignInModalOpen(false),
      signInWithPassword,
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
    loading,
    signInModalOpen,
    signInWithPassword,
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
      loading: false,
      isSignedIn: false,
      isAuthenticated: false,
      canManageLibrary: false,
      canTeach: false,
      canAccessAdmin: false,
      isSuperAdmin: false,
      signInModalOpen: false,
      openSignInModal: () => {},
      closeSignInModal: () => {},
      signInWithPassword: async () => "AuthProvider not mounted",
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
