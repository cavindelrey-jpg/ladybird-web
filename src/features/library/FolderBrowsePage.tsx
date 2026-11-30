import { useParams } from 'react-router-dom';
import { useLibraryFolders, useFolderPath } from '../../hooks/useLibraryFolders';
import { useLibraryContentList } from '../../hooks/useLibraryContent';
import { NavCard } from '../../components/cards/NavCard';
import { ResourceCard } from '../../components/cards/ResourceCard';
import { Breadcrumbs, type Crumb } from '../../components/layout/Breadcrumbs';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { EmptyState } from '../../components/feedback/EmptyState';

export function FolderBrowsePage() {
  const { folderId } = useParams();
  const currentId = folderId ?? null;

  const { data: folders, loading: foldersLoading, error: foldersError, reload: reloadFolders } =
    useLibraryFolders(currentId);
  const { data: path } = useFolderPath(currentId);
  const {
    data: content,
    loading: contentLoading,
    error: contentError,
  } = useLibraryContentList(currentId ?? '');

  const crumbs: Crumb[] = [
    { label: 'Library', to: currentId ? '/library' : undefined },
    ...(path ?? []).map((folder, i, arr) => ({
      label: folder.name,
      to: i < arr.length - 1 ? `/library/folder/${folder.id}` : undefined,
    })),
  ];

  const loading = foldersLoading || (currentId !== null && contentLoading);
  const error = foldersError ?? contentError;
  const isEmpty = (folders?.length ?? 0) === 0 && (content?.length ?? 0) === 0;

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs items={crumbs} />
      <h1 className="font-display text-[23px] font-extrabold text-txt">
        {path && path.length > 0 ? path[path.length - 1].name : 'Library'}
      </h1>

      {loading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          <LoadingSkeleton className="h-32 w-full" count={4} />
        </div>
      )}
      {error && <ErrorState message={error} onRetry={reloadFolders} />}
      {!loading && !error && isEmpty && <EmptyState title="This folder is empty" />}

      {!loading && folders && folders.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {folders.map((folder) => (
            <NavCard
              key={folder.id}
              to={`/library/folder/${folder.id}`}
              title={folder.name}
              icon={folder.emoji ?? '🗂️'}
            />
          ))}
        </div>
      )}

      {!loading && content && content.length > 0 && (
        <div className="flex flex-col gap-2">
          {content.map((item) => (
            <ResourceCard key={item.id} content={item} to={`/library/content/${item.id}`} />
          ))}
        </div>
      )}
    </div>
  );
}
