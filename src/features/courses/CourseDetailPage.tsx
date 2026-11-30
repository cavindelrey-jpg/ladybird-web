import { Link, useParams } from 'react-router-dom';
import { useCourseDetail } from '../../hooks/useCourses';
import { useLessons } from '../../hooks/useLessons';
import { Breadcrumbs } from '../../components/layout/Breadcrumbs';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { EmptyState } from '../../components/feedback/EmptyState';

export function CourseDetailPage() {
  const { level = '', subject = '', topic = '', courseId = '' } = useParams();
  const { data: course, loading, error, reload } = useCourseDetail(courseId);
  const { data: lessons, loading: lessonsLoading } = useLessons(courseId);

  if (loading) return <LoadingSkeleton className="h-64 w-full" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!course) return null;

  const topicPath = `/courses/${encodeURIComponent(level)}/${encodeURIComponent(subject)}/${encodeURIComponent(topic)}`;

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[
          { label: 'Courses', to: '/courses' },
          { label: level, to: `/courses/${encodeURIComponent(level)}` },
          { label: subject, to: `/courses/${encodeURIComponent(level)}/${encodeURIComponent(subject)}` },
          { label: topic, to: topicPath },
          { label: course.title },
        ]}
      />

      {course.cover_image_url && (
        <img
          src={course.cover_image_url}
          alt=""
          className="h-48 w-full rounded-2xl object-cover sm:h-64"
        />
      )}

      <div>
        <h1 className="font-display text-[23px] font-extrabold text-txt">{course.title}</h1>
        {course.description && (
          <p className="mt-2 max-w-2xl font-body text-[15px] leading-[1.65] text-txt-2">
            {course.description}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-3 font-body text-[13px] font-medium text-txt-2">
        <span className="rounded-full bg-surf-3 px-3 py-1">{course.enrolled_count} enrolled</span>
        {course.avg_rating != null && (
          <span className="rounded-full bg-surf-3 px-3 py-1">
            ★ {course.avg_rating.toFixed(1)} ({course.rating_count})
          </span>
        )}
        {course.difficulty && (
          <span className="rounded-full bg-surf-3 px-3 py-1 capitalize">{course.difficulty}</span>
        )}
      </div>

      <div>
        <h2 className="mb-3 font-display text-[18px] font-bold text-txt">Lessons</h2>
        {lessonsLoading && <LoadingSkeleton className="h-14 w-full" count={3} />}
        {lessons && lessons.length === 0 && <EmptyState title="No lessons published yet" />}
        {lessons && lessons.length > 0 && (
          <ul className="flex flex-col gap-2">
            {lessons.map((lesson, i) => (
              <li key={lesson.id}>
                <Link
                  to={`${topicPath}/${courseId}/lessons/${lesson.id}`}
                  className="flex items-center gap-3 rounded-xl border border-border bg-surf px-4 py-3 shadow-sm hover:shadow-md"
                >
                  <span className="font-display text-[13px] font-bold text-muted">{i + 1}</span>
                  <span className="flex-1 font-body text-[14px] font-medium text-txt">{lesson.title}</span>
                  {lesson.video_url && <span aria-hidden="true">▶️</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
