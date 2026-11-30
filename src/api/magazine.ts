import { supabase } from '../lib/supabaseClient';
import { ok, fail, isSuccess, type Result } from '../lib/result';
import { getCurrentUserId } from '../lib/currentUser';
import type { Database } from '../types/database';

export type Article = Database['public']['Tables']['magazine_articles']['Row'];
export type ArticleComment = Database['public']['Tables']['article_comments']['Row'];

export async function listCategories(): Promise<Result<string[]>> {
  const { data, error } = await supabase.from('magazine_articles').select('category').eq('published', true);
  if (error) return fail(error.message, error);
  return ok(Array.from(new Set(data.map((row) => row.category))).sort((a, b) => a.localeCompare(b)));
}

export async function listArticles(category: string | null): Promise<Result<Article[]>> {
  let query = supabase
    .from('magazine_articles')
    .select('*')
    .eq('published', true)
    .order('created_at', { ascending: false });
  if (category) query = query.eq('category', category);
  const { data, error } = await query;
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function getArticle(id: string): Promise<Result<Article>> {
  const { data, error } = await supabase.from('magazine_articles').select('*').eq('id', id).single();
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function listComments(articleId: string): Promise<Result<ArticleComment[]>> {
  const { data, error } = await supabase
    .from('article_comments')
    .select('*')
    .eq('article_id', articleId)
    .order('created_at', { ascending: true });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function toggleArticleLike(articleId: string): Promise<Result<boolean>> {
  const { data, error } = await supabase.rpc('toggle_article_like', { article_id: articleId });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function toggleArticleBookmark(articleId: string): Promise<Result<boolean>> {
  const { data, error } = await supabase.rpc('toggle_article_bookmark', { article_id: articleId });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function recordArticleRead(articleId: string): Promise<Result<void>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);
  const { error } = await supabase.rpc('record_article_read', {
    article_id: articleId,
    reader_id: userResult.value,
  });
  if (error) return fail(error.message, error);
  return ok(undefined);
}

export async function postComment(
  articleId: string,
  body: string,
  parentCommentId: string | null = null,
): Promise<Result<string>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);

  const { data: appUser, error: userError } = await supabase
    .from('users')
    .select('name, photo_url')
    .eq('id', userResult.value)
    .single();
  if (userError) return fail(userError.message, userError);

  const { data, error } = await supabase.rpc('post_article_comment', {
    article_id: articleId,
    author_id: userResult.value,
    author_name: appUser.name ?? 'Student',
    author_photo_url: appUser.photo_url,
    parent_comment_id: parentCommentId,
    body,
  });
  if (error) return fail(error.message, error);
  return ok(data);
}
