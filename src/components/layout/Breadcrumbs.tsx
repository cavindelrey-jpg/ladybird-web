import { Link } from 'react-router-dom';

export interface Crumb {
  label: string;
  to?: string;
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 font-body text-[13px] text-txt-2">
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1.5">
          {i > 0 && <span className="text-muted">/</span>}
          {item.to ? (
            <Link to={item.to} className="font-semibold text-primary hover:underline">
              {item.label}
            </Link>
          ) : (
            <span className="font-semibold text-txt">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
