import type { ReactNode } from 'react';
import { SideNav } from './SideNav';
import { TopNav } from './TopNav';
import { MobileTabBar } from './MobileTabBar';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-bg">
      <SideNav />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav />
        <main className="flex-1 px-4 pb-20 pt-6 md:px-8 md:pb-8">{children}</main>
      </div>
      <MobileTabBar />
    </div>
  );
}
