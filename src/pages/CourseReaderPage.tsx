import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AppIcon } from "../components/icons/NavIcons";
import { useAuth } from "../context/AuthContext";
import {
  extractDeltaText,
  fetchCourseById,
  fetchCourseLessons,
  recordCourseView,
  type CourseLessonRecord,
  type CourseRecord,
} from "../api/learningApi";
import { parseArticleContent, type InlineRun } from "../lib/articleContent";

function renderRuns(runs: InlineRun[]) {
  return runs.map((run, idx) => {
    let node: React.ReactNode = run.text;
    if (run.code) {
      node = (
        <code className="rounded bg-[var(--color-surf-2)] px-1.5 py-0.5 font-mono text-[13px]">
          {node}
        </code>
      );
    }
    if (run.bold) node = <strong>{node}</strong>;
    if (run.italic) node = <em>{node}</em>;
    if (run.underline) node = <u>{node}</u>;
    if (run.strike) node = <s>{node}</s>;
    if (run.link) {
      node = (
        <a
          href={run.link}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[var(--color-primary)] underline"
        >
          {node}
        </a>
      );
    }
    return <span key={idx}>{node}</span>;
  });
}

export function CourseReaderPage() {
  const { courseId = "" } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [course, setCourse] = useState<CourseRecord | null>(null);
  const [lessons, setLessons] = useState<CourseLessonRecord[]>([]);
  const [activeLessonIdx, setActiveLessonIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void Promise.all([
      fetchCourseById(courseId),
      fetchCourseLessons(courseId),
    ])
      .then(([cRes, lRes]) => {
        if (!active) return;
        if (cRes.error || !cRes.data) {
          setError(cRes.error ?? "Course not found.");
          setLoading(false);
          return;
        }
        setCourse(cRes.data);
        setLessons(lRes.data);
        setActiveLessonIdx(0);
        setLoading(false);
        if (user?.id) {
          void recordCourseView(cRes.data.id, user.id);
        }
      })
      .catch(() => {
        if (active) {
          setError("Unable to load course right now. Check your connection.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [courseId, user?.id]);

  const currentLesson = lessons[activeLessonIdx] ?? null;
  const lessonParagraphs = useMemo(() => {
    if (!currentLesson) return [];
    const plain = extractDeltaText(currentLesson.body_delta);
    return parseArticleContent(currentLesson.body_delta, plain);
  }, [currentLesson]);

  const handleCopyShareLink = async () => {
    const url = `${window.location.origin}/courses/${courseId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[820px] px-4 py-12 text-center text-[13px] text-[var(--color-txt-2)]">
        Loading course…
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="mx-auto max-w-[680px] px-4 py-14 text-center">
        <h1 className="text-lg font-bold text-[var(--color-txt)]">
          Course Not Available
        </h1>
        <p className="mt-2 text-[13px] text-[var(--color-txt-2)]">
          {error ?? "This course could not be loaded."}
        </p>
        <Link
          to="/courses"
          className="mt-5 inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-[12.5px] font-bold no-underline"
          style={{
            backgroundColor: "var(--color-btn-primary)",
            color: "var(--color-btn-primary-ink)",
          }}
        >
          ← Back to Courses
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[860px] px-4 py-6 sm:px-8">
      {/* Top Back + Share Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold">
          <button
            type="button"
            onClick={() =>
              navigate(
                `/courses?level=${encodeURIComponent(course.level)}&subject=${encodeURIComponent(course.category)}`,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[var(--color-txt)] hover:border-[var(--color-primary)]"
          >
            <AppIcon name="chevronLeft" size={14} />
            <span>Back to {course.category}</span>
          </button>
          <span className="text-[var(--color-muted)]">·</span>
          <span className="text-[var(--color-txt-2)]">{course.level}</span>
        </div>

        <button
          type="button"
          onClick={() => void handleCopyShareLink()}
          className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1.5 text-[12px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]"
        >
          <AppIcon name="externalLink" size={13} />
          <span>{copied ? "Link Copied!" : "Share Course Link"}</span>
        </button>
      </div>

      {/* Full Editorial Course Reading Surface (matches ArticleReaderPage) */}
      <article className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-sm)]">
        {course.cover_image_url && (
          <div className="h-56 w-full overflow-hidden border-b border-[var(--color-border)] sm:h-72">
            <img
              src={course.cover_image_url}
              alt={course.title}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        <div className="p-6 sm:p-10">
          <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
            <span>{course.level}</span>
            <span>·</span>
            <span>{course.category}</span>
            <span>·</span>
            <span>{course.difficulty}</span>
          </div>

          <h1 className="mt-2.5 font-display text-[28px] font-semibold leading-tight tracking-[-0.02em] text-[var(--color-txt)] sm:text-[34px]">
            {course.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-4 border-b border-[var(--color-border)] pb-5 text-[12.5px] text-[var(--color-txt-2)]">
            <span>By {course.creator_name}</span>
            <span>·</span>
            <span>{lessons.length} {lessons.length === 1 ? "Lesson" : "Lessons"}</span>
            {course.enrolled_count > 0 && (
              <>
                <span>·</span>
                <span>{course.enrolled_count} Enrolled</span>
              </>
            )}
          </div>

          {course.description && (
            <p className="mt-5 text-[15px] leading-relaxed text-[var(--color-txt-2)]">
              {course.description}
            </p>
          )}

          {/* Lesson Selector Strip */}
          {lessons.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2 border-b border-[var(--color-border)] pb-5">
              {lessons.map((l, idx) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setActiveLessonIdx(idx)}
                  className="rounded-[9px] px-3 py-1.5 text-[12px] font-bold transition-colors"
                  style={
                    idx === activeLessonIdx
                      ? {
                          backgroundColor: "var(--color-btn-primary)",
                          color: "var(--color-btn-primary-ink)",
                        }
                      : {
                          backgroundColor: "var(--color-surf-2)",
                          color: "var(--color-txt-2)",
                        }
                  }
                >
                  {idx + 1}. {l.title}
                </button>
              ))}
            </div>
          )}

          {/* Active Lesson Body */}
          {currentLesson ? (
            <div className="mt-7 space-y-5">
              <h2 className="text-[20px] font-bold text-[var(--color-txt)]">
                {currentLesson.title}
              </h2>

              {currentLesson.cover_image_url && (
                <img
                  src={currentLesson.cover_image_url}
                  alt={currentLesson.title}
                  className="max-h-96 w-full rounded-[12px] object-cover"
                />
              )}

              {currentLesson.video_url && (
                <div className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-black">
                  <video
                    controls
                    src={currentLesson.video_url}
                    className="aspect-video w-full"
                  />
                </div>
              )}

              <div className="space-y-4 text-[16px] leading-[1.75] text-[var(--color-txt)]">
                {lessonParagraphs.length === 0 ? (
                  <p className="text-[14px] text-[var(--color-muted)]">
                    No written content for this lesson yet.
                  </p>
                ) : (
                  lessonParagraphs.map((blk, bi) => {
                    if (blk.type === "heading") {
                      return (
                        <h3
                          key={bi}
                          className="pt-3 text-[19px] font-bold text-[var(--color-txt)]"
                        >
                          {renderRuns(blk.runs)}
                        </h3>
                      );
                    }
                    if (blk.type === "blockquote") {
                      return (
                        <blockquote
                          key={bi}
                          className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/60 px-5 py-3.5 italic text-[var(--color-txt-2)]"
                        >
                          {renderRuns(blk.runs)}
                        </blockquote>
                      );
                    }
                    if (blk.type === "list") {
                      const ListTag = blk.ordered ? "ol" : "ul";
                      return (
                        <ListTag
                          key={bi}
                          className={`${blk.ordered ? "list-decimal" : "list-disc"} space-y-1.5 pl-6`}
                        >
                          {blk.items.map((li, ii) => (
                            <li key={ii}>{renderRuns(li)}</li>
                          ))}
                        </ListTag>
                      );
                    }
                    if (blk.type === "code") {
                      return (
                        <pre
                          key={bi}
                          className="overflow-x-auto rounded-[10px] bg-[var(--color-surf-2)] p-3 font-mono text-[13px]"
                        >
                          <code>{blk.code}</code>
                        </pre>
                      );
                    }
                    if (blk.type === "divider") {
                      return (
                        <hr
                          key={bi}
                          className="my-4 border-[var(--color-border)]"
                        />
                      );
                    }
                    if (blk.type === "image") {
                      return (
                        <figure key={bi}>
                          <img
                            src={blk.url}
                            alt={blk.caption || currentLesson.title}
                            className="max-h-96 rounded-[12px] object-contain"
                          />
                          {blk.caption && (
                            <figcaption className="mt-1 text-[12px] text-[var(--color-muted)]">
                              {blk.caption}
                            </figcaption>
                          )}
                        </figure>
                      );
                    }
                    return (
                      <p key={bi} className="whitespace-pre-wrap">
                        {renderRuns(blk.runs)}
                      </p>
                    );
                  })
                )}
              </div>

              {/* Prev / Next Lesson Footer */}
              {lessons.length > 1 && (
                <div className="mt-8 flex items-center justify-between border-t border-[var(--color-border)] pt-5">
                  <button
                    type="button"
                    disabled={activeLessonIdx <= 0}
                    onClick={() => setActiveLessonIdx((i) => Math.max(0, i - 1))}
                    className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 py-2 text-[12px] font-bold disabled:opacity-40"
                  >
                    ← Previous Lesson
                  </button>
                  <button
                    type="button"
                    disabled={activeLessonIdx >= lessons.length - 1}
                    onClick={() =>
                      setActiveLessonIdx((i) =>
                        Math.min(lessons.length - 1, i + 1),
                      )
                    }
                    className="rounded-[9px] px-3.5 py-2 text-[12px] font-bold disabled:opacity-40"
                    style={{
                      backgroundColor: "var(--color-btn-primary)",
                      color: "var(--color-btn-primary-ink)",
                    }}
                  >
                    Next Lesson →
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-6 rounded-[12px] border border-dashed border-[var(--color-border)] p-8 text-center text-[13px] text-[var(--color-muted)]">
              No lessons have been published in this course yet.
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
