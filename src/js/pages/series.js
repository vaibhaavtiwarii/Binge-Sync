/**
 * Binge Sync - Series Page JavaScript
 * Connects to TMDB API (via /api/tmdb proxy) for browse, search, filters, and pagination.
 */

import { fetchSeriesList } from '../api/mediaService.js';
import { initBrowsePage } from './browsePage.js';

function init() {
  initBrowsePage({
    label: 'series',
    gridId: 'seriesGrid',
    paginationId: 'seriesPagination',
    searchId: 'seriesSearch',
    statusFilterId: 'seriesStatusFilter',
    genreFilterId: 'seriesGenreFilter',
    yearFilterId: 'seriesYearFilter',
    sortId: 'seriesSort',
    fetcher: fetchSeriesList,
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
