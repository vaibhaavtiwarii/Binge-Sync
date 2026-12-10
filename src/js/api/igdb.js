/**
 * Binge Sync - IGDB API Module (Games, via Twitch OAuth)
 * Calls our /api/igdb serverless proxy so TWITCH_CLIENT_ID & TWITCH_CLIENT_SECRET stay secret.
 */

import { getCached, setCached } from './cache.js';
import { getApiUrl } from './config.js';

async function igdbFetch(params = {}) {
  const query = new URLSearchParams(params).toString();
  const cacheKey = `igdb_${query}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const res = await fetch(getApiUrl(`/api/igdb?${query}`));
  const json = await res.json();

  if (!res.ok) {
    const err = new Error(json.message || json.error || `IGDB error (${res.status})`);
    err.code = json.error;
    throw err;
  }

  setCached(cacheKey, json);
  return json;
}

export function normalizeIgdbGame(raw, large = false) {
  const size = large ? 't_cover_big' : 't_cover_big';
  const coverUrl = raw.cover?.image_id
    ? `https://images.igdb.com/igdb/image/upload/${size}/${raw.cover.image_id}.jpg`
    : '';

  // IGDB total_rating is 0–100; convert to /10 scale
  const ratingOutOf10 =
    typeof raw.total_rating === 'number' && raw.total_rating > 0
      ? Number((raw.total_rating / 10).toFixed(1))
      : null;

  return {
    id: `game-${raw.id}`,
    externalId: String(raw.id),
    source: 'igdb',
    type: 'game',
    title: raw.name || 'Untitled Game',
    year: raw.first_release_date
      ? new Date(raw.first_release_date * 1000).getUTCFullYear()
      : null,
    coverUrl,
    rating: ratingOutOf10,
    synopsis: raw.summary || 'No description available.',
    genres: (raw.genres || []).map((g) => g.name),
    runtime: null,
    statusText: (raw.platforms || [])
      .slice(0, 3)
      .map((p) => p.name)
      .filter(Boolean)
      .join(', '),
  };
}

export async function fetchIgdbGameList({ page = 1, query = '', genre = '', sort = 'popular', year = '' } = {}) {
  const json = await igdbFetch({
    action: 'list',
    page: String(page),
    query,
    genre,
    sort,
    year,
  });

  const results = json.results || [];
  return {
    items: results.map((item) => normalizeIgdbGame(item)),
    hasNextPage: results.length === 20,
    totalPages: results.length === 20 ? page + 1 : page,
  };
}

export async function fetchIgdbGameDetails(igdbId) {
  const cacheKey = `igdb_detail_${igdbId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const json = await igdbFetch({ action: 'detail', id: String(igdbId) });
  const raw = (json.results || [])[0];
  if (!raw) throw new Error('Game not found');

  const normalized = normalizeIgdbGame(raw, true);
  setCached(cacheKey, normalized, 24 * 60 * 60 * 1000);
  return normalized;
}
