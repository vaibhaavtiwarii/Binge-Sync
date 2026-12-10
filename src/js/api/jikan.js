/**
 * Binge Sync - Jikan API Module (MyAnimeList)
 * Free public API, no API key required.
 * Docs: https://docs.api.jikan.moe/
 */

import { getCached, setCached } from './cache.js';

async function jikanFetch(path) {
  const cacheKey = `jikan_${path}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const res = await fetch(`/api/jikan?path=${encodeURIComponent(path)}`);
  const json = await res.json();

  if (!res.ok) {
    throw new Error(json.message || `Jikan API error (${res.status})`);
  }

  setCached(cacheKey, json);
  return json;
}

export function normalizeAnime(raw) {
  const cover =
    raw.images?.webp?.large_image_url ||
    raw.images?.jpg?.large_image_url ||
    raw.images?.jpg?.image_url ||
    '';

  return {
    id: `anime-${raw.mal_id}`,
    externalId: String(raw.mal_id),
    source: 'jikan',
    type: 'anime',
    title: raw.title_english || raw.title || 'Untitled Anime',
    year: raw.year || (raw.aired?.from ? new Date(raw.aired.from).getFullYear() : null),
    coverUrl: cover,
    rating: typeof raw.score === 'number' ? raw.score : null,
    synopsis: raw.synopsis || 'No synopsis available.',
    genres: (raw.genres || []).map((g) => g.name),
    episodes: raw.episodes || null,
    runtime: raw.duration || null,
    statusText: raw.status || '',
  };
}

/**
 * Fetch trending/top anime or search with filters.
 */
export async function fetchAnimeList({ page = 1, query = '', genreId = '', sort = 'popular', year = '' } = {}) {
  let path = '';
  const params = new URLSearchParams({
    page: String(page),
    limit: '20',
    sfw: 'true',
  });

  if (query) {
    params.set('q', query);
  }
  if (genreId) {
    params.set('genres', genreId);
  }
  if (year) {
    params.set('start_date', `${year}-01-01`);
    params.set('end_date', `${year}-12-31`);
  }

  // Map UI sort options to Jikan parameters
  if (!query && !genreId && !year && sort === 'popular') {
    path = `/top/anime?${params.toString()}`;
  } else {
    switch (sort) {
      case 'rating':
        params.set('order_by', 'score');
        params.set('sort', 'desc');
        break;
      case 'newest':
        params.set('order_by', 'start_date');
        params.set('sort', 'desc');
        break;
      case 'oldest':
        params.set('order_by', 'start_date');
        params.set('sort', 'asc');
        break;
      case 'title':
        params.set('order_by', 'title');
        params.set('sort', 'asc');
        break;
      default:
        params.set('order_by', 'members');
        params.set('sort', 'desc');
        break;
    }
    path = `/anime?${params.toString()}`;
  }

  const json = await jikanFetch(path);
  return {
    items: (json.data || []).map(normalizeAnime),
    hasNextPage: Boolean(json.pagination?.has_next_page),
    totalPages: json.pagination?.last_visible_page || page,
  };
}

export async function fetchAnimeDetails(malId) {
  const cacheKey = `jikan_detail_${malId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const json = await jikanFetch(`/anime/${encodeURIComponent(malId)}/full`);
  const normalized = normalizeAnime(json.data);
  setCached(cacheKey, normalized, 24 * 60 * 60 * 1000);
  return normalized;
}
