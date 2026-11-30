import { useParams } from 'react-router-dom';
import { useCourseTopics } from '../../hooks/useCourses';
import { NavCard } from '../../components/cards/NavCard';
import { Breadcrumbs } from '../../components/layout/Breadcrumbs';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { EmptyState } from '../../components/feedback/EmptyState';

export function TopicListPage() {
  const { level = '', subject = '' } = useParams();
  const { data: topics, loading, error, reload } = useCourseTopics(level, subject);

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[
          { label: 'Courses', to: '/courses' },
          { label: level, to: `/courses/${encodeURIComponent(level)}` },
          { label: subject },
        ]}
      />
      <h1 className="font-display text-[23px] font-extrabold text-txt">{subject}</h1>

      {loading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          <LoadingSkeleton className="h-32 w-full" count={4} />
        </div>
      )}
      {error && <ErrorState message={error} onRetry={reload} />}
      {topics && topics.length === 0 && <EmptyState title="No topics published yet" />}
      {topics && topics.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {topics.map((topic) => (
            <NavCard
              key={topic}
              to={`/courses/${encodeURIComponent(level)}/${encodeURIComponent(subject)}/${encodeURIComponent(topic)}`}
              title={topic}
              icon="🧩"
            />
          ))}
        </div>
      )}
    </div>
  );
}
