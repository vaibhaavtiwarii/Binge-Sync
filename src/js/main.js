/**
 * Binge Sync - Main JavaScript Module
 * Handles theme, navigation, shared poster cards, skeleton loaders, toasts, and Home trending grid.
 */

import { fetchHomeTrending } from './api/mediaService.js';
import { getListEntry } from './api/cache.js';
import { saveEntry, removeEntry } from './api/listService.js';
import { getCurrentUser, signOut } from './api/auth.js';

// ========================================
// Sample Data (Trending Titles)
// ========================================
const sampleTrending = [
  {
    id: 'anime-1',
    title: 'Attack on Titan',
    year: 2013,
    type: 'anime',
    coverUrl: 'https://image.tmdb.org/t/p/w342/8XVyg3Dl9DElvf1zqF5qo0Mg3vp.jpg',
    rating: 9.1,
    status: 'completed',
  },
  {
    id: 'anime-2',
    title: 'Jujutsu Kaisen',
    year: 2020,
    type: 'anime',
    coverUrl: 'https://image.tmdb.org/t/p/w342/8V7zQY0hjnQKtVHpF5zq7YQzQh.jpg',
    rating: 8.7,
    status: 'watching',
  },
  {
    id: 'anime-3',
    title: 'Demon Slayer',
    year: 2019,
    type: 'anime',
    coverUrl: 'https://image.tmdb.org/t/p/w342/xUfRZu2mi8jH6SzQEFQB9O7E8Rz.jpg',
    rating: 8.8,
    status: 'completed',
  },
  {
    id: 'anime-4',
    title: 'Spy × Family',
    year: 2022,
    type: 'anime',
    coverUrl: 'https://image.tmdb.org/t/p/w342/5YcVhF8gX8rV6P5YZQZQZQZQZQZ.jpg',
    rating: 8.5,
    status: 'watching',
  },
  {
    id: 'anime-5',
    title: 'Chainsaw Man',
    year: 2022,
    type: 'anime',
    coverUrl: 'https://image.tmdb.org/t/p/w342/7R4zQYQZQZQZQZQZQZQZQZQZQZQ.jpg',
    rating: 8.6,
    status: 'plan-to-watch',
  },
  {
    id: 'movie-1',
    title: 'Oppenheimer',
    year: 2023,
    type: 'movie',
    coverUrl: 'https://image.tmdb.org/t/p/w342/8Gxv8gSFCV0XLCkdG7hvFXnk1Gx.jpg',
    rating: 8.4,
    status: 'completed',
  },
  {
    id: 'movie-2',
    title: 'Spider-Man: Across the Spider-Verse',
    year: 2023,
    type: 'movie',
    coverUrl: 'https://image.tmdb.org/t/p/w342/8Vt6mTEcXg8qmuHSUzTuRNF1IkW.jpg',
    rating: 8.7,
    status: 'completed',
  },
  {
    id: 'movie-3',
    title: 'Dune: Part Two',
    year: 2024,
    type: 'movie',
    coverUrl: 'https://image.tmdb.org/t/p/w342/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
    rating: 8.5,
    status: 'watching',
  },
  {
    id: 'movie-4',
    title: 'The Batman',
    year: 2022,
    type: 'movie',
    coverUrl: 'https://image.tmdb.org/t/p/w342/74xTEgt7R36Fpooo50r9T25onhS.jpg',
    rating: 7.9,
    status: 'completed',
  },
  {
    id: 'movie-5',
    title: 'Everything Everywhere All at Once',
    year: 2022,
    type: 'movie',
    coverUrl: 'https://image.tmdb.org/t/p/w342/w3LxiVYdWWRvEVpn5RYq6jIqkb1.jpg',
    rating: 8.1,
    status: 'plan-to-watch',
  },
  {
    id: 'series-1',
    title: 'Breaking Bad',
    year: 2008,
    type: 'series',
    coverUrl: 'https://image.tmdb.org/t/p/w342/ggFHVNu6YYI5L9pCfOacjizRGt.jpg',
    rating: 9.5,
    status: 'completed',
  },
  {
    id: 'series-2',
    title: 'The Last of Us',
    year: 2023,
    type: 'series',
    coverUrl: 'https://image.tmdb.org/t/p/w342/uKvVjHNqB5VmOrdxqAt2F7J78ED.jpg',
    rating: 8.8,
    status: 'watching',
  },
  {
    id: 'series-3',
    title: 'Stranger Things',
    year: 2016,
    type: 'series',
    coverUrl: 'https://image.tmdb.org/t/p/w342/49WJfeN0moxb9IPfGn8AIqMGskD.jpg',
    rating: 8.7,
    status: 'watching',
  },
  {
    id: 'series-4',
    title: 'The Bear',
    year: 2022,
    type: 'series',
    coverUrl: 'https://image.tmdb.org/t/p/w342/3vtZyXsHq2LqKQ5KQ5KQ5KQ5KQ5.jpg',
    rating: 8.6,
    status: 'plan-to-watch',
  },
  {
    id: 'series-5',
    title: 'Severance',
    year: 2022,
    type: 'series',
    coverUrl: 'https://image.tmdb.org/t/p/w342/5KQ5KQ5KQ5KQ5KQ5KQ5KQ5KQ5KQ5.jpg',
    rating: 8.7,
    status: 'watching',
  },
  {
    id: 'game-1',
    title: 'Elden Ring',
    year: 2022,
    type: 'game',
    coverUrl: 'https://image.tmdb.org/t/p/w342/bQXAqRx2Fgc46uCVWgoPz5L5Dtr.jpg',
    rating: 9.6,
    status: 'finished',
  },
  {
    id: 'game-2',
    title: 'Baldur\'s Gate 3',
    year: 2023,
    type: 'game',
    coverUrl: 'https://image.tmdb.org/t/p/w342/lqoMzCcZzUbD5e8YmXfKQkQ5KQ5.jpg',
    rating: 9.7,
    status: 'playing',
  },
  {
    id: 'game-3',
    title: 'The Witcher 3: Wild Hunt',
    year: 2015,
    type: 'game',
    coverUrl: 'https://image.tmdb.org/t/p/w342/uO2xWnW7zKQ5KQ5KQ5KQ5KQ5KQ5.jpg',
    rating: 9.3,
    status: 'finished',
  },
  {
    id: 'game-4',
    title: 'Cyberpunk 2077',
    year: 2020,
    type: 'game',
    coverUrl: 'https://image.tmdb.org/t/p/w342/r2GAjd4rNOHJhBpKQ5KQ5KQ5KQ5.jpg',
    rating: 8.5,
    status: 'playing',
  },
  {
    id: 'game-5',
    title: 'God of War Ragnarök',
    year: 2022,
    type: 'game',
    coverUrl: 'https://image.tmdb.org/t/p/w342/kQ5KQ5KQ5KQ5KQ5KQ5KQ5KQ5KQ5.jpg',
    rating: 9.4,
    status: 'finished',
  },
];

