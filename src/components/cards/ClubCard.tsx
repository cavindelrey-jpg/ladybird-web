import { Link } from 'react-router-dom';
import type { Club } from '../../api/clubs';

export function ClubCard({ club }: { club: Club }) {
  return (
    <Link
      to={`/clubs/${club.id}`}
      className="flex flex-col gap-3 rounded-2xl border border-border bg-surf p-5 shadow-sm transition-shadow hover:shadow-md
        outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg)]"
    >
      <span className="text-3xl leading-none" aria-hidden="true">
        {club.emoji}
      </span>
      <div>
        <p className="font-display text-[15px] font-bold text-txt">{club.name}</p>
        {club.description && (
          <p className="line-clamp-2 font-body text-[13px] text-txt-2">{club.description}</p>
        )}
      </div>
      <div className="flex items-center gap-3 font-body text-[11.5px] font-medium text-muted">
        <span>{club.member_count} members</span>
        <span>{club.category}</span>
      </div>
    </Link>
  );
}
