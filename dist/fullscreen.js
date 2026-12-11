import { t } from './i18n.js';

// Fullscreen the document so drawers, previews and modal dialogs stay visible.
export function createAtlasFullscreen({ getView, onChange }) {
  const root = document.documentElement;
  const buttons = [...document.querySelectorAll('[data-fullscreen-view]')];
  let active = false, native = false, pending = false, sequence = 0;
  let origin = null, scroll = { x: 0, y: 0 };

  function syncButtons() {
    for (const button of buttons) {
      const label = active ? '退出全屏' : button.dataset.fullscreenView === 'tree' ? '全屏显示谱系图' : '全屏显示历史时间轴';
      button.setAttribute('aria-label', t(label));
      button.setAttribute('title', t(label));
      button.setAttribute('aria-pressed', String(active));
      button.querySelector('span').textContent = t(active ? '退出全屏' : '全屏');
      button.querySelector('use').setAttribute('href', active ? '#i-fullscreen-exit' : '#i-fullscreen');
    }
  }

  function updateLayout() {
    syncButtons();
    onChange?.(active);
  }

  function finish() {
    if (!active) return;
    active = native = false;
    sequence++;
    delete root.dataset.atlasFullscreen;
    updateLayout();
    requestAnimationFrame(() => {
      if (active) return;
      window.scrollTo({ left: scroll.x, top: scroll.y, behavior: 'instant' });
      if (!document.querySelector('dialog[open], #detail.open') && origin?.isConnected) origin.focus({ preventScroll: true });
    });
  }

  async function exit() {
    if (!active) return;
    if (document.fullscreenElement === root) {
      try { await document.exitFullscreen(); } catch { /* Keep a usable window mode. */ }
    }
    if (document.fullscreenElement !== root) finish();
  }

  async function enter(button) {
    if (pending || active) return;
    origin = button;
    scroll = { x: window.scrollX, y: window.scrollY };
    active = true;
    const attempt = ++sequence;
    root.dataset.atlasFullscreen = getView();
    updateLayout();
    if (!root.requestFullscreen || !document.fullscreenEnabled) return;
    pending = true;
    try {
      await root.requestFullscreen();
      if (!active || attempt !== sequence) {
        if (document.fullscreenElement === root) await document.exitFullscreen();
        return;
      }
      native = document.fullscreenElement === root;
    } catch {
      // The CSS layout remains usable in embedded browsers that deny fullscreen.
    } finally { pending = false; }
  }

  for (const button of buttons) button.addEventListener('click', () => active ? exit() : enter(button));
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement === root && active) {
      native = true;
      updateLayout();
    } else if (native) finish();
  });
  document.addEventListener('keydown', event => {
    if (!active || event.key !== 'Escape' || document.fullscreenElement) return;
    if (document.querySelector('dialog[open], #detail.open, .system-preview:not([hidden])')) return;
    event.preventDefault();
    exit();
  }, true);
  document.addEventListener('atlas:languagechange', syncButtons);
  syncButtons();
  return {
    exit,
    syncView() {
      if (!active) return;
      const view = getView();
      if (view !== 'tree' && view !== 'timeline') { exit(); return; }
      root.dataset.atlasFullscreen = view;
      updateLayout();
    }
  };
}
