/**
 * Binge Sync - AniList GraphQL API Module (Anime)
 * Free public API, no API key required.
 */

import { getCached, setCached } from './cache.js';
import { getApiUrl } from './config.js';

const ANILIST_GENRES = {
  action: 'Action',
  adventure: 'Adventure',
  comedy: 'Comedy',
  drama: 'Drama',
  fantasy: 'Fantasy',
  'sci-fi': 'Sci-Fi',
  'slice-of-life': 'Slice of Life',
  sports: 'Sports',
};

async function anilistFetch(query, variables = {}) {
  const cacheKey = `anilist_${JSON.stringify({ query, variables })}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const res = await fetch(getApiUrl('/api/anilist'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });

  const json = await res.json();
  if (!res.ok || json.errors) {
    const msg = json.errors?.[0]?.message || json.message || `AniList error (${res.status})`;
    throw new Error(msg);
  }

  setCached(cacheKey, json);
  return json;
}

function stripHtml(html) {
  if (!html) return 'No synopsis available.';
  return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

export function normalizeAniListAnime(raw, mediaType = 'anime') {
  return {
    id: `${mediaType}-${raw.id}`,
    externalId: String(raw.id),
    source: 'anilist',
    type: mediaType,
    title: raw.title?.english || raw.title?.romaji || 'Untitled',
    year: raw.seasonYear || raw.startDate?.year || null,
    coverUrl: raw.coverImage?.extraLarge || raw.coverImage?.large || '',
    rating: typeof raw.averageScore === 'number' && raw.averageScore > 0
      ? Number((raw.averageScore / 10).toFixed(1))
      : null,
    synopsis: stripHtml(raw.description),
    genres: raw.genres || [],
    episodes: mediaType === 'manga' ? (raw.chapters || null) : (raw.episodes || null),
    runtime: mediaType === 'manga'
      ? (raw.volumes ? `${raw.volumes} vols` : null)
      : (raw.duration ? `${raw.duration} min/ep` : null),
    statusText: raw.status || '',
  };
}

export async function fetchAnimeList({ page = 1, query = '', genre = '', sort = 'popular', year = '' } = {}) {
  const sortMap = {
    popular: 'POPULARITY_DESC',
    rating: 'SCORE_DESC',
    newest: 'START_DATE_DESC',
    oldest: 'START_DATE',
    title: 'TITLE_ROMAJI',
  };

  const variables = {
    page,
    perPage: 20,
    sort: [sortMap[sort] || 'POPULARITY_DESC'],
  };

  if (query) variables.search = query;
  if (genre && ANILIST_GENRES[genre]) variables.genre = ANILIST_GENRES[genre];
  if (year && /^\d{4}$/.test(String(year))) variables.seasonYear = Number(year);

  const gql = `
    query ($page: Int, $perPage: Int, $sort: [MediaSort], $search: String, $genre: String, $seasonYear: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          lastPage
          hasNextPage
        }
        media(type: ANIME, isAdult: false, ${query ? '' : 'format_in: [TV, MOVIE],'} sort: $sort, search: $search, genre: $genre, seasonYear: $seasonYear) {
          id
          title { english romaji }
          seasonYear
          startDate { year }
          coverImage { extraLarge large }
          averageScore
          description(asHtml: false)
          genres
          episodes
          duration
          status
        }
      }
    }
  `;

  const json = await anilistFetch(gql, variables);
  const pageData = json.data?.Page;
  return {
    items: (pageData?.media || []).map((m) => normalizeAniListAnime(m, 'anime')),
    hasNextPage: Boolean(pageData?.pageInfo?.hasNextPage),
    totalPages: pageData?.pageInfo?.lastPage || page,
  };
}

export async function fetchAnimeDetails(anilistId) {
  const cacheKey = `anilist_detail_${anilistId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const gql = `
    query ($id: Int) {
      Media(id: $id, type: ANIME) {
        id
        title { english romaji }
        seasonYear
        startDate { year }
        coverImage { extraLarge large }
        averageScore
        description(asHtml: false)
        genres
        episodes
        duration
        status
      }
    }
  `;

  const json = await anilistFetch(gql, { id: Number(anilistId) });
  const normalized = normalizeAniListAnime(json.data.Media, 'anime');
  setCached(cacheKey, normalized, 24 * 60 * 60 * 1000);
  return normalized;
}

export async function fetchMangaList({ page = 1, query = '', genre = '', sort = 'popular', year = '' } = {}) {
  const sortMap = {
    popular: 'POPULARITY_DESC',
    rating: 'SCORE_DESC',
    newest: 'START_DATE_DESC',
    oldest: 'START_DATE',
    title: 'TITLE_ROMAJI',
  };

  const variables = {
    page,
    perPage: 20,
    sort: [sortMap[sort] || 'POPULARITY_DESC'],
  };

  if (query) variables.search = query;
  if (genre && ANILIST_GENRES[genre]) variables.genre = ANILIST_GENRES[genre];
  if (year && /^\d{4}$/.test(String(year))) variables.startDateGreater = Number(`${year}0000`);

  const gql = `
    query ($page: Int, $perPage: Int, $sort: [MediaSort], $search: String, $genre: String, $startDateGreater: FuzzyDateInt) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          lastPage
          hasNextPage
        }
        media(type: MANGA, isAdult: false, sort: $sort, search: $search, genre: $genre, startDate_greater: $startDateGreater) {
          id
          title { english romaji }
          startDate { year }
          coverImage { extraLarge large }
          averageScore
          description(asHtml: false)
          genres
          chapters
          volumes
          status
        }
      }
    }
  `;

  const json = await anilistFetch(gql, variables);
  const pageData = json.data?.Page;
  return {
    items: (pageData?.media || []).map((m) => normalizeAniListAnime(m, 'manga')),
    hasNextPage: Boolean(pageData?.pageInfo?.hasNextPage),
    totalPages: pageData?.pageInfo?.lastPage || page,
  };
}

export async function fetchMangaDetails(anilistId) {
  const cacheKey = `anilist_manga_detail_${anilistId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const gql = `
    query ($id: Int) {
      Media(id: $id, type: MANGA) {
        id
        title { english romaji }
        startDate { year }
        coverImage { extraLarge large }
        averageScore
        description(asHtml: false)
        genres
        chapters
        volumes
        status
      }
    }
  `;

  const json = await anilistFetch(gql, { id: Number(anilistId) });
  const normalized = normalizeAniListAnime(json.data.Media, 'manga');
  setCached(cacheKey, normalized, 24 * 60 * 60 * 1000);
  return normalized;
}
