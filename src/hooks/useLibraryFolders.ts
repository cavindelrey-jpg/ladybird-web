import { useAsync } from './useAsync';
import { listFolders, getFolderPath } from '../api/library';

export function useLibraryFolders(parentId: string | null) {
  return useAsync(() => listFolders(parentId), [parentId]);
}

export function useFolderPath(folderId: string | null) {
  return useAsync(() => getFolderPath(folderId as string), [folderId], folderId !== null);
}
