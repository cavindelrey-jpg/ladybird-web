import { useCallback, useEffect, useMemo, useState } from "react";
import { StudentManagerPanel } from "../components/school/StudentManagerPanel";
import { useAuth } from "../context/AuthContext";
import {
  fetchSchoolClasses,
  fetchSchoolStudents,
  type SchoolClassRecord,
  type StudentRosterRecord,
} from "../api/schoolApi";
import { toFriendlyError } from "../lib/friendlyError";

export function ClassListsPage() {
  const {
    isAuthenticated,
    loading: authLoading,
    user,
    effectiveSchoolId,
    authorizedClasses,
    can,
  } = useAuth();

  const canManageClasses = can("manage_school_config");
  const canManageStudents = can("manage_students");

  const [classes, setClasses] = useState<SchoolClassRecord[]>([]);
  const [students, setStudents] = useState<StudentRosterRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ tone: "ok" | "err"; text: string } | null>(
    null,
  );

  const loadAll = useCallback(async () => {
    if (authLoading || !isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [cls, stuRes] = await Promise.all([
      fetchSchoolClasses(effectiveSchoolId),
      fetchSchoolStudents(effectiveSchoolId),
    ]);
    setClasses(cls);
    setStudents(stuRes.data);
    if (stuRes.error) {
      setToast({ tone: "err", text: toFriendlyError(stuRes.error) });
    }
    setLoading(false);
  }, [authLoading, isAuthenticated, effectiveSchoolId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const visibleClasses = useMemo(() => {
    if (authorizedClasses === null) return classes;
    const allowed = new Set(authorizedClasses.map((c) => c.toLowerCase()));
    return classes.filter((c) => allowed.has(c.name.toLowerCase()));
  }, [classes, authorizedClasses]);

  const visibleStudents = useMemo(() => {
    if (authorizedClasses === null) return students;
    const allowed = new Set(authorizedClasses.map((c) => c.toLowerCase()));
    return students.filter((s) => allowed.has(s.class_level.toLowerCase()));
  }, [students, authorizedClasses]);

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
      {toast && (
        <div
          className="flex items-center justify-between rounded-[12px] border px-4 py-2.5 text-[12.5px] font-semibold"
          style={
            toast.tone === "ok"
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
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 font-bold"
          >
            ×
          </button>
        </div>
      )}

      {effectiveSchoolId && (
        <StudentManagerPanel
          schoolId={effectiveSchoolId}
          actorUserId={user?.id ?? null}
          canManageClasses={canManageClasses}
          canManageStudents={canManageStudents}
          classes={visibleClasses}
          students={visibleStudents}
          loading={loading}
          onRefresh={loadAll}
          onNotify={(tone, text) => setToast({ tone, text })}
        />
      )}
    </div>
  );
}
