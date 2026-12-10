/**
 * Binge Sync - Anime Page JavaScript
 * Connects to AniList GraphQL API (via /api/anilist) for browse, search, filters, and pagination.
 */

import { fetchAnimeList } from '../api/mediaService.js';
import { initBrowsePage } from './browsePage.js';

function init() {
  initBrowsePage({
    label: 'anime',
    gridId: 'animeGrid',
    paginationId: 'animePagination',
    searchId: 'animeSearch',
    statusFilterId: 'animeStatusFilter',
    genreFilterId: 'animeGenreFilter',
    yearFilterId: 'animeYearFilter',
    sortId: 'animeSort',
    fetcher: fetchAnimeList,
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
