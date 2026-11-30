import { Link } from 'react-router-dom';
import type { LibraryContent } from '../../api/library';

const typeIcon: Record<LibraryContent['content_type'], string> = {
  note: '📝',
  pastPaper: '📄',
  book: '📚',
  video: '🎬',
  assignment: '🗒️',
  presentation: '📊',
  researchPaper: '🔬',
};

export function ResourceCard({ content, to }: { content: LibraryContent; to: string }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-4 rounded-2xl border border-border bg-surf p-4 shadow-sm transition-shadow hover:shadow-md
        outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg)]"
    >
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-surf-3 text-2xl">
        {content.thumbnail_url ? (
          <img src={content.thumbnail_url} alt="" className="h-full w-full rounded-xl object-cover" />
        ) : (
          typeIcon[content.content_type]
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-[15px] font-bold text-txt">{content.title}</p>
        <p className="font-body text-[11.5px] font-medium text-muted">
          {[content.subject, content.exam_board, content.year].filter(Boolean).join(' · ')}
        </p>
      </div>
    </Link>
  );
}
