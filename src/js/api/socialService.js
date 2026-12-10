/**
 * Binge Sync - Social Service (Phase 4)
 * Handles profiles, public /u/username lookups, following friends,
 * live activity feed, and popular among friends.
 */

import { supabase, isSupabaseConfigured } from './supabaseClient.js';
import { getCurrentUser } from './auth.js';

/**
 * Fetch a profile by username (respects RLS privacy policies).
 */
export async function getProfileByUsername(username) {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('username', username)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Fetch a user's list entries (for public/friends profile view).
 */
export async function getUserListEntries(userId) {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('list_entries')
    .select(`
      status, rating, progress, updated_at,
      titles ( id, external_id, source, type, title, year, cover_url, genres )
    `)
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) return [];
  return (data || [])
    .filter((r) => r.titles)
    .map((r) => ({
      id: r.titles.id,
      externalId: r.titles.external_id,
      source: r.titles.source,
      type: r.titles.type,
      title: r.titles.title,
      year: r.titles.year,
      coverUrl: r.titles.cover_url || '',
      status: r.status,
      rating: r.rating !== null ? Number(r.rating) : null,
      progress: Number(r.progress || 0),
      updatedAt: r.updated_at,
    }));
}

/**
 * Update the signed-in user's profile.
 */
export async function updateMyProfile({ displayName, username, bio, avatarUrl, privacy }) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const user = await getCurrentUser();
  if (!user) throw new Error('You must be signed in.');

  const payload = {
    id: user.id,
    updated_at: new Date().toISOString(),
  };
  if (displayName !== undefined) payload.display_name = displayName;
  if (username !== undefined) payload.username = username;
  if (bio !== undefined) payload.bio = bio;
  if (avatarUrl !== undefined) payload.avatar_url = avatarUrl;
  if (privacy !== undefined) payload.privacy = privacy;

  const { data, error } = await supabase
    .from('profiles')
    .upsert(payload, { onConflict: 'id' })
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Search users by username (for Add Friend / Search).
 */
export async function searchUsersByUsername(query) {
  if (!isSupabaseConfigured || !supabase) return [];
  const user = await getCurrentUser();
  const clean = String(query || '').trim().replace(/^@/, '');
  if (!clean) return [];

  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, bio')
    .ilike('username', `%${clean}%`)
    .limit(15);

  if (error) return [];
  return (data || []).filter((p) => p.id !== user?.id);
}

/**
 * Get following, followers, and mutual friends for a user.
 */
export async function getFollowData(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return { following: [], followers: [], friends: [] };
  }

  const [{ data: followingRows }, { data: followerRows }] = await Promise.all([
    supabase
      .from('follows')
      .select('following_id, profiles!follows_following_id_fkey(id, username, display_name, avatar_url, bio)')
      .eq('follower_id', userId),
    supabase
      .from('follows')
      .select('follower_id, profiles!follows_follower_id_fkey(id, username, display_name, avatar_url, bio)')
      .eq('following_id', userId),
  ]);

  const following = (followingRows || []).map((r) => r.profiles).filter(Boolean);
  const followers = (followerRows || []).map((r) => r.profiles).filter(Boolean);
  const followerIds = new Set(followers.map((f) => f.id));
  const friends = following.filter((f) => followerIds.has(f.id));

  return { following, followers, friends };
}

export async function isFollowingUser(targetUserId) {
  if (!isSupabaseConfigured || !supabase) return false;
  const user = await getCurrentUser();
  if (!user) return false;

  const { data } = await supabase
    .from('follows')
    .select('following_id')
    .eq('follower_id', user.id)
    .eq('following_id', targetUserId)
    .maybeSingle();

  return Boolean(data);
}

export async function followUser(targetUserId) {
  const user = await getCurrentUser();
  if (!user || !supabase) throw new Error('Sign in to follow friends.');
  const { error } = await supabase.from('follows').insert({
    follower_id: user.id,
    following_id: targetUserId,
  });
  if (error && error.code !== '23505') throw error;
}

export async function unfollowUser(targetUserId) {
  const user = await getCurrentUser();
  if (!user || !supabase) throw new Error('Sign in first.');
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', user.id)
    .eq('following_id', targetUserId);
  if (error) throw error;
}

/**
 * Fetch activity feed for people the current user follows (and self).
 */
export async function getActivityFeed(limit = 30) {
  if (!isSupabaseConfigured || !supabase) return [];
  const user = await getCurrentUser();
  if (!user) return [];

  const { following } = await getFollowData(user.id);
  const ids = [user.id, ...following.map((f) => f.id)];

  const { data, error } = await supabase
    .from('activity')
    .select(`
      id, action, meta, created_at,
      profiles ( id, username, display_name, avatar_url ),
      titles ( id, external_id, type, title, cover_url )
    `)
    .in('user_id', ids)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) return [];
  return (data || []).filter((row) => row.profiles && row.titles);
}

/**
 * Fetch titles popular among friends you follow.
 */
export async function getPopularAmongFriends(limit = 8) {
  if (!isSupabaseConfigured || !supabase) return [];
  const user = await getCurrentUser();
  if (!user) return [];

  const { following } = await getFollowData(user.id);
  if (following.length === 0) return [];

  const { data, error } = await supabase
    .from('list_entries')
    .select('title_id, rating, titles ( id, external_id, source, type, title, year, cover_url )')
    .in('user_id', following.map((f) => f.id))
    .limit(60);

  if (error || !data) return [];

  const counts = new Map();
  for (const row of data) {
    if (!row.titles) continue;
    const existing = counts.get(row.title_id) || { ...row.titles, count: 0, ratingSum: 0, ratingCount: 0 };
    existing.count += 1;
    if (row.rating) {
      existing.ratingSum += Number(row.rating);
      existing.ratingCount += 1;
    }
    counts.set(row.title_id, existing);
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((t) => ({
      id: t.id,
      externalId: t.external_id,
      source: t.source,
      type: t.type,
      title: t.title,
      year: t.year,
      coverUrl: t.cover_url || '',
      rating: t.ratingCount ? Number((t.ratingSum / t.ratingCount).toFixed(1)) : null,
    }));
}
