/**
 * Binge Sync - Authentication Module
 * Wraps Supabase Auth (Username/Email + Password & Google OAuth).
 */

import { supabase, isSupabaseConfigured } from './supabaseClient.js';

export async function getCurrentUser() {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data: sessionData } = await supabase.auth.getSession();
  if (sessionData?.session?.user) {
    return sessionData.session.user;
  }
  const { data } = await supabase.auth.getUser();
  return data?.user || null;
}

export async function getMyProfile() {
  if (!isSupabaseConfigured || !supabase) return null;
  const user = await getCurrentUser();
  if (!user) return null;

  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (data) return data;

  // Auto-create profile row if user signed up before schema trigger was added
  const fallbackName =
    user.user_metadata?.username ||
    user.user_metadata?.full_name ||
    (user.email ? user.email.split('@')[0] : 'binger');
  const cleanUsername = fallbackName
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .slice(0, 24);

  const { data: created } = await supabase
    .from('profiles')
    .upsert(
      {
        id: user.id,
        username: cleanUsername,
        display_name: user.user_metadata?.full_name || fallbackName,
        avatar_url: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanUsername)}`,
      },
      { onConflict: 'id' }
    )
    .select()
    .maybeSingle();

  return (
    created || {
      id: user.id,
      username: cleanUsername,
      display_name: fallbackName,
      avatar_url: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanUsername)}`,
      bio: '',
      privacy: 'public',
    }
  );
}

export async function signUpWithEmail(email, password, username) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env');
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        username: username.trim().toLowerCase(),
        full_name: username.trim(),
      },
    },
  });

  if (error) throw error;
  return data;
}

/**
 * Log in using either a username (e.g. "grey") OR an email address + password.
 */
export async function signInWithEmail(identifier, password) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env');
  }

  let emailToUse = identifier.trim();

  if (!emailToUse.includes('@')) {
    const { data: foundEmail, error: rpcError } = await supabase.rpc('get_email_by_username', {
      p_username: emailToUse,
    });
    if (rpcError || !foundEmail) {
      throw new Error(`No account found for username "${emailToUse}". Check spelling or try your email.`);
    }
    emailToUse = foundEmail;
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: emailToUse,
    password,
  });

  if (error) throw error;
  return data;
}

export async function signInWithGoogle() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env');
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/list.html`,
    },
  });

  if (error) throw error;
  return data;
}

export async function signOut() {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export function onAuthChange(callback) {
  if (!isSupabaseConfigured || !supabase) return () => {};
  const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session?.user || null);
  });
  return () => subscription?.subscription?.unsubscribe();
}
