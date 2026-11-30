import { supabase } from '../lib/supabaseClient';
import { ok, fail, type Result } from '../lib/result';
import type { Database } from '../types/database';

export type Lesson = Database['public']['Tables']['course_lessons']['Row'];

export async function listLessons(courseId: string): Promise<Result<Lesson[]>> {
  const { data, error } = await supabase
    .from('course_lessons')
    .select('*')
    .eq('course_id', courseId)
    .order('sort_order', { ascending: true, nullsFirst: false });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function getLesson(id: string): Promise<Result<Lesson>> {
  const { data, error } = await supabase.from('course_lessons').select('*').eq('id', id).single();
  if (error) return fail(error.message, error);
  return ok(data);
}
