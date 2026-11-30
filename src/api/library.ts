import { supabase } from '../lib/supabaseClient';
import { ok, fail, isSuccess, type Result } from '../lib/result';
import { getCurrentUserId } from '../lib/currentUser';
import type { Database } from '../types/database';

export type LibraryFolder = Database['public']['Tables']['library_folders']['Row'];
export type LibraryContent = Database['public']['Tables']['academic_content']['Row'];

export async function listFolders(parentId: string | null): Promise<Result<LibraryFolder[]>> {
  let query = supabase.from('library_folders').select('*').order('sort_order', { ascending: true, nullsFirst: false });
  query = parentId === null ? query.is('parent_id', null) : query.eq('parent_id', parentId);
  const { data, error } = await query;
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function getFolder(id: string): Promise<Result<LibraryFolder>> {
  const { data, error } = await supabase.from('library_folders').select('*').eq('id', id).single();
  if (error) return fail(error.message, error);
  return ok(data);
}

/** Walks parent_id up to the root so a deep Past Papers-style path
 * (Exam System -> Level -> Subject -> Paper) can render full breadcrumbs. */
export async function getFolderPath(folderId: string): Promise<Result<LibraryFolder[]>> {
  const path: LibraryFolder[] = [];
  let currentId: string | null = folderId;

  while (currentId) {
    const result = await getFolder(currentId);
    if (!isSuccess(result)) return fail(result.message, result.cause);
    path.unshift(result.value);
    currentId = result.value.parent_id;
  }

  return ok(path);
}

export async function listContent(folderId: string): Promise<Result<LibraryContent[]>> {
  const { data, error } = await supabase
    .from('academic_content')
    .select('*')
    .eq('folder_id', folderId)
    .order('title');
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function getContent(id: string): Promise<Result<LibraryContent>> {
  const { data, error } = await supabase.from('academic_content').select('*').eq('id', id).single();
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function isContentSaved(contentId: string): Promise<Result<boolean>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);

  const { data, error } = await supabase
    .from('content_saves')
    .select('content_id')
    .eq('content_id', contentId)
    .eq('user_id', userResult.value)
    .maybeSingle();
  if (error) return fail(error.message, error);
  return ok(data !== null);
}

/** `content_saves` is a plain per-user ownership row (RLS: user_id =
 * auth.uid()), not a counter table — direct upsert/delete is the
 * intended write path here, unlike course_likes which is RPC-gated. */
export async function toggleSaveContent(contentId: string): Promise<Result<boolean>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);
  const userId = userResult.value;

  const savedResult = await isContentSaved(contentId);
  if (!isSuccess(savedResult)) return fail(savedResult.message, savedResult.cause);

  if (savedResult.value) {
    const { error } = await supabase
      .from('content_saves')
      .delete()
      .eq('content_id', contentId)
      .eq('user_id', userId);
    if (error) return fail(error.message, error);
    return ok(false);
  }

  const { error } = await supabase.from('content_saves').insert({ content_id: contentId, user_id: userId });
  if (error) return fail(error.message, error);
  return ok(true);
}

export async function recordRecentView(contentId: string): Promise<Result<void>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);

  const { error } = await supabase
    .from('content_recent_views')
    .upsert({ content_id: contentId, user_id: userResult.value, viewed_at: new Date().toISOString() });
  if (error) return fail(error.message, error);
  return ok(undefined);
}
