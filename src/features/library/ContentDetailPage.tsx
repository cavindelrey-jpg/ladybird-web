import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useLibraryContentDetail } from '../../hooks/useLibraryContent';
import { isContentSaved, toggleSaveContent, recordRecentView } from '../../api/library';
import { isSuccess } from '../../lib/result';
import { Breadcrumbs } from '../../components/layout/Breadcrumbs';
import { Button } from '../../components/forms/Button';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';

export function ContentDetailPage() {
  const { contentId = '' } = useParams();
  const { data: content, loading, error, reload } = useLibraryContentDetail(contentId);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!contentId) return;
    recordRecentView(contentId);
    isContentSaved(contentId).then((result) => {
      if (isSuccess(result)) setSaved(result.value);
    });
  }, [contentId]);

  async function handleToggleSave() {
    const result = await toggleSaveContent(contentId);
    if (isSuccess(result)) setSaved(result.value);
  }

  if (loading) return <LoadingSkeleton className="h-64 w-full" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!content) return null;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <Breadcrumbs items={[{ label: 'Library', to: '/library' }, { label: content.title }]} />

      {content.thumbnail_url && (
        <img src={content.thumbnail_url} alt="" className="h-48 w-full rounded-2xl object-cover" />
      )}

      <div>
        <h1 className="font-display text-[23px] font-extrabold text-txt">{content.title}</h1>
        {content.description && (
          <p className="mt-2 font-body text-[15px] leading-[1.65] text-txt-2">{content.description}</p>
        )}
      </div>

      <div className="flex flex-wrap gap-2 font-body text-[11.5px] font-medium text-muted">
        {content.subject && <span className="rounded-full bg-surf-3 px-3 py-1">{content.subject}</span>}
        {content.exam_board && <span className="rounded-full bg-surf-3 px-3 py-1">{content.exam_board}</span>}
        {content.year && <span className="rounded-full bg-surf-3 px-3 py-1">{content.year}</span>}
        <span className="rounded-full bg-surf-3 px-3 py-1">{content.views} views</span>
        <span className="rounded-full bg-surf-3 px-3 py-1">{content.downloads} downloads</span>
      </div>

      <div className="flex gap-3">
        {content.file_url && (
          <Button onClick={() => window.open(content.file_url ?? '', '_blank')}>Open file</Button>
        )}
        <Button variant="outline" onClick={handleToggleSave}>
          {saved ? 'Saved ✓' : 'Save'}
        </Button>
      </div>
    </div>
  );
}
