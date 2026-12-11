import { localizeUI, t } from './i18n.js';
let previewSequence = 0;

export function createSystemPreview({
  root,
  selector = '.node[data-system]',
  getSystem,
  getEvent,
  getFamily,
  logoHTML,
  esc,
  safeUrl,
  openSystem,
  openEvent,
  isBusy,
}) {
  if (!root) throw new TypeError('A root element is required for the system preview.');
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const card = doc.createElement('aside');
  const instanceId = `system-preview-${++previewSequence}`;
  const hoverMedia = win.matchMedia('(any-hover: hover)');
  const motionMedia = win.matchMedia('(prefers-reduced-motion: reduce)');
  const removeListeners = [];
  let showTimer = null;
  let dismissTimer = null;
  let animation = null;
  let currentKey = null;
  let currentItem = null;
  let currentTrigger = null;
  let currentNode = null;
  let pending = null;
  let describedNode = null;
  let originalDescription = null;
  let dismissedKey = null;
  let recentPointerDown = 0;
  let restoringFocus = false;
  let destroyed = false;

  card.id = instanceId;
  card.className = 'system-preview';
  card.hidden = true;
  card.setAttribute('role', 'region');
  card.setAttribute('aria-label', '操作系统预览');
  doc.body.appendChild(card);

  function listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    removeListeners.push(() => target.removeEventListener(type, handler, options));
  }
  function element(target) { return target?.nodeType === 1 ? target : target?.parentElement; }
  function nodeFor(trigger) { return trigger?.closest(selector) || null; }
  function itemFrom(trigger) {
    const node = nodeFor(trigger);
    if (!node) return null;
    if (node.dataset.system) return { kind: 'system', id: node.dataset.system, key: `system:${node.dataset.system}`, node };
    if (node.dataset.event && getEvent) return { kind: 'event', id: node.dataset.event, key: `event:${node.dataset.event}`, node };
    return null;
  }
  function cancelDismiss() { win.clearTimeout(dismissTimer); dismissTimer = null; }
  function clearDescription() {
    if (!describedNode) return;
    if (originalDescription === null) describedNode.removeAttribute('aria-describedby');
    else describedNode.setAttribute('aria-describedby', originalDescription);
    describedNode = null;
    originalDescription = null;
  }
  function hide() {
    if (card.hidden && !showTimer && !dismissTimer && !pending && !describedNode) return;
    win.clearTimeout(showTimer);
    cancelDismiss();
    showTimer = null;
    pending = null;
    animation?.cancel();
    animation = null;
    clearDescription();
    card.hidden = true;
    card.style.visibility = '';
    card.classList.remove('system-preview-event');
    currentKey = null;
    currentItem = null;
    currentTrigger = null;
    currentNode = null;
  }
  function restoreFocus(node) {
    if (!node?.isConnected) return;
    restoringFocus = true;
    node.focus({ preventScroll: true });
    restoringFocus = false;
  }
  function scheduleDismiss() {
    win.clearTimeout(showTimer);
    showTimer = null;
    pending = null;
    cancelDismiss();
    dismissTimer = win.setTimeout(() => {
      if (card.contains(doc.activeElement) || currentNode?.contains(doc.activeElement)) return;
      if (hoverMedia.matches && (card.matches(':hover') || currentTrigger?.matches(':hover'))) return;
      hide();
    }, 140);
  }
  function positionCard(trigger) {
    const node = nodeFor(trigger);
    const anchor = node || trigger;
    const a = anchor.getBoundingClientRect();
    if (!a.width && !a.height) return false;
    const visual = win.visualViewport;
    const margin = 12;
    const leftEdge = (visual?.offsetLeft || 0) + margin;
    const topEdge = (visual?.offsetTop || 0) + margin;
    const rightEdge = (visual?.offsetLeft || 0) + (visual?.width || win.innerWidth) - margin;
    const bottomEdge = (visual?.offsetTop || 0) + (visual?.height || win.innerHeight) - margin;
    card.style.maxHeight = `${Math.max(100, bottomEdge - topEdge)}px`;
    const box = card.getBoundingClientRect();
    let left = a.right + 14;
    let top = a.top - 18;
    if (left + box.width > rightEdge) left = a.left - box.width - 14;
    if (left < leftEdge) {
      left = a.left + a.width / 2 - box.width / 2;
      top = a.bottom + 12;
      if (top + box.height > bottomEdge) top = a.top - box.height - 12;
    }
    left = Math.max(leftEdge, Math.min(left, rightEdge - box.width));
    top = Math.max(topEdge, Math.min(top, bottomEdge - box.height));
    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
    return true;
  }
  function renderSystemCard(system, source) {
    const family = getFamily?.(system.family) || {};
    const href = safeUrl(system.website);
    const hasWebsite = /^https?:\/\//i.test(href);
    const facts = [
      ['存续时间', system.endYear ? `${system.year}–${system.endYear}` : ''],
      ['开发者', system.developer],
      ['地区', system.origin],
      ['许可', system.license],
    ].filter(([, v]) => v);
    const showNote = !facts.length && system.description && system.description !== system.summary;
    card.classList.remove('system-preview-event');
    card.setAttribute('aria-label', t('操作系统预览'));
    card.style.setProperty('--preview-family-color', family.color || 'var(--accent)');
    card.innerHTML = `<div class="system-preview-head">${logoHTML(system, 'system-preview-logo')}<div class="system-preview-heading"><span class="system-preview-family">${esc(family.name || system.kind)}</span><h2 id="${instanceId}-title">${esc(system.name)}</h2><p class="system-preview-meta"><span>${esc(system.year)}</span><span aria-hidden="true">·</span><span>${esc(system.kind)}</span>${system.activity === 'active' || system.activity === 'inactive' ? `<span class="system-status ${system.activity}"><i class="status-dot ${system.activity}" aria-hidden="true"></i>${system.activity === 'active' ? '活跃' : '不活跃'}</span>` : ''}</p></div><button class="system-preview-close" type="button" data-preview-action="close" aria-label="关闭系统预览" title="关闭预览（Esc）"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M7 17 17 7"/></svg></button></div><p class="system-preview-summary" id="${instanceId}-summary">${esc(system.summary)}</p>${showNote ? `<p class="system-preview-note">${esc(system.description)}</p>` : ''}${facts.length ? `<dl class="system-preview-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}<div class="system-preview-actions">${hasWebsite ? `<a class="system-preview-official" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(system.websiteLabel || '官方网站')}</a>` : ''}<button class="system-preview-details" type="button" data-preview-action="details">完整介绍</button></div><p class="system-preview-key-hint"${source === 'focus' ? '' : ' hidden'}>F2 进入预览 · Esc 关闭</p>`;
  }
  function renderEventCard(eventItem, source) {
    const related = (eventItem.related || []).map(id => getSystem?.(id)).filter(Boolean).slice(0, 4);
    card.classList.add('system-preview-event');
    card.setAttribute('aria-label', t('历史事件预览'));
    card.style.setProperty('--preview-family-color', '#dfbb82');
    card.innerHTML = `<div class="system-preview-head"><span class="system-preview-logo" aria-hidden="true"><svg><use href="#i-clock"/></svg></span><div class="system-preview-heading"><span class="system-preview-family">${esc(t('历史事件'))} · ${esc(t(eventItem.category))}</span><h2 id="${instanceId}-title">${esc(eventItem.title)}</h2><p class="system-preview-meta"><span>${esc(eventItem.year)}</span></p></div><button class="system-preview-close" type="button" data-preview-action="close" aria-label="关闭事件预览" title="关闭预览（Esc）"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M7 17 17 7"/></svg></button></div><p class="system-preview-summary" id="${instanceId}-summary">${esc(eventItem.summary)}</p>${eventItem.description ? `<p class="system-preview-note">${esc(eventItem.description)}</p>` : ''}${related.length ? `<div class="system-preview-related" aria-label="相关系统">${related.map(s => `<button type="button" class="system-preview-related-chip" data-preview-system-jump="${esc(s.id)}">${esc(s.name)}</button>`).join('')}</div>` : ''}<div class="system-preview-actions"><button class="system-preview-details" type="button" data-preview-action="details">完整介绍</button></div><p class="system-preview-key-hint"${source === 'focus' ? '' : ' hidden'}>F2 进入预览 · Esc 关闭</p>`;
  }
  function show(item, trigger, source) {
    if (destroyed || !trigger?.isConnected || !root.contains(trigger) || isBusy?.()) return;
    cancelDismiss();
    clearDescription();
    if (item.kind === 'system') {
      const system = getSystem?.(item.id);
      if (!system) return;
      renderSystemCard(system, source);
    } else if (item.kind === 'event') {
      const eventItem = getEvent?.(item.id);
      if (!eventItem) return;
      renderEventCard(eventItem, source);
    } else return;
    currentKey = item.key;
    currentItem = item;
    currentTrigger = trigger;
    currentNode = item.node || nodeFor(trigger);
    card.setAttribute('aria-labelledby', `${instanceId}-title`);
    card.hidden = false;
    card.style.visibility = 'hidden';
    card.scrollTop = 0;
    localizeUI(card);
    if (!positionCard(trigger, source)) { hide(); return; }
    card.style.visibility = '';
    if (source === 'focus' && currentNode) {
      describedNode = currentNode;
      originalDescription = currentNode.getAttribute('aria-describedby');
      const describedBy = [originalDescription, `${instanceId}-summary`].filter(Boolean).join(' ');
      currentNode.setAttribute('aria-describedby', describedBy);
    }
    animation?.cancel();
    animation = !motionMedia.matches && card.animate
      ? card.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 180, easing: 'cubic-bezier(.22,1,.36,1)' })
      : null;
  }
  function requestShow(item, trigger, source) {
    if (!item || item.key === dismissedKey || destroyed || isBusy?.()) return;
    cancelDismiss();
    win.clearTimeout(showTimer);
    showTimer = null;
    pending = null;
    if (currentKey === item.key && !card.hidden) {
      if (source === 'focus' && !describedNode) show(item, trigger, source);
      return;
    }
    pending = { item, trigger, source };
    showTimer = win.setTimeout(() => {
      const next = pending;
      pending = null;
      showTimer = null;
      if (next) show(next.item, next.trigger, next.source);
    }, 180);
  }

  listen(root, 'pointerover', event => {
    if (!hoverMedia.matches || event.pointerType === 'touch' || event.buttons || isBusy?.()) return;
    const item = itemFrom(element(event.target));
    if (!item || !root.contains(item.node) || item.node.contains(event.relatedTarget)) return;
    requestShow(item, item.node, 'hover');
  });
  listen(root, 'pointerout', event => {
    const item = itemFrom(element(event.target));
    if (!item || item.node.contains(event.relatedTarget)) return;
    if (dismissedKey === item.key) dismissedKey = null;
    if (card.contains(event.relatedTarget)) {
      win.clearTimeout(showTimer);
      showTimer = null;
      pending = null;
      cancelDismiss();
      return;
    }
    scheduleDismiss();
  });
  listen(root, 'focusin', event => {
    if (restoringFocus || Date.now() - recentPointerDown < 500 || isBusy?.()) return;
    const item = itemFrom(element(event.target));
    if (item && root.contains(item.node)) requestShow(item, item.node, 'focus');
  });
  listen(root, 'focusout', event => {
    const item = itemFrom(element(event.target));
    if (!item || item.node.contains(event.relatedTarget)) return;
    if (dismissedKey === item.key) dismissedKey = null;
    if (card.contains(event.relatedTarget)) { cancelDismiss(); return; }
    scheduleDismiss();
  });
  listen(card, 'pointerenter', () => {
    win.clearTimeout(showTimer);
    showTimer = null;
    pending = null;
    cancelDismiss();
  });
  listen(card, 'pointerleave', event => {
    if (currentTrigger?.contains(event.relatedTarget)) { cancelDismiss(); return; }
    scheduleDismiss();
  });
  listen(card, 'focusin', cancelDismiss);
  listen(card, 'focusout', event => {
    if (card.contains(event.relatedTarget) || currentNode?.contains(event.relatedTarget)) return;
    scheduleDismiss();
  });
  listen(card, 'click', event => {
    const jump = element(event.target)?.closest('[data-preview-system-jump]');
    if (jump) {
      const targetId = jump.dataset.previewSystemJump;
      hide();
      if (targetId) openSystem?.(targetId);
      return;
    }
    const action = element(event.target)?.closest('[data-preview-action]')?.dataset.previewAction;
    if (!action || !currentItem) return;
    const item = currentItem;
    const node = currentNode;
    const focusWasInside = card.contains(doc.activeElement);
    dismissedKey = action === 'close' ? item.key : null;
    hide();
    if (focusWasInside) restoreFocus(node);
    if (action === 'details') {
      if (item.kind === 'event') openEvent?.(item.id);
      else openSystem?.(item.id);
    }
  });
  listen(doc, 'pointerdown', event => {
    recentPointerDown = Date.now();
    if (!card.contains(event.target)) hide();
  }, true);
  listen(doc, 'keydown', event => {
    if (event.key === 'Escape' && (!card.hidden || pending)) {
      const node = currentNode;
      const focusWasInside = card.contains(doc.activeElement);
      dismissedKey = currentKey || pending?.item?.key;
      hide();
      if (focusWasInside) restoreFocus(node);
      event.preventDefault();
      event.stopPropagation();
    }
    if (event.key === 'F2' && root.contains(doc.activeElement)) {
      const focusedItem = itemFrom(element(doc.activeElement));
      if (card.hidden && !pending && focusedItem) {
        dismissedKey = null;
        show(focusedItem, focusedItem.node, 'focus');
      }
      if (pending) {
        const next = pending;
        win.clearTimeout(showTimer);
        showTimer = null;
        pending = null;
        show(next.item, next.trigger, 'focus');
      }
      const control = card.hidden ? null : card.querySelector('a[href], .system-preview-details');
      if (control) { event.preventDefault(); control.focus({ preventScroll: true }); }
    }
  }, true);
  listen(doc, 'scroll', event => { if (!card.contains(event.target)) hide(); }, true);
  listen(root, 'wheel', hide, { passive: true });
  listen(win, 'resize', hide, { passive: true });
  listen(doc, 'visibilitychange', () => { if (doc.hidden) hide(); });
  if (win.visualViewport) {
    listen(win.visualViewport, 'scroll', hide, { passive: true });
    listen(win.visualViewport, 'resize', hide, { passive: true });
  }

  function destroy() {
    if (destroyed) return;
    hide();
    destroyed = true;
    removeListeners.forEach(remove => remove());
    card.remove();
  }
  return { hide, destroy };
}
