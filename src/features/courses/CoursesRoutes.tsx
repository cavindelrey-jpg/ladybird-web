import { Routes, Route } from 'react-router-dom';
import { LevelListPage } from './LevelListPage';
import { SubjectListPage } from './SubjectListPage';
import { TopicListPage } from './TopicListPage';
import { CourseListPage } from './CourseListPage';
import { CourseDetailPage } from './CourseDetailPage';
import { LessonPage } from './LessonPage';
import { QuizPage } from './QuizPage';

export function CoursesRoutes() {
  return (
    <Routes>
      <Route index element={<LevelListPage />} />
      <Route path=":level" element={<SubjectListPage />} />
      <Route path=":level/:subject" element={<TopicListPage />} />
      <Route path=":level/:subject/:topic" element={<CourseListPage />} />
      <Route path=":level/:subject/:topic/:courseId" element={<CourseDetailPage />} />
      <Route path=":level/:subject/:topic/:courseId/lessons/:lessonId" element={<LessonPage />} />
      {/* `tests` has its own subject/category/topic fields, not a course_id
          FK — there is no confirmed course->test relationship in the schema,
          so quizzes are reached by id directly rather than nested under a
          specific course's URL, which would assert a link that isn't real. */}
      <Route path="quiz/:testId" element={<QuizPage />} />
    </Routes>
  );
}
