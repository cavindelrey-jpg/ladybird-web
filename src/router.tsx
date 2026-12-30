import type { ReactNode } from "react";
import { Routes, Route, Navigate, Link } from "react-router-dom";
import { ApplicationShell } from "./components/shell/ApplicationShell";
import { AppIcon } from "./components/icons/NavIcons";
import { BRAND } from "./config/brand";
import { useAuth } from "./context/AuthContext";
import { canAccessNavDestination } from "./lib/permissions";
import type { AppNavDestination } from "./components/shell/navConfig";
import { AdminPage } from "./pages/AdminPage";
import { HomePage } from "./pages/HomePage";
import { CoursesPage } from "./pages/CoursesPage";
import { CourseReaderPage } from "./pages/CourseReaderPage";
import { ClubDetailPage } from "./pages/ClubDetailPage";
import { LibraryPage } from "./pages/LibraryPage";
import { ReportCardsAnalyticsPage } from "./pages/ReportCardsAnalyticsPage";
import { TestsPage } from "./pages/TestsPage";
import {
  BookmarksPage,
  ClubsPage,
  DictionaryPage,
  MagazinePage,
  MessagesPage,
  StudyPlanPage,
} from "./pages/CommunityPages";
import { ArticleReaderPage } from "./pages/ArticleReaderPage";
import { ClassListsPage } from "./pages/ClassListsPage";
import { ExamPapersPage } from "./pages/ExamPapersPage";
import { ParentPortalPage } from "./pages/ParentPortalPage";
import { SchoolConnectPage } from "./pages/SchoolConnectPage";
import {
  AnnouncementsPage,
  AttendancePage,
  FeesPage,
  HomeworkPage,
  MarksPage,
  TimetablePage,
} from "./pages/SchoolSectionPages";
import {
  HelpSupportPage,
  ProfilePage,
  SearchPage,
  SettingsPage,
} from "./pages/AccountPages";

