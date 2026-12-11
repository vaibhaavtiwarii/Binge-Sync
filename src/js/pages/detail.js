/**
 * Binge Sync - Title Detail Page
 * Displays large cover, synopsis, genres, release year, episode count/runtime,
 * and interactive controls for status, rating, progress, dates, and notes.
 */

import { fetchTitleDetails } from '../api/mediaService.js';
import { getEntry, saveEntry, removeEntry } from '../api/listService.js';
import { sendRecommendation, getSharedLists, addTitleToSharedList } from '../api/syncExtrasService.js';
import { escapeHtml, showToast, sampleTrending } from '../main.js';

const container = document.getElementById('detailContainer');
const backBtn = document.getElementById('backBtn');

backBtn?.addEventListener('click', () => {
  if (window.history.length > 1) {
    window.history.back();
  } else {
    window.location.href = '/';
  }
});

function renderDetailSkeleton() {
  if (!container) return;
  container.innerHTML = `
    <div class="detail-layout">
      <div class="detail-poster-col">
        <div class="poster-skeleton detail-poster-skeleton"></div>
      </div>
      <div class="detail-info-col">
        <div class="skeleton-line skeleton-title"></div>
        <div class="skeleton-line skeleton-meta"></div>
        <div class="skeleton-line skeleton-text"></div>
        <div class="skeleton-line skeleton-text"></div>
        <div class="skeleton-line skeleton-text short"></div>
      </div>
    </div>
  `;
}

function getStatusOptions(type) {
  if (type === 'game') {
    return [
      { value: 'plan-to-play', label: 'Plan to Play' },
      { value: 'playing', label: 'Playing' },
      { value: 'finished', label: 'Finished' },
      { value: 'dropped', label: 'Dropped' },
    ];
  }
  return [
    { value: 'plan-to-watch', label: 'Plan to Watch' },
    { value: 'watching', label: 'Watching' },
    { value: 'completed', label: 'Completed' },
    { value: 'dropped', label: 'Dropped' },
  ];
}

function computeProgressRatio(item, status, progress) {
  if (status === 'completed' || status === 'finished') return 1;
  if (status === 'plan-to-watch' || status === 'plan-to-play') return 0;
  const num = Number(progress) || 0;
  if (item.episodes && item.episodes > 0) {
    return Math.min(1, Math.max(0, num / item.episodes));
  }
  if (item.type === 'game') {
    return Math.min(1, Math.max(0, num / 50));
  }
  return status === 'watching' || status === 'playing' ? 0.5 : 0;
}

