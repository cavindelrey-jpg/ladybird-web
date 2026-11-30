import { supabase } from '../lib/supabaseClient';
import { ok, fail, isSuccess, type Result } from '../lib/result';
import { getCurrentUserId } from '../lib/currentUser';
import type { Database } from '../types/database';

export type Club = Database['public']['Tables']['clubs']['Row'];
export type ClubMember = Database['public']['Tables']['club_members']['Row'];
export type ClubPost = Database['public']['Tables']['club_posts']['Row'];
export type ClubPostComment = Database['public']['Tables']['club_post_comments']['Row'];

export async function listClubs(): Promise<Result<Club[]>> {
  const { data, error } = await supabase.from('clubs').select('*').order('name');
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function getClub(id: string): Promise<Result<Club>> {
  const { data, error } = await supabase.from('clubs').select('*').eq('id', id).single();
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function getMembership(clubId: string): Promise<Result<ClubMember | null>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);

  const { data, error } = await supabase
    .from('club_members')
    .select('*')
    .eq('club_id', clubId)
    .eq('user_id', userResult.value)
    .maybeSingle();
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function joinClub(club: Club): Promise<Result<void>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);

  const { data: appUser, error: userError } = await supabase
    .from('users')
    .select('name, photo_url')
    .eq('id', userResult.value)
    .single();
  if (userError) return fail(userError.message, userError);

  if (club.requires_approval) {
    const { error } = await supabase.from('club_join_requests').insert({
      club_id: club.id,
      club_name: club.name,
      user_id: userResult.value,
      user_name: appUser.name ?? 'Student',
      user_photo_url: appUser.photo_url,
      status: 'pending',
    });
    if (error) return fail(error.message, error);
    return ok(undefined);
  }

  const { error } = await supabase.rpc('join_club', {
    club_id: club.id,
    name: appUser.name ?? 'Student',
    photo_url: appUser.photo_url,
  });
  if (error) return fail(error.message, error);
  return ok(undefined);
}

export async function leaveClub(clubId: string): Promise<Result<void>> {
  const { error } = await supabase.rpc('leave_club', { club_id: clubId });
  if (error) return fail(error.message, error);
  return ok(undefined);
}

export async function listClubPosts(clubId: string): Promise<Result<ClubPost[]>> {
  const { data, error } = await supabase
    .from('club_posts')
    .select('*')
    .eq('club_id', clubId)
    .order('created_at', { ascending: false });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function toggleClubPostLike(postId: string): Promise<Result<boolean>> {
  const { data, error } = await supabase.rpc('toggle_club_post_like', { post_id: postId });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function listPostComments(postId: string): Promise<Result<ClubPostComment[]>> {
  const { data, error } = await supabase
    .from('club_post_comments')
    .select('*')
    .eq('post_id', postId)
    .order('created_at', { ascending: true });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function addPostComment(postId: string, body: string): Promise<Result<string>> {
  const { data, error } = await supabase.rpc('add_club_post_comment', { post_id: postId, body });
  if (error) return fail(error.message, error);
  return ok(data);
}