function RequireRouteAccess({
  destId,
  children,
}: {
  destId: AppNavDestination;
  children: ReactNode;
}) {
  const { role, isSignedIn, loading, openSignInModal } = useAuth();
  const isPlatformOnly = BRAND.id === "academia";

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-center text-[13px] text-[var(--color-muted)]">
        Checking access permissions…
      </div>
    );
  }

  if (canAccessNavDestination(role, destId, isPlatformOnly)) {
    return <>{children}</>;
  }

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-lg px-6 py-14 text-center">
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surf)] p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-surf-2)] text-[var(--color-accent)]">
            <AppIcon name="shield" size={22} />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[var(--color-txt)]">
            Sign In Required
          </h2>
          <p className="mt-2 text-[13px] text-[var(--color-txt-2)]">
            Please sign in with an authorized account to access this section.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={openSignInModal}
              className="inline-flex h-9 items-center rounded-lg px-4 text-[13px] font-semibold text-white"
              style={{ backgroundColor: "var(--color-accent)" }}
            >
              Sign In
            </button>
            <Link
              to="/"
              className="inline-flex h-9 items-center rounded-lg border border-[var(--color-border)] px-4 text-[13px] font-medium text-[var(--color-txt)] no-underline hover:bg-[var(--color-surf-2)]"
            >
              Return Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-6 py-14 text-center">
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surf)] p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400">
          <AppIcon name="shield" size={22} />
        </div>
        <h2 className="mt-4 text-lg font-bold text-[var(--color-txt)]">
          Access Restricted
        </h2>
        <p className="mt-2 text-[13px] text-[var(--color-txt-2)]">
          Your current account role does not have permission to open this area.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <Link
            to={role === "parent" ? "/my-child" : "/"}
            className="inline-flex h-9 items-center rounded-lg px-4 text-[13px] font-semibold text-white no-underline"
            style={{ backgroundColor: "var(--color-accent)" }}
          >
            {role === "parent" ? "Go to My Children" : "Return Home"}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AppRoutes() {
  return (
    <ApplicationShell>
      <Routes>
        <Route index element={<HomePage />} />
        <Route path="home" element={<Navigate to="/" replace />} />

        {/* Section 1: Academic & Learning */}
        <Route path="courses/:courseId" element={<CourseReaderPage />} />
        <Route path="courses/*" element={<CoursesPage />} />
        <Route
          path="library/:itemId"
          element={<LibraryPage isPastQuestions={false} />}
        />
        <Route
          path="library/*"
          element={<LibraryPage isPastQuestions={false} />}
        />
        <Route
          path="past-questions/:itemId"
          element={<LibraryPage isPastQuestions={true} />}
        />
        <Route
          path="past-questions/*"
          element={<LibraryPage isPastQuestions={true} />}
        />
        <Route
          path="past-papers/*"
          element={<Navigate to="/past-questions" replace />}
        />
        <Route path="tests/*" element={<TestsPage />} />
        <Route path="quizzes/*" element={<Navigate to="/tests" replace />} />
        <Route path="magazine/:articleId" element={<ArticleReaderPage />} />
        <Route path="magazine/*" element={<MagazinePage />} />
        <Route path="clubs/:clubId" element={<ClubDetailPage />} />
        <Route path="clubs/*" element={<ClubsPage />} />
        <Route path="groups/*" element={<Navigate to="/clubs" replace />} />
        <Route
          path="messages/*"
          element={
            <RequireRouteAccess destId="messages">
              <MessagesPage />
            </RequireRouteAccess>
          }
        />
        <Route path="dictionary/*" element={<DictionaryPage />} />
        <Route
          path="bookmarks/*"
          element={
            <RequireRouteAccess destId="bookmarks">
              <BookmarksPage />
            </RequireRouteAccess>
          }
        />
        <Route
          path="study-plan/*"
          element={
            <RequireRouteAccess destId="studyPlan">
              <StudyPlanPage />
            </RequireRouteAccess>
          }
        />

        {/* Section 2: School & Campus (strictly role-guarded) */}
        <Route
          path="my-child/*"
          element={
            <RequireRouteAccess destId="myChild">
              <ParentPortalPage />
            </RequireRouteAccess>
          }
        />
        <Route
          path="school-connect/*"
          element={
            <RequireRouteAccess destId="schoolConnect">
              <SchoolConnectPage />
            </RequireRouteAccess>
          }
        />
        <Route
          path="school/*"
          element={
            <RequireRouteAccess destId="schoolConnect">
              <SchoolConnectPage />
            </RequireRouteAccess>
          }
        />
        <Route
          path="class-lists/*"
          element={
            <RequireRouteAccess destId="classLists">
              <ClassListsPage />
            </RequireRouteAccess>
          }
        />
        <Route
          path="marks/*"
          element={
            <RequireRouteAccess destId="marks">
              <MarksPage />
            </RequireRouteAccess>
          }
        />
        <Route
          path="report-cards/*"
          element={
            <RequireRouteAccess destId="reportCards">
              <ReportCardsAnalyticsPage />
            </RequireRouteAccess>
          }
        />
        <Route
          path="analytics/*"
          element={<Navigate to="/report-cards" replace />}
        />
        <Route
          path="exam-papers/*"
          element={
            <RequireRouteAccess destId="examPapers">
              <ExamPapersPage />
            </RequireRouteAccess>
          }
        />
        <Route
          path="homework/*"
          element={
            <RequireRouteAccess destId="homework">
              <HomeworkPage />
            </RequireRouteAccess>
          }
        />
        <Route
          path="timetable/*"
          element={
            <RequireRouteAccess destId="timetable">
              <TimetablePage />
            </RequireRouteAccess>
          }
        />
        <Route
          path="attendance/*"
          element={
            <RequireRouteAccess destId="attendance">
              <AttendancePage />
            </RequireRouteAccess>
          }
        />
        <Route
          path="fees/*"
          element={
            <RequireRouteAccess destId="fees">
              <FeesPage />
            </RequireRouteAccess>
          }
        />
        <Route
          path="announcements/*"
          element={
            <RequireRouteAccess destId="announcements">
              <AnnouncementsPage />
            </RequireRouteAccess>
          }
        />

        {/* Section 3: Administration (School Admin / Super Admin ONLY) */}
        <Route
          path="admin/library/*"
          element={
            <RequireRouteAccess destId="admin">
              <LibraryPage adminMode />
            </RequireRouteAccess>
          }
        />
        <Route
          path="admin/*"
          element={
            <RequireRouteAccess destId="admin">
              <AdminPage />
            </RequireRouteAccess>
          }
        />

        {/* Footer & Account Views */}
        <Route path="settings/*" element={<SettingsPage />} />
        <Route path="help/*" element={<HelpSupportPage />} />
        <Route path="profile/*" element={<ProfilePage />} />
        <Route path="search/*" element={<SearchPage />} />

        {/* Fallback to Home */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ApplicationShell>
  );
}
