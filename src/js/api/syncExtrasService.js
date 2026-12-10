/**
 * Binge Sync - Phase 5 Social Extras Service
 * Compare lists (with taste-match %), friend recommendations (inbox),
 * and shared lists with voting.
 */

import { supabase, isSupabaseConfigured } from './supabaseClient.js';
import { getCurrentUser } from './auth.js';
import { getMyList } from './listService.js';
import { getProfileByUsername, getUserListEntries } from './socialService.js';

/**
 * Ensure a title exists in Supabase `titles` before referencing it in recommendations/shared lists.
 */
async function ensureTitleCached(item) {
  if (!isSupabaseConfigured || !supabase || !item) return;
  await supabase.from('titles').upsert(
    {
      id: item.id,
      external_id: String(item.externalId || item.id),
      source: item.source || 'sample',
      type: item.type,
      title: item.title,
      year: item.year || null,
      cover_url: item.coverUrl || '',
      synopsis: item.synopsis || '',
      genres: Array.isArray(item.genres) ? item.genres : [],
      episodes: item.episodes || null,
      seasons: item.seasons || null,
      runtime: item.runtime ? String(item.runtime) : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
}

// ========================================
// 1. Compare Lists & Taste Match
// ========================================
export async function compareWithFriend(friendUsername) {
  const friendProfile = await getProfileByUsername(friendUsername);
  if (!friendProfile) {
    throw new Error(`Could not find or view @${friendUsername}.`);
  }

  const [myEntries, friendEntries] = await Promise.all([
    getMyList(),
    getUserListEntries(friendProfile.id),
  ]);

  const myMap = new Map(myEntries.map((e) => [e.id, e]));
  const friendMap = new Map(friendEntries.map((e) => [e.id, e]));

  const both = [];
  const onlyMe = [];
  const onlyFriend = [];

  for (const [id, myItem] of myMap.entries()) {
    if (friendMap.has(id)) {
      both.push({ me: myItem, friend: friendMap.get(id) });
    } else {
      onlyMe.push(myItem);
    }
  }

  for (const [id, friendItem] of friendMap.entries()) {
    if (!myMap.has(id)) {
      onlyFriend.push(friendItem);
    }
  }

  // Compute Taste Match %:
  // Combines Jaccard overlap with rating similarity on shared rated titles.
  const unionCount = myMap.size + friendMap.size - both.length;
  let tasteMatch = 0;

  if (unionCount > 0) {
    const overlapScore = (both.length / unionCount) * 100;
    const ratedPairs = both.filter((p) => p.me.rating && p.friend.rating);

    if (ratedPairs.length > 0) {
      const avgDiff =
        ratedPairs.reduce((sum, p) => sum + Math.abs(p.me.rating - p.friend.rating), 0) /
        ratedPairs.length;
      const ratingSimilarity = Math.max(0, 100 - avgDiff * 12);
      tasteMatch = Math.round(overlapScore * 0.4 + ratingSimilarity * 0.6);
    } else {
      tasteMatch = Math.round(Math.min(100, overlapScore * 1.4));
    }
  }

  return {
    friend: friendProfile,
    both,
    onlyMe,
    onlyFriend,
    tasteMatch: Math.min(100, Math.max(0, tasteMatch)),
  };
}

// ========================================
// 2. Recommendations & Notifications
// ========================================
export async function sendRecommendation({ toUsername, item, note = '' }) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const user = await getCurrentUser();
  if (!user) throw new Error('Sign in to recommend titles to friends.');

  const cleanUsername = String(toUsername || '').trim().toLowerCase().replace(/^@/, '');
  const recipient = await getProfileByUsername(cleanUsername);
  if (!recipient) {
    throw new Error(`No user found with username @${cleanUsername}.`);
  }
  if (recipient.id === user.id) {
    throw new Error('You cannot recommend a title to yourself.');
  }

  await ensureTitleCached(item);

  const { error } = await supabase.from('recommendations').insert({
    from_user: user.id,
    to_user: recipient.id,
    title_id: item.id,
    note: note.trim(),
  });

  if (error) throw error;
  return recipient;
}

export async function getIncomingRecommendations() {
  if (!isSupabaseConfigured || !supabase) return [];
  const user = await getCurrentUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from('recommendations')
    .select(`
      id, note, is_read, created_at,
      sender:profiles!recommendations_from_user_fkey(id, username, display_name, avatar_url),
      titles(id, external_id, type, title, year, cover_url)
    `)
    .eq('to_user', user.id)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) return [];
  return (data || []).filter((r) => r.sender && r.titles);
}

export async function markRecommendationRead(recId) {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase
    .from('recommendations')
    .update({ is_read: true })
    .eq('id', recId);
}

// ========================================
// 3. Shared Lists & Voting
// ========================================
export async function getSharedLists() {
  if (!isSupabaseConfigured || !supabase) return [];
  const user = await getCurrentUser();
  if (!user) return [];

  const { data: lists, error } = await supabase
    .from('shared_lists')
    .select(`
      id, name, description, created_at,
      owner:profiles!shared_lists_owner_id_fkey(id, username, display_name),
      shared_list_items (
        id, created_at,
        titles(id, external_id, type, title, year, cover_url),
        added_by_profile:profiles!shared_list_items_added_by_fkey(username),
        shared_list_votes(user_id)
      )
    `)
    .order('created_at', { ascending: false });

  if (error) return [];

  return (lists || []).map((list) => ({
    ...list,
    items: (list.shared_list_items || [])
      .filter((i) => i.titles)
      .map((i) => {
        const votes = i.shared_list_votes || [];
        return {
          id: i.id,
          title: i.titles,
          addedBy: i.added_by_profile?.username || 'friend',
          voteCount: votes.length,
          hasVoted: votes.some((v) => v.user_id === user.id),
        };
      })
      .sort((a, b) => b.voteCount - a.voteCount),
  }));
}

export async function createSharedList({ name, description = '' }) {
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase is not configured.');
  const user = await getCurrentUser();
  if (!user) throw new Error('Sign in to create a shared list.');

  const { data, error } = await supabase
    .from('shared_lists')
    .insert({
      owner_id: user.id,
      name: name.trim(),
      description: description.trim(),
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function addTitleToSharedList({ listId, item }) {
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase is not configured.');
  const user = await getCurrentUser();
  if (!user) throw new Error('Sign in to add titles.');

  await ensureTitleCached(item);

  const { error } = await supabase.from('shared_list_items').insert({
    list_id: listId,
    title_id: item.id,
    added_by: user.id,
  });

  if (error) {
    if (error.code === '23505') {
      throw new Error('That title is already in this shared list.');
    }
    throw error;
  }
}

export async function toggleVoteSharedItem(listItemId, hasVoted) {
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase is not configured.');
  const user = await getCurrentUser();
  if (!user) throw new Error('Sign in to vote.');

  if (hasVoted) {
    const { error } = await supabase
      .from('shared_list_votes')
      .delete()
      .eq('list_item_id', listItemId)
      .eq('user_id', user.id);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('shared_list_votes')
      .insert({ list_item_id: listItemId, user_id: user.id });
    if (error && error.code !== '23505') throw error;
  }
}
