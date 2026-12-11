/**
 * Binge Sync - Profile Page JavaScript
 * Handles profile display, tabs (overview, favorites, badges, stats, wrapped, settings), editing
 */

import Chart from 'chart.js/auto';
import { createPosterCard, showToast, escapeHtml } from '../main.js';
import { getCurrentUser, getMyProfile } from '../api/auth.js';
import { getMyList } from '../api/listService.js';
import { generateTop5ShareCard } from '../utils/shareCard.js';
import { supabase, isSupabaseConfigured } from '../api/supabaseClient.js';
import { isCreatorUsername, getCreatorBadgeHtml, getCreatorAvatarFallback } from '../utils/creatorBadge.js';
import {
  getProfileByUsername,
  getUserListEntries,
  updateMyProfile,
  getFollowData,
  isFollowingUser,
  followUser,
  unfollowUser,
} from '../api/socialService.js';

// ========================================
// Live State (with sample fallback if signed out)
// ========================================
let isOwnProfile = true;
let friendsTotalCount = 0;
const currentUser = {
  id: 'user-1',
  username: 'guest_binger',
  displayName: 'Guest Binger',
  avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=bingesync',
  bio: 'Sign in to customize your bio and sync your profile with friends.',
  privacy: 'public',
  notifications: {
    friendRequest: true,
    recommendation: true,
    activity: false,
    release: true,
  },
};

const sampleFavorites = [
  { id: 'anime-1', title: 'Attack on Titan', year: 2013, type: 'anime', coverUrl: 'https://image.tmdb.org/t/p/w342/8XVyg3Dl9DElvf1zqF5qo0Mg3vp.jpg', rating: 9.5 },
  { id: 'game-1', title: 'Elden Ring', year: 2022, type: 'game', coverUrl: 'https://image.tmdb.org/t/p/w342/bQXAqRx2Fgc46uCVWgoPz5L5Dtr.jpg', rating: 9.8 },
  { id: 'anime-16', title: "Frieren: Beyond Journey's End", year: 2023, type: 'anime', coverUrl: 'https://image.tmdb.org/t/p/w342/kQ5KQ5KQ5KQ5KQ5KQ5KQ5KQ5KQ5.jpg', rating: 9.0 },
  { id: 'movie-1', title: 'Oppenheimer', year: 2023, type: 'movie', coverUrl: 'https://image.tmdb.org/t/p/w342/8Gxv8gSFCV0XLCkdG7hvFXnk1Gx.jpg', rating: 9.0 },
  { id: 'game-2', title: "Baldur's Gate 3", year: 2023, type: 'game', coverUrl: 'https://image.tmdb.org/t/p/w342/lqoMzCcZzUbD5e8YmXfKQkQ5KQ5.jpg', rating: 9.5 },
  { id: 'series-1', title: 'Breaking Bad', year: 2008, type: 'series', coverUrl: 'https://image.tmdb.org/t/p/w342/ggFHVNu6YYI5L9pCfOacjizRGt.jpg', rating: 10 },
  { id: 'anime-2', title: 'Jujutsu Kaisen', year: 2020, type: 'anime', coverUrl: 'https://image.tmdb.org/t/p/w342/8V7zQY0hjnQKtVHpF5zq7YQzQh.jpg', rating: 8.5 },
  { id: 'series-2', title: 'The Bear', year: 2022, type: 'series', coverUrl: 'https://image.tmdb.org/t/p/w342/3vtZyXsHq2LqKQ5KQ5KQ5KQ5KQ5.jpg', rating: 8.5 },
  { id: 'anime-3', title: 'Spy × Family', year: 2022, type: 'anime', coverUrl: 'https://image.tmdb.org/t/p/w342/5YcVhF8gX8rV6P5YZQZQZQZQZQZ.jpg', rating: 8.0 },
  { id: 'game-3', title: 'Cyberpunk 2077', year: 2020, type: 'game', coverUrl: 'https://image.tmdb.org/t/p/w342/r2GAjd4rNOHJhBpKQ5KQ5KQ5KQ5.jpg', rating: 8.0 },
];

const sampleBadges = [
  { id: 'badge-1', name: 'Completionist', description: 'Complete 10 titles', icon: '✅', earned: true, earnedAt: '2023-08-15' },
  { id: 'badge-2', name: 'Marathoner', description: 'Watch 50+ episodes in a week', icon: '🏃', earned: true, earnedAt: '2023-02-20' },
  { id: 'badge-3', name: 'Night Owl', description: 'Watch after midnight 10 times', icon: '🦉', earned: true, earnedAt: '2023-05-10' },
  { id: 'badge-4', name: 'First 100', description: 'Add 100 titles to your list', icon: '💯', earned: false, progress: 24 },
  { id: 'badge-5', name: 'Genre Explorer', description: 'Watch titles from 10 different genres', icon: '🗺️', earned: true, earnedAt: '2023-11-01' },
  { id: 'badge-6', name: 'Social Butterfly', description: 'Follow 20 friends', icon: '🦋', earned: false, progress: 3 },
  { id: 'badge-7', name: 'Critic', description: 'Rate 50 titles', icon: '⭐', earned: true, earnedAt: '2023-09-22' },
  { id: 'badge-8', name: 'Early Adopter', description: 'Watch a title within 24h of release', icon: '🚀', earned: false, progress: 0 },
];

let sampleListData = [];
let recentlyAdded = [];
let currentlyActive = [];