async function renderDetail(item) {
  if (!container) return;
  document.title = `${item.title} - Binge Sync`;

  const saved = await getEntry(item.id);
  const statusOptions = getStatusOptions(item.type);
  const currentStatus = saved?.status || statusOptions[0].value;
  const currentRating = saved?.rating ?? '';
  const currentProgress = saved?.progress ?? 0;
  const currentSeason = saved?.seasonProgress ?? 1;
  const startedAt = saved?.startedAt || '';
  const finishedAt = saved?.finishedAt || '';
  const notes = saved?.notes || '';

  const isGame = item.type === 'game';
  const isManga = item.type === 'manga';
  const isEpisodic = item.type === 'anime' || item.type === 'series' || isManga;

  const metaParts = [];
  metaParts.push(`<span class="detail-type-badge">${escapeHtml(item.type.toUpperCase())}</span>`);
  if (item.year) metaParts.push(`<span>${item.year}</span>`);
  if (item.rating) metaParts.push(`<span>★ ${item.rating.toFixed(1)} / 10</span>`);
  if (item.episodes) metaParts.push(`<span>${item.episodes} episodes</span>`);
  if (item.seasons) metaParts.push(`<span>${item.seasons} seasons</span>`);
  if (item.runtime) metaParts.push(`<span>${escapeHtml(String(item.runtime))}</span>`);

  const genresHtml = (item.genres || [])
    .map((g) => `<span class="genre-pill">${escapeHtml(g)}</span>`)
    .join('');

  container.innerHTML = `
    <div class="detail-layout">
      <div class="detail-poster-col">
        ${
          item.coverUrl
            ? `<img class="detail-cover" src="${escapeHtml(item.coverUrl)}" alt="${escapeHtml(item.title)} cover">`
            : `<div class="detail-cover detail-cover-placeholder">No Cover</div>`
        }
      </div>

      <div class="detail-info-col">
        <h1 class="detail-title">${escapeHtml(item.title)}</h1>
        <div class="detail-meta">${metaParts.join(' <span class="meta-dot">•</span> ')}</div>
        ${genresHtml ? `<div class="detail-genres">${genresHtml}</div>` : ''}
        <p class="detail-synopsis">${escapeHtml(item.synopsis || 'No synopsis available.')}</p>

        <section class="detail-tracker-card" aria-labelledby="tracker-heading">
          <div class="tracker-header">
            <h2 id="tracker-heading">My Tracking</h2>
            ${saved ? '<span class="saved-pill">In My List</span>' : ''}
          </div>

          <div class="sakuga-progress-stage">
            <sakuga-progress
              id="titleSakugaProgress"
              label="${escapeHtml(`${item.type === 'game' ? 'Play' : 'Watch'} progress for ${item.title}`)}"
            ></sakuga-progress>
          </div>

          <form id="trackerForm" class="tracker-form">
            <div class="tracker-grid">
              <label class="form-field">
                <span>Status</span>
                <select id="trackStatus" class="filter-select">
                  ${statusOptions
                    .map(
                      (opt) =>
                        `<option value="${opt.value}" ${opt.value === currentStatus ? 'selected' : ''}>${opt.label}</option>`
                    )
                    .join('')}
                </select>
              </label>

              <label class="form-field">
                <span>My Rating (1–10)</span>
                <sakuga-rating id="sakugaRating" label="Rate this title out of 5 stars"></sakuga-rating>
                <input type="number" id="trackRating" class="form-input" min="1" max="10" step="0.5" placeholder="e.g. 8.5" value="${currentRating}">
              </label>

              ${
                isEpisodic
                  ? `
                <label class="form-field">
                  <span>${isManga ? 'Chapters Read' : 'Episodes Watched'} ${item.episodes ? `(of ${item.episodes})` : ''}</span>
                  <div class="progress-input-row">
                    <input type="number" id="trackProgress" class="form-input" min="0" ${item.episodes ? `max="${item.episodes}"` : ''} value="${currentProgress}">
                    <button type="button" id="incProgressBtn" class="btn btn-secondary btn-sm">${isManga ? '+1 Ch' : '+1 Ep'}</button>
                  </div>
                </label>
                ${
                  item.type === 'series' || item.type === 'anime'
                    ? `<label class="form-field">
                        <span>Season</span>
                        <input type="number" id="trackSeason" class="form-input" min="1" ${item.seasons ? `max="${item.seasons}"` : ''} value="${currentSeason}">
                      </label>`
                    : ''
                }
              `
                  : ''
              }

              ${
                isGame
                  ? `<label class="form-field">
                      <span>Hours Played</span>
                      <div class="progress-input-row">
                        <input type="number" id="trackProgress" class="form-input" min="0" step="0.5" value="${currentProgress}">
                        <button type="button" id="incProgressBtn" class="btn btn-secondary btn-sm">+1 Hr</button>
                      </div>
                    </label>`
                  : ''
              }

              <label class="form-field">
                <span>Started Date</span>
                <input type="date" id="trackStarted" class="form-input" value="${escapeHtml(startedAt)}">
              </label>

              <label class="form-field">
                <span>Finished Date</span>
                <input type="date" id="trackFinished" class="form-input" value="${escapeHtml(finishedAt)}">
              </label>
            </div>

            <label class="form-field form-field-full">
              <span>Notes / Review</span>
              <textarea id="trackNotes" class="form-input" rows="3" placeholder="Write your thoughts or where you left off...">${escapeHtml(notes)}</textarea>
            </label>

            <div class="tracker-actions">
              <sakuga-button id="saveEntryBtn">${saved ? 'Update Entry' : 'Save to My List'}</sakuga-button>
              ${saved ? '<button type="button" id="removeEntryBtn" class="btn btn-ghost">Remove from List</button>' : ''}
            </div>
          </form>
        </section>

        <section class="detail-tracker-card detail-social-card" aria-label="Share with friends" style="margin-top: 1.25rem;">
          <h3 style="margin-bottom: 0.75rem; font-size: 1rem;">Sync with Friends</h3>
          <form id="recommendForm" class="detail-social-row">
            <input type="text" id="recUsername" class="form-input" placeholder="Friend @username" required>
            <input type="text" id="recNote" class="form-input" placeholder="Short note (optional)" maxlength="140">
            <button type="submit" class="btn btn-secondary btn-sm">Recommend</button>
          </form>
          <div class="detail-social-row" style="margin-top: 0.75rem;">
            <select id="sharedListSelect" class="filter-select" style="flex: 1;">
              <option value="">Add to a Shared List...</option>
            </select>
            <button type="button" id="addToSharedBtn" class="btn btn-secondary btn-sm">Add to List</button>
          </div>
        </section>
      </div>
    </div>
  `;

  const sakugaEl = document.getElementById('titleSakugaProgress');
  const statusSelect = document.getElementById('trackStatus');
  const progressInput = document.getElementById('trackProgress');
  const incBtn = document.getElementById('incProgressBtn');

  function syncSakugaBar(immediate = false) {
    if (!sakugaEl || typeof sakugaEl.set !== 'function') return;
    const ratio = computeProgressRatio(
      item,
      statusSelect?.value || currentStatus,
      progressInput?.value ?? currentProgress
    );
    if (ratio === 0 && !immediate && typeof sakugaEl.reset === 'function') {
      sakugaEl.reset();
    } else {
      sakugaEl.set(ratio, immediate);
    }
  }

  if (sakugaEl) {
    customElements.whenDefined('sakuga-progress').then(() => {
      syncSakugaBar(true);
    });

    sakugaEl.addEventListener('sakuga:done', () => {
      const doneStatus = item.type === 'game' ? 'finished' : 'completed';
      if (statusSelect && statusSelect.value !== doneStatus) {
        statusSelect.value = doneStatus;
      }
      showToast(`Finished "${item.title}"!`, 'success');
    });
  }

  statusSelect?.addEventListener('change', () => syncSakugaBar(false));
  progressInput?.addEventListener('input', () => syncSakugaBar(false));
  incBtn?.addEventListener('click', () => {
    if (!progressInput) return;
    const nextVal = (Number(progressInput.value) || 0) + 1;
    progressInput.value = item.episodes ? String(Math.min(item.episodes, nextVal)) : String(nextVal);
    if (statusSelect && (statusSelect.value === 'plan-to-watch' || statusSelect.value === 'plan-to-play')) {
      statusSelect.value = item.type === 'game' ? 'playing' : 'watching';
    }
    syncSakugaBar(false);
  });

  const sakugaRating = document.getElementById('sakugaRating');
  const ratingInput = document.getElementById('trackRating');
  if (sakugaRating && ratingInput) {
    customElements.whenDefined('sakuga-rating').then(() => {
      if (currentRating) {
        sakugaRating.value = Math.round(Number(currentRating) / 2);
      }
    });
    sakugaRating.addEventListener('change', () => {
      ratingInput.value = sakugaRating.value ? String(sakugaRating.value * 2) : '';
    });
    ratingInput.addEventListener('input', () => {
      const val = Number(ratingInput.value);
      sakugaRating.value = val > 0 ? Math.min(5, Math.max(1, Math.round(val / 2))) : 0;
    });
  }

  const saveBtn = document.getElementById('saveEntryBtn');
  const trackerForm = document.getElementById('trackerForm');
  saveBtn?.addEventListener('click', () => {
    trackerForm?.requestSubmit();
  });

  trackerForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ratingRaw = document.getElementById('trackRating')?.value;
    const progressRaw = document.getElementById('trackProgress')?.value;
    const seasonRaw = document.getElementById('trackSeason')?.value;

    const { synced } = await saveEntry(item, {
      status: document.getElementById('trackStatus').value,
      rating: ratingRaw !== '' ? Math.min(10, Math.max(1, Number(ratingRaw))) : null,
      progress: progressRaw !== undefined && progressRaw !== '' ? Math.max(0, Number(progressRaw)) : 0,
      seasonProgress: seasonRaw ? Math.max(1, Number(seasonRaw)) : 1,
      startedAt: document.getElementById('trackStarted').value,
      finishedAt: document.getElementById('trackFinished').value,
      notes: document.getElementById('trackNotes').value.trim(),
    });

    saveBtn?.done?.();
    showToast(synced ? `Synced "${item.title}" to your cloud list!` : `Saved "${item.title}" to your list!`, 'success');
    await renderDetail(item);
  });

  document.getElementById('removeEntryBtn')?.addEventListener('click', async () => {
    await removeEntry(item.id);
    showToast(`Removed "${item.title}" from your list`);
    await renderDetail(item);
  });

  document.getElementById('recommendForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const toUsername = document.getElementById('recUsername')?.value.trim();
    const note = document.getElementById('recNote')?.value.trim() || '';
    if (!toUsername) return;
    try {
      const recipient = await sendRecommendation({ toUsername, item, note });
      e.target.reset();
      showToast(`Recommended "${item.title}" to @${recipient.username}!`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not send recommendation');
    }
  });

  const sharedSelect = document.getElementById('sharedListSelect');
  if (sharedSelect) {
    getSharedLists().then((lists) => {
      lists.forEach((l) => {
        const opt = document.createElement('option');
        opt.value = l.id;
        opt.textContent = l.name;
        sharedSelect.appendChild(opt);
      });
    }).catch(() => {});
  }

  document.getElementById('addToSharedBtn')?.addEventListener('click', async () => {
    const listId = sharedSelect?.value;
    if (!listId) {
      showToast('Select a shared list first');
      return;
    }
    try {
      await addTitleToSharedList({ listId, item });
      showToast(`Added "${item.title}" to shared list!`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not add to shared list');
    }
  });
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  const type = params.get('type') || '';
  const id = params.get('id') || '';

  if (!id) {
    container.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-title">No title selected</h2>
        <p class="empty-description">Pick a title from Home, Anime, Movies, Series, or Games to view its details.</p>
        <a href="/" class="btn btn-primary" style="margin-top: 1rem;">Go Home</a>
      </div>
    `;
    return;
  }

  renderDetailSkeleton();

  try {
    // Check if this is a Phase 1 sample item fallback
    const sampleMatch = sampleTrending.find((s) => s.id === id);
    if (sampleMatch && !type) {
      renderDetail(sampleMatch);
      return;
    }

    const item = await fetchTitleDetails(type, id);
    renderDetail(item);
  } catch (error) {
    const sampleFallback = sampleTrending.find((s) => s.id === id || s.id === `${type}-${id}`);
    if (sampleFallback) {
      renderDetail(sampleFallback);
      return;
    }
    container.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-title">Could not load title details</h2>
        <p class="empty-description">${escapeHtml(error.message || 'Please check your API keys or internet connection.')}</p>
        <a href="/" class="btn btn-secondary" style="margin-top: 1rem;">Back to Home</a>
      </div>
    `;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
