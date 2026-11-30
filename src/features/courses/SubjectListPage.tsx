import { useParams } from 'react-router-dom';
import { useCourseSubjects } from '../../hooks/useCourses';
import { NavCard } from '../../components/cards/NavCard';
import { Breadcrumbs } from '../../components/layout/Breadcrumbs';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { EmptyState } from '../../components/feedback/EmptyState';

export function SubjectListPage() {
  const { level = '' } = useParams();
  const { data: subjects, loading, error, reload } = useCourseSubjects(level);

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs items={[{ label: 'Courses', to: '/courses' }, { label: level }]} />
      <h1 className="font-display text-[23px] font-extrabold text-txt">{level}</h1>

      {loading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          <LoadingSkeleton className="h-32 w-full" count={4} />
        </div>
      )}
      {error && <ErrorState message={error} onRetry={reload} />}
      {subjects && subjects.length === 0 && (
        <EmptyState title="No published courses for this level yet" />
      )}
      {subjects && subjects.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {subjects.map((subject) => (
            <NavCard
              key={subject}
              to={`/courses/${encodeURIComponent(level)}/${encodeURIComponent(subject)}`}
              title={subject}
              icon="📖"
            />
          ))}
        </div>
      )}
    </div>
  );
}
