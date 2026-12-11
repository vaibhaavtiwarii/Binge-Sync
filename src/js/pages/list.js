/**
 * Binge Sync - My List Page JavaScript
 * Loads synced personal list from Supabase (or localStorage when signed out),
 * with filtering by type/status, sorting, grid/list view toggle, and live stats.
 */

import { createPosterCard, renderSkeletonCards, showToast, escapeHtml } from '../main.js';
import { getMyList, saveEntry, removeEntry } from '../api/listService.js';
import { getCurrentUser } from '../api/auth.js';
import { exportListAsJson, exportListAsCsv, parseImportFile } from '../utils/importExport.js';

let allEntries = [];
let filteredEntries = [];
let currentView = 'grid';

const listGrid = document.getElementById('listGrid');
const typeFilter = document.getElementById('listTypeFilter');
const statusFilter = document.getElementById('listStatusFilter');
const sortSelect = document.getElementById('listSort');
const gridViewBtn = document.getElementById('gridView');
const listViewBtn = document.getElementById('listView');
const statsContainer = document.getElementById('listStats');

function updateStats(entries) {
  if (!statsContainer) return;
  const total = entries.length;
  const active = entries.filter((e) => e.status === 'watching' || e.status === 'playing').length;
  const completed = entries.filter((e) => e.status === 'completed' || e.status === 'finished').length;
  const planned = entries.filter((e) => e.status === 'plan-to-watch' || e.status === 'plan-to-play').length;

  const values = statsContainer.querySelectorAll('.stat-value');
  if (values.length >= 4) {
    values[0].textContent = String(total);
    values[1].textContent = String(active);
    values[2].textContent = String(completed);
    values[3].textContent = String(planned);
  }
}

function applyFiltersAndSort() {
  const type = typeFilter?.value || '';
  const status = statusFilter?.value || '';
  const sortBy = sortSelect?.value || 'date-added';

  filteredEntries = allEntries.filter((item) => {
    if (type && item.type !== type) return false;
    if (status && item.status !== status) return false;
    return true;
  });

  filteredEntries.sort((a, b) => {
    switch (sortBy) {
      case 'date-added-old':
        return new Date(a.updatedAt || 0) - new Date(b.updatedAt || 0);
      case 'rating':
        return (b.rating || 0) - (a.rating || 0);
      case 'rating-low':
        return (a.rating || 0) - (b.rating || 0);
      case 'title':
        return a.title.localeCompare(b.title);
      case 'title-z':
        return b.title.localeCompare(a.title);
      case 'year':
        return (b.year || 0) - (a.year || 0);
      case 'year-old':
        return (a.year || 0) - (b.year || 0);
      case 'progress':
        return (b.progress || 0) - (a.progress || 0);
      case 'date-added':
      default:
        return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
    }
  });

  renderEntries();
}

