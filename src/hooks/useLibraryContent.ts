import { useAsync } from './useAsync';
import { listContent, getContent } from '../api/library';

export function useLibraryContentList(folderId: string) {
  return useAsync(() => listContent(folderId), [folderId]);
}

export function useLibraryContentDetail(contentId: string) {
  return useAsync(() => getContent(contentId), [contentId]);
}
