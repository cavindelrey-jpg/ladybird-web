import { useAsync } from './useAsync';
import { getContinueLearning, getMyCourses, getRecentResources } from '../api/dashboard';

export function useContinueLearning() {
  return useAsync(() => getContinueLearning(), []);
}

export function useMyCourses() {
  return useAsync(() => getMyCourses(), []);
}

export function useRecentResources() {
  return useAsync(() => getRecentResources(), []);
}