function formatStatus(status) {
  return String(status || '')
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function renderEntries() {
  if (!listGrid) return;

  if (filteredEntries.length === 0) {
    listGrid.className = 'poster-grid';
    listGrid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h3 class="empty-title">Your list is empty</h3>
        <p class="empty-description">Browse Anime, Movies, Series, or Games and click + or Save to start tracking.</p>
        <a href="/anime.html" class="btn btn-primary" style="margin-top: 1rem;">Browse Titles</a>
      </div>
    `;
    return;
  }

  listGrid.innerHTML = '';

  if (currentView === 'grid') {
    listGrid.className = 'poster-grid';
    filteredEntries.forEach((item) => {
      listGrid.appendChild(createPosterCard(item));
    });
  } else {
    listGrid.className = 'list-view-container';
    filteredEntries.forEach((item) => {
      const row = document.createElement('article');
      row.className = 'list-row';
      const detailUrl = `/detail.html?type=${encodeURIComponent(item.type)}&id=${encodeURIComponent(item.externalId || item.id)}`;
      const epText = item.episodes
        ? `${item.progress || 0} / ${item.episodes} ${item.type === 'manga' ? 'ch' : 'ep'}`
        : item.progress
        ? `${item.progress} ${item.type === 'manga' ? 'ch' : 'ep'}`
        : '—';
      const progressText =
        item.type === 'game'
          ? `${item.progress || 0} hrs`
          : (item.type === 'anime' || item.type === 'series') && item.seasonProgress > 1
          ? `S${item.seasonProgress} • ${epText}`
          : epText;

      row.innerHTML = `
        <a href="${detailUrl}" class="list-row-thumb-link">
          <img class="list-row-thumb" src="${escapeHtml(item.coverUrl || '')}" alt="${escapeHtml(item.title)}" loading="lazy">
        </a>
        <div class="list-row-main">
          <a href="${detailUrl}" class="list-row-title">${escapeHtml(item.title)}</a>
          <div class="list-row-meta">
            <span class="detail-type-badge">${escapeHtml(item.type.toUpperCase())}</span>
            <span>${item.year || '—'}</span>
            <span>${escapeHtml(formatStatus(item.status))}</span>
            <span>Progress: ${escapeHtml(progressText)}</span>
            ${item.rating ? `<span>★ ${item.rating}/10</span>` : ''}
          </div>
          ${item.notes ? `<p class="list-row-notes">${escapeHtml(item.notes)}</p>` : ''}
        </div>
        <div class="list-row-actions">
          <a href="${detailUrl}" class="btn btn-secondary btn-sm">Edit</a>
          <button type="button" class="btn btn-ghost btn-sm list-remove-btn" data-id="${escapeHtml(item.id)}">Remove</button>
        </div>
      `;

      row.querySelector('.list-remove-btn')?.addEventListener('click', async () => {
        await removeEntry(item.id);
        allEntries = allEntries.filter((e) => e.id !== item.id);
        updateStats(allEntries);
        applyFiltersAndSort();
        showToast(`Removed "${item.title}"`);
      });

      listGrid.appendChild(row);
    });
  }
}

function setView(view) {
  currentView = view;
  gridViewBtn?.setAttribute('aria-pressed', String(view === 'grid'));
  listViewBtn?.setAttribute('aria-pressed', String(view === 'list'));
  renderEntries();
}

async function init() {
  if (listGrid) renderSkeletonCards(listGrid, 8);

  const user = await getCurrentUser();
  if (!user) {
    const desc = document.querySelector('.page-description');
    if (desc) {
      desc.innerHTML = `Tracking locally on this device. <a href="/auth.html" style="color: var(--accent); text-decoration: underline;">Sign in</a> to sync across devices.`;
    }
  }

  allEntries = await getMyList();
  updateStats(allEntries);
  applyFiltersAndSort();

  typeFilter?.addEventListener('change', applyFiltersAndSort);
  statusFilter?.addEventListener('change', applyFiltersAndSort);
  sortSelect?.addEventListener('change', applyFiltersAndSort);
  gridViewBtn?.addEventListener('click', () => setView('grid'));
  listViewBtn?.addEventListener('click', () => setView('list'));

  // Phase 6: Random Picker
  const randomBtn = document.getElementById('randomPickerBtn');
  const randomResult = document.getElementById('randomPickerResult');
  randomBtn?.addEventListener('click', () => {
    const planned = allEntries.filter(
      (e) => e.status === 'plan-to-watch' || e.status === 'plan-to-play'
    );
    const pool = planned.length > 0 ? planned : allEntries;
    if (pool.length === 0) {
      showToast('Add some titles to your list first!');
      return;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const detailUrl = `/detail.html?type=${encodeURIComponent(pick.type)}&id=${encodeURIComponent(pick.externalId || pick.id)}`;
    if (randomResult) {
      randomResult.hidden = false;
      randomResult.innerHTML = `
        <div class="compare-banner">
          <div>
            <span style="font-size: 0.78rem; color: var(--color-accent); font-weight: 700; text-transform: uppercase;">Tonight's Pick</span>
            <h3 style="margin: 0.2rem 0;">${escapeHtml(pick.title)}</h3>
            <p style="margin: 0; color: var(--color-text-secondary); font-size: 0.88rem;">${escapeHtml(pick.type.toUpperCase())} ${pick.year ? `• ${pick.year}` : ''}</p>
          </div>
          <a href="${detailUrl}" class="btn btn-primary btn-sm">Open Title →</a>
        </div>
      `;
    }
  });

  // Phase 6: Export JSON / CSV
  document.getElementById('exportJsonBtn')?.addEventListener('click', () => {
    if (allEntries.length === 0) return showToast('Your list is empty.');
    exportListAsJson(allEntries);
    showToast('Exported list as JSON!', 'success');
  });

  document.getElementById('exportCsvBtn')?.addEventListener('click', () => {
    if (allEntries.length === 0) return showToast('Your list is empty.');
    exportListAsCsv(allEntries);
    showToast('Exported list as CSV!', 'success');
  });

  // Phase 6: Import MAL / Letterboxd / JSON
  document.getElementById('importFileInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportFile(file.name, text);
      if (imported.length === 0) {
        showToast('No titles found in that file.');
        return;
      }
      showToast(`Importing ${imported.length} titles...`);
      for (const item of imported.slice(0, 100)) {
        await saveEntry(item, { status: item.status, rating: item.rating, progress: item.progress, notes: item.notes });
      }
      allEntries = await getMyList();
      updateStats(allEntries);
      applyFiltersAndSort();
      showToast(`Imported ${Math.min(imported.length, 100)} titles!`, 'success');
    } catch (err) {
      showToast(err.message || 'Import failed');
    } finally {
      e.target.value = '';
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
