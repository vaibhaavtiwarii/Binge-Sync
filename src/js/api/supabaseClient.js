/**
 * Binge Sync - Supabase Client
 * Initializes the Supabase client using Vite environment variables.
 * If VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set yet, exports null
 * so the app continues working locally with localStorage.
 */

import { createClient } from '@supabase/supabase-js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Ensure we only use the base origin (e.g. https://xyz.supabase.co) even if a path was pasted
let supabaseUrl = '';
try {
  if (rawUrl && rawUrl.startsWith('http')) {
    supabaseUrl = new URL(rawUrl).origin;
  }
} catch {
  supabaseUrl = '';
}

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl.startsWith('http')
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;
