import { useParams } from 'react-router-dom';
import { useCourseList } from '../../hooks/useCourses';
import { courseDetailPath } from '../../api/courses';
import { CourseCard } from '../../components/cards/CourseCard';
import { Breadcrumbs } from '../../components/layout/Breadcrumbs';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { EmptyState } from '../../components/feedback/EmptyState';

export function CourseListPage() {
  const { level = '', subject = '', topic = '' } = useParams();
  const { data: courses, loading, error, reload } = useCourseList(level, subject, topic);

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[
          { label: 'Courses', to: '/courses' },
          { label: level, to: `/courses/${encodeURIComponent(level)}` },
          { label: subject, to: `/courses/${encodeURIComponent(level)}/${encodeURIComponent(subject)}` },
          { label: topic },
        ]}
      />
      <h1 className="font-display text-[23px] font-extrabold text-txt">{topic}</h1>

      {loading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <LoadingSkeleton className="h-56 w-full" count={3} />
        </div>
      )}
      {error && <ErrorState message={error} onRetry={reload} />}
      {courses && courses.length === 0 && <EmptyState title="No courses published in this topic yet" />}
      {courses && courses.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <CourseCard key={course.id} course={course} to={courseDetailPath(course)} />
          ))}
        </div>
      )}
    </div>
  );
}
