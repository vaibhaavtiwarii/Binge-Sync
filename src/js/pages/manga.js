/**
 * Binge Sync - Manga & Webtoons Page JavaScript
 * Connects to AniList GraphQL API (via /api/anilist) for manga, manhwa, and webtoons.
 */

import { fetchMangaList } from '../api/mediaService.js';
import { initBrowsePage } from './browsePage.js';

function init() {
  initBrowsePage({
    label: 'manga & webtoons',
    gridId: 'mangaGrid',
    paginationId: 'mangaPagination',
    searchId: 'mangaSearch',
    statusFilterId: 'mangaStatusFilter',
    genreFilterId: 'mangaGenreFilter',
    yearFilterId: 'mangaYearFilter',
    sortId: 'mangaSort',
    fetcher: fetchMangaList,
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
