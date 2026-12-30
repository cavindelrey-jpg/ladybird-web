import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AppIcon } from "../components/icons/NavIcons";
import { useAuth } from "../context/AuthContext";
import {
  createCourseWithLesson,
  fetchCourses,
  fetchRecentCourseIds,
  type CourseRecord,
} from "../api/learningApi";

export function CoursesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedLevel = searchParams.get("level") || null;
  const selectedSubject = searchParams.get("subject") || null;

  const {
    isAuthenticated,
    user,
    profile,
    canTeach,
    effectiveSchoolId,
    openSignInModal,
  } = useAuth();

  const [levels, setLevels] = useState<string[]>([]);
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");

  // Create course modal (staff/admins)
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createMsg, setCreateMsg] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftLevel, setDraftLevel] = useState("Vocational");
  const [draftCategory, setDraftCategory] = useState("Technical & Vocational");
  const [draftTopic, setDraftTopic] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftLessonTitle, setDraftLessonTitle] = useState("");
  const [draftLessonBody, setDraftLessonBody] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [res, rec] = await Promise.all([
      fetchCourses(),
      user?.id ? fetchRecentCourseIds(user.id) : Promise.resolve([]),
    ]);
    if (res.error) setError(res.error);
    setLevels(res.levels);
    setCourses(res.courses);
    setRecentIds(rec);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData, isAuthenticated]);

  const openCourse = (course: CourseRecord) => {
    navigate(`/courses/${course.id}`);
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) {
      openSignInModal();
      return;
    }
    if (!draftTitle.trim()) return;
    setCreateBusy(true);
    setCreateMsg(null);
    const res = await createCourseWithLesson({
      title: draftTitle,
      level: draftLevel,
      category: draftCategory,
      topic: draftTopic,
      description: draftDesc,
      firstLessonTitle: draftLessonTitle,
      firstLessonBody: draftLessonBody,
      creatorId: user.id,
      creatorName: profile.name,
      institutionId: effectiveSchoolId,
    });
    setCreateBusy(false);
    if (res.error) {
      setCreateMsg(res.error);
      return;
    }
    setCreateOpen(false);
    setDraftTitle("");
    setDraftTopic("");
    setDraftDesc("");
    setDraftLessonTitle("");
    setDraftLessonBody("");
    await loadData();
  };

  const subjectsInLevel = useMemo(() => {
    if (!selectedLevel) return [];
    const map = new Map<string, number>();
    for (const c of courses) {
      if (c.level !== selectedLevel) continue;
      const sub = c.category?.trim() || "General";
      map.set(sub, (map.get(sub) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [courses, selectedLevel]);

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      if (selectedLevel && c.level !== selectedLevel) return false;
      if (selectedSubject && (c.category?.trim() || "General") !== selectedSubject) {
        return false;
      }
      if (!q) return true;
      return [
        c.title,
        c.category,
        c.topic,
        c.level,
        c.description,
        c.creator_name,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [courses, selectedLevel, selectedSubject, search]);

  const recentCourses = useMemo(() => {
    const byId = new Map(courses.map((c) => [c.id, c]));
    return recentIds
      .map((id) => byId.get(id))
      .filter((c): c is CourseRecord => Boolean(c));
  }, [courses, recentIds]);

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-6 px-4 py-5 sm:px-6 sm:py-6">
      {/* Breadcrumb Navigation: Level 1 -> Level 2 -> Level 3 */}
      <nav
        aria-label="Course hierarchy"
        className="flex flex-wrap items-center gap-1.5 text-[12.5px] font-semibold"
      >
        {selectedLevel && (
          <button
            type="button"
            onClick={() => {
              if (selectedSubject) {
                setSearchParams({ level: selectedLevel });
              } else {
                setSearchParams({});
              }
            }}
            className="mr-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]"
          >
            ← Back
          </button>
        )}
        <button
          type="button"
          onClick={() => setSearchParams({})}
          className={`rounded-md px-1.5 py-0.5 ${
            !selectedLevel
              ? "bg-[var(--color-primary-bg)] text-[var(--color-primary)]"
              : "text-[var(--color-txt-2)] hover:text-[var(--color-txt)]"
          }`}
        >
          Courses
        </button>
        {selectedLevel && (
          <>
            <span className="text-[var(--color-muted)]">/</span>
            <button
              type="button"
              onClick={() => setSearchParams({ level: selectedLevel })}
              className={`rounded-md px-1.5 py-0.5 ${
                !selectedSubject
                  ? "bg-[var(--color-primary-bg)] text-[var(--color-primary)]"
                  : "text-[var(--color-txt-2)] hover:text-[var(--color-txt)]"
              }`}
            >
              {selectedLevel}
            </button>
          </>
        )}
        {selectedSubject && (
          <>
            <span className="text-[var(--color-muted)]">/</span>
            <span className="rounded-md bg-[var(--color-primary-bg)] px-1.5 py-0.5 text-[var(--color-primary)]">
              {selectedSubject}
            </span>
          </>
        )}
      </nav>

      {/* Search Bar + Create Course CTA */}
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--color-txt)] pb-4">
        <div className="flex min-w-[240px] flex-1 items-center gap-2.5 border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2 focus-within:border-[var(--color-primary)]">
          <AppIcon
            name="search"
            size={15}
            className="text-[var(--color-muted)]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search published courses, topics, subjects…"
            className="w-full bg-transparent text-[13.5px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)]"
          />
        </div>
        {canTeach && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 px-4 text-[12.5px] font-semibold transition-colors hover:bg-[var(--color-primary)]"
            style={{
              backgroundColor: "var(--color-btn-primary)",
              color: "var(--color-btn-primary-ink)",
            }}
          >
            <AppIcon name="plus" size={15} />
            <span>Create Course</span>
          </button>
        )}
      </div>

      {/* Level 1: Academic Levels (shown when no level is selected and not searching) */}
      {!selectedLevel && !search.trim() && levels.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="h-4 w-1 rounded-full bg-[var(--color-primary)]" />
            <h2 className="text-[15px] font-semibold text-[var(--color-txt)]">
              Academic Levels
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {levels.map((lvl) => {
              const lvlCourses = courses.filter((c) => c.level === lvl);
              const subjectCount = new Set(
                lvlCourses.map((c) => c.category?.trim() || "General"),
              ).size;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSearchParams({ level: lvl })}
                  onDoubleClick={() => setSearchParams({ level: lvl })}
                  className="group flex items-center gap-3.5 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 text-left shadow-[var(--shadow-sm)] transition-all hover:border-[var(--color-primary)]"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[var(--color-primary-bg)] text-[var(--color-primary)]">
                    <AppIcon name="folder" size={22} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14.5px] font-bold text-[var(--color-txt)] group-hover:text-[var(--color-primary)]">
                      {lvl}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
                      {subjectCount} {subjectCount === 1 ? "subject" : "subjects"} · {lvlCourses.length} {lvlCourses.length === 1 ? "course" : "courses"}
                    </div>
                  </div>
                  <AppIcon
                    name="chevronRight"
                    size={16}
                    className="shrink-0 text-[var(--color-muted)]"
                  />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Level 2: Subjects inside selected Academic Level */}
      {selectedLevel && !selectedSubject && !search.trim() && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="h-4 w-1 rounded-full bg-[var(--color-primary)]" />
            <h2 className="text-[15px] font-semibold text-[var(--color-txt)]">
              Subjects in {selectedLevel}
            </h2>
          </div>
          {subjectsInLevel.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
              No subjects found in {selectedLevel}.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
              {subjectsInLevel.map((sub) => (
                <button
                  key={sub.name}
                  type="button"
                  onClick={() =>
                    setSearchParams({ level: selectedLevel, subject: sub.name })
                  }
                  onDoubleClick={() =>
                    setSearchParams({ level: selectedLevel, subject: sub.name })
                  }
                  className="group flex items-center gap-3.5 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 text-left shadow-[var(--shadow-sm)] transition-all hover:border-[var(--color-primary)]"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-primary-bg)] text-[var(--color-primary)]">
                    <AppIcon name="bookOpen" size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-bold text-[var(--color-txt)] group-hover:text-[var(--color-primary)]">
                      {sub.name}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
                      {sub.count} {sub.count === 1 ? "course" : "courses"}
                    </div>
                  </div>
                  <AppIcon
                    name="chevronRight"
                    size={16}
                    className="shrink-0 text-[var(--color-muted)]"
                  />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {error && (
        <div className="rounded-[12px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-4 py-3 text-[12.5px] font-semibold text-[var(--color-red)]">
          {error}
        </div>
      )}

      {/* Published Courses / Level 3 Courses in Subject */}
      <section className={!selectedLevel || Boolean(selectedSubject) || Boolean(search.trim()) ? "" : "hidden"}>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-4 w-1 rounded-full bg-[var(--color-primary)]" />
            <h2 className="text-[15px] font-semibold text-[var(--color-txt)]">
              {selectedSubject
                ? `${selectedSubject} Courses`
                : "Published Courses"}
            </h2>
          </div>
          <span className="text-[12px] font-semibold text-[var(--color-txt-2)]">
            {filteredCourses.length} available
          </span>
        </div>

        {loading ? (
          <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
            Loading courses from Supabase…
          </div>
        ) : filteredCourses.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
            {isAuthenticated
              ? "No published courses match your filter yet."
              : "Sign in to browse and read live courses from the database."}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCourses.map((course) => (
              <button
                key={course.id}
                type="button"
                onClick={() => void openCourse(course)}
                className="flex flex-col overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] text-left shadow-[var(--shadow-sm)] transition-colors hover:border-[var(--color-primary)]/40"
              >
                <div
                  className="relative flex h-[112px] w-full items-end justify-between p-4 text-white"
                  style={
                    course.cover_image_url
                      ? {
                          background: `linear-gradient(to top, rgba(8,22,48,0.82), rgba(8,22,48,0.18)), url(${course.cover_image_url}) center/cover`,
                        }
                      : { backgroundColor: "var(--color-brand-bar)" }
                  }
                >
                  <span className="rounded-[6px] bg-black/35 px-2 py-0.5 text-[11px] font-medium">
                    {course.category}
                  </span>
                  <span className="rounded-[6px] bg-white/15 px-2 py-0.5 text-[11px] font-normal">
                    {course.difficulty}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-3.5">
                  <span className="w-fit rounded-md bg-[var(--color-primary-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-primary)]">
                    {course.level}
                  </span>
                  <h3 className="mt-2 line-clamp-2 text-[13.5px] font-bold leading-snug text-[var(--color-txt)]">
                    {course.title}
                  </h3>
                  {course.description && (
                    <p className="mt-1 line-clamp-2 text-[11.5px] text-[var(--color-txt-2)]">
                      {course.description}
                    </p>
                  )}
                  <p className="mt-auto pt-2.5 text-[11px] text-[var(--color-txt-2)]">
                    By {course.creator_name}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Recent Reads */}
      {recentCourses.length > 0 && (
        <section>
          <div className="mb-3 flex items-center gap-2">
            <span className="h-4 w-1 rounded-full bg-[var(--color-primary)]" />
            <h2 className="text-[15px] font-semibold text-[var(--color-txt)]">
              Continue Reading
            </h2>
          </div>
          <div className="flex flex-col gap-2.5">
            {recentCourses.map((course) => (
              <button
                key={course.id}
                type="button"
                onClick={() => void openCourse(course)}
                className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf)] p-3 text-left shadow-[var(--shadow-sm)] hover:border-[var(--color-primary)]/40"
              >
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-bold text-[var(--color-txt)]">
                    {course.title}
                  </div>
                  <div className="truncate text-[11.5px] text-[var(--color-txt-2)]">
                    {course.level} • {course.category} • {course.creator_name}
                  </div>
                </div>
                <AppIcon
                  name="chevronRight"
                  size={18}
                  className="shrink-0 text-[var(--color-muted)]"
                />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Course creation modal continues below */}

      {/* Create Course Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={(e) => void handleCreateCourse(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-lg)]"
          >
            <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
              Create &amp; Publish Course
            </h3>
            {createMsg && (
              <div className="rounded-lg bg-[var(--color-red-bg)] px-3 py-2 text-[12px] font-semibold text-[var(--color-red)]">
                {createMsg}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Course Title *"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                placeholder="Education Level (e.g. Vocational, A-Level)"
                value={draftLevel}
                onChange={(e) => setDraftLevel(e.target.value)}
                className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                placeholder="Subject / Category"
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value)}
                className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                placeholder="Topic"
                value={draftTopic}
                onChange={(e) => setDraftTopic(e.target.value)}
                className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Course description…"
              value={draftDesc}
              onChange={(e) => setDraftDesc(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <input
              placeholder="First Lesson Title (optional)"
              value={draftLessonTitle}
              onChange={(e) => setDraftLessonTitle(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <textarea
              rows={4}
              placeholder="First Lesson Notes / Content…"
              value={draftLessonBody}
              onChange={(e) => setDraftLessonBody(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createBusy}
                className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                style={{
              backgroundColor: "var(--color-shell-accent)",
              color: "var(--color-shell-accent-ink)",
            }}
              >
                {createBusy ? "Publishing…" : "Publish Course"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
