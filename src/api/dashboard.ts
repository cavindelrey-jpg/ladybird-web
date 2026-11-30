// Every dashboard section is a two-step query (recent/enrollment join
// rows first, then the parent rows by id) rather than a single embedded
// `select('*, courses(*)')` — that syntax depends on Supabase's schema
// cache having a specific FK relationship registered for embedding,
// which isn't something this file can verify without a live connection.
// Two plain queries are slower but correct regardless of that config.
import { supabase } from '../lib/supabaseClient';
import { ok, fail, isSuccess, type Result } from '../lib/result';
import { getCurrentUserId } from '../lib/currentUser';
import type { Course } from './courses';
import type { LibraryContent } from './library';

export async function getContinueLearning(limit = 5): Promise<Result<Course[]>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);

  const { data: views, error: viewsError } = await supabase
    .from('course_recent_views')
    .select('course_id, viewed_at')
    .eq('user_id', userResult.value)
    .order('viewed_at', { ascending: false })
    .limit(limit);
  if (viewsError) return fail(viewsError.message, viewsError);
  if (views.length === 0) return ok([]);

  const ids = views.map((v) => v.course_id);
  const { data: courses, error: coursesError } = await supabase.from('courses').select('*').in('id', ids);
  if (coursesError) return fail(coursesError.message, coursesError);

  return ok(reorderByIds(courses, ids));
}

export async function getMyCourses(limit = 10): Promise<Result<Course[]>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);

  const { data: enrollments, error: enrollError } = await supabase
    .from('course_learners')
    .select('course_id')
    .eq('user_id', userResult.value)
    .limit(limit);
  if (enrollError) return fail(enrollError.message, enrollError);
  if (enrollments.length === 0) return ok([]);

  const ids = enrollments.map((e) => e.course_id);
  const { data: courses, error: coursesError } = await supabase.from('courses').select('*').in('id', ids);
  if (coursesError) return fail(coursesError.message, coursesError);

  return ok(courses);
}

export async function getRecentResources(limit = 5): Promise<Result<LibraryContent[]>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);

  const { data: views, error: viewsError } = await supabase
    .from('content_recent_views')
    .select('content_id, viewed_at')
    .eq('user_id', userResult.value)
    .order('viewed_at', { ascending: false })
    .limit(limit);
  if (viewsError) return fail(viewsError.message, viewsError);
  if (views.length === 0) return ok([]);

  const ids = views.map((v) => v.content_id);
  const { data: content, error: contentError } = await supabase
    .from('academic_content')
    .select('*')
    .in('id', ids);
  if (contentError) return fail(contentError.message, contentError);

  return ok(reorderByIds(content, ids));
}

function reorderByIds<T extends { id: string }>(rows: T[], orderedIds: string[]): T[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return orderedIds.map((id) => byId.get(id)).filter((row): row is T => row !== undefined);
}
