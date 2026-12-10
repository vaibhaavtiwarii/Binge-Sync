/**
 * Binge Sync - Anime Page JavaScript
 * Connects to Jikan API (MyAnimeList) for browse, search, filters, and pagination.
 */

import { fetchAnimeList } from '../api/mediaService.js';
import { initBrowsePage } from './browsePage.js';

const JIKAN_GENRE_IDS = {
  action: '1',
  adventure: '2',
  comedy: '4',
  drama: '8',
  fantasy: '10',
  'sci-fi': '24',
  'slice-of-life': '36',
  sports: '30',
};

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
    mapGenre: (g) => JIKAN_GENRE_IDS[g] || '',
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
