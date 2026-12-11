/**
 * Binge Sync - Cloud & Local List Service
 * Syncs personal list entries and cached title metadata with Supabase Postgres
 * when the user is signed in, and falls back to localStorage otherwise.
 */

import { supabase, isSupabaseConfigured } from './supabaseClient.js';
import { getCurrentUser } from './auth.js';
import {
  getLocalList,
  getListEntry as getLocalEntry,
  saveListEntry as saveLocalEntry,
  removeListEntry as removeLocalEntry,
} from './cache.js';

/**
 * Cache title metadata in Supabase `titles` table so we don't hit external APIs repeatedly.
 */
async function upsertTitleInCloud(item) {
  if (!isSupabaseConfigured || !supabase) return;

  const { error } = await supabase.from('titles').upsert(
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

  if (error) {
    console.warn('Could not cache title in Supabase:', error.message);
  }
}

/**
 * Log an activity item (used for Friends activity feed in Phase 4).
 */
async function logActivity(userId, action, titleId, meta = {}) {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.from('activity').insert({
    user_id: userId,
    action,
    title_id: titleId,
    meta,
  });
}

/**
 * Get all entries for the current user's list.
 * Returns an array of normalized list entries.
 */
export async function getMyList() {
  const user = await getCurrentUser();
  if (!user || !supabase) {
    return Object.values(getLocalList());
  }

  const { data, error } = await supabase
    .from('list_entries')
    .select(`
      id,
      status,
      rating,
      progress,
      season_progress,
      started_at,
      finished_at,
      notes,
      updated_at,
      titles (
        id, external_id, source, type, title, year, cover_url, genres, episodes, seasons, runtime
      )
    `)
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false });

  if (error) {
    console.warn('Supabase getMyList failed, using localStorage:', error.message);
    return Object.values(getLocalList());
  }

  const cloudEntries = (data || [])
    .filter((row) => row.titles)
    .map((row) => ({
      id: row.titles.id,
      externalId: row.titles.external_id,
      source: row.titles.source,
      type: row.titles.type,
      title: row.titles.title,
      year: row.titles.year,
      coverUrl: row.titles.cover_url || '',
      genres: row.titles.genres || [],
      episodes: row.titles.episodes,
      seasons: row.titles.seasons,
      runtime: row.titles.runtime,
      status: row.status,
      rating: row.rating !== null ? Number(row.rating) : null,
      progress: Number(row.progress || 0),
      seasonProgress: row.season_progress || 1,
      startedAt: row.started_at || '',
      finishedAt: row.finished_at || '',
      notes: row.notes || '',
      updatedAt: row.updated_at,
    }));

/**
 * Auto-heal any broken type from earlier bugs and sync local-only entries to Supabase.
 */
function normalizeEntryType(entry) {
  const valid = ['anime', 'manga', 'movie', 'series', 'game'];
  if (valid.includes(entry.type)) return entry;
  const prefix = String(entry.id || '').split('-')[0];
  const fixedType = valid.includes(prefix) ? prefix : 'anime';
  return { ...entry, type: fixedType };
}

async function syncPendingLocalToCloud(user, localEntries, cloudIds) {
  const pending = localEntries.filter((e) => e && e.id && !cloudIds.has(e.id));
  if (pending.length === 0) return;

  for (const raw of pending.slice(0, 30)) {
    const item = normalizeEntryType(raw);
    await upsertTitleInCloud(item);
    await supabase.from('list_entries').upsert(
      {
        user_id: user.id,
        title_id: item.id,
        status: item.status || (item.type === 'game' ? 'plan-to-play' : 'plan-to-watch'),
        rating: item.rating ?? null,
        progress: Number(item.progress || 0),
        season_progress: item.seasonProgress || 1,
        started_at: item.startedAt || null,
        finished_at: item.finishedAt || null,
        notes: item.notes || '',
        updated_at: item.updatedAt || new Date().toISOString(),
      },
      { onConflict: 'user_id,title_id' }
    );
  }
}

  // Merge any local entries that haven't synced to cloud yet so nothing ever disappears
  const cloudIds = new Set(cloudEntries.map((c) => c.id));
  const localValues = Object.values(getLocalList()).map(normalizeEntryType);
  const mergedMap = new Map();
  localValues.forEach((localItem) => {
    if (localItem && localItem.id) mergedMap.set(localItem.id, localItem);
  });
  cloudEntries.forEach((cloudItem) => {
    mergedMap.set(cloudItem.id, cloudItem);
  });

  // Background-sync any local-only entries to Supabase
  syncPendingLocalToCloud(user, localValues, cloudIds).catch(() => {});

  return Array.from(mergedMap.values());
}

/**
 * Get a single entry for a title ID.
 */
export async function getEntry(titleId) {
  const user = await getCurrentUser();
  if (!user || !supabase) {
    return getLocalEntry(titleId);
  }

  const { data, error } = await supabase
    .from('list_entries')
    .select('*')
    .eq('user_id', user.id)
    .eq('title_id', titleId)
    .maybeSingle();

  if (error || !data) {
    return getLocalEntry(titleId);
  }

  return {
    id: titleId,
    status: data.status,
    rating: data.rating !== null ? Number(data.rating) : null,
    progress: Number(data.progress || 0),
    seasonProgress: data.season_progress || 1,
    startedAt: data.started_at || '',
    finishedAt: data.finished_at || '',
    notes: data.notes || '',
    updatedAt: data.updated_at,
  };
}

/**
 * Save or update an entry (syncs to Supabase if logged in, plus localStorage).
 */
export async function saveEntry(item, updates) {
  const savedLocal = saveLocalEntry(item, updates);
  const user = await getCurrentUser();

  if (!user || !supabase) {
    return { entry: savedLocal, synced: false };
  }

  await upsertTitleInCloud(item);

  const payload = {
    user_id: user.id,
    title_id: item.id,
    status: savedLocal.status,
    rating: savedLocal.rating,
    progress: savedLocal.progress,
    season_progress: savedLocal.seasonProgress,
    started_at: savedLocal.startedAt || null,
    finished_at: savedLocal.finishedAt || null,
    notes: savedLocal.notes || '',
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from('list_entries')
    .upsert(payload, { onConflict: 'user_id,title_id' });

  if (error) {
    console.warn('Supabase saveEntry failed:', error.message);
    return { entry: savedLocal, synced: false };
  }

  // Record activity
  const action =
    savedLocal.status === 'completed' || savedLocal.status === 'finished'
      ? 'completed'
      : savedLocal.rating
      ? 'rated'
      : savedLocal.status;

  await logActivity(user.id, action, item.id, {
    rating: savedLocal.rating,
    status: savedLocal.status,
  });

  return { entry: savedLocal, synced: true };
}

/**
 * Remove an entry from Supabase + localStorage.
 */
export async function removeEntry(titleId) {
  removeLocalEntry(titleId);
  const user = await getCurrentUser();
  if (!user || !supabase) return;

  await supabase
    .from('list_entries')
    .delete()
    .eq('user_id', user.id)
    .eq('title_id', titleId);
}
