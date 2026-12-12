(function () {
  'use strict';

  var storageKey = 'os-folio-theme';
  var legacyStorageKey = 'os-atlas-theme';
  var evaThemeKey = 'os-folio-eva-theme';
  var evaFxKey = 'os-folio-eva-fx';
  var root = document.documentElement;
  var current = 'dark';
  var container;

  var EVA_META_COLORS = {
    original: '#060405',
    red: '#050203',
    modern: '#09090b',
    mono: '#050505'
  };

  var ICONS = {
    dark: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20.7 13.2A8.7 8.7 0 0 1 10.8 3.3 8.8 8.8 0 1 0 20.7 13.2Z"/></svg>',
    light: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>',
    eva: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><polygon points="12,3 21,19 3,19"/></svg>'
  };

  function normalize(value) {
    if (value === 'light' || value === 'eva') return value;
    return 'dark';
  }

  function readEvaSubTheme() {
    try {
      var saved = localStorage.getItem(evaThemeKey);
      if (saved && EVA_META_COLORS[saved]) return saved;
    } catch (_) {}
    return 'original';
  }

  function readEvaFx() {
    try {
      var saved = localStorage.getItem(evaFxKey);
      if (saved === 'off' || saved === 'on') return saved;
    } catch (_) {}
    return 'on';
  }

  function updateControls() {
    if (!container) return;
    var english = root.lang === 'en';
    var labels = {
      dark: english ? 'Dark' : '深色',
      light: english ? 'Light' : '浅色',
      eva: 'EVA'
    };
    var titles = {
      dark: english ? 'Switch to dark theme' : '切换为深色主题',
      light: english ? 'Switch to light theme' : '切换为浅色主题',
      eva: english ? 'Switch to Evangelion UI theme' : '切换为 Evangelion 风格主题'
    };
    container.setAttribute('aria-label', english ? 'Theme' : '主题切换');
    var buttons = container.querySelectorAll('button[data-theme-choice]');
    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i];
      var choice = btn.getAttribute('data-theme-choice');
      var active = choice === current;
      btn.setAttribute('aria-checked', String(active));
      btn.setAttribute('title', titles[choice] || '');
      btn.setAttribute('aria-label', titles[choice] || '');
      var span = btn.querySelector('.theme-choice-label');
      if (span) span.textContent = labels[choice] || choice;
    }
  }

  function apply(theme, persist) {
    current = normalize(theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (!meta && document.head) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }

    if (current === 'eva') {
      var sub = root.getAttribute('data-eva-theme');
      if (!sub || !EVA_META_COLORS[sub]) sub = readEvaSubTheme();
      var fx = root.getAttribute('data-eva-fx');
      if (fx !== 'on' && fx !== 'off') fx = readEvaFx();
      root.setAttribute('data-theme', 'dark');
      root.setAttribute('data-eva', 'true');
      root.setAttribute('data-eva-theme', sub);
      root.setAttribute('data-eva-fx', fx);
      if (!root.getAttribute('data-eva-alert')) root.setAttribute('data-eva-alert', 'nominal');
      root.style.colorScheme = 'dark';
      if (meta) meta.setAttribute('content', EVA_META_COLORS[sub] || '#060405');
    } else {
      root.removeAttribute('data-eva');
      root.setAttribute('data-theme', current);
      root.style.colorScheme = current;
      if (meta) meta.setAttribute('content', current === 'light' ? '#f2f0eb' : '#0a0b0e');
    }

    updateControls();

    if (persist) {
      try { localStorage.setItem(storageKey, current); } catch (_) {}
    }

    document.dispatchEvent(new CustomEvent('atlas:themechange', { detail: { theme: current } }));
  }

  function detectInitial() {
    try {
      var requested = new URLSearchParams(location.search).get('theme');
      if (requested === 'eva' || requested === 'light' || requested === 'dark') {
        try { localStorage.setItem(storageKey, requested); } catch (_) {}
        return requested;
      }
    } catch (_) {}
    try {
      return normalize(localStorage.getItem(storageKey) || localStorage.getItem(legacyStorageKey));
    } catch (_) {
      return 'dark';
    }
  }

  current = detectInitial();
  // Runs in <head> so the saved or requested theme is applied before first paint.
  apply(current, false);

  function switchTheme(next) {
    var target = normalize(next);
    if (target === current) return;
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      var transition = document.startViewTransition(function () { apply(target, true); });
      transition.ready.catch(function () {});
    } else {
      apply(target, true);
    }
  }

  function ready() {
    container = document.getElementById('theme-switcher');
    if (container) {
      var order = ['dark', 'light', 'eva'];
      container.innerHTML = order.map(function (id) {
        return '<button type="button" role="radio" data-theme-choice="' + id + '" aria-checked="' + String(id === current) + '">' +
          ICONS[id] + '<span class="theme-choice-label"></span></button>';
      }).join('');
      container.addEventListener('click', function (event) {
        var btn = event.target.closest('button[data-theme-choice]');
        if (!btn) return;
        switchTheme(btn.getAttribute('data-theme-choice'));
      });
      updateControls();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();

  document.addEventListener('atlas:languagechange', updateControls);
  window.addEventListener('storage', function (event) {
    if (event.key === storageKey || event.key === null) apply(event.newValue, false);
  });
}());
