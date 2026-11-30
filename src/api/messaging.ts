import { supabase } from '../lib/supabaseClient';
import { ok, fail, isSuccess, type Result } from '../lib/result';
import { getCurrentUserId } from '../lib/currentUser';
import type { Database } from '../types/database';

export type Conversation = Database['public']['Tables']['conversations']['Row'];
export type DirectMessage = Database['public']['Tables']['direct_messages']['Row'];
export type PublicProfile = {
  id: string;
  name: string;
  photo_url: string | null;
  role: string;
  role_name: string | null;
};

export async function listConversations(): Promise<Result<Conversation[]>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);

  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .contains('participant_ids', [userResult.value])
    .order('last_message_at', { ascending: false, nullsFirst: false });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function getConversation(id: string): Promise<Result<Conversation>> {
  const { data, error } = await supabase.from('conversations').select('*').eq('id', id).single();
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function listMessages(conversationId: string): Promise<Result<DirectMessage[]>> {
  const { data, error } = await supabase
    .from('direct_messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .eq('deleted', false)
    .order('sent_at', { ascending: true });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function sendMessage(conversationId: string, body: string): Promise<Result<string>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);

  const { data: appUser, error: userError } = await supabase
    .from('users')
    .select('name')
    .eq('id', userResult.value)
    .single();
  if (userError) return fail(userError.message, userError);

  const { data, error } = await supabase.rpc('send_chat_message_v2', {
    conversation_id: conversationId,
    sender_id: userResult.value,
    sender_name: appUser.name ?? 'Student',
    body,
    image_url: null,
    file_url: null,
    file_name: null,
    shared_type: null,
    shared_id: null,
    shared_title: null,
    shared_subtitle: null,
    shared_thumbnail_url: null,
  });
  if (error) return fail(error.message, error);
  return ok(data);
}

export async function markConversationRead(conversationId: string): Promise<Result<void>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);
  const { error } = await supabase.rpc('mark_conversation_read', {
    conversation_id: conversationId,
    user_id: userResult.value,
  });
  if (error) return fail(error.message, error);
  return ok(undefined);
}

export async function searchUsers(query: string): Promise<Result<PublicProfile[]>> {
  const { data, error } = await supabase.rpc('search_users_public', { query });
  if (error) return fail(error.message, error);
  return ok(data);
}

/**
 * Finds an existing 1:1 conversation between the current user and
 * `otherUserId`, or creates one. No RPC exists for conversation
 * creation (only `send_chat_message_v2`, which requires an existing
 * conversation_id) — this inserts directly into `conversations`,
 * which is only correct if that table's RLS insert policy allows a
 * participant to create their own conversation row. Unverified
 * against the live project; if it 403s, conversation creation needs
 * an RPC added to the schema instead.
 */
export async function startConversation(
  otherUserId: string,
  otherUserName: string,
  otherUserPhoto: string | null,
): Promise<Result<Conversation>> {
  const userResult = await getCurrentUserId();
  if (!isSuccess(userResult)) return fail(userResult.message, userResult.cause);
  const myId = userResult.value;

  const { data: existing, error: findError } = await supabase
    .from('conversations')
    .select('*')
    .contains('participant_ids', [myId, otherUserId]);
  if (findError) return fail(findError.message, findError);
  const match = existing.find((c) => c.participant_ids.length === 2);
  if (match) return ok(match);

  const { data: me, error: meError } = await supabase
    .from('users')
    .select('name, photo_url')
    .eq('id', myId)
    .single();
  if (meError) return fail(meError.message, meError);

  const { data, error } = await supabase
    .from('conversations')
    .insert({
      participant_ids: [myId, otherUserId],
      participant_names: { [myId]: me.name ?? 'Student', [otherUserId]: otherUserName },
      participant_photos: { [myId]: me.photo_url, [otherUserId]: otherUserPhoto },
      unread_count: { [myId]: 0, [otherUserId]: 0 },
    })
    .select('*')
    .single();
  if (error) return fail(error.message, error);
  return ok(data);
}
