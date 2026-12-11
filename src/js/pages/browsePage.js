/**
 * Binge Sync - Shared Browse Page Controller
 * Powers Anime (Jikan), Movies (TMDB), Series (TMDB), and Games (RAWG) pages
 * with skeleton loaders, debounced search, filters, pagination, and error handling.
 */

import { createPosterCard, renderSkeletonCards, escapeHtml } from '../main.js';
import { getLocalList } from '../api/cache.js';

/**
 * Strip season/part suffixes so the browse grid shows the main title once
 * instead of repeating Season 2, Season 3, Part 2, Final Season, etc.
 */
function getBaseTitleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/\b(the\s+)?final\s+season.*$/i, '')
    .replace(/\bseason\s+\d+.*$/i, '')
    .replace(/\b\d+(st|nd|rd|th)\s+season.*$/i, '')
    .replace(/\bpart\s+(\d+|[ivx]+).*$/i, '')
    .replace(/\bcour\s+\d+.*$/i, '')
    .replace(/[:\-–]\s*(season|part|cour)\s+.*$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function deduplicateByBaseTitle(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = getBaseTitleKey(item.title) || item.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function initBrowsePage({
  label,
  gridId,
  paginationId,
  searchId,
  statusFilterId,
  genreFilterId,
  yearFilterId,
  sortId,
  fetcher,
  mapGenre = (g) => g,
}) {
  const grid = document.getElementById(gridId);
  const pagination = document.getElementById(paginationId);
  const prevBtn = document.getElementById('prevPage');
  const nextBtn = document.getElementById('nextPage');
  const pageInfo = document.getElementById('pageInfo');
  const searchInput = document.getElementById(searchId);
  const statusFilter = document.getElementById(statusFilterId);
  const genreFilter = document.getElementById(genreFilterId);
  const yearFilter = document.getElementById(yearFilterId);
  const sortSelect = document.getElementById(sortId);

  let currentPage = 1;
  let totalPages = 1;
  let hasNextPage = false;
  let debounceTimer = null;

  // Populate year dropdown (current year down to 1980)
  if (yearFilter) {
    const currentYear = new Date().getFullYear();
    for (let y = currentYear; y >= 1980; y--) {
      const opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = String(y);
      yearFilter.appendChild(opt);
    }
  }

  async function loadPage() {
    if (!grid) return;

    renderSkeletonCards(grid, 12);
    if (pagination) pagination.hidden = true;

    const query = searchInput?.value.trim() || '';
    const status = statusFilter?.value || '';
    const genre = genreFilter?.value || '';
    const year = yearFilter?.value || '';
    const sort = sortSelect?.value || 'popular';

    try {
      const result = await fetcher({
        page: currentPage,
        query,
        genre: mapGenre(genre),
        genreId: mapGenre(genre),
        year,
        sort,
      });

      let items = deduplicateByBaseTitle(result.items || []);

      // Filter by "My Status" using the user's saved list
      if (status) {
        const myList = getLocalList();
        items = items.filter((item) => myList[item.id]?.status === status);
      }

      hasNextPage = Boolean(result.hasNextPage);
      totalPages = result.totalPages || currentPage;

      if (items.length === 0) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column: 1 / -1;">
            <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <h3 class="empty-title">No ${escapeHtml(label)} found</h3>
            <p class="empty-description">Try adjusting your search or filters.</p>
          </div>
        `;
        return;
      }

      grid.innerHTML = '';
      items.forEach((item, index) => {
        const card = createPosterCard(item);
        card.style.animationDelay = `${index * 25}ms`;
        card.classList.add('fade-in-up');
        grid.appendChild(card);
      });

      if (pagination) {
        pagination.hidden = currentPage === 1 && !hasNextPage;
        if (pageInfo) pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
        if (prevBtn) prevBtn.disabled = currentPage <= 1;
        if (nextBtn) nextBtn.disabled = !hasNextPage;
      }
    } catch (error) {
      const isMissingKey =
        error.code === 'TMDB_API_KEY_MISSING' || error.code === 'RAWG_API_KEY_MISSING';

      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <h3 class="empty-title">${isMissingKey ? 'API Key Needed' : `Could not load ${escapeHtml(label)}`}</h3>
          <p class="empty-description">${escapeHtml(error.message || 'Please check your internet connection and try again.')}</p>
          <button class="btn btn-secondary btn-sm" id="retryLoadBtn" style="margin-top: 1rem;">Retry</button>
        </div>
      `;
      document.getElementById('retryLoadBtn')?.addEventListener('click', loadPage);
    }
  }

  function resetAndLoad() {
    currentPage = 1;
    loadPage();
  }

  searchInput?.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(resetAndLoad, 350);
  });

  statusFilter?.addEventListener('change', resetAndLoad);
  genreFilter?.addEventListener('change', resetAndLoad);
  yearFilter?.addEventListener('change', resetAndLoad);
  sortSelect?.addEventListener('change', resetAndLoad);

  prevBtn?.addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage -= 1;
      loadPage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  nextBtn?.addEventListener('click', () => {
    if (hasNextPage) {
      currentPage += 1;
      loadPage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  loadPage();
}
