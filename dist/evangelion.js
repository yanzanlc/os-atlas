// OS-Folio // EVANGELION UI Telemetry & Interactive HUD Controller
// Read the graph's own telemetry events without scanning the SVG.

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

  let lastGraphDetail = null;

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
     4. Event-Driven Telemetry Sync (Zero DOM polling / Zero SVG scans)
     ------------------------------------------------------------------ */
  const modeNames = {
    tree: 'TREE MATRIX',
    timeline: 'CHRONO TIMELINE',
    directory: 'SYSTEM CATALOG',
  };
  const meterBars = $$('#eva-meter-bars i');
  let lastMeterRatio;

  function setReadout(id, value) {
    const el = document.getElementById(id);
    if (el && el.textContent !== value) el.textContent = value;
  }

  function renderMetrics() {
    if (!isEvaActive()) return;
    const d = lastGraphDetail;
    if (d) {
      if (d.total != null) setReadout('eva-kpi-systems', String(d.total));
      if (d.edges != null) setReadout('eva-kpi-edges', String(d.edges));
      setReadout('eva-mode-readout', modeNames[d.view] || 'TREE MATRIX');

      const focusName = d.selectedName || d.branchName;
      const familyName = String(d.activeFamily || 'all').toUpperCase();
      const focus = focusName ? focusName.toUpperCase() : familyName === 'ALL' ? 'OVERVIEW' : familyName;
      setReadout('eva-kpi-focus', focus.length > 14 ? focus.slice(0, 13) + '…' : focus);
      const focusEl = document.getElementById('eva-kpi-focus');
      if (focusEl) {
        focusEl.classList.toggle('tone-amber', Boolean(focusName));
        focusEl.classList.toggle('tone-white', !focusName);
      }

      const sector = focusName
        ? `${d.selectedName ? 'LOCK' : 'BRANCH'}:${focus}`
        : familyName === 'ALL' ? 'ALL-FAMILIES' : `FAM:${familyName}`;
      setReadout('eva-hud-sector', sector);

      const known = (d.activeCount || 0) + (d.inactiveCount || 0);
      const ratio = known ? Math.round((d.activeCount || 0) / known * 1000) / 10 : null;
      if (ratio !== lastMeterRatio) {
        setReadout('eva-kpi-ratio', ratio === null ? '--.-%' : `${ratio.toFixed(1)}%`);
        setReadout('eva-meter-pct', ratio === null ? '--%' : `${Math.round(ratio)}%`);
        const litCount = Math.round((ratio || 0) / 100 * meterBars.length);
        const litClass = ratio >= 55 ? 'lit-mint' : ratio >= 30 ? 'lit-amber' : 'lit-alert';
        meterBars.forEach((bar, i) => {
          const next = i < litCount ? litClass : '';
          if (bar.className !== next) bar.className = next;
        });
        lastMeterRatio = ratio;
      }
      return;
    }

    // Fallback before first atlas:graphchange event arrives
    const sysText = $('#system-count')?.textContent?.trim();
    const edgeText = $('#edge-count')?.textContent?.trim();
    if (sysText && sysText !== '—') setReadout('eva-kpi-systems', sysText);
    if (edgeText && edgeText !== '—') setReadout('eva-kpi-edges', edgeText);
  }

  document.addEventListener('atlas:graphchange', (e) => {
    lastGraphDetail = e.detail;
    renderMetrics();
  });

  const compact = matchMedia('(max-width: 760px)');
  const coords = $('#eva-hud-coords')?.firstChild;
  const formatCoord = (n) => `${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(4, '0')}`;
  let camera;
  let displayedX;
  let displayedY;

  function renderCoords() {
    if (!camera || !coords || compact.matches || !isEvaActive()) return;
    const x = Math.round(camera.x);
    const y = Math.round(camera.y);
    if (x === displayedX && y === displayedY) return;
    coords.data = `POS ${formatCoord(x)}:${formatCoord(y)}`;
    displayedX = x;
    displayedY = y;
  }
  document.addEventListener('atlas:camchange', (e) => {
    camera = e.detail;
    renderCoords();
  });
  compact.addEventListener('change', renderCoords);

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

    $('#eva-magi-unix').textContent = `${sum(['unix', 'bsd', 'linux'])} SYSTEMS`;
    $('#eva-magi-prop').textContent = `${sum(['windows', 'apple', 'early'])} SYSTEMS`;
    $('#eva-magi-edge').textContent = `${sum(['mobile', 'embedded', 'independent'])} SYSTEMS`;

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
    $(`#families .family-button[data-family="${id}"]`)?.click();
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
      renderMetrics();
      renderCoords();
    } else if (magiDialog?.open) {
      magiDialog.close();
    }
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  });

  renderMetrics();
}());
