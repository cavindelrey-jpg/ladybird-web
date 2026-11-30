import { useState } from 'react';
import { useMagazineCategories, useArticles } from '../../hooks/useMagazine';
import { ArticleCard } from '../../components/cards/ArticleCard';
import { LoadingSkeleton } from '../../components/feedback/LoadingSkeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { EmptyState } from '../../components/feedback/EmptyState';

export function MagazineFeedPage() {
  const [category, setCategory] = useState<string | null>(null);
  const { data: categories } = useMagazineCategories();
  const { data: articles, loading, error, reload } = useArticles(category);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-[23px] font-extrabold text-txt">Magazine</h1>

      {categories && categories.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <FilterChip label="All" active={category === null} onClick={() => setCategory(null)} />
          {categories.map((c) => (
            <FilterChip key={c} label={c} active={category === c} onClick={() => setCategory(c)} />
          ))}
        </div>
      )}

      {loading && <LoadingSkeleton className="h-24 w-full" count={4} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {articles && articles.length === 0 && <EmptyState title="No articles published yet" />}
      {articles && articles.length > 0 && (
        <div className="flex flex-col gap-3">
          {articles.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-3.5 py-1.5 font-body text-[12.5px] font-semibold transition-colors ${
        active ? 'bg-primary text-white' : 'bg-surf-3 text-txt-2 hover:bg-border'
      }`}
    >
      {label}
    </button>
  );
}
