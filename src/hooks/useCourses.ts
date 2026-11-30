import { useAsync } from './useAsync';
import { listLevels, listSubjects, listTopics, listCourses, getCourse } from '../api/courses';

export function useCourseLevels() {
  return useAsync(listLevels, []);
}

export function useCourseSubjects(level: string) {
  return useAsync(() => listSubjects(level), [level]);
}

export function useCourseTopics(level: string, subject: string) {
  return useAsync(() => listTopics(level, subject), [level, subject]);
}

export function useCourseList(level: string, subject: string, topic: string) {
  return useAsync(() => listCourses(level, subject, topic), [level, subject, topic]);
}

export function useCourseDetail(courseId: string) {
  return useAsync(() => getCourse(courseId), [courseId]);
}
