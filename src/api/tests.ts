import { supabase } from '../lib/supabaseClient';
import { ok, fail, isSuccess, type Result } from '../lib/result';
import { getCurrentUserId } from '../lib/currentUser';
import type { Database } from '../types/database';

export type Test = Database['public']['Tables']['tests']['Row'];
export type TestAttempt = Database['public']['Tables']['test_attempts']['Row'];

// `questions` is schema-less jsonb (`unknown[]` in types/database.ts) —
// this is the shape this app's quiz UI assumes based on the difficulty/
// MCQ/structured/long-form description in the schema summary. It has
// not been verified against real rows in the live project (no network
// access to the Supabase dashboard in this environment); treat as a
// best-effort contract to confirm/adjust once real question data is
// visible, not a guaranteed-correct schema.
export interface QuizQuestion {
  id: string;
  type: 'mcq' | 'structured' | 'longForm';
  prompt: string;
  options?: string[];
  points?: number;
}

export type QuizResponses = Record<string, string | number>;

function parseQuestions(raw: unknown[]): QuizQuestion[] {
  return raw.filter(isQuizQuestion);
}

function isQuizQuestion(value: unknown): value is QuizQuestion {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    'prompt' in value &&
    'type' in value
  );
}

export async function getTest(id: string): Promise<Result<{ test: Test; questions: QuizQuestion[] }>> {
  const { data, error } = await supabase.from('tests').select('*').eq('id', id).single();
  if (error) return fail(error.message, error);
  return ok({ test: data, questions: parseQuestions(data.questions) });
}

/**
 * Submits a quiz attempt as `status: 'submitted'`. Grading (`status`
 * -> 'graded', `total_xp_awarded`, `graded_at`) is not performed
 * client-side — the schema's submitted/graded split implies it happens
 * server-side (auto for MCQ, manual for structured/long-form), so this
 * app only records the responses and waits.
 */
export async function submitAttempt(
  testId: string,
  responses: QuizResponses,
): Promise<Result<TestAttempt>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);

  const { data, error } = await supabase
    .from('test_attempts')
    .insert({
      test_id: testId,
      user_id: userResult.value,
      responses,
      status: 'submitted',
      submitted_at: new Date().toISOString(),
    })
    .select('*')
    .single();
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function getAttempt(id: string): Promise<Result<TestAttempt>> {
  const { data, error } = await supabase.from('test_attempts').select('*').eq('id', id).single();
  if (error) return fail(error.message, error);
  return ok(data);
}
