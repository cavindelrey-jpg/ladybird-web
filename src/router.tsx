import { Routes, Route, Navigate } from "react-router-dom";
import { ApplicationShell } from "./components/shell/ApplicationShell";
import { AdminPage } from "./pages/AdminPage";
import { HomePage } from "./pages/HomePage";
import { CoursesPage } from "./pages/CoursesPage";
import { LibraryPage } from "./pages/LibraryPage";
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
import { SchoolConnectPage } from "./pages/SchoolConnectPage";
import {
  AnnouncementsPage,
  AttendancePage,
  ClassroomPage,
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

export function AppRoutes() {
  return (
    <ApplicationShell>
      <Routes>
        <Route index element={<HomePage />} />
        <Route path="home" element={<Navigate to="/" replace />} />

        {/* Section 1: CFPMI Academic Portal */}
        <Route path="courses/*" element={<CoursesPage />} />
        <Route
          path="library/*"
          element={<LibraryPage isPastQuestions={false} />}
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
        <Route path="clubs/*" element={<ClubsPage />} />
        <Route path="groups/*" element={<Navigate to="/clubs" replace />} />
        <Route path="messages/*" element={<MessagesPage />} />
        <Route path="dictionary/*" element={<DictionaryPage />} />
        <Route path="bookmarks/*" element={<BookmarksPage />} />
        <Route path="study-plan/*" element={<StudyPlanPage />} />

        {/* Section 2: School & Campus */}
        <Route path="school-connect/*" element={<SchoolConnectPage />} />
        <Route path="school/*" element={<SchoolConnectPage />} />
        <Route path="classroom/*" element={<ClassroomPage />} />
        <Route path="marks/*" element={<MarksPage />} />
        <Route path="homework/*" element={<HomeworkPage />} />
        <Route path="timetable/*" element={<TimetablePage />} />
        <Route path="attendance/*" element={<AttendancePage />} />
        <Route path="fees/*" element={<FeesPage />} />
        <Route path="announcements/*" element={<AnnouncementsPage />} />

        {/* Section 3: Website Administration */}
        <Route path="admin/*" element={<AdminPage />} />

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
