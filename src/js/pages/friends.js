/**
 * Binge Sync - Friends Page JavaScript (Phase 4)
 * Connects to Supabase for following friends by username, mutuals/followers,
 * live activity feed, and popular titles among friends.
 */

import { escapeHtml, showToast } from '../main.js';
import { getCurrentUser } from '../api/auth.js';
import { isCreatorUsername, getCreatorBadgeHtml, getCreatorAvatarFallback } from '../utils/creatorBadge.js';
import {
  getFollowData,
  getProfileByUsername,
  searchUsersByUsername,
  followUser,
  unfollowUser,
  getActivityFeed,
  getPopularAmongFriends,
} from '../api/socialService.js';
import {
  compareWithFriend,
  getIncomingRecommendations,
  markRecommendationRead,
  getSharedLists,
  createSharedList,
  toggleVoteSharedItem,
} from '../api/syncExtrasService.js';

let friendsList = [];
let followingList = [];
let followersList = [];
let activityList = [];
let popularList = [];
let followingIds = new Set();
let friendSearchDebounce = null;

// DOM Elements
const tabBtns = document.querySelectorAll('.tab-btn');
const tabPanels = document.querySelectorAll('.tab-panel');
const friendsGrid = document.getElementById('friendsGrid');
const followingGrid = document.getElementById('followingGrid');
const followersGrid = document.getElementById('followersGrid');
const activityFeed = document.getElementById('activityFeed');
const popularFriendsGrid = document.getElementById('popularFriendsGrid');
const friendsEmpty = document.getElementById('friendsEmpty');
const activityEmpty = document.getElementById('activityEmpty');
const friendsCount = document.getElementById('friendsCount');
const followingCount = document.getElementById('followingCount');
const followersCount = document.getElementById('followersCount');
const friendSearch = document.getElementById('friendSearch');
const addFriendBtn = document.getElementById('addFriendBtn');
const addFirstFriendBtn = document.getElementById('addFirstFriendBtn');
const addFriendModal = document.getElementById('addFriendModal');
const closeAddFriendModal = document.getElementById('closeAddFriendModal');
const cancelAddFriend = document.getElementById('cancelAddFriend');
const addFriendForm = document.getElementById('addFriendForm');
const friendUsernameInput = document.getElementById('friendUsername');
const compareFriendSelect = document.getElementById('compareFriendSelect');
const compareUsernameInput = document.getElementById('compareUsernameInput');
const runCompareBtn = document.getElementById('runCompareBtn');
const compareResult = document.getElementById('compareResult');
const inboxList = document.getElementById('inboxList');
const inboxEmpty = document.getElementById('inboxEmpty');
const inboxCount = document.getElementById('inboxCount');
const createSharedListForm = document.getElementById('createSharedListForm');
const sharedListName = document.getElementById('sharedListName');
const sharedListDesc = document.getElementById('sharedListDesc');
const sharedListsContainer = document.getElementById('sharedListsContainer');

