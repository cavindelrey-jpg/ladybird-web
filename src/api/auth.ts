import { supabase } from '../lib/supabaseClient';
import { ok, fail, type Result } from '../lib/result';
import type { Database } from '../types/database';

export type AppUser = Database['public']['Tables']['users']['Row'];

export async function signIn(email: string, password: string): Promise<Result<AppUser>> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return fail(error.message, error);
  return getCurrentAppUser();
}

export async function signUp(
  email: string,
  password: string,
  name: string,
): Promise<Result<AppUser>> {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return fail(error.message, error);
  if (!data.user) return fail('Sign-up did not return a user.');

  // The `handle_new_user` trigger already inserted a public.users row for
  // this auth.uid() — this is an UPDATE, not an insert, mirroring
  // AuthService.signUpIndependent in the Flutter app.
  const { error: updateError } = await supabase
    .from('users')
    .update({ name })
    .eq('id', data.user.id);
  if (updateError) return fail(updateError.message, updateError);

  return getCurrentAppUser();
}

export async function signInWithGoogle(): Promise<Result<void>> {
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google' });
  if (error) return fail(error.message, error);
  return ok(undefined);
}

export async function signOut(): Promise<Result<void>> {
  const { error } = await supabase.auth.signOut();
  if (error) return fail(error.message, error);
  return ok(undefined);
}

export async function sendPasswordReset(email: string): Promise<Result<void>> {
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) return fail(error.message, error);
  return ok(undefined);
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<Result<void>> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user?.email) return fail('No active session.', userError);

  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: userData.user.email,
    password: currentPassword,
  });
  if (reauthError) return fail('Current password is incorrect.', reauthError);

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) return fail(error.message, error);
  return ok(undefined);
}

export async function getCurrentAppUser(): Promise<Result<AppUser>> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('Not signed in.');

  const { data, error } = await supabase.from('users').select('*').eq('id', user.id).single();
  if (error) return fail(error.message, error);
  return ok(data as AppUser);
}
