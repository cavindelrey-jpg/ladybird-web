import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://ccumxxysaaphhgdzlagk.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNjdW14eHlzYWFwaGhnZHpsYWdrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc4NDI5OTEsImV4cCI6MjEwMzQxODk5MX0.uKYiAsntGYM4nxZCxuLyI8dQsbdq72HqX-Ezkml-6zQ';

export const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  DEFAULT_SUPABASE_URL;

export const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  DEFAULT_SUPABASE_ANON_KEY;

export const APP_CONTENT_BUCKET = 'app-content';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
