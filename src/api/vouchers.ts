import { supabase } from '../lib/supabaseClient';
import { ok, fail, type Result } from '../lib/result';

export async function redeemVoucher(code: string): Promise<Result<boolean>> {
  const { data, error } = await supabase.rpc('redeem_academia_premium_voucher', { p_code: code });
  if (error) return fail(error.message, error);
  return ok(data);
}
