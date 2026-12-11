/**
 * Binge Sync - TMDB API Module (Movies & Series)
 * Calls our /api/tmdb serverless proxy so TMDB_API_KEY stays secret.
 */

import { getCached, setCached } from './cache.js';
import { getApiUrl } from './config.js';

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w342';
const TMDB_LARGE_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';

// Standard TMDB Genre IDs for quick dropdown mapping
export const MOVIE_GENRES = {
  action: 28,
  adventure: 12,
  animation: 16,
  comedy: 35,
  crime: 80,
  documentary: 99,
  drama: 18,
  fantasy: 14,
  horror: 27,
  mystery: 9648,
  romance: 10749,
  'sci-fi': 878,
  thriller: 53,
};

export const SERIES_GENRES = {
  action: 10759,
  animation: 16,
  comedy: 35,
  crime: 80,
  documentary: 99,
  drama: 18,
  fantasy: 10765,
  mystery: 9648,
  'sci-fi': 10765,
};

async function tmdbFetch(endpoint, params = {}) {
  const query = new URLSearchParams({ endpoint, ...params }).toString();
  const cacheKey = `tmdb_${query}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const res = await fetch(getApiUrl(`/api/tmdb?${query}`));
  const json = await res.json();

  if (!res.ok) {
    const err = new Error(json.message || json.error || `TMDB error (${res.status})`);
    err.code = json.error;
    throw err;
  }

  setCached(cacheKey, json);
  return json;
}

export function normalizeMovie(raw, large = false) {
  const base = large ? TMDB_LARGE_IMAGE_BASE : TMDB_IMAGE_BASE;
  return {
    id: `movie-${raw.id}`,
    externalId: String(raw.id),
    source: 'tmdb',
    type: 'movie',
    title: raw.title || raw.original_title || 'Untitled Movie',
    year: raw.release_date ? Number(raw.release_date.slice(0, 4)) : null,
    coverUrl: raw.poster_path ? `${base}${raw.poster_path}` : '',
    rating: typeof raw.vote_average === 'number' && raw.vote_average > 0 ? Number(raw.vote_average.toFixed(1)) : null,
    synopsis: raw.overview || 'No synopsis available.',
    genres: (raw.genres || []).map((g) => g.name),
    runtime: raw.runtime ? `${raw.runtime} min` : null,
    statusText: raw.status || '',
  };
}

export function normalizeSeries(raw, large = false) {
  const base = large ? TMDB_LARGE_IMAGE_BASE : TMDB_IMAGE_BASE;
  const epRuntime =
    (Array.isArray(raw.episode_run_time) && raw.episode_run_time[0]) ||
    raw.last_episode_to_air?.runtime ||
    null;

  return {
    id: `series-${raw.id}`,
    externalId: String(raw.id),
    source: 'tmdb',
    type: 'series',
    title: raw.name || raw.original_name || 'Untitled Series',
    year: raw.first_air_date ? Number(raw.first_air_date.slice(0, 4)) : null,
    coverUrl: raw.poster_path ? `${base}${raw.poster_path}` : '',
    rating: typeof raw.vote_average === 'number' && raw.vote_average > 0 ? Number(raw.vote_average.toFixed(1)) : null,
    synopsis: raw.overview || 'No synopsis available.',
    genres: (raw.genres || []).map((g) => g.name),
    episodes: raw.number_of_episodes || null,
    seasons: raw.number_of_seasons || null,
    runtime: epRuntime ? `${epRuntime} min/ep` : null,
    statusText: raw.status || '',
  };
}

export async function fetchMovieList({ page = 1, query = '', genre = '', sort = 'popular', year = '' } = {}) {
  let json;
  if (query) {
    json = await tmdbFetch('/search/movie', {
      query,
      page: String(page),
      ...(year ? { primary_release_year: year } : {}),
    });
  } else {
    const sortMap = {
      popular: 'popularity.desc',
      rating: 'vote_average.desc',
      newest: 'primary_release_date.desc',
      oldest: 'primary_release_date.asc',
      title: 'original_title.asc',
    };
    const params = {
      page: String(page),
      sort_by: sortMap[sort] || 'popularity.desc',
      ...(sort === 'rating' ? { 'vote_count.gte': '200' } : {}),
      ...(genre && MOVIE_GENRES[genre] ? { with_genres: String(MOVIE_GENRES[genre]) } : {}),
      ...(year ? { primary_release_year: year } : {}),
    };
    json = await tmdbFetch('/discover/movie', params);
  }

  return {
    items: (json.results || []).map((item) => normalizeMovie(item)),
    hasNextPage: page < (json.total_pages || 1),
    totalPages: Math.min(json.total_pages || 1, 500),
  };
}

export async function fetchSeriesList({ page = 1, query = '', genre = '', sort = 'popular', year = '' } = {}) {
  let json;
  if (query) {
    json = await tmdbFetch('/search/tv', {
      query,
      page: String(page),
      ...(year ? { first_air_date_year: year } : {}),
    });
  } else {
    const sortMap = {
      popular: 'popularity.desc',
      rating: 'vote_average.desc',
      newest: 'first_air_date.desc',
      oldest: 'first_air_date.asc',
      title: 'name.asc',
    };
    const params = {
      page: String(page),
      sort_by: sortMap[sort] || 'popularity.desc',
      ...(sort === 'rating' ? { 'vote_count.gte': '200' } : {}),
      ...(genre && SERIES_GENRES[genre] ? { with_genres: String(SERIES_GENRES[genre]) } : {}),
      ...(year ? { first_air_date_year: year } : {}),
    };
    json = await tmdbFetch('/discover/tv', params);
  }

  return {
    items: (json.results || []).map((item) => normalizeSeries(item)),
    hasNextPage: page < (json.total_pages || 1),
    totalPages: Math.min(json.total_pages || 1, 500),
  };
}

export async function fetchTrendingMovies() {
  const json = await tmdbFetch('/trending/movie/week');
  return (json.results || []).map((item) => normalizeMovie(item));
}

export async function fetchTrendingSeries() {
  const json = await tmdbFetch('/trending/tv/week');
  return (json.results || []).map((item) => normalizeSeries(item));
}

export async function fetchMovieDetails(tmdbId) {
  const cacheKey = `tmdb_movie_detail_${tmdbId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const json = await tmdbFetch(`/movie/${encodeURIComponent(tmdbId)}`);
  const normalized = normalizeMovie(json, true);
  setCached(cacheKey, normalized, 24 * 60 * 60 * 1000);
  return normalized;
}

export async function fetchSeriesDetails(tmdbId) {
  const cacheKey = `tmdb_series_detail_${tmdbId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const json = await tmdbFetch(`/tv/${encodeURIComponent(tmdbId)}`);
  const normalized = normalizeSeries(json, true);
  setCached(cacheKey, normalized, 24 * 60 * 60 * 1000);
  return normalized;
}
