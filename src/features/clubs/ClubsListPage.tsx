import { useClubs } from '../../hooks/useClubs';
import { ClubCard } from '../../components/cards/ClubCard';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { EmptyState } from '../../components/feedback/EmptyState';

export function ClubsListPage() {
  const { data: clubs, loading, error, reload } = useClubs();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-[23px] font-extrabold text-txt">Clubs</h1>

      {loading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          <LoadingSkeleton className="h-32 w-full" count={4} />
        </div>
      )}
      {error && <ErrorState message={error} onRetry={reload} />}
      {clubs && clubs.length === 0 && <EmptyState title="No clubs yet" />}
      {clubs && clubs.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {clubs.map((club) => (
            <ClubCard key={club.id} club={club} />
          ))}
        </div>
      )}
    </div>
  );
}
