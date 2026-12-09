import { useCallback, useEffect, useMemo, useState } from "react";
import { AppIcon } from "../components/icons/NavIcons";
import { useAuth } from "../context/AuthContext";
import {
  createCourseWithLesson,
  extractDeltaText,
  fetchCourseLessons,
  fetchCourses,
  fetchRecentCourseIds,
  recordCourseView,
  type CourseLessonRecord,
  type CourseRecord,
} from "../api/learningApi";

export function CoursesPage() {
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
  const [selectedLevel, setSelectedLevel] = useState<string>("All");

  // Active course reader modal
  const [activeCourse, setActiveCourse] = useState<CourseRecord | null>(null);
  const [lessons, setLessons] = useState<CourseLessonRecord[]>([]);
  const [lessonsLoading, setLessonsLoading] = useState(false);
  const [activeLessonIdx, setActiveLessonIdx] = useState(0);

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

  const openCourse = async (course: CourseRecord) => {
    setActiveCourse(course);
    setActiveLessonIdx(0);
    setLessons([]);
    setLessonsLoading(true);
    if (user?.id) {
      void recordCourseView(course.id, user.id);
    }
    const res = await fetchCourseLessons(course.id);
    setLessons(res.data);
    setLessonsLoading(false);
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

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      if (selectedLevel !== "All" && c.level !== selectedLevel) return false;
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
  }, [courses, selectedLevel, search]);

  const recentCourses = useMemo(() => {
    const byId = new Map(courses.map((c) => [c.id, c]));
    return recentIds
      .map((id) => byId.get(id))
      .filter((c): c is CourseRecord => Boolean(c));
  }, [courses, recentIds]);

  const activeLesson = lessons[activeLessonIdx] ?? null;

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-6 px-4 py-5 sm:px-7">
      {/* Search Bar + Create Course CTA */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-[240px] flex-1 items-center gap-2.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3.5 py-2.5 shadow-xs focus-within:border-[var(--color-primary)]">
          <AppIcon
            name="search"
            size={17}
            className="text-[var(--color-muted)]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search published courses, topics, subjects…"
            className="w-full bg-transparent text-[13px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)]"
          />
        </div>
        {canTeach && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[12px] px-4 py-2.5 text-[12.5px] font-bold"
            style={{
              backgroundColor: "var(--color-shell-accent)",
              color: "var(--color-shell-accent-ink)",
            }}
          >
            <AppIcon name="plus" size={15} />
            <span>Create Course</span>
          </button>
        )}
      </div>

      {/* Education Level Filter Tiles (live counts from Supabase) */}
      {levels.length > 0 && (
        <section>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            <button
              type="button"
              onClick={() => setSelectedLevel("All")}
              className="flex flex-col items-center rounded-[16px] border bg-[var(--color-surf)] p-3.5 text-center shadow-[var(--shadow-sm)] transition-colors"
              style={{
                borderColor:
                  selectedLevel === "All"
                    ? "var(--color-primary)"
                    : "var(--color-border)",
              }}
            >
              <span
                className="flex h-11 w-full max-w-[84px] items-center justify-center rounded-[12px] text-[16px] font-semibold text-white"
                style={{ backgroundColor: "var(--color-brand-bar)" }}
              >
                ALL
              </span>
              <span className="mt-2.5 line-clamp-1 text-[12px] font-bold text-[var(--color-txt)]">
                All Levels
              </span>
              <span className="mt-0.5 text-[10.5px] text-[var(--color-txt-2)]">
                {courses.length} course{courses.length === 1 ? "" : "s"}
              </span>
            </button>
            {levels.slice(0, 9).map((lvl) => {
              const count = courses.filter((c) => c.level === lvl).length;
              const active = selectedLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSelectedLevel(active ? "All" : lvl)}
                  className="flex flex-col items-start rounded-[12px] border bg-[var(--color-surf)] p-4 text-left shadow-[var(--shadow-sm)] transition-colors hover:bg-[var(--color-surf-2)]/50"
                  style={{
                    borderColor: active
                      ? "var(--color-shell-accent)"
                      : "var(--color-border)",
                  }}
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf-2)] font-mono-num text-[13px] font-medium text-[var(--color-txt)]">
                    {lvl.charAt(0).toUpperCase()}
                  </span>
                  <span className="mt-3 line-clamp-1 text-[13px] font-medium text-[var(--color-txt)]">
                    {lvl}
                  </span>
                  <span className="mt-0.5 font-mono-num text-[11.5px] text-[var(--color-txt-2)]">
                    {count} course{count === 1 ? "" : "s"}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {error && (
        <div className="rounded-[12px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-4 py-3 text-[12.5px] font-semibold text-[var(--color-red)]">
          {error}
        </div>
      )}

      {/* Published Courses Grid */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-4 w-1 rounded-full bg-[var(--color-primary)]" />
            <h2 className="text-[15px] font-semibold text-[var(--color-txt)]">
              {selectedLevel === "All"
                ? "Published Courses"
                : `${selectedLevel} Courses`}
            </h2>
          </div>
          <span className="text-[12px] font-semibold text-[var(--color-txt-2)]">
            {filteredCourses.length} available
          </span>
        </div>

        {loading ? (
          <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
            Loading courses from Supabase…
          </div>
        ) : filteredCourses.length === 0 ? (
          <div className="rounded-[16px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf)] p-8 text-center text-[12.5px] text-[var(--color-txt-2)]">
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
                  <span className="w-fit rounded-md bg-[var(--color-primary-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-primary)]">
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

      {/* Course Lesson Reader Modal */}
      {activeCourse && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
          onClick={() => setActiveCourse(null)}
        >
          <div
            className="flex h-[88vh] w-full max-w-[1000px] flex-col overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 bg-[var(--color-brand-bar)] px-5 py-3.5 text-white">
              <div className="min-w-0">
                <span className="rounded bg-white/15 px-2 py-0.5 text-[10px] font-bold text-[var(--color-brand-bar-accent)]">
                  {activeCourse.level} • {activeCourse.category}
                </span>
                <h3 className="mt-1 truncate text-[16px] font-semibold">
                  {activeCourse.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveCourse(null)}
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"
              >
                <AppIcon name="x" size={18} />
              </button>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-12">
              <div className="overflow-y-auto border-b border-[var(--color-border)] bg-[var(--color-surf-2)] p-3 md:col-span-4 md:border-r md:border-b-0">
                <div className="mb-2 text-[11px] font-semibold text-[var(--color-txt-2)]">
                  Lessons ({lessons.length})
                </div>
                {lessonsLoading ? (
                  <p className="text-[12px] text-[var(--color-txt-2)]">
                    Loading lessons…
                  </p>
                ) : lessons.length === 0 ? (
                  <p className="text-[12px] text-[var(--color-txt-2)]">
                    No separate lessons attached — see course overview on the
                    right.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {lessons.map((l, idx) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setActiveLessonIdx(idx)}
                        className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-[12px] font-semibold"
                        style={
                          idx === activeLessonIdx
                            ? {
                                backgroundColor: "var(--color-btn-primary)",
                                color: "var(--color-btn-primary-ink)",
                              }
                            : {
                                backgroundColor: "var(--color-surf)",
                                color: "var(--color-txt)",
                              }
                        }
                      >
                        <span className="font-mono text-[10.5px] opacity-75">
                          {idx + 1}.
                        </span>
                        <span className="truncate">{l.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="overflow-y-auto p-5 md:col-span-8">
                {activeLesson ? (
                  <>
                    <h4 className="text-[17px] font-semibold text-[var(--color-txt)]">
                      {activeLesson.title}
                    </h4>
                    {activeLesson.video_url && (
                      <video
                        src={activeLesson.video_url}
                        controls
                        controlsList="nodownload"
                        disablePictureInPicture
                        onContextMenu={(e) => e.preventDefault()}
                        className="mt-3 max-h-[320px] w-full rounded-xl bg-black"
                      />
                    )}
                    <div className="mt-4 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[var(--color-txt)]">
                      {extractDeltaText(activeLesson.body_delta) ||
                        activeCourse.description ||
                        "Lesson content is empty."}
                    </div>
                  </>
                ) : (
                  <div>
                    <h4 className="text-[16px] font-semibold text-[var(--color-txt)]">
                      Course Overview
                    </h4>
                    <p className="mt-2 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[var(--color-txt-2)]">
                      {activeCourse.description || "No description provided."}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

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
            className="w-full max-w-[560px] space-y-3 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-2xl"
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
