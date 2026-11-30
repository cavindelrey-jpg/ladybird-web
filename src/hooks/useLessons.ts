import { useAsync } from './useAsync';
import { listLessons, getLesson } from '../api/lessons';

export function useLessons(courseId: string) {
  return useAsync(() => listLessons(courseId), [courseId]);
}

export function useLesson(lessonId: string) {
  return useAsync(() => getLesson(lessonId), [lessonId]);
}
