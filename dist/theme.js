(function () {
  'use strict';

  var storageKey = 'os-folio-theme';
  var legacyStorageKey = 'os-atlas-theme';
  var root = document.documentElement;
  var current = 'dark';
  var button;
  var icons = {
    light: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>',
    dark: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20.7 13.2A8.7 8.7 0 0 1 10.8 3.3 8.8 8.8 0 1 0 20.7 13.2Z"/></svg>'
  };

  function apply(theme, persist) {
    current = theme === 'light' ? 'light' : 'dark';
    root.setAttribute('data-theme', current);
    root.style.colorScheme = current;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (!meta && document.head) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    if (meta) meta.setAttribute('content', current === 'light' ? '#f2f0eb' : '#0a0b0e');
    if (button) {
      var next = current === 'dark' ? 'light' : 'dark';
      var english = root.lang === 'en';
      var label = next === 'light' ? (english ? 'Light' : '浅色') : (english ? 'Dark' : '深色');
      var action = english ? 'Switch to ' + label.toLowerCase() + ' theme' : '切换到' + label + '主题';
      button.innerHTML = icons[next] + '<span class="theme-toggle-label">' + label + '</span>';
      button.setAttribute('aria-label', action);
      button.setAttribute('title', action);
      button.setAttribute('aria-pressed', String(current === 'light'));
    }
    if (persist) {
      try { localStorage.setItem(storageKey, current); } catch (_) { /* Storage may be unavailable in private or embedded contexts. */ }
    }
  }

  try { current = (localStorage.getItem(storageKey) || localStorage.getItem(legacyStorageKey)) === 'light' ? 'light' : 'dark'; } catch (_) {}
  // Runs in the document head so a saved light theme is applied before first paint.
  apply(current, false);

  function ready() {
    button = document.getElementById('theme-toggle');
    if (!button) return;
    button.type = 'button';
    apply(current, false);
    button.addEventListener('click', function () {
      var next = current === 'dark' ? 'light' : 'dark';
      if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        var transition = document.startViewTransition(function () { apply(next, true); });
        transition.ready.catch(function () {});
      } else apply(next, true);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();

  document.addEventListener('atlas:languagechange', function () { apply(current, false); });
  window.addEventListener('storage', function (event) {
    if (event.key === storageKey || event.key === null) apply(event.newValue === 'light' ? 'light' : 'dark', false);
  });
}());
