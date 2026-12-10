/**
 * Binge Sync - Games Page JavaScript
 * Connects to IGDB API (via /api/igdb proxy, with RAWG fallback) for browse, search, filters, and pagination.
 */

import { fetchGameList } from '../api/mediaService.js';
import { initBrowsePage } from './browsePage.js';

function init() {
  initBrowsePage({
    label: 'games',
    gridId: 'gameGrid',
    paginationId: 'gamePagination',
    searchId: 'gameSearch',
    statusFilterId: 'gameStatusFilter',
    genreFilterId: 'gameGenreFilter',
    yearFilterId: 'gameYearFilter',
    sortId: 'gameSort',
    fetcher: fetchGameList,
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
