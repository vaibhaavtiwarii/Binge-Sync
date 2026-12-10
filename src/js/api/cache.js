/**
 * Binge Sync - Cache & Local List Storage
 * Caches API responses in localStorage so we don't hit external APIs repeatedly,
 * and stores personal list entries locally until Supabase sync is added in Phase 3.
 */

const CACHE_PREFIX = 'bs_cache_';
const LIST_STORAGE_KEY = 'binge-sync-list';

/**
 * Read a cached value if it hasn't expired.
 */
export function getCached(key) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const { data, expiresAt } = JSON.parse(raw);
    if (Date.now() > expiresAt) {
      localStorage.removeItem(CACHE_PREFIX + key);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

/**
 * Save a value to localStorage cache with a TTL in milliseconds.
 */
export function setCached(key, data, ttlMs = 15 * 60 * 1000) {
  try {
    localStorage.setItem(
      CACHE_PREFIX + key,
      JSON.stringify({ data, expiresAt: Date.now() + ttlMs })
    );
  } catch {
    // Ignore quota errors (e.g. private browsing)
  }
}

/**
 * Get all saved items in the user's local list (keyed by `${type}-${externalId}`).
 */
export function getLocalList() {
  try {
    const raw = localStorage.getItem(LIST_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Get a single entry from the user's local list.
 */
export function getListEntry(itemId) {
  const list = getLocalList();
  return list[itemId] || null;
}

/**
 * Save or update an entry in the user's local list.
 */
export function saveListEntry(item, updates) {
  const list = getLocalList();
  const existing = list[item.id] || {};
  const defaultStatus = item.type === 'game' ? 'plan-to-play' : 'plan-to-watch';

  list[item.id] = {
    id: item.id,
    externalId: String(item.externalId || item.id),
    source: item.source || 'sample',
    type: item.type,
    title: item.title,
    year: item.year || null,
    coverUrl: item.coverUrl || '',
    genres: item.genres || [],
    episodes: item.episodes || null,
    seasons: item.seasons || null,
    runtime: item.runtime || null,
    status: updates.status ?? existing.status ?? defaultStatus,
    rating: updates.rating !== undefined ? updates.rating : (existing.rating ?? null),
    progress: updates.progress !== undefined ? updates.progress : (existing.progress ?? 0),
    seasonProgress: updates.seasonProgress !== undefined ? updates.seasonProgress : (existing.seasonProgress ?? 1),
    startedAt: updates.startedAt !== undefined ? updates.startedAt : (existing.startedAt ?? ''),
    finishedAt: updates.finishedAt !== undefined ? updates.finishedAt : (existing.finishedAt ?? ''),
    notes: updates.notes !== undefined ? updates.notes : (existing.notes ?? ''),
    updatedAt: new Date().toISOString(),
  };

  localStorage.setItem(LIST_STORAGE_KEY, JSON.stringify(list));
  return list[item.id];
}

/**
 * Remove an entry from the user's local list.
 */
export function removeListEntry(itemId) {
  const list = getLocalList();
  delete list[itemId];
  localStorage.setItem(LIST_STORAGE_KEY, JSON.stringify(list));
}
