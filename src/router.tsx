import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { RequireAuth } from './components/layout/RequireAuth';
import { AppShell } from './components/layout/AppShell';
import { LoadingSkeleton } from './components/feedback/LoadingSkeleton';

const SignInPage = lazy(() => import('./features/auth/SignInPage').then((m) => ({ default: m.SignInPage })));
const SignUpPage = lazy(() => import('./features/auth/SignUpPage').then((m) => ({ default: m.SignUpPage })));
const StyleGuidePage = lazy(() =>
  import('./features/dev/StyleGuidePage').then((m) => ({ default: m.StyleGuidePage })),
);
const DashboardPage = lazy(() =>
  import('./features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const CoursesRoutes = lazy(() =>
  import('./features/courses/CoursesRoutes').then((m) => ({ default: m.CoursesRoutes })),
);
const LibraryRoutes = lazy(() =>
  import('./features/library/LibraryRoutes').then((m) => ({ default: m.LibraryRoutes })),
);
const MagazineRoutes = lazy(() =>
  import('./features/magazine/MagazineRoutes').then((m) => ({ default: m.MagazineRoutes })),
);
const ClubsRoutes = lazy(() => import('./features/clubs/ClubsRoutes').then((m) => ({ default: m.ClubsRoutes })));
const MessagingRoutes = lazy(() =>
  import('./features/messages/MessagingRoutes').then((m) => ({ default: m.MessagingRoutes })),
);
const ProfilePage = lazy(() =>
  import('./features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const NotFoundPage = lazy(() => import('./features/dev/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

function RouteFallback() {
  return (
    <div className="p-8">
      <LoadingSkeleton className="h-40 w-full" />
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/sign-up" element={<SignUpPage />} />
        <Route path="/style-guide" element={<StyleGuidePage />} />
        <Route
          path="/*"
          element={
            <RequireAuth>
              <AppShell>
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                    <Route index element={<DashboardPage />} />
                    <Route path="courses/*" element={<CoursesRoutes />} />
                    <Route path="library/*" element={<LibraryRoutes />} />
                    <Route path="magazine/*" element={<MagazineRoutes />} />
                    <Route path="clubs/*" element={<ClubsRoutes />} />
                    <Route path="messages/*" element={<MessagingRoutes />} />
                    <Route path="profile" element={<ProfilePage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </AppShell>
            </RequireAuth>
          }
        />
      </Routes>
    </Suspense>
  );
}
