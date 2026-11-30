import { NavLink } from 'react-router-dom';

// Fixed 5-item set matching the mobile app's bottom nav exactly (Home,
// Library, Magazine, Courses, Profile) — Clubs and Messages are reached
// via icons in TopNav on mobile instead of a 6th/7th tab, per this
// project's existing "don't add per-feature tabs back" rule.
const items = [
  { to: '/', label: 'Dashboard', icon: '🏠' },
  { to: '/library', label: 'Library', icon: '🗂️' },
  { to: '/magazine', label: 'Magazine', icon: '📰' },
  { to: '/courses', label: 'Courses', icon: '📚' },
  { to: '/profile', label: 'Profile', icon: '👤' },
];

export function MobileTabBar() {
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-surf md:hidden">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          className={({ isActive }) =>
            `flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${
              isActive ? 'text-primary' : 'text-muted'
            }`
          }
        >
          <span className="text-lg leading-none" aria-hidden="true">
            {item.icon}
          </span>
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
