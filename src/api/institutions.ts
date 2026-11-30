import { supabase } from '../lib/supabaseClient';
import { ok, fail, type Result } from '../lib/result';
import type { Database } from '../types/database';

export type Institution = Database['public']['Tables']['institutions']['Row'];

export async function getInstitution(id: string): Promise<Result<Institution>> {
  const { data, error } = await supabase.from('institutions').select('*').eq('id', id).single();
  if (error) return fail(error.message, error);
  return ok(data as Institution);
}
