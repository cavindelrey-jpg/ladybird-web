import { useCourseLevels } from '../../hooks/useCourses';
import { NavCard } from '../../components/cards/NavCard';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { EmptyState } from '../../components/feedback/EmptyState';

export function LevelListPage() {
  const { data: levels, loading, error, reload } = useCourseLevels();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-[23px] font-extrabold text-txt">Courses</h1>

      {loading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          <LoadingSkeleton className="h-32 w-full" count={4} />
        </div>
      )}
      {error && <ErrorState message={error} onRetry={reload} />}
      {levels && levels.length === 0 && (
        <EmptyState title="No education levels configured yet" />
      )}
      {levels && levels.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {levels.map((level) => (
            <NavCard
              key={level.name}
              to={`/courses/${encodeURIComponent(level.name)}`}
              title={level.name}
              icon="🎓"
            />
          ))}
        </div>
      )}
    </div>
  );
}