function formatRelativeTime(dateStr) {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

function createUserCard(profile) {
  const isFollowing = followingIds.has(profile.id);
  const isCreator = isCreatorUsername(profile.username);
  const avatar =
    (isCreator && (!profile.avatar_url || profile.avatar_url.includes('dicebear.com'))
      ? getCreatorAvatarFallback(profile.username)
      : profile.avatar_url) ||
    `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(profile.username)}`;
  const card = document.createElement('article');
  card.className = `user-card ${isCreator ? 'is-creator-card' : ''}`;
  card.setAttribute('role', 'listitem');
  card.style.cssText = `
    background: var(--color-bg-card);
    border: 1px solid ${isCreator ? 'var(--color-accent)' : 'var(--color-border)'};
    border-radius: var(--radius-lg);
    padding: var(--space-md);
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: var(--space-sm);
  `;

  card.innerHTML = `
    <a href="/u/${encodeURIComponent(profile.username)}" style="text-decoration: none; color: inherit; display: flex; flex-direction: column; align-items: center; gap: 6px;">
      <img src="${escapeHtml(avatar)}" alt="${escapeHtml(profile.username)}" width="64" height="64" class="${isCreator ? 'creator-avatar-ring' : ''}" style="border-radius: 50%; object-fit: cover;">
      <strong style="font-size: 1rem; display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: center;">
        ${escapeHtml(profile.display_name || profile.username)}
        ${getCreatorBadgeHtml(profile.username)}
      </strong>
      <span class="${isCreator ? 'creator-username' : ''}" style="font-size: 0.85rem; color: var(--color-text-secondary);">@${escapeHtml(profile.username)}</span>
    </a>
    <p style="font-size: 0.82rem; color: var(--color-text-secondary); margin: 0; min-height: 2.2em;">${escapeHtml(profile.bio || 'Binge Sync member')}</p>
    <div style="display: flex; gap: 8px; margin-top: auto; width: 100%;">
      <a href="/u/${encodeURIComponent(profile.username)}" class="btn btn-secondary btn-sm" style="flex: 1;">Profile</a>
      <button type="button" class="btn ${isFollowing ? 'btn-ghost' : 'btn-primary'} btn-sm follow-toggle-btn" style="flex: 1;">
        ${isFollowing ? 'Unfollow' : 'Follow'}
      </button>
    </div>
  `;

  card.querySelector('.follow-toggle-btn')?.addEventListener('click', async () => {
    try {
      if (followingIds.has(profile.id)) {
        await unfollowUser(profile.id);
        showToast(`Unfollowed @${profile.username}`);
      } else {
        await followUser(profile.id);
        showToast(`Following @${profile.username}!`, 'success');
      }
      await loadAllSocialData();
    } catch (err) {
      showToast(err.message || 'Could not update follow');
    }
  });

  return card;
}

function formatActivityText(row) {
  const rating = row.meta?.rating;
  switch (row.action) {
    case 'completed':
      return rating ? `finished and rated ${rating}/10` : 'finished';
    case 'rated':
      return rating ? `rated ${rating}/10` : 'rated';
    case 'watching':
      return 'started watching';
    case 'playing':
      return 'started playing';
    default:
      return 'updated';
  }
}

function renderUsersGrid(container, list, emptyEl) {
  if (!container) return;
  container.innerHTML = '';
  if (list.length === 0) {
    if (emptyEl) emptyEl.hidden = false;
    return;
  }
  if (emptyEl) emptyEl.hidden = true;
  list.forEach((u) => container.appendChild(createUserCard(u)));
}

function renderActivityFeed() {
  if (!activityFeed) return;
  activityFeed.innerHTML = '';
  if (activityList.length === 0) {
    if (activityEmpty) activityEmpty.hidden = false;
    return;
  }
  if (activityEmpty) activityEmpty.hidden = true;

  activityList.forEach((row) => {
    const item = document.createElement('article');
    item.className = 'activity-item';
    item.style.cssText = `
      display: flex;
      align-items: center;
      gap: var(--space-md);
      padding: var(--space-md);
      background: var(--color-bg-card);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      margin-bottom: var(--space-sm);
    `;

    const avatar = row.profiles.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(row.profiles.username)}`;
    const detailUrl = `/detail.html?type=${encodeURIComponent(row.titles.type)}&id=${encodeURIComponent(row.titles.external_id)}`;

    item.innerHTML = `
      <a href="/u/${encodeURIComponent(row.profiles.username)}">
        <img src="${escapeHtml(avatar)}" alt="" width="40" height="40" style="border-radius: 50%; object-fit: cover;">
      </a>
      <div style="flex: 1; min-width: 0;">
        <p style="margin: 0; font-size: 0.95rem;">
          <a href="/u/${encodeURIComponent(row.profiles.username)}" style="font-weight: 600; color: var(--color-text);">
            ${escapeHtml(row.profiles.display_name || row.profiles.username)}
          </a>
          <span style="color: var(--color-text-secondary);"> ${escapeHtml(formatActivityText(row))} </span>
          <a href="${detailUrl}" style="font-weight: 600; color: var(--color-accent);">
            ${escapeHtml(row.titles.title)}
          </a>
        </p>
        <span style="font-size: 0.8rem; color: var(--color-text-muted);">${formatRelativeTime(row.created_at)}</span>
      </div>
    `;
    activityFeed.appendChild(item);
  });
}

function renderPopularFriends() {
  if (!popularFriendsGrid) return;
  popularFriendsGrid.innerHTML = '';
  if (popularList.length === 0) {
    popularFriendsGrid.innerHTML = `<p style="grid-column: 1 / -1; color: var(--color-text-secondary);">Follow friends to see what's popular among them.</p>`;
    return;
  }

  popularList.forEach((item) => {
    const card = document.createElement('article');
    card.className = 'poster-card';
    const detailUrl = `/detail.html?type=${encodeURIComponent(item.type)}&id=${encodeURIComponent(item.externalId)}`;
    card.innerHTML = `
      <a href="${detailUrl}" class="poster-link">
        <div class="poster-image-wrapper">
          <img class="poster-image" src="${escapeHtml(item.coverUrl)}" alt="${escapeHtml(item.title)}" loading="lazy">
          <div class="poster-overlay">
            <div class="poster-info">
              <h3 class="poster-title">${escapeHtml(item.title)}</h3>
              <div class="poster-meta">
                <span class="poster-year">${item.year || '—'}</span>
                ${item.rating ? `<span class="poster-rating">★ ${item.rating}</span>` : ''}
              </div>
            </div>
          </div>
        </div>
      </a>
    `;
    popularFriendsGrid.appendChild(card);
  });
}

function switchTab(tabName) {
  tabBtns.forEach((btn) => {
    const isTarget = btn.dataset.tab === tabName;
    btn.classList.toggle('active', isTarget);
    btn.setAttribute('aria-selected', String(isTarget));
    btn.setAttribute('tabindex', isTarget ? '0' : '-1');
  });

  tabPanels.forEach((panel) => {
    panel.hidden = panel.id !== `${tabName}-panel`;
  });
}

function openAddFriendModal() {
  if (!addFriendModal) return;
  addFriendModal.hidden = false;
  document.body.style.overflow = 'hidden';
  setTimeout(() => friendUsernameInput?.focus(), 100);
}

function closeAddFriendModalFn() {
  if (!addFriendModal) return;
  addFriendModal.hidden = true;
  document.body.style.overflow = '';
  addFriendForm?.reset();
}

async function handleAddFriendSubmit(e) {
  e.preventDefault();
  const username = friendUsernameInput?.value.trim().toLowerCase().replace(/^@/, '');
  if (!username) return;

  try {
    const target = await getProfileByUsername(username);
    if (!target) {
      showToast(`No user found with username @${username}`);
      return;
    }
    await followUser(target.id);
    showToast(`Now following @${target.username}!`, 'success');
    closeAddFriendModalFn();
    await loadAllSocialData();
  } catch (err) {
    showToast(err.message || 'Could not follow user');
  }
}

async function handleFriendSearch() {
  const query = friendSearch?.value.trim() || '';
  if (!query) {
    renderUsersGrid(friendsGrid, friendsList, friendsEmpty);
    return;
  }

  switchTab('friends');
  const matches = await searchUsersByUsername(query);
  renderUsersGrid(friendsGrid, matches, friendsEmpty);
}

async function loadAllSocialData() {
  const user = await getCurrentUser();
  if (!user) {
    if (friendsEmpty) {
      friendsEmpty.hidden = false;
      friendsEmpty.querySelector('.empty-title').textContent = 'Sign in to connect with friends';
      friendsEmpty.querySelector('.empty-description').innerHTML = `<a href="/auth.html" style="color: var(--color-accent);">Sign in</a> to follow friends by username and view their activity feed.`;
    }
    if (friendsCount) friendsCount.textContent = '0';
    if (followingCount) followingCount.textContent = '0';
    if (followersCount) followersCount.textContent = '0';
    return;
  }

  const [followData, activity, popular, recs, sharedLists] = await Promise.all([
    getFollowData(user.id),
    getActivityFeed(),
    getPopularAmongFriends(),
    getIncomingRecommendations(),
    getSharedLists(),
  ]);

  friendsList = followData.friends;
  followingList = followData.following;
  followersList = followData.followers;
  followingIds = new Set(followingList.map((u) => u.id));
  activityList = activity;
  popularList = popular;

  if (friendsCount) friendsCount.textContent = String(friendsList.length);
  if (followingCount) followingCount.textContent = String(followingList.length);
  if (followersCount) followersCount.textContent = String(followersList.length);

  renderUsersGrid(friendsGrid, friendsList, friendsEmpty);
  renderUsersGrid(followingGrid, followingList, null);
  renderUsersGrid(followersGrid, followersList, null);
  renderActivityFeed();
  renderPopularFriends();
  populateCompareSelect();
  renderInbox(recs);
  renderSharedLists(sharedLists);
}

function populateCompareSelect() {
  if (!compareFriendSelect) return;
  compareFriendSelect.innerHTML = '<option value="">Select a friend you follow...</option>';
  followingList.forEach((f) => {
    const opt = document.createElement('option');
    opt.value = f.username;
    opt.textContent = `${f.display_name || f.username} (@${f.username})`;
    compareFriendSelect.appendChild(opt);
  });
}

function renderCompareColumn(title, items, formatter) {
  if (items.length === 0) {
    return `<div class="compare-col"><h4>${escapeHtml(title)} (0)</h4><p class="empty-description">None yet</p></div>`;
  }
  return `
    <div class="compare-col">
      <h4>${escapeHtml(title)} (${items.length})</h4>
      <ul class="compare-items">
        ${items.slice(0, 15).map(formatter).join('')}
      </ul>
    </div>
  `;
}

async function handleRunCompare() {
  const username = (compareUsernameInput?.value.trim() || compareFriendSelect?.value || '').replace(/^@/, '');
  if (!username) {
    showToast('Pick a friend or enter a @username to compare');
    return;
  }
  if (compareResult) compareResult.innerHTML = '<p style="color: var(--color-text-secondary);">Comparing lists...</p>';

  try {
    const res = await compareWithFriend(username);
    if (!compareResult) return;

    compareResult.innerHTML = `
      <div class="compare-banner">
        <div>
          <h3>You vs @${escapeHtml(res.friend.username)}</h3>
          <p style="color: var(--color-text-secondary); margin: 0;">${res.both.length} titles in common</p>
        </div>
        <div class="taste-match-badge">
          <span class="taste-match-value">${res.tasteMatch}%</span>
          <span class="taste-match-label">Taste Match <sakuga-tooltip text="Calculated from your shared titles and how closely you rated them!"></sakuga-tooltip></span>
        </div>
      </div>
      <div class="compare-columns">
        ${renderCompareColumn('Both Watched / Played', res.both, (p) => `
          <li>
            <a href="/detail.html?type=${encodeURIComponent(p.me.type)}&id=${encodeURIComponent(p.me.externalId || p.me.id)}">${escapeHtml(p.me.title)}</a>
            <span>You: ${p.me.rating ? `★${p.me.rating}` : p.me.status} · Them: ${p.friend.rating ? `★${p.friend.rating}` : p.friend.status}</span>
          </li>
        `)}
        ${renderCompareColumn('Only You', res.onlyMe, (i) => `
          <li>
            <a href="/detail.html?type=${encodeURIComponent(i.type)}&id=${encodeURIComponent(i.externalId || i.id)}">${escapeHtml(i.title)}</a>
            <span>${i.rating ? `★${i.rating}` : i.status}</span>
          </li>
        `)}
        ${renderCompareColumn(`Only @${res.friend.username}`, res.onlyFriend, (i) => `
          <li>
            <a href="/detail.html?type=${encodeURIComponent(i.type)}&id=${encodeURIComponent(i.externalId || i.id)}">${escapeHtml(i.title)}</a>
            <span>${i.rating ? `★${i.rating}` : i.status}</span>
          </li>
        `)}
      </div>
    `;
  } catch (err) {
    if (compareResult) compareResult.innerHTML = `<p style="color: var(--color-error);">${escapeHtml(err.message)}</p>`;
  }
}

function renderInbox(recs) {
  const unread = recs.filter((r) => !r.is_read).length;
  if (inboxCount) inboxCount.textContent = String(unread);
  if (!inboxList) return;
  inboxList.innerHTML = '';

  if (recs.length === 0) {
    if (inboxEmpty) inboxEmpty.hidden = false;
    return;
  }
  if (inboxEmpty) inboxEmpty.hidden = true;

  recs.forEach((rec) => {
    const card = document.createElement('article');
    card.className = `inbox-card ${rec.is_read ? '' : 'is-unread'}`;
    const detailUrl = `/detail.html?type=${encodeURIComponent(rec.titles.type)}&id=${encodeURIComponent(rec.titles.external_id)}`;
    card.innerHTML = `
      <a href="${detailUrl}">
        <img src="${escapeHtml(rec.titles.cover_url || '')}" alt="" class="inbox-thumb">
      </a>
      <div class="inbox-body">
        <p class="inbox-headline">
          <a href="/u/${encodeURIComponent(rec.sender.username)}">@${escapeHtml(rec.sender.username)}</a>
          recommended
          <a href="${detailUrl}">${escapeHtml(rec.titles.title)}</a>
        </p>
        ${rec.note ? `<p class="inbox-note">"${escapeHtml(rec.note)}"</p>` : ''}
        <span class="inbox-time">${formatRelativeTime(rec.created_at)}</span>
      </div>
      ${rec.is_read ? '' : `<button type="button" class="btn btn-secondary btn-sm mark-read-btn">Mark Read</button>`}
    `;

    card.querySelector('.mark-read-btn')?.addEventListener('click', async (e) => {
      await markRecommendationRead(rec.id);
      e.target.remove();
      card.classList.remove('is-unread');
      if (inboxCount) inboxCount.textContent = String(Math.max(0, Number(inboxCount.textContent) - 1));
    });

    inboxList.appendChild(card);
  });
}

function renderSharedLists(lists) {
  if (!sharedListsContainer) return;
  sharedListsContainer.innerHTML = '';

  if (lists.length === 0) {
    sharedListsContainer.innerHTML = `<p style="color: var(--color-text-secondary);">No shared lists yet. Create one above, then add titles from any detail page!</p>`;
    return;
  }

  lists.forEach((list) => {
    const box = document.createElement('article');
    box.className = 'shared-list-card';
    box.innerHTML = `
      <div class="shared-list-header">
        <div>
          <h3>${escapeHtml(list.name)}</h3>
          ${list.description ? `<p class="shared-list-desc">${escapeHtml(list.description)}</p>` : ''}
        </div>
        <span class="shared-owner">by @${escapeHtml(list.owner?.username || 'user')}</span>
      </div>
      <div class="shared-items-list">
        ${
          list.items.length === 0
            ? `<p style="color: var(--color-text-muted); font-size: 0.88rem;">No titles yet — open any title's detail page and click "Add to Shared List".</p>`
            : list.items
                .map(
                  (item) => `
                <div class="shared-item-row">
                  <a href="/detail.html?type=${encodeURIComponent(item.title.type)}&id=${encodeURIComponent(item.title.external_id)}" class="shared-item-title">
                    ${escapeHtml(item.title.title)} <small>(${item.title.year || '—'})</small>
                  </a>
                  <span class="shared-added-by">added by @${escapeHtml(item.addedBy)}</span>
                  <button type="button" class="btn btn-sm ${item.hasVoted ? 'btn-primary' : 'btn-secondary'} vote-btn" data-item-id="${escapeHtml(item.id)}" data-voted="${item.hasVoted}">
                    ▲ ${item.voteCount}
                  </button>
                </div>
              `
                )
                .join('')
        }
      </div>
    `;

    box.querySelectorAll('.vote-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const itemId = btn.dataset.itemId;
        const voted = btn.dataset.voted === 'true';
        try {
          await toggleVoteSharedItem(itemId, voted);
          const updated = await getSharedLists();
          renderSharedLists(updated);
        } catch (err) {
          showToast(err.message || 'Could not vote');
        }
      });
    });

    sharedListsContainer.appendChild(box);
  });
}

function initEventListeners() {
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  addFriendBtn?.addEventListener('click', openAddFriendModal);
  addFirstFriendBtn?.addEventListener('click', openAddFriendModal);
  closeAddFriendModal?.addEventListener('click', closeAddFriendModalFn);
  cancelAddFriend?.addEventListener('click', closeAddFriendModalFn);
  addFriendForm?.addEventListener('submit', handleAddFriendSubmit);

  addFriendModal?.addEventListener('click', (e) => {
    if (e.target === addFriendModal) closeAddFriendModalFn();
  });

  friendSearch?.addEventListener('input', () => {
    clearTimeout(friendSearchDebounce);
    friendSearchDebounce = setTimeout(handleFriendSearch, 300);
  });

  runCompareBtn?.addEventListener('click', handleRunCompare);

  createSharedListForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = sharedListName?.value.trim();
    const description = sharedListDesc?.value.trim() || '';
    if (!name) return;
    try {
      await createSharedList({ name, description });
      createSharedListForm.reset();
      showToast(`Created shared list "${name}"!`, 'success');
      const lists = await getSharedLists();
      renderSharedLists(lists);
    } catch (err) {
      showToast(err.message || 'Could not create shared list');
    }
  });
}

async function init() {
  initEventListeners();
  switchTab('friends');
  await loadAllSocialData();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
