import { Link } from 'react-router-dom';

interface NavCardProps {
  to: string;
  title: string;
  icon?: string;
  subtitle?: string;
}

/** Generic drill-down tile shared by Level/Subject/Topic browse tiers
 * (and the Library folder tree) — these are all "pick one, go deeper"
 * lists over the same visual shape. */
export function NavCard({ to, title, icon, subtitle }: NavCardProps) {
  return (
    <Link
      to={to}
      className="flex flex-col gap-3 rounded-2xl border border-border bg-surf p-5 shadow-sm transition-shadow hover:shadow-md
        outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg)]"
    >
      <span className="text-3xl leading-none" aria-hidden="true">
        {icon ?? '📘'}
      </span>
      <div>
        <p className="font-display text-[15px] font-bold text-txt">{title}</p>
        {subtitle && <p className="font-body text-[13px] text-txt-2">{subtitle}</p>}
      </div>
    </Link>
  );
}