function refreshDerivedLists(entries) {
  sampleListData = entries || [];
  recentlyAdded = [...sampleListData]
    .sort((a, b) => new Date(b.updatedAt || b.startedAt || 0) - new Date(a.updatedAt || a.startedAt || 0))
    .slice(0, 6);
  currentlyActive = sampleListData.filter((i) => i.status === 'watching' || i.status === 'playing');
}

// ========================================
// State
// ========================================
let activeTab = 'overview';

// ========================================
// DOM Elements
// ========================================
const tabBtns = document.querySelectorAll('.profile-tab-btn');
const tabPanels = document.querySelectorAll('.tab-panel');
const recentGrid = document.getElementById('recentGrid');
const currentGrid = document.getElementById('currentGrid');
const favoritesGrid = document.getElementById('favoritesGrid');
const badgesGrid = document.getElementById('badgesGrid');
const statsByType = document.getElementById('statsByType');
const statsByStatus = document.getElementById('statsByStatus');
const statsRatings = document.getElementById('statsRatings');
const statsGenres = document.getElementById('statsGenres');
const editProfileBtn = document.getElementById('editProfileBtn');
const editProfileModal = document.getElementById('editProfileModal');
const closeEditProfileModal = document.getElementById('closeEditProfileModal');
const cancelEditProfile = document.getElementById('cancelEditProfile');
const editProfileForm = document.getElementById('editProfileForm');
const editDisplayName = document.getElementById('editDisplayName');
const editUsername = document.getElementById('editUsername');
const editBio = document.getElementById('editBio');
const editAvatarUrl = document.getElementById('editAvatarUrl');
const settingsForm = document.getElementById('settingsForm');
const cancelSettings = document.getElementById('cancelSettings');
const pinFavoritesBtn = document.getElementById('pinFavoritesBtn');
const viewPublicProfileBtn = document.getElementById('viewPublicProfileBtn');
const shareProfileBtn = document.getElementById('shareProfileBtn');

// Profile header elements
const profileAvatar = document.getElementById('profileAvatar');
const profileDisplayName = document.getElementById('profileDisplayName');
const profileUsername = document.getElementById('profileUsername');
const profileBio = document.getElementById('profileBio');
const statTitles = document.getElementById('statTitles');
const statHours = document.getElementById('statHours');
const statRank = document.getElementById('statRank');
const statRankItem = document.getElementById('statRankItem');
const rankPopover = document.getElementById('rankPopover');
const rankPopoverTitle = document.getElementById('rankPopoverTitle');
const rankPopoverSub = document.getElementById('rankPopoverSub');
const rankSakugaProgress = document.getElementById('rankSakugaProgress');
const statFriends = document.getElementById('statFriends');

const RANK_TIERS = [
  { name: 'Rookie', minHours: 0 },
  { name: 'Casual', minHours: 10 },
  { name: 'Binger', minHours: 30 },
  { name: 'Veteran', minHours: 75 },
  { name: 'Elite', minHours: 150 },
  { name: 'Legend', minHours: 300 },
];

function getRankProgress(hours) {
  let current = RANK_TIERS[0];
  let next = RANK_TIERS[1];
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (hours >= RANK_TIERS[i].minHours) {
      current = RANK_TIERS[i];
      next = RANK_TIERS[i + 1] || null;
    }
  }
  if (!next) {
    return { current, next: null, ratio: 1, label: `${current.name} (Max Rank)`, sub: `${hours}h+` };
  }
  const span = next.minHours - current.minHours;
  const ratio = Math.min(1, Math.max(0, (hours - current.minHours) / span));
  return {
    current,
    next,
    ratio,
    label: `${current.name} → ${next.name}`,
    sub: `${hours}h / ${next.minHours}h`,
  };
}

// ========================================
// Utility Functions
// ========================================

function formatNumber(num) {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toString();
}

function getStatusColor(status) {
  const colors = {
    watching: 'var(--color-accent)',
    completed: 'var(--color-success)',
    'plan-to-watch': 'var(--color-warning)',
    dropped: 'var(--color-text-muted)',
    playing: 'var(--color-accent)',
    finished: 'var(--color-success)',
    'plan-to-play': 'var(--color-warning)',
  };
  return colors[status] || 'var(--color-text)';
}

function getStatusLabel(status) {
  const labels = {
    watching: 'Watching',
    completed: 'Completed',
    'plan-to-watch': 'Plan to Watch',
    dropped: 'Dropped',
    playing: 'Playing',
    finished: 'Finished',
    'plan-to-play': 'Plan to Play',
  };
  return labels[status] || status;
}

