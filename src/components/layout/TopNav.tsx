import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export function TopNav() {
  const { appUser } = useAuth();

  return (
    <header className="flex h-16 items-center justify-between border-b border-border bg-surf px-4 md:px-6">
      <div className="flex items-center gap-2 md:hidden">
        <img src="/academia_logo.png" alt="Academia" className="h-7 w-7 rounded-lg object-cover" />
        <span className="font-display text-[16px] font-extrabold text-navy">Academia</span>
      </div>
      <div className="hidden md:block" />
      <div className="flex items-center gap-1">
        <Link
          to="/clubs"
          aria-label="Clubs"
          className="rounded-full p-2 text-lg text-txt-2 hover:bg-surf-3 focus-visible:outline-2 focus-visible:outline-primary md:hidden"
        >
          👥
        </Link>
        <Link
          to="/messages"
          aria-label="Messages"
          className="rounded-full p-2 text-lg text-txt-2 hover:bg-surf-3 focus-visible:outline-2 focus-visible:outline-primary md:hidden"
        >
          💬
        </Link>
        <Link to="/profile" className="ml-2 flex items-center gap-2">
        {appUser?.photo_url ? (
          <img src={appUser.photo_url} alt="" className="h-8 w-8 rounded-full object-cover" />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-bg font-display text-[13px] font-bold text-primary">
            {appUser?.name?.[0]?.toUpperCase() ?? '?'}
          </div>
        )}
        <span className="hidden font-body text-[13px] font-semibold text-txt md:inline">
          {appUser?.name ?? 'Account'}
        </span>
        </Link>
      </div>
    </header>
  );
}
