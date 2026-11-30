import { supabase } from '../lib/supabaseClient';
import { ok, fail, type Result } from '../lib/result';
import type { Database } from '../types/database';

export type CourseLevel = Database['public']['Tables']['course_levels']['Row'];
export type Course = Database['public']['Tables']['courses']['Row'];

function distinctSorted(values: string[]): string[] {
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
}

export async function listLevels(): Promise<Result<CourseLevel[]>> {
  const { data, error } = await supabase.from('course_levels').select('*').order('sort_order');
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function listSubjects(level: string): Promise<Result<string[]>> {
  const { data, error } = await supabase
    .from('courses')
    .select('category')
    .eq('level', level)
    .eq('published', true);
  if (error) return fail(error.message, error);
  return ok(distinctSorted(data.map((row) => row.category)));
}

export async function listTopics(level: string, subject: string): Promise<Result<string[]>> {
  const { data, error } = await supabase
    .from('courses')
    .select('topic')
    .eq('level', level)
    .eq('category', subject)
    .eq('published', true);
  if (error) return fail(error.message, error);
  return ok(distinctSorted(data.map((row) => row.topic)));
}

export async function listCourses(
  level: string,
  subject: string,
  topic: string,
): Promise<Result<Course[]>> {
  const { data, error } = await supabase
    .from('courses')
    .select('*')
    .eq('level', level)
    .eq('category', subject)
    .eq('topic', topic)
    .eq('published', true)
    .order('sort_order', { ascending: true, nullsFirst: false });
  if (error) return fail(error.message, error);
  return ok(data);
}

export function courseDetailPath(course: Course): string {
  return `/courses/${encodeURIComponent(course.level)}/${encodeURIComponent(course.category)}/${encodeURIComponent(course.topic)}/${course.id}`;
}

export async function getCourse(id: string): Promise<Result<Course>> {
  const { data, error } = await supabase.from('courses').select('*').eq('id', id).single();
  if (error) return fail(error.message, error);
  return ok(data);
}
