import { NavLink } from 'react-router-dom';

const items = [
  { to: '/', label: 'Dashboard', icon: '🏠' },
  { to: '/library', label: 'Library', icon: '🗂️' },
  { to: '/magazine', label: 'Magazine', icon: '📰' },
  { to: '/courses', label: 'Courses', icon: '📚' },
  { to: '/clubs', label: 'Clubs', icon: '👥' },
  { to: '/messages', label: 'Messages', icon: '💬' },
  { to: '/profile', label: 'Profile', icon: '👤' },
];

export function SideNav() {
  return (
    <nav aria-label="Primary" className="hidden shrink-0 flex-col gap-1 border-r border-border bg-surf px-3 py-6 md:flex md:w-[76px] lg:w-60">
      <div className="mb-6 flex items-center gap-2 px-2">
        <img src="/academia_logo.png" alt="Academia" className="h-8 w-8 rounded-lg object-cover" />
        <span className="hidden font-display text-[18px] font-extrabold text-navy lg:inline">
          Academia
        </span>
      </div>
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          aria-label={item.label}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3 py-3 font-body text-[13px] font-semibold transition-colors
             outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-surf)] ${
              isActive ? 'bg-primary-bg text-primary' : 'text-txt-2 hover:bg-surf-3'
            }`
          }
        >
          <span className="text-lg leading-none" aria-hidden="true">
            {item.icon}
          </span>
          <span className="hidden lg:inline">{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
