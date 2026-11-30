import { useEffect, useState } from 'react';
import { useAsync } from './useAsync';
import { supabase } from '../lib/supabaseClient';
import { listConversations, getConversation, listMessages, type DirectMessage } from '../api/messaging';

export function useConversations() {
  return useAsync(listConversations, []);
}

export function useConversation(id: string) {
  return useAsync(() => getConversation(id), [id]);
}

/**
 * Loads message history, then subscribes to Supabase Realtime for new
 * inserts on this conversation (direct_messages is realtime-enabled in
 * the schema) so a thread updates live without polling.
 */
export function useMessages(conversationId: string) {
  const { data, loading, error, reload } = useAsync(() => listMessages(conversationId), [conversationId]);
  const [liveMessages, setLiveMessages] = useState<DirectMessage[]>([]);

  useEffect(() => {
    setLiveMessages([]);
    if (!conversationId) return;

    const channel = supabase
      .channel(`direct_messages:${conversationId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'direct_messages', filter: `conversation_id=eq.${conversationId}` },
        (payload) => setLiveMessages((prev) => [...prev, payload.new as DirectMessage]),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId]);

  const messages = data ? [...data, ...liveMessages.filter((m) => !data.some((d) => d.id === m.id))] : null;
  return { data: messages, loading, error, reload };
}
