import { Link } from 'react-router-dom';
import type { Article } from '../../api/magazine';

export function ArticleCard({ article }: { article: Article }) {
  return (
    <Link
      to={`/magazine/${article.id}`}
      className="flex gap-4 rounded-2xl border border-border bg-surf p-4 shadow-sm transition-shadow hover:shadow-md
        outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg)]"
    >
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-surf-3">
        {article.thumbnail_url && (
          <img src={article.thumbnail_url} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="w-fit rounded-full bg-gold-bg px-2.5 py-0.5 font-body text-[10.5px] font-bold uppercase tracking-wide text-gold">
          {article.category}
        </span>
        <p className="line-clamp-2 font-display text-[15px] font-bold text-txt">{article.title}</p>
        <div className="flex items-center gap-3 font-body text-[11.5px] font-medium text-muted">
          <span>👁 {article.read_count}</span>
          <span>♥ {article.like_count}</span>
          <span>💬 {article.comment_count}</span>
        </div>
      </div>
    </Link>
  );
}
