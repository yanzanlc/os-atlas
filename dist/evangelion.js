// OS-Folio // EVANGELION UI Telemetry & Interactive HUD Controller
// Attaches non-invasively alongside app.js to drive EVA theme variants,
// CRT post-processing FX, live HUD coordinates, and the MAGI Consensus modal.

(function () {
  'use strict';

  const root = document.documentElement;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  const THEME_KEY = 'os-folio-eva-theme';
  const FX_KEY = 'os-folio-eva-fx';
  const THEME_COLORS = {
    original: '#060405',
    red: '#050203',
    modern: '#09090b',
    mono: '#050505',
  };

  function evaToast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('visible');
    clearTimeout(evaToast._t);
    evaToast._t = setTimeout(() => el.classList.remove('visible'), 2000);
  }

  const isEvaActive = () => root.getAttribute('data-eva') === 'true';

  /* ------------------------------------------------------------------
     1. EVA Palette Switcher (ORIGINAL | RED | MODERN | MONO)
     ------------------------------------------------------------------ */
  function applyEvaTheme(theme, persist = true) {
    const valid = Object.prototype.hasOwnProperty.call(THEME_COLORS, theme) ? theme : 'original';
    root.setAttribute('data-eva-theme', valid);
    if (isEvaActive()) {
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', THEME_COLORS[valid]);
    }
    for (const btn of $$('button[data-eva-set-theme]')) {
      btn.setAttribute('aria-checked', String(btn.dataset.evaSetTheme === valid));
    }
    if (persist) {
      try { localStorage.setItem(THEME_KEY, valid); } catch (_) {}
    }
  }

  for (const btn of $$('button[data-eva-set-theme]')) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.evaSetTheme;
      applyEvaTheme(next, true);
      evaToast(`THEME // ${next.toUpperCase()}`);
    });
  }
  applyEvaTheme(root.getAttribute('data-eva-theme') || 'original', false);

  /* ------------------------------------------------------------------
     2. FX Post-Processing Toggle (Button + P shortcut)
     ------------------------------------------------------------------ */
  function applyFx(enabled, persist = true) {
    const state = enabled ? 'on' : 'off';
    root.setAttribute('data-eva-fx', state);
    const btn = $('#eva-fx-toggle');
    if (btn) btn.setAttribute('aria-pressed', String(enabled));
    if (persist) {
      try { localStorage.setItem(FX_KEY, state); } catch (_) {}
    }
  }

  $('#eva-fx-toggle')?.addEventListener('click', () => {
    const next = root.getAttribute('data-eva-fx') !== 'on';
    applyFx(next, true);
    evaToast(`POST-FX // ${next ? 'HALATION + CRT ON' : 'OFF'}`);
  });
  applyFx(root.getAttribute('data-eva-fx') !== 'off', false);

  /* ------------------------------------------------------------------
     3. Alert Signal Mode (NOMINAL | PATTERN BLUE | CRITICAL)
     ------------------------------------------------------------------ */
  function applyAlert(mode) {
    const valid = ['nominal', 'pattern-blue', 'critical'].includes(mode) ? mode : 'nominal';
    root.setAttribute('data-eva-alert', valid);
    for (const btn of $$('button[data-eva-alert]')) {
      btn.setAttribute('aria-checked', String(btn.dataset.evaAlert === valid));
    }
  }

  for (const btn of $$('button[data-eva-alert]')) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.evaAlert;
      applyAlert(next);
      evaToast(`SIGNAL // ${next.replace('-', ' ').toUpperCase()}`);
    });
  }

  /* ------------------------------------------------------------------
     4. Live Telemetry Sync (Catalog, Links, Active Ratio, Mode, Coords)
     ------------------------------------------------------------------ */
  function syncMetrics() {
    const sysText = $('#system-count')?.textContent?.trim();
    const edgeText = $('#edge-count')?.textContent?.trim();
    if (sysText && sysText !== '—') $('#eva-kpi-systems').textContent = sysText;
    if (edgeText && edgeText !== '—') $('#eva-kpi-edges').textContent = edgeText;

    // Active view mode
    const activeTab = $('.main-nav button.active')?.dataset?.view || 'tree';
    const modeMap = {
      tree: 'TREE MATRIX',
      timeline: 'CHRONO TIMELINE',
      directory: 'SYSTEM CATALOG',
    };
    const modeEl = $('#eva-mode-readout');
    if (modeEl) modeEl.textContent = modeMap[activeTab] || 'TREE MATRIX';

    // Current focus / sector (includes clicked/pinned graph node)
    const activeFamBtn = $('#families .family-button.active');
    const famId = activeFamBtn?.dataset?.family || 'all';
    const selectedNode = $('#world .node.selected');
    const selectedLabel = selectedNode?.querySelector('.node-label')?.textContent?.trim() || '';
    const branchHeading = !$('#branch-context')?.hidden ? $('#branch-heading')?.textContent?.trim() : '';
    const focusLabel = selectedLabel
      ? selectedLabel.toUpperCase()
      : branchHeading
        ? branchHeading.toUpperCase()
        : famId === 'all'
          ? 'OVERVIEW'
          : famId.toUpperCase();

    const focusEl = $('#eva-kpi-focus');
    if (focusEl) {
      focusEl.textContent = focusLabel.length > 14 ? focusLabel.slice(0, 13) + '…' : focusLabel;
      focusEl.classList.toggle('tone-amber', !!selectedLabel);
      focusEl.classList.toggle('tone-white', !selectedLabel);
    }

    const sectorEl = $('#eva-hud-sector');
    if (sectorEl) {
      sectorEl.textContent = selectedLabel
        ? `LOCK:${selectedLabel.toUpperCase()}`
        : branchHeading
          ? `BRANCH:${branchHeading.toUpperCase()}`
          : famId === 'all'
            ? 'ALL-FAMILIES'
            : `FAM:${famId.toUpperCase()}`;
    }

    // Compute visible active/inactive ratio from rendered SVG nodes
    const activeDots = $$('#world .node-activity.active').length;
    const inactiveDots = $$('#world .node-activity.inactive').length;
    const known = activeDots + inactiveDots;
    const ratio = known > 0 ? Math.round((activeDots / known) * 1000) / 10 : null;
    const ratioEl = $('#eva-kpi-ratio');
    const meterPct = $('#eva-meter-pct');
    const bars = $$('#eva-meter-bars i');

    if (ratio !== null) {
      if (ratioEl) ratioEl.textContent = `${ratio.toFixed(1)}%`;
      if (meterPct) meterPct.textContent = `${Math.round(ratio)}%`;
      const litCount = Math.round((ratio / 100) * bars.length);
      bars.forEach((bar, i) => {
        bar.className = '';
        if (i < litCount) {
          bar.className = ratio >= 55 ? 'lit-mint' : ratio >= 30 ? 'lit-amber' : 'lit-alert';
        }
      });
    }
  }

  let coordRaf = null;
  function syncWorldCoords() {
    if (coordRaf) return;
    coordRaf = requestAnimationFrame(() => {
      coordRaf = null;
      const tAttr = $('#world')?.getAttribute('transform') || '';
      const m = tAttr.match(/translate\(([-\d.]+)[,\s]+([-\d.]+)\)/);
      const el = $('#eva-hud-coords');
      if (el && m) {
        const x = Math.round(parseFloat(m[1]));
        const y = Math.round(parseFloat(m[2]));
        const fmt = (n) => `${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(4, '0')}`;
        el.textContent = `POS ${fmt(x)}:${fmt(y)}`;
      }
    });
  }

  const metricObserver = new MutationObserver(() => syncMetrics());
  for (const sel of ['#system-count', '#edge-count', '#visible-count', '#families', '#world', '.main-nav', '#branch-context']) {
    const target = $(sel);
    if (target) metricObserver.observe(target, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  }

  const worldEl = $('#world');
  if (worldEl) {
    new MutationObserver(syncWorldCoords).observe(worldEl, { attributes: true, attributeFilter: ['transform'] });
  }

  /* ------------------------------------------------------------------
     5. MAGI Consensus Diagnostic Modal (#eva-magi-dialog)
     ------------------------------------------------------------------ */
  const magiDialog = $('#eva-magi-dialog');
  const FAMILY_CODES = {
    early: 'S-01',
    unix: 'S-02',
    bsd: 'S-03',
    linux: 'S-04',
    apple: 'S-05',
    windows: 'S-06',
    mobile: 'S-07',
    embedded: 'S-08',
    independent: 'S-09',
  };

  function readFamilyStats() {
    const stats = {};
    let total = 0;
    for (const btn of $$('#families .family-button[data-family]')) {
      const id = btn.dataset.family;
      const name = btn.querySelector('.family-name')?.textContent?.trim() || id;
      const count = parseInt(btn.querySelector('small')?.textContent?.trim() || '0', 10) || 0;
      if (id === 'all') total = count;
      else stats[id] = { id, name, count };
    }
    return { total, stats };
  }

  function openMagiDialog() {
    if (!magiDialog) return;
    const { total, stats } = readFamilyStats();
    const sum = (ids) => ids.reduce((acc, id) => acc + (stats[id]?.count || 0), 0);

    const openUnix = sum(['unix', 'bsd', 'linux']);
    const proprietary = sum(['windows', 'apple', 'early']);
    const edgeExp = sum(['mobile', 'embedded', 'independent']);

    $('#eva-magi-unix').textContent = `${openUnix} SYSTEMS`;
    $('#eva-magi-prop').textContent = `${proprietary} SYSTEMS`;
    $('#eva-magi-edge').textContent = `${edgeExp} SYSTEMS`;

    const tbody = $('#eva-magi-tbody');
    if (tbody) {
      const rows = Object.values(stats).sort((a, b) => b.count - a.count);
      tbody.innerHTML = rows.map((row) => {
        const share = total > 0 ? ((row.count / total) * 100).toFixed(1) : '0.0';
        const isCore = row.count >= 40;
        return `<tr data-magi-jump="${row.id}" style="cursor:pointer" title="Jump to ${row.name}">
          <td>${FAMILY_CODES[row.id] || 'S-XX'}</td>
          <td>${row.name}</td>
          <td>${row.count}</td>
          <td>${share}%</td>
          <td><span class="eva-table-badge${isCore ? '' : ' amber'}">${isCore ? 'NOMINAL' : 'MONITOR'}</span></td>
        </tr>`;
      }).join('');
    }
    if (!magiDialog.open) magiDialog.showModal();
  }

  $('#eva-magi-open')?.addEventListener('click', openMagiDialog);
  $('#eva-magi-close')?.addEventListener('click', () => magiDialog?.close());
  $('#eva-magi-tbody')?.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-magi-jump]');
    if (!tr) return;
    const id = tr.dataset.magiJump;
    magiDialog?.close();
    const famBtn = $(`#families .family-button[data-family="${id}"]`);
    famBtn?.click();
  });

  // Keyboard shortcuts: P toggles FX, M toggles MAGI Consensus (active only in EVA theme)
  document.addEventListener('keydown', (e) => {
    if (!isEvaActive()) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      $('#eva-fx-toggle')?.click();
    } else if (e.key === 'm' || e.key === 'M') {
      if (document.querySelector('dialog[open]') && !magiDialog?.open) return;
      e.preventDefault();
      if (magiDialog?.open) magiDialog.close();
      else openMagiDialog();
    }
  });

  // Re-sync EVA telemetry, controls, and nav indicator whenever user switches Dark / Light / EVA
  document.addEventListener('atlas:themechange', (e) => {
    const theme = e.detail?.theme;
    if (theme === 'eva') {
      applyEvaTheme(root.getAttribute('data-eva-theme') || 'original', false);
      applyFx(root.getAttribute('data-eva-fx') !== 'off', false);
      applyAlert(root.getAttribute('data-eva-alert') || 'nominal');
      syncMetrics();
      syncWorldCoords();
    } else if (magiDialog?.open) {
      magiDialog.close();
    }
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  });

  // Initial sync after app.js finishes hydrating
  setTimeout(syncMetrics, 250);
  setTimeout(syncMetrics, 900);
}());
