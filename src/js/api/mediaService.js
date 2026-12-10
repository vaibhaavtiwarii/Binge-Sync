/**
 * Binge Sync - Unified Media Service
 * Routes browse, search, and detail requests to Jikan, TMDB, or RAWG.
 */

import {
  fetchAnimeList,
  fetchAnimeDetails,
  fetchMangaList,
  fetchMangaDetails,
} from './anilist.js';
import {
  fetchMovieList,
  fetchSeriesList,
  fetchTrendingMovies,
  fetchTrendingSeries,
  fetchMovieDetails,
  fetchSeriesDetails,
} from './tmdb.js';
import {
  fetchIgdbGameList as fetchGameList,
  fetchIgdbGameDetails as fetchGameDetails,
} from './igdb.js';

/**
 * Fetch trending items across all 4 categories for the Home page.
 * Gracefully skips any API whose key isn't configured yet.
 */
export async function fetchHomeTrending() {
  const results = await Promise.allSettled([
    fetchAnimeList({ page: 1, sort: 'popular' }).then((r) => r.items.slice(0, 4)),
    fetchTrendingMovies().then((items) => items.slice(0, 4)),
    fetchTrendingSeries().then((items) => items.slice(0, 4)),
    fetchGameList({ page: 1, sort: 'popular' }).then((r) => r.items.slice(0, 4)),
  ]);

  const combined = [];
  const warnings = [];

  results.forEach((res, idx) => {
    const names = ['Anime (AniList)', 'Movies (TMDB)', 'Series (TMDB)', 'Games (IGDB)'];
    if (res.status === 'fulfilled') {
      combined.push(...res.value);
    } else {
      warnings.push(`${names[idx]}: ${res.reason?.message || 'Unavailable'}`);
    }
  });

  return { items: combined, warnings };
}

/**
 * Fetch details for a single title by type & external ID.
 */
export async function fetchTitleDetails(type, externalId) {
  switch (type) {
    case 'anime':
      return fetchAnimeDetails(externalId);
    case 'manga':
      return fetchMangaDetails(externalId);
    case 'movie':
      return fetchMovieDetails(externalId);
    case 'series':
      return fetchSeriesDetails(externalId);
    case 'game':
      return fetchGameDetails(externalId);
    default:
      throw new Error(`Unknown media type: ${type}`);
  }
}

export { fetchAnimeList, fetchMangaList, fetchMovieList, fetchSeriesList, fetchGameList };
