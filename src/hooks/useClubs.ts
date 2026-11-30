import { useAsync } from './useAsync';
import { listClubs, getClub, getMembership, listClubPosts, listPostComments } from '../api/clubs';

export function useClubs() {
  return useAsync(listClubs, []);
}

export function useClub(id: string) {
  return useAsync(() => getClub(id), [id]);
}

export function useMembership(clubId: string) {
  return useAsync(() => getMembership(clubId), [clubId]);
}

export function useClubPosts(clubId: string) {
  return useAsync(() => listClubPosts(clubId), [clubId]);
}

export function usePostComments(postId: string, enabled = true) {
  return useAsync(() => listPostComments(postId), [postId], enabled);
}
