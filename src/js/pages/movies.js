/**
 * Binge Sync - Movies Page JavaScript
 * Connects to TMDB API (via /api/tmdb proxy) for browse, search, filters, and pagination.
 */

import { fetchMovieList } from '../api/mediaService.js';
import { initBrowsePage } from './browsePage.js';

function init() {
  initBrowsePage({
    label: 'movies',
    gridId: 'movieGrid',
    paginationId: 'moviePagination',
    searchId: 'movieSearch',
    statusFilterId: 'movieStatusFilter',
    genreFilterId: 'movieGenreFilter',
    yearFilterId: 'movieYearFilter',
    sortId: 'movieSort',
    fetcher: fetchMovieList,
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
