import { useAsync } from './useAsync';
import { getTest } from '../api/tests';

export function useTest(testId: string) {
  return useAsync(() => getTest(testId), [testId]);
}