// ========================================
// Utility Functions
// ========================================

/**
 * Get SVG icon for star rating
 */
function getStarIcon(filled = true) {
  if (filled) {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
  }
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
}

/**
 * Show a non-blocking toast message at the bottom of the screen.
 */
function showToast(message, type = 'info') {
  if (customElements.get('sakuga-toast')) {
    let skToast = document.getElementById('sakugaToast');
    if (!skToast) {
      skToast = document.createElement('sakuga-toast');
      skToast.id = 'sakugaToast';
      skToast.style.cssText = 'position: fixed; bottom: 88px; left: 50%; transform: translateX(-50%); z-index: 2500;';
      document.body.appendChild(skToast);
    }
    if (typeof skToast.show === 'function') {
      skToast.show(message);
      return;
    }
  }

  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('toast-hide');
    setTimeout(() => toast.remove(), 300);
  }, 2600);
}

/**
 * Render skeleton placeholder cards while an API request is loading.
 */
function renderSkeletonCards(container, count = 10) {
  if (!container) return;
  container.innerHTML = '';
  for (let i = 0; i < count; i++) {
    const skel = document.createElement('div');
    skel.className = 'poster-card poster-card-skeleton';
    skel.setAttribute('aria-hidden', 'true');
    skel.innerHTML = `
      <div class="poster-image-wrapper">
        <div class="poster-skeleton"></div>
      </div>
    `;
    container.appendChild(skel);
  }
}

/**
 * Create a poster card element
 */
