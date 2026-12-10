/**
 * Binge Sync - Creator Badge & Highlight Helper
 * Highlights the app creator's account (@grey) with a verified tick & Creator tag.
 */

export const CREATOR_USERNAMES = new Set(['grey']);

export function isCreatorUsername(username) {
  if (!username) return false;
  const clean = String(username).trim().toLowerCase().replace(/^@/, '');
  return CREATOR_USERNAMES.has(clean);
}

export function getCreatorBadgeHtml(username) {
  if (!isCreatorUsername(username)) return '';
  return `
    <span class="creator-badge" title="Creator of Binge Sync" aria-label="Verified Creator">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2l2.9 2.2 3.6-.3 1.1 3.4 3 2-1.1 3.5 1.1 3.5-3 2-1.1 3.4-3.6-.3L12 22l-2.9-2.2-3.6.3-1.1-3.4-3-2 1.1-3.5-1.1-3.5 3-2 1.1-3.4 3.6.3L12 2zm-1.2 13.2l5.7-5.7-1.4-1.4-4.3 4.3-2.1-2.1-1.4 1.4 3.5 3.5z"/>
      </svg>
      <span>Creator</span>
    </span>
  `;
}

export function getCreatorAvatarFallback(username) {
  if (!isCreatorUsername(username)) return null;
  // Custom sleek geometric creator avatar (SVG data URI)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff3366"/><stop offset="100%" stop-color="#a855f7"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="#121822"/><circle cx="60" cy="60" r="54" fill="none" stroke="url(#cg)" stroke-width="5"/><text x="60" y="74" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="800" font-size="48" fill="#ffffff">G</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
