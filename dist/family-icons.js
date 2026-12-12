/**
 * Decorative family navigation artwork. Category pictograms are original;
 * UNIX, BSD, Linux, Apple, Windows and Mobile reuse attributed brand marks.
 * Keep the visible family name in the button as its accessible label.
 */
const artwork = Object.freeze({
  all: '<path d="M12 7v5M6 12h12M6 12v5m12-5v5"/><rect x="9.5" y="3" width="5" height="4" rx="1.2" class="family-icon-wash"/><rect x="3.5" y="17" width="5" height="4" rx="1.2"/><rect x="15.5" y="17" width="5" height="4" rx="1.2"/>',
  early: '<rect x="4" y="3.5" width="7" height="17" rx="1.5" class="family-icon-wash"/><rect x="13" y="3.5" width="7" height="17" rx="1.5"/><path d="M6.5 7h2m-2 3h2m-2 6h2m7-9h2m-2 3h2m-2 6h2"/>',
  unix: '<text x="12" y="14.2" text-anchor="middle" fill="currentColor" stroke="none" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-weight="800" font-size="7.4" letter-spacing=".35">UNIX</text><path d="M4.5 18h15" stroke-width="1.35" opacity=".75"/>',
  bsd: '<image href="logos/freebsd.8e579ec1.svg" x="3" y="3" width="18" height="18" preserveAspectRatio="xMidYMid meet"/>',
  linux: '<image href="logos/linux.4bab2aad.svg" x="3" y="2.5" width="18" height="19" preserveAspectRatio="xMidYMid meet"/>',
  apple: '<path fill="currentColor" stroke="none" transform="translate(4.5 4) scale(0.63)" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/>',
  windows: '<image href="logos/windows.31b93541.svg" x="4.5" y="4.5" width="15" height="15" preserveAspectRatio="xMidYMid meet"/>',
  mobile: '<image href="logos/android.51d4ae61.svg" x="3.5" y="3.5" width="17" height="17" preserveAspectRatio="xMidYMid meet"/>',
  embedded: '<rect x="6" y="6" width="12" height="12" rx="2" class="family-icon-wash"/><rect x="9" y="9" width="6" height="6" rx=".8"/><path d="M9 3v3m6-3v3M9 18v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3"/>',
  independent: '<path d="M9 3h6m-5 0v6l-5.2 8.3a2 2 0 0 0 1.7 3.2h11a2 2 0 0 0 1.7-3.2L14 9V3"/><path d="M7.6 14h8.8l2.1 3.5a1 1 0 0 1-.9 1.5H6.4a1 1 0 0 1-.9-1.5z" class="family-icon-fill"/><path d="m10 11 .01 0m4 6 .01 0"/>',
  china: '<rect x="3" y="3" width="18" height="18" rx="5" class="family-icon-wash"/><path d="M7 8h10v7H7zm5-2v13"/>',
});

/** Return a fixed-size, aria-hidden inline SVG. Unknown IDs use the atlas icon. */
export function familyIcon(id) {
  const key = typeof id === 'string' && Object.hasOwn(artwork, id) ? id : 'all';
  return `<svg class="family-icon family-icon--${key}" viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true" focusable="false">${artwork[key]}</svg>`;
}