function createPosterCard(item) {
  const card = document.createElement('article');
  card.className = 'poster-card';
  card.setAttribute('role', 'listitem');
  card.setAttribute('data-id', item.id);

  const starIcon = getStarIcon();
  const safeTitle = escapeHtml(item.title || 'Untitled');
  const yearText = item.year ? String(item.year) : '—';
  const ratingText = typeof item.rating === 'number' && item.rating > 0 ? item.rating.toFixed(1) : '—';
  const externalId = item.externalId || item.id;
  const detailUrl = `/detail.html?type=${encodeURIComponent(item.type || 'movie')}&id=${encodeURIComponent(externalId)}`;
  const inList = Boolean(getListEntry(item.id));

  card.innerHTML = `
    <a href="${detailUrl}" class="poster-link" aria-label="View details for ${safeTitle} (${yearText})">
      <div class="poster-image-wrapper">
        <div class="poster-skeleton" aria-hidden="true"></div>
        ${
          item.coverUrl
            ? `<img
                class="poster-image"
                src="${escapeHtml(item.coverUrl)}"
                alt="${safeTitle} cover"
                loading="lazy"
                width="200"
                height="300"
                onload="this.previousElementSibling.style.display='none';"
                onerror="this.style.display='none'; this.previousElementSibling.style.display='block';"
              >`
            : ''
        }
        <div class="poster-overlay">
          <div class="poster-info">
            <h3 class="poster-title">${safeTitle}</h3>
            <div class="poster-meta">
              <span class="poster-year">${yearText}</span>
              <span class="poster-rating" aria-label="${ratingText} out of 10">
                ${starIcon}
                <span>${ratingText}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </a>
    <button
      class="poster-quick-add ${inList ? 'is-added' : ''}"
      aria-label="${inList ? `Remove ${safeTitle} from your list` : `Add ${safeTitle} to your list`}"
      aria-pressed="${inList}"
      data-id="${escapeHtml(item.id)}"
      title="${inList ? 'In your list (click to remove)' : 'Quick add to list'}"
    >
      ${
        inList
          ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`
          : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`
      }
    </button>
  `;

  const quickAddBtn = card.querySelector('.poster-quick-add');
  quickAddBtn?.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const currentlyAdded = Boolean(getListEntry(item.id));
    if (currentlyAdded) {
      await removeEntry(item.id);
      quickAddBtn.classList.remove('is-added');
      quickAddBtn.setAttribute('aria-pressed', 'false');
      quickAddBtn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`;
      showToast(`Removed "${item.title}" from your list`);
    } else {
      const defaultStatus = item.type === 'game' ? 'plan-to-play' : 'plan-to-watch';
      const { synced } = await saveEntry(item, { status: defaultStatus });
      quickAddBtn.classList.add('is-added');
      quickAddBtn.setAttribute('aria-pressed', 'true');
      quickAddBtn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
      showToast(synced ? `Synced "${item.title}" to your cloud list!` : `Added "${item.title}" to your list!`, 'success');
    }
  });

  return card;
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * Animate counter numbers
 */
function animateCounters() {
  const counters = document.querySelectorAll('.stat-value[data-count]');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const counter = entry.target;
        const target = parseInt(counter.dataset.count, 10);
        const duration = 2000;
        const step = target / (duration / 16);
        let current = 0;

        const updateCounter = () => {
          current += step;
          if (current < target) {
            counter.textContent = Math.floor(current);
            requestAnimationFrame(updateCounter);
          } else {
            counter.textContent = target;
          }
        };

        updateCounter();
        observer.unobserve(counter);
      }
    });
  }, { threshold: 0.5 });

  counters.forEach(counter => observer.observe(counter));
}

/**
 * Render trending grid (fetches live APIs, falls back to sample data if offline/unconfigured)
 */
async function renderTrendingGrid() {
  const grid = document.getElementById('trendingGrid');
  if (!grid) return;

  renderSkeletonCards(grid, 12);

  try {
    const { items, warnings } = await fetchHomeTrending();
    const itemsToShow = items.length > 0 ? items.slice(0, 12) : sampleTrending.slice(0, 12);

    grid.innerHTML = '';
    itemsToShow.forEach((item, index) => {
      const card = createPosterCard(item);
      card.style.animationDelay = `${index * 40}ms`;
      card.classList.add('fade-in-up');
      grid.appendChild(card);
    });

    if (warnings.length > 0 && items.length === 0) {
      showToast('Showing sample data (check .env API keys or internet)', 'info');
    }
  } catch {
    grid.innerHTML = '';
    sampleTrending.slice(0, 12).forEach((item, index) => {
      const card = createPosterCard(item);
      card.style.animationDelay = `${index * 40}ms`;
      card.classList.add('fade-in-up');
      grid.appendChild(card);
    });
  }
}

// ========================================
// Theme Management
// ========================================

const THEME_KEY = 'binge-sync-theme';

function getStoredTheme() {
  return localStorage.getItem(THEME_KEY);
}

function getPreferredTheme() {
  const stored = getStoredTheme();
  if (stored) return stored;
  return 'dark';
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);

  // Update toggle button aria-pressed
  const toggle = document.getElementById('themeToggle');
  if (toggle) {
    toggle.setAttribute('aria-pressed', theme === 'light');
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  applyTheme(next);
}

// ========================================
// Navigation - Active State
// ========================================

function setActiveNav() {
  const path = window.location.pathname;
  const page = path.split('/').pop().replace('.html', '') || 'home';

  // Desktop nav
  document.querySelectorAll('.nav-link').forEach(link => {
    const linkPage = link.dataset.page;
    if (linkPage === page || (page === '' && linkPage === 'home')) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'page');
    } else {
      link.classList.remove('active');
      link.removeAttribute('aria-current');
    }
  });

  // Mobile nav
  document.querySelectorAll('.mobile-nav-item').forEach(item => {
    const itemPage = item.dataset.page;
    if (itemPage === page || (page === '' && itemPage === 'home')) {
      item.classList.add('active');
      item.setAttribute('aria-selected', 'true');
    } else {
      item.classList.remove('active');
      item.setAttribute('aria-selected', 'false');
    }
  });
}

// ========================================
// Mobile Menu (Sidebar) - Optional for future
// ========================================

const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const mobileMenuOverlay = document.getElementById('mobileMenuOverlay');
const navbar = document.querySelector('.navbar');

function toggleMobileMenu() {
  if (!mobileMenuBtn || !mobileMenuOverlay) return;
  const isExpanded = mobileMenuBtn.getAttribute('aria-expanded') === 'true';
  mobileMenuBtn.setAttribute('aria-expanded', !isExpanded);
  mobileMenuOverlay.hidden = isExpanded;
  document.body.style.overflow = isExpanded ? '' : 'hidden';
}

function closeMobileMenu() {
  if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
  if (mobileMenuOverlay) mobileMenuOverlay.hidden = true;
  document.body.style.overflow = '';
}

// ========================================
// Initialize Everything
// ========================================

async function initNavbarAuth() {
  const navContainer = document.querySelector('.nav-container');
  const themeToggle = document.getElementById('themeToggle');
  if (!navContainer || !themeToggle) return;

  const authBtn = document.createElement('a');
  authBtn.className = 'btn btn-secondary btn-sm nav-auth-btn';
  authBtn.href = '/auth.html';
  authBtn.textContent = 'Sign In';

  navContainer.insertBefore(authBtn, themeToggle);

  try {
    const user = await getCurrentUser();
    if (user) {
      authBtn.textContent = 'Sign Out';
      authBtn.href = '#';
      authBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        await signOut();
        showToast('Signed out');
        window.location.href = '/';
      });
    }
  } catch {
    // Keep Sign In button
  }
}

function initPWA() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;

    const navContainer = document.querySelector('.nav-container');
    const themeToggle = document.getElementById('themeToggle');
    if (!navContainer || !themeToggle || document.getElementById('installPwaBtn')) return;

    const installBtn = document.createElement('button');
    installBtn.id = 'installPwaBtn';
    installBtn.type = 'button';
    installBtn.className = 'btn btn-primary btn-sm';
    installBtn.textContent = 'Install App';
    installBtn.style.marginRight = '0.5rem';
    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      installBtn.remove();
    });

    navContainer.insertBefore(installBtn, themeToggle);
  });
}

function enhanceBrandLogo() {
  const iconSvg = `<svg class="logo-mark" width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="16" fill="#0b1019" stroke="rgba(22,136,255,0.35)" stroke-width="2"/>
    <path d="M16 32a16 16 0 0 1 27.5-11.1" fill="none" stroke="#1688ff" stroke-width="4.5" stroke-linecap="round"/>
    <polygon points="45,14 48,24 38,22" fill="#1688ff"/>
    <path d="M48 32a16 16 0 0 1-27.5 11.1" fill="none" stroke="#1688ff" stroke-width="4.5" stroke-linecap="round"/>
    <polygon points="19,50 16,40 26,42" fill="#1688ff"/>
    <polygon points="27,23 41,32 27,41" fill="none" stroke="#1688ff" stroke-width="4" stroke-linejoin="round"/>
  </svg>`;

  document.querySelectorAll('.logo').forEach((logo) => {
    if (logo.querySelector('.logo-mark')) return;
    logo.insertAdjacentHTML('afterbegin', iconSvg);
  });
}

function init() {
  // Apply theme
  applyTheme(getPreferredTheme());
  enhanceBrandLogo();
  initNavbarAuth();
  initPWA();

  // Theme toggle
  const themeToggle = document.getElementById('themeToggle');
  if (themeToggle) {
    themeToggle.addEventListener('click', toggleTheme);
  }

  // Mobile menu button
  if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener('click', toggleMobileMenu);
  }

  if (mobileMenuOverlay) {
    mobileMenuOverlay.addEventListener('click', closeMobileMenu);
  }

  // Close mobile menu on nav link click
  document.querySelectorAll('.nav-link, .mobile-nav-item').forEach(link => {
    link.addEventListener('click', closeMobileMenu);
  });

  // Set active nav
  setActiveNav();

  // Render trending grid
  renderTrendingGrid();

  // Animate counters
  animateCounters();

  // Listen for system theme changes
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    if (!getStoredTheme()) {
      applyTheme(e.matches ? 'dark' : 'light');
    }
  });

  console.log('🎬 Binge Sync initialized!');
}

// Run when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

// Export for page modules
export { sampleTrending, createPosterCard, renderSkeletonCards, showToast, escapeHtml, animateCounters };