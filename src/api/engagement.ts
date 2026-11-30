// Engagement writes go through SECURITY DEFINER RPCs only — never a
// direct UPDATE on a denormalized counter column (like_count, views,
// etc.), matching the schema's engagement pattern.
import { supabase } from '../lib/supabaseClient';
import { ok, fail, type Result } from '../lib/result';

export async function toggleCourseLike(courseId: string): Promise<Result<boolean>> {
  const { data, error } = await supabase.rpc('toggle_course_like', { p_course_id: courseId });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function toggleCourseBookmark(courseId: string): Promise<Result<boolean>> {
  const { data, error } = await supabase.rpc('toggle_course_bookmark', { p_course_id: courseId });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function rateCourse(courseId: string, rating: number): Promise<Result<void>> {
  const { error } = await supabase.rpc('rate_course', { p_course_id: courseId, p_rating: rating });
  if (error) return fail(error.message, error);
  return ok(undefined);
}

export async function postCourseComment(courseId: string, body: string): Promise<Result<string>> {
  const { data, error } = await supabase.rpc('post_course_comment', {
    p_course_id: courseId,
    p_body: body,
  });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function markCourseEnrolled(courseId: string): Promise<Result<void>> {
  const { error } = await supabase.rpc('mark_course_enrolled', { p_course_id: courseId });
  if (error) return fail(error.message, error);
  return ok(undefined);
}

export async function incrementLessonView(lessonId: string): Promise<Result<void>> {
  const { error } = await supabase.rpc('increment_lesson_view', { p_lesson_id: lessonId });
  if (error) return fail(error.message, error);
  return ok(undefined);
}
