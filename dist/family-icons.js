/**
 * Decorative family navigation artwork. Category pictograms are original;
 * Linux, Apple and Windows reuse the site's attributed, unmodified brand files.
 * Keep the visible family name in the button as its accessible label.
 */
const artwork = Object.freeze({
  all: '<path d="M12 7v5M6 12h12M6 12v5m12-5v5"/><rect x="9.5" y="3" width="5" height="4" rx="1.2" class="family-icon-wash"/><rect x="3.5" y="17" width="5" height="4" rx="1.2"/><rect x="15.5" y="17" width="5" height="4" rx="1.2"/>',
  early: '<rect x="4" y="3.5" width="7" height="17" rx="1.5" class="family-icon-wash"/><rect x="13" y="3.5" width="7" height="17" rx="1.5"/><path d="M6.5 7h2m-2 3h2m-2 6h2m7-9h2m-2 3h2m-2 6h2"/>',
  unix: '<rect x="3" y="4.5" width="18" height="15" rx="2.5" class="family-icon-wash"/><path d="m7 9 3 3-3 3m6 0h4"/>',
  bsd: '<path d="m12 3 7 3v5c0 4.3-2.8 7.1-7 10-4.2-2.9-7-5.7-7-10V6z" class="family-icon-wash"/><path d="M12 16V8m0 5-3-3m3 3 3-3"/>',
  linux: '<image href="logos/linux.4bab2aad.svg" x="3.5" y="2.5" width="17" height="19" preserveAspectRatio="xMidYMid meet"/>',
  apple: '<image href="logos/apple.cbc36e6e.svg" x="4.5" y="4" width="15" height="16" preserveAspectRatio="xMidYMid meet"/>',
  windows: '<image href="logos/windows.31b93541.svg" x="4.5" y="4.5" width="15" height="15" preserveAspectRatio="xMidYMid meet"/>',
  mobile: '<rect x="5" y="3" width="10" height="18" rx="2.5" class="family-icon-wash"/><path d="M8 6h4m-2 12h.01M18 7c1.6 1 2.5 2.6 2.5 4.5S19.6 15 18 16m-1.2-6.5c.7.5 1.1 1.2 1.1 2s-.4 1.5-1.1 2"/>',
  embedded: '<rect x="6" y="6" width="12" height="12" rx="2" class="family-icon-wash"/><rect x="9" y="9" width="6" height="6" rx=".8"/><path d="M9 3v3m6-3v3M9 18v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3"/>',
  independent: '<path d="M9 3h6m-5 0v6l-5.2 8.3a2 2 0 0 0 1.7 3.2h11a2 2 0 0 0 1.7-3.2L14 9V3"/><path d="M7.6 14h8.8l2.1 3.5a1 1 0 0 1-.9 1.5H6.4a1 1 0 0 1-.9-1.5z" class="family-icon-fill"/><path d="m10 11 .01 0m4 6 .01 0"/>',
  china: '<rect x="3" y="3" width="18" height="18" rx="5" class="family-icon-wash"/><path d="M7 8h10v7H7zm5-2v13"/>',
});

/** Return a fixed-size, aria-hidden inline SVG. Unknown IDs use the atlas icon. */
export function familyIcon(id) {
  const key = typeof id === 'string' && Object.hasOwn(artwork, id) ? id : 'all';
  return `<svg class="family-icon family-icon--${key}" viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true" focusable="false">${artwork[key]}</svg>`;
}
