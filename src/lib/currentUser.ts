import { supabase } from './supabaseClient';
import { ok, fail, type Result } from './result';

export async function getCurrentUserId(): Promise<Result<string>> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('Not signed in.');
  return ok(user.id);
}