function parseRuntimeMinutes(runtimeStr) {
  if (!runtimeStr) return null;
  const match = String(runtimeStr).match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

function calculateTotalHours(list) {
  return list.reduce((sum, item) => {
    const rawProg = typeof item.progress === 'object' && item.progress !== null
      ? Number(item.progress.current || 0)
      : Number(item.progress || 0);
    const isDone = item.status === 'completed' || item.status === 'finished';
    const realMinutes = parseRuntimeMinutes(item.runtime);

    // Games: use actual logged hours played (no guessing)
    if (item.type === 'game') {
      return sum + rawProg;
    }

    // Movies: use real TMDB runtime in minutes when completed
    if (item.type === 'movie') {
      if (!isDone) return sum;
      return sum + (realMinutes ? realMinutes / 60 : 0);
    }

    // Manga: count actual chapters read (or total chapters if completed)
    if (item.type === 'manga') {
      const chaps = rawProg || (isDone && item.episodes ? Number(item.episodes) : 0);
      return sum + (chaps * 8) / 60;
    }

    // Anime & Series: use real episode runtime from AniList / TMDB
    const eps = rawProg || (isDone && item.episodes ? Number(item.episodes) : 0);
    if (!eps) return sum;
    const minsPerEp = realMinutes || (item.type === 'series' ? 45 : 24);
    return sum + (eps * minsPerEp) / 60;
  }, 0);
}

// ========================================
// Render Functions
// ========================================

function renderProfileHeader() {
  const isCreator = isCreatorUsername(currentUser.username);
  const avatarSrc =
    isCreator && (!currentUser.avatar || currentUser.avatar.includes('dicebear.com'))
      ? getCreatorAvatarFallback(currentUser.username)
      : currentUser.avatar;

  if (profileAvatar) {
    profileAvatar.src = avatarSrc;
    profileAvatar.classList.toggle('creator-avatar-ring', isCreator);
  }
  if (profileDisplayName) {
    profileDisplayName.innerHTML = `${escapeHtml(currentUser.displayName)} ${getCreatorBadgeHtml(currentUser.username)}`;
  }
  if (profileUsername) {
    profileUsername.textContent = `@${currentUser.username}`;
    profileUsername.classList.toggle('creator-username', isCreator);
  }
  if (profileBio) profileBio.textContent = currentUser.bio;

  // Stats
  const totalTitles = sampleListData.length;
  const totalHours = Math.round(calculateTotalHours(sampleListData));
  const friendsCount = friendsTotalCount;
  const rankInfo = getRankProgress(totalHours);

  if (statTitles) statTitles.textContent = totalTitles;
  if (statHours) statHours.textContent = formatNumber(totalHours);
  if (statRank) statRank.textContent = rankInfo.current.name;
  if (rankPopoverTitle) rankPopoverTitle.textContent = rankInfo.label;
  if (rankPopoverSub) rankPopoverSub.textContent = rankInfo.sub;
  if (statFriends) statFriends.textContent = friendsCount;

  // Bind hover / focus / tap for Rank Sakuga Progress popover
  if (statRankItem && rankPopover && !statRankItem.dataset.bound) {
    statRankItem.dataset.bound = '1';
    const showRankBar = () => {
      rankPopover.hidden = false;
      const latestHours = Math.round(calculateTotalHours(sampleListData));
      const latest = getRankProgress(latestHours);
      if (rankSakugaProgress && typeof rankSakugaProgress.set === 'function') {
        rankSakugaProgress.reset?.();
        requestAnimationFrame(() => rankSakugaProgress.set(latest.ratio));
      }
    };
    const hideRankBar = () => {
      rankPopover.hidden = true;
    };
    statRankItem.addEventListener('mouseenter', showRankBar);
    statRankItem.addEventListener('mouseleave', hideRankBar);
    statRankItem.addEventListener('focusin', showRankBar);
    statRankItem.addEventListener('focusout', hideRankBar);
    statRankItem.addEventListener('click', (e) => {
      e.stopPropagation();
      if (rankPopover.hidden) showRankBar();
      else hideRankBar();
    });
  }

  // Animate counters
  animateStatCounters();
}

function animateStatCounters() {
  const counters = [
    { el: statTitles, target: sampleListData.length },
    { el: statHours, target: Math.round(calculateTotalHours(sampleListData)) },
    { el: statFriends, target: friendsTotalCount },
  ];

  counters.forEach(({ el, target }) => {
    if (!el) return;
    const duration = 1500;
    const step = target / (duration / 16);
    let current = 0;

    const update = () => {
      current += step;
      if (current < target) {
        el.textContent = Math.floor(current);
        requestAnimationFrame(update);
      } else {
        el.textContent = formatNumber(target);
      }
    };
    update();
  });
}

function renderRecentGrid() {
  if (!recentGrid) return;
  recentGrid.innerHTML = '';
  recentlyAdded.forEach((item, index) => {
    const card = createPosterCard({
      id: item.id,
      title: item.title,
      year: item.year,
      type: item.type,
      coverUrl: item.coverUrl,
      rating: item.rating,
    });
    card.style.animationDelay = `${index * 50}ms`;
    card.classList.add('fade-in-up');
    recentGrid.appendChild(card);
  });
}

function renderCurrentGrid() {
  if (!currentGrid) return;
  currentGrid.innerHTML = '';
  if (currentlyActive.length === 0) {
    currentGrid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1; padding: var(--space-xl);">
        <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
        <h3 class="empty-title">Nothing in progress</h3>
        <p class="empty-description">Start watching or playing something to see it here!</p>
      </div>
    `;
    return;
  }
  currentlyActive.forEach((item, index) => {
    const card = createPosterCard({
      id: item.id,
      title: item.title,
      year: item.year,
      type: item.type,
      coverUrl: item.coverUrl,
      rating: item.rating,
    });
    // Add progress overlay
    const overlay = card.querySelector('.poster-overlay .poster-info');
    if (overlay && item.progress) {
      const progressText = item.type === 'game'
        ? `${item.progress.current}h / ${item.progress.total}h`
        : `Ep ${item.progress.current} / ${item.progress.total}`;
      const progressDiv = document.createElement('div');
      progressDiv.style.cssText = 'font-size: 0.7rem; color: var(--color-text-secondary); margin-top: 4px;';
      progressDiv.textContent = progressText;
      overlay.appendChild(progressDiv);
    }
    card.style.animationDelay = `${index * 50}ms`;
    card.classList.add('fade-in-up');
    currentGrid.appendChild(card);
  });
}

function getTopFavorites() {
  const rated = [...sampleListData]
    .filter((i) => i.rating && i.rating > 0)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0))
    .slice(0, 10);
  return rated.length > 0 ? rated : sampleListData.slice(0, 10);
}

function renderFavoritesGrid() {
  if (!favoritesGrid) return;
  favoritesGrid.innerHTML = '';
  const topList = getTopFavorites();
  if (topList.length === 0) {
    favoritesGrid.innerHTML = `<p style="grid-column: 1 / -1; color: var(--color-text-secondary);">Rate titles in your list to build your Top 10!</p>`;
    return;
  }
  topList.forEach((item, index) => {
    const card = createPosterCard({
      id: item.id,
      externalId: item.externalId,
      title: item.title,
      year: item.year,
      type: item.type,
      coverUrl: item.coverUrl,
      rating: item.rating,
    });
    const overlay = card.querySelector('.poster-overlay .poster-info');
    if (overlay) {
      const rankBadge = document.createElement('div');
      rankBadge.style.cssText = 'position: absolute; top: 8px; left: 8px; width: 28px; height: 28px; border-radius: 50%; background: var(--color-warning); color: #000; font-weight: 700; font-size: 0.75rem; display: flex; align-items: center; justify-content: center; z-index: 10;';
      rankBadge.textContent = index + 1;
      card.style.position = 'relative';
      card.insertBefore(rankBadge, card.firstChild);
    }
    card.style.animationDelay = `${index * 40}ms`;
    card.classList.add('fade-in-up');
    favoritesGrid.appendChild(card);
  });
}

function computeBadges() {
  const total = sampleListData.length;
  const completed = sampleListData.filter((i) => i.status === 'completed' || i.status === 'finished').length;
  const animeCount = sampleListData.filter((i) => i.type === 'anime').length;
  const gameCount = sampleListData.filter((i) => i.type === 'game' && (i.status === 'finished' || i.status === 'completed')).length;
  const ratedCount = sampleListData.filter((i) => i.rating && i.rating > 0).length;
  const genres = new Set(sampleListData.flatMap((i) => i.genres || []));

  return [
    { name: 'First Step', description: 'Add your first title', icon: '🎬', earned: total >= 1, progress: Math.min(100, total * 100) },
    { name: 'Completionist', description: 'Complete 10 titles', icon: '✅', earned: completed >= 10, progress: Math.min(100, Math.round((completed / 10) * 100)) },
    { name: 'Anime Fan', description: 'Track 10 anime', icon: '🌸', earned: animeCount >= 10, progress: Math.min(100, Math.round((animeCount / 10) * 100)) },
    { name: 'Game Master', description: 'Finish 5 games', icon: '🎮', earned: gameCount >= 5, progress: Math.min(100, Math.round((gameCount / 5) * 100)) },
    { name: 'Critic', description: 'Rate 10 titles', icon: '⭐', earned: ratedCount >= 10, progress: Math.min(100, Math.round((ratedCount / 10) * 100)) },
    { name: 'Genre Explorer', description: 'Explore 8 different genres', icon: '🗺️', earned: genres.size >= 8, progress: Math.min(100, Math.round((genres.size / 8) * 100)) },
  ];
}

function renderBadgesGrid() {
  if (!badgesGrid) return;
  badgesGrid.innerHTML = '';
  computeBadges().forEach((badge) => {
    const card = document.createElement('article');
    card.className = `badge-card ${badge.earned ? 'earned' : 'locked'}`;
    card.setAttribute('role', 'listitem');
    card.style.cssText = `
      padding: var(--space-lg);
      background: var(--color-bg-card);
      border: 1px solid ${badge.earned ? 'var(--color-accent)' : 'var(--color-border)'};
      border-radius: var(--radius-lg);
      text-align: center;
      transition: all var(--transition-base);
      opacity: ${badge.earned ? '1' : '0.65'};
    `;

    card.innerHTML = `
      <div style="font-size: 2.6rem; margin-bottom: var(--space-sm); filter: ${badge.earned ? 'none' : 'grayscale(100%)'};">${badge.icon}</div>
      <h4 style="font-size: 1rem; font-weight: 600; margin-bottom: var(--space-xs); color: ${badge.earned ? 'var(--color-text)' : 'var(--color-text-muted)'};">${escapeHtml(badge.name)}</h4>
      <p style="font-size: 0.8125rem; color: var(--color-text-secondary); margin-bottom: var(--space-sm);">${escapeHtml(badge.description)}</p>
      ${
        badge.earned
          ? `<p style="font-size: 0.75rem; color: var(--color-success); font-weight: 600;">✓ Unlocked</p>`
          : `<div style="font-size: 0.75rem; color: var(--color-text-muted);">Progress: ${badge.progress}%</div>`
      }
    `;

    badgesGrid.appendChild(card);
  });
}

function renderStatsByType() {
  if (!statsByType) return;
  const typeCounts = {};
  sampleListData.forEach(item => {
    typeCounts[item.type] = (typeCounts[item.type] || 0) + 1;
  });

  const typeLabels = { anime: 'Anime', movie: 'Movies', series: 'Series', game: 'Games' };
  const typeIcons = {
    anime: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M12 6v6l4 2"></path></svg>`,
    movie: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="2.18"></rect><line x1="7" y1="2" x2="7" y2="22"></line><line x1="17" y1="2" x2="17" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line></svg>`,
    series: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>`,
    game: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="6" y1="2" x2="6.01" y2="2"></line><line x1="10" y1="2" x2="10.01" y2="2"></line><line x1="14" y1="2" x2="14.01" y2="2"></line><line x1="18" y1="2" x2="18.01" y2="2"></line></svg>`,
  };

  statsByType.innerHTML = Object.entries(typeCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => `
      <div style="display: flex; align-items: center; justify-content: space-between; padding: var(--space-sm) 0; border-bottom: 1px solid var(--color-border);">
        <span style="display: flex; align-items: center; gap: var(--space-sm); color: var(--color-text);">${typeIcons[type]} ${typeLabels[type]}</span>
        <span style="font-weight: 600; font-family: var(--font-display); color: var(--color-accent);">${count}</span>
      </div>
    `).join('');
}

function renderStatsByStatus() {
  if (!statsByStatus) return;
  const statusCounts = {};
  sampleListData.forEach(item => {
    statusCounts[item.status] = (statusCounts[item.status] || 0) + 1;
  });

  const statusOrder = ['watching', 'completed', 'plan-to-watch', 'dropped', 'playing', 'finished', 'plan-to-play'];

  statsByStatus.innerHTML = statusOrder
    .filter(s => statusCounts[s])
    .map(status => `
      <div style="display: flex; align-items: center; justify-content: space-between; padding: var(--space-sm) 0; border-bottom: 1px solid var(--color-border);">
        <span style="display: flex; align-items: center; gap: var(--space-sm);">
          <span style="width: 10px; height: 10px; border-radius: 50%; background: ${getStatusColor(status)};"></span>
          ${getStatusLabel(status)}
        </span>
        <span style="font-weight: 600; font-family: var(--font-display); color: var(--color-text);">${statusCounts[status]}</span>
      </div>
    `).join('');
}

function renderStatsRatings() {
  if (!statsRatings) return;
  const ratedItems = sampleListData.filter(i => i.rating > 0);
  if (ratedItems.length === 0) {
    statsRatings.innerHTML = '<p style="color: var(--color-text-secondary);">No ratings yet</p>';
    return;
  }

  const distribution = { 10: 0, 9: 0, 8: 0, 7: 0, 6: 0, 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  ratedItems.forEach(item => {
    const rounded = Math.round(item.rating);
    if (distribution[rounded] !== undefined) distribution[rounded]++;
  });

  const maxCount = Math.max(...Object.values(distribution));

  statsRatings.innerHTML = Object.entries(distribution)
    .sort((a, b) => parseInt(b[0]) - parseInt(a[0]))
    .map(([rating, count]) => {
      const width = maxCount > 0 ? (count / maxCount) * 100 : 0;
      return `
        <div style="display: flex; align-items: center; gap: var(--space-sm); padding: 4px 0;">
          <span style="width: 32px; text-align: right; font-weight: 600; font-size: 0.875rem; color: var(--color-text-secondary);">${rating}</span>
          <div style="flex: 1; height: 8px; background: var(--color-border); border-radius: var(--radius-full); overflow: hidden;">
            <div style="width: ${width}%; height: 100%; background: var(--color-warning); border-radius: var(--radius-full); transition: width 0.5s ease;"></div>
          </div>
          <span style="width: 32px; text-align: left; font-size: 0.75rem; color: var(--color-text-muted);">${count}</span>
        </div>
      `;
    }).join('');
}

function renderStatsGenres() {
  if (!statsGenres) return;
  const genreCounts = {};
  sampleListData.forEach(item => {
    item.genres?.forEach(g => { genreCounts[g] = (genreCounts[g] || 0) + 1; });
  });

  statsGenres.innerHTML = Object.entries(genreCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([genre, count]) => `
      <span style="
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 10px;
        background: var(--color-accent-light);
        color: var(--color-accent);
        border-radius: var(--radius-full);
        font-size: 0.75rem;
        font-weight: 500;
      ">
        ${escapeHtml(genre)}
        <span style="background: var(--color-accent); color: var(--color-bg); padding: 1px 6px; border-radius: var(--radius-full); font-size: 0.625rem;">${count}</span>
      </span>
    `).join('');
}

let typeChartInstance = null;
let ratingChartInstance = null;

function renderCharts() {
  const typeCanvas = document.getElementById('typeChartCanvas');
  const ratingCanvas = document.getElementById('ratingChartCanvas');
  if (!typeCanvas || !ratingCanvas) return;

  const typeCounts = { anime: 0, movie: 0, series: 0, game: 0 };
  sampleListData.forEach((i) => {
    if (typeCounts[i.type] !== undefined) typeCounts[i.type]++;
  });

  if (typeChartInstance) typeChartInstance.destroy();
  typeChartInstance = new Chart(typeCanvas, {
    type: 'doughnut',
    data: {
      labels: ['Anime', 'Movies', 'Series', 'Games'],
      datasets: [{
        data: [typeCounts.anime, typeCounts.movie, typeCounts.series, typeCounts.game],
        backgroundColor: ['#ff3366', '#6366f1', '#2ecc71', '#f39c12'],
        borderWidth: 0,
      }],
    },
    options: {
      plugins: { legend: { labels: { color: '#9ca3b8' } } },
    },
  });

  const buckets = [0, 0, 0, 0, 0]; // 1-2, 3-4, 5-6, 7-8, 9-10
  sampleListData.forEach((i) => {
    if (!i.rating) return;
    const idx = Math.min(4, Math.max(0, Math.floor((i.rating - 1) / 2)));
    buckets[idx]++;
  });

  if (ratingChartInstance) ratingChartInstance.destroy();
  ratingChartInstance = new Chart(ratingCanvas, {
    type: 'bar',
    data: {
      labels: ['1–2', '3–4', '5–6', '7–8', '9–10'],
      datasets: [{
        label: 'Titles',
        data: buckets,
        backgroundColor: '#ff3366',
        borderRadius: 8,
      }],
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#9ca3b8' }, grid: { display: false } },
        y: { ticks: { color: '#9ca3b8', stepSize: 1 }, grid: { color: 'rgba(255,255,255,0.06)' } },
      },
    },
  });
}

function renderAllStats() {
  renderStatsByType();
  renderStatsByStatus();
  renderStatsRatings();
  renderStatsGenres();
  renderCharts();
}

// ========================================
// Tab Management
// ========================================

function switchTab(tabName) {
  activeTab = tabName;

  tabBtns.forEach(btn => {
    const isActive = btn.dataset.tab === tabName;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive);
    btn.tabIndex = isActive ? 0 : -1;
  });

  tabPanels.forEach(panel => {
    const isActive = panel.id === `${tabName}-panel`;
    panel.hidden = !isActive;
    if (isActive) panel.removeAttribute('hidden');
  });

  // Render tab-specific content on first activation
  if (tabName === 'favorites' && !favoritesGrid.hasChildNodes()) renderFavoritesGrid();
  if (tabName === 'badges' && !badgesGrid.hasChildNodes()) renderBadgesGrid();
  if (tabName === 'stats' && !statsByType.hasChildNodes()) renderAllStats();
}

// ========================================
// Modal Management
// ========================================

const DEFAULT_AVATARS = [
  'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=cyber&backgroundColor=0b0f14',
  'https://api.dicebear.com/7.x/adventurer-neutral/svg?seed=shinobi&backgroundColor=1a1025',
  'https://api.dicebear.com/7.x/fun-emoji/svg?seed=binge&backgroundColor=121822',
  'https://api.dicebear.com/7.x/lorelei/svg?seed=astra&backgroundColor=0f172a',
  'https://api.dicebear.com/7.x/pixel-art/svg?seed=arcade&backgroundColor=161a24',
  'https://api.dicebear.com/7.x/thumbs/svg?seed=sync&backgroundColor=192230',
];

function renderAvatarPresets(selectedUrl = '') {
  const grid = document.getElementById('avatarPresetsGrid');
  if (!grid) return;
  grid.innerHTML = '';

  const presets = [...DEFAULT_AVATARS];
  if (isCreatorUsername(currentUser.username)) {
    presets.unshift(getCreatorAvatarFallback(currentUser.username));
  }

  presets.forEach((url) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `avatar-preset-btn ${selectedUrl === url ? 'selected' : ''}`;
    btn.innerHTML = `<img src="${escapeHtml(url)}" alt="Avatar preset" width="52" height="52">`;
    btn.addEventListener('click', () => {
      editAvatarUrl.value = url;
      renderAvatarPresets(url);
    });
    grid.appendChild(btn);
  });
}

function cropImageToSquareDataUrl(file, size = 320) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function openEditProfileModal() {
  editDisplayName.value = currentUser.displayName;
  editUsername.value = currentUser.username;
  editBio.value = currentUser.bio;
  editAvatarUrl.value = currentUser.avatar || '';
  renderAvatarPresets(currentUser.avatar);

  const fileInput = document.getElementById('avatarFileInput');
  if (fileInput && !fileInput.dataset.bound) {
    fileInput.dataset.bound = '1';
    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const cropped = await cropImageToSquareDataUrl(file, 320);
        editAvatarUrl.value = cropped;
        renderAvatarPresets('');
        showToast('Photo cropped to 320×320! Click Save to apply.', 'success');
      } catch (err) {
        showToast(err.message || 'Could not process image');
      }
    });
  }

  editProfileModal.hidden = false;
  document.body.style.overflow = 'hidden';
  setTimeout(() => editDisplayName.focus(), 100);
}

function closeEditProfileModalFn() {
  editProfileModal.hidden = true;
  document.body.style.overflow = '';
  editProfileForm.reset();
}

async function handleEditProfileSubmit(e) {
  e.preventDefault();

  const newUsername = editUsername.value.trim().toLowerCase();
  const newDisplayName = editDisplayName.value.trim();
  const newBio = editBio.value.trim();
  const newAvatarUrl = editAvatarUrl.value.trim();

  if (!newUsername || !newDisplayName) return;

  if (!/^[a-zA-Z0-9_]+$/.test(newUsername)) {
    showToast('Username can only contain letters, numbers, and underscores.');
    return;
  }

  try {
    const updated = await updateMyProfile({
      username: newUsername,
      displayName: newDisplayName,
      bio: newBio,
      avatarUrl: newAvatarUrl || currentUser.avatar,
    });
    currentUser.username = updated.username;
    currentUser.displayName = updated.display_name || newDisplayName;
    currentUser.bio = updated.bio || '';
    currentUser.avatar = updated.avatar_url || currentUser.avatar;
    renderProfileHeader();
    closeEditProfileModalFn();
    showToast('Profile saved to cloud!', 'success');
  } catch (err) {
    showToast(err.message || 'Could not update profile');
  }
}

// ========================================
// Settings Form
// ========================================

function initSettingsForm() {
  // Populate with current settings
  const privacyRadios = settingsForm.querySelectorAll('input[name="privacy"]');
  privacyRadios.forEach(r => { r.checked = r.value === currentUser.privacy; });

  const notifCheckboxes = settingsForm.querySelectorAll('input[name^="notif"]');
  notifCheckboxes.forEach(cb => {
    const key = cb.name.replace('notif', '').replace(/([A-Z])/g, '_$1').toLowerCase();
    // Map: friendRequest -> friendRequest, recommendation -> recommendation, activity -> activity, release -> release
    const actualKey = cb.name.replace('notif', '');
    cb.checked = currentUser.notifications[actualKey] ?? false;
  });

  settingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const formData = new FormData(settingsForm);
    const nextPrivacy = formData.get('privacy');
    currentUser.privacy = nextPrivacy;
    currentUser.notifications.friendRequest = formData.get('notifFriendRequest') === 'on';
    currentUser.notifications.recommendation = formData.get('notifRecommendation') === 'on';
    currentUser.notifications.activity = formData.get('notifActivity') === 'on';
    currentUser.notifications.release = formData.get('notifRelease') === 'on';

    try {
      await updateMyProfile({ privacy: nextPrivacy });
      showToast('Privacy & settings saved!', 'success');
    } catch (err) {
      showToast(err.message || 'Could not save settings');
    }
  });

  cancelSettings?.addEventListener('click', () => {
    // Reset form to current values
    privacyRadios.forEach(r => { r.checked = r.value === currentUser.privacy; });
    notifCheckboxes.forEach(cb => {
      const key = cb.name.replace('notif', '');
      cb.checked = currentUser.notifications[key] ?? false;
    });
  });
}

// ========================================
// Action Buttons
// ========================================

async function handlePinFavorites() {
  const top10 = getTopFavorites().map((i) => ({
    id: i.id,
    title: i.title,
    type: i.type,
    year: i.year,
    coverUrl: i.coverUrl,
    rating: i.rating,
  }));
  if (isSupabaseConfigured && supabase && isOwnProfile) {
    const authUser = await getCurrentUser();
    if (authUser) {
      await supabase.from('profiles').update({ pinned_favorites: top10 }).eq('id', authUser.id);
      showToast('Top 10 pinned to your public profile!', 'success');
      return;
    }
  }
  showToast('Sign in to pin your Top 10 to your public profile.');
}

function renderWrappedSummary() {
  const wrappedContent = document.getElementById('wrappedContent');
  if (!wrappedContent) return;
  const total = sampleListData.length;
  if (total === 0) {
    showToast('Add some titles to your list first!');
    return;
  }
  const hours = Math.round(calculateTotalHours(sampleListData));
  const rated = sampleListData.filter((i) => i.rating > 0);
  const avgRating = rated.length
    ? (rated.reduce((s, i) => s + i.rating, 0) / rated.length).toFixed(1)
    : '—';
  const topTitle = getTopFavorites()[0];

  const typeCounts = {};
  sampleListData.forEach((i) => { typeCounts[i.type] = (typeCounts[i.type] || 0) + 1; });
  const topType = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'anime';

  wrappedContent.innerHTML = `
    <div class="compare-banner" style="flex-direction: column; text-align: center; padding: 2rem;">
      <span style="font-size: 0.8rem; color: var(--color-accent); font-weight: 700; text-transform: uppercase;">${new Date().getFullYear()} Binge Sync Wrapped</span>
      <h2 style="font-size: 2rem; margin: 0.4rem 0;">@${escapeHtml(currentUser.username)}</h2>
      <div class="stats-grid" style="width: 100%; margin: 1.5rem 0;">
        <div class="stat-card"><span class="stat-value">${total}</span><span class="stat-label">Titles Tracked</span></div>
        <div class="stat-card"><span class="stat-value">${hours}</span><span class="stat-label">Hours Binged</span></div>
        <div class="stat-card"><span class="stat-value">${escapeHtml(topType.toUpperCase())}</span><span class="stat-label">Top Category</span></div>
        <div class="stat-card"><span class="stat-value">${avgRating}</span><span class="stat-label">Avg Rating</span></div>
      </div>
      ${topTitle ? `<p style="font-size: 1.05rem;">Your #1 title: <strong style="color: var(--color-accent);">${escapeHtml(topTitle.title)}</strong> ${topTitle.rating ? `(★ ${topTitle.rating})` : ''}</p>` : ''}
    </div>
  `;
}

function handleViewPublicProfile() {
  const isNative = Boolean(window.Capacitor?.isNativePlatform?.());
  window.location.href = isNative
    ? `/profile.html?u=${encodeURIComponent(currentUser.username)}`
    : `/u/${encodeURIComponent(currentUser.username)}`;
}

function handleShareProfile() {
  const url = `https://binge-sync-one.vercel.app/u/${encodeURIComponent(currentUser.username)}`;
  if (navigator.share) {
    navigator.share({
      title: `${currentUser.displayName}'s Binge Sync Profile`,
      text: `Check out my Binge Sync profile!`,
      url,
    }).catch(() => {});
  } else {
    navigator.clipboard.writeText(url).then(() => {
      const toast = document.createElement('div');
      toast.textContent = 'Profile link copied to clipboard!';
      toast.style.cssText = `
        position: fixed; bottom: var(--space-xl); right: var(--space-xl);
        padding: var(--space-md) var(--space-lg);
        background: var(--color-accent);
        color: white;
        border-radius: var(--radius-md);
        box-shadow: var(--shadow-lg);
        z-index: 1000;
        animation: slideIn 0.3s ease;
      `;
      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 3000);
    });
  }
}

// ========================================
// Event Listeners
// ========================================

function initEventListeners() {
  // Tabs
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const tabs = Array.from(tabBtns);
        const currentIndex = tabs.indexOf(btn);
        const nextIndex = e.key === 'ArrowRight'
          ? (currentIndex + 1) % tabs.length
          : (currentIndex - 1 + tabs.length) % tabs.length;
        tabs[nextIndex].focus();
        switchTab(tabs[nextIndex].dataset.tab);
      }
    });
  });

  // Edit profile modal
  editProfileBtn?.addEventListener('click', openEditProfileModal);
  closeEditProfileModal?.addEventListener('click', closeEditProfileModalFn);
  cancelEditProfile?.addEventListener('click', closeEditProfileModalFn);
  editProfileForm?.addEventListener('submit', handleEditProfileSubmit);

  // Close modal on overlay click
  editProfileModal?.addEventListener('click', (e) => {
    if (e.target === editProfileModal) closeEditProfileModalFn();
  });

  // Close modal on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !editProfileModal?.hidden) {
      closeEditProfileModalFn();
    }
  });

  // Settings
  initSettingsForm();

  // Action buttons
  pinFavoritesBtn?.addEventListener('click', handlePinFavorites);
  viewPublicProfileBtn?.addEventListener('click', handleViewPublicProfile);
  shareProfileBtn?.addEventListener('click', handleShareProfile);

  document.getElementById('downloadTop5CardBtn')?.addEventListener('click', async () => {
    const top = getTopFavorites();
    if (top.length === 0) return showToast('Add or rate titles to generate your Top 5 card!');
    const blob = await generateTop5ShareCard({
      username: currentUser.username,
      displayName: currentUser.displayName,
      items: top,
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `binge-sync-top5-${currentUser.username}.png`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Top 5 share card downloaded!', 'success');
  });

  document.getElementById('generateWrappedBtn')?.addEventListener('click', renderWrappedSummary);
}

// ========================================
// Initialize
// ========================================

function getRequestedUsername() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('u')) return params.get('u').trim();
  const match = window.location.pathname.match(/^\/u\/([^/]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function init() {
  initEventListeners();

  const targetUsername = getRequestedUsername();
  const authUser = await getCurrentUser();

  if (targetUsername) {
    try {
      let profile = await getProfileByUsername(targetUsername);
      if (!profile && authUser) {
        const myProf = await getMyProfile();
        if (myProf && myProf.username.toLowerCase() === targetUsername.toLowerCase()) {
          profile = myProf;
        }
      }
      if (!profile) {
        const main = document.getElementById('main-content');
        if (main) {
          main.innerHTML = `
            <div class="container" style="padding: 4rem 1rem; text-align: center;">
              <h1>Profile not found or private</h1>
              <p style="color: var(--text-secondary); margin: 1rem 0;">@${escapeHtml(targetUsername)} either does not exist or their privacy settings restrict viewing.</p>
              <a href="/" class="btn btn-primary">Go Home</a>
            </div>
          `;
        }
        return;
      }

      isOwnProfile = Boolean(authUser && authUser.id === profile.id);
      currentUser.id = profile.id;
      currentUser.username = profile.username;
      currentUser.displayName = profile.display_name || profile.username;
      currentUser.avatar = profile.avatar_url || currentUser.avatar;
      currentUser.bio = profile.bio || '';
      currentUser.privacy = profile.privacy || 'public';

      const [entries, followData] = await Promise.all([
        isOwnProfile ? getMyList() : getUserListEntries(profile.id),
        getFollowData(profile.id),
      ]);
      friendsTotalCount = followData.friends.length;
      refreshDerivedLists(entries);

      if (!isOwnProfile) {
        if (editProfileBtn) editProfileBtn.hidden = true;
        const editAvatarBtn = document.getElementById('editAvatarBtn');
        if (editAvatarBtn) editAvatarBtn.hidden = true;
        const settingsTab = document.getElementById('settings-tab');
        if (settingsTab) settingsTab.hidden = true;

        // Add Follow / Unfollow button
        const actions = document.querySelector('.profile-actions');
        if (actions && authUser) {
          const followBtn = document.createElement('button');
          followBtn.className = 'btn btn-primary';
          let following = await isFollowingUser(profile.id);
          followBtn.textContent = following ? 'Following' : 'Follow';
          followBtn.addEventListener('click', async () => {
            try {
              if (following) {
                await unfollowUser(profile.id);
                following = false;
                followBtn.textContent = 'Follow';
                showToast(`Unfollowed @${profile.username}`);
              } else {
                await followUser(profile.id);
                following = true;
                followBtn.textContent = 'Following';
                showToast(`Following @${profile.username}!`, 'success');
              }
            } catch (err) {
              showToast(err.message || 'Action failed');
            }
          });
          actions.prepend(followBtn);
        }
      }
    } catch (err) {
      showToast(err.message || 'Could not load profile');
    }
  } else if (authUser) {
    const fallbackName =
      authUser.user_metadata?.username ||
      authUser.user_metadata?.full_name ||
      (authUser.email ? authUser.email.split('@')[0] : 'binger');
    currentUser.id = authUser.id;
    currentUser.username = fallbackName.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    currentUser.displayName = authUser.user_metadata?.full_name || fallbackName;
    currentUser.bio = 'Binge Sync member';

    const profile = await getMyProfile();
    if (profile) {
      currentUser.id = profile.id;
      currentUser.username = profile.username;
      currentUser.displayName = profile.display_name || profile.username;
      currentUser.avatar = profile.avatar_url || currentUser.avatar;
      currentUser.bio = profile.bio || 'Binge Sync member';
      currentUser.privacy = profile.privacy || 'public';
    }
    const [entries, followData] = await Promise.all([
      getMyList(),
      getFollowData(authUser.id),
    ]);
    friendsTotalCount = followData.friends.length;
    refreshDerivedLists(entries);
    // Sync settings radio button with loaded privacy
    const privacyRadios = settingsForm?.querySelectorAll('input[name="privacy"]');
    privacyRadios?.forEach((r) => { r.checked = r.value === currentUser.privacy; });
  } else {
    const entries = await getMyList();
    refreshDerivedLists(entries);
  }

  renderProfileHeader();
  renderRecentGrid();
  renderCurrentGrid();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}