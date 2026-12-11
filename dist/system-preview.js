import { localizeUI } from './i18n.js';
let previewSequence = 0;

export function createSystemPreview({ root, getSystem, getFamily, logoHTML, esc, safeUrl, openSystem }) {
  if (!root) throw new TypeError('A graph root is required for the system preview.');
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
  let currentId = null;
  let currentTrigger = null;
  let currentNode = null;
  let pending = null;
  let describedNode = null;
  let originalDescription = null;
  let dismissedId = null;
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
  function nodeFor(trigger) { return trigger?.closest('.node[data-system]') || null; }
  function cancelDismiss() { win.clearTimeout(dismissTimer); dismissTimer = null; }
  function clearDescription() {
    if (!describedNode) return;
    if (originalDescription === null) describedNode.removeAttribute('aria-describedby');
    else describedNode.setAttribute('aria-describedby', originalDescription);
    describedNode = null;
    originalDescription = null;
  }
  function hide() {
    win.clearTimeout(showTimer);
    cancelDismiss();
    showTimer = null;
    pending = null;
    animation?.cancel();
    animation = null;
    clearDescription();
    card.hidden = true;
    card.style.visibility = '';
    currentId = null;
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
  function positionCard(trigger, source) {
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
  function show(id, trigger, source) {
    if (destroyed || !trigger?.isConnected || !root.contains(trigger)) return;
    const system = getSystem(id);
    if (!system) return;
    cancelDismiss();
    clearDescription();
    const family = getFamily?.(system.family) || {};
    const href = safeUrl(system.website);
    const hasWebsite = /^https?:\/\//i.test(href);
    currentId = id;
    currentTrigger = trigger;
    currentNode = nodeFor(trigger);
    card.style.setProperty('--preview-family-color', family.color || 'var(--accent)');
    card.innerHTML = `<div class="system-preview-head">${logoHTML(system, 'system-preview-logo')}<div class="system-preview-heading"><span class="system-preview-family">${esc(family.name || system.kind)}</span><h2 id="${instanceId}-title">${esc(system.name)}</h2><p class="system-preview-meta"><span>${esc(system.year)}</span><span aria-hidden="true">·</span><span>${esc(system.kind)}</span>${system.activity==='active'||system.activity==='inactive'?`<span class="system-status ${system.activity}"><i class="status-dot ${system.activity}" aria-hidden="true"></i>${system.activity==='active'?'活跃':'不活跃'}</span>`:''}</p></div><button class="system-preview-close" type="button" data-preview-action="close" aria-label="关闭系统预览" title="关闭预览（Esc）"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M7 17 17 7"/></svg></button></div><p class="system-preview-summary" id="${instanceId}-summary">${esc(system.summary)}</p><dl class="system-preview-facts">${[['开发者',system.developer],['地区',system.origin],['许可',system.license]].filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><div class="system-preview-actions">${hasWebsite ? `<a class="system-preview-official" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(system.websiteLabel || '官方网站')}</a>` : ''}<button class="system-preview-details" type="button" data-preview-action="details">完整介绍</button></div><p class="system-preview-key-hint"${source === 'focus' ? '' : ' hidden'}>F2 进入预览 · Esc 关闭</p>`;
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
  function requestShow(id, trigger, source) {
    if (!id || id === dismissedId || destroyed) return;
    cancelDismiss();
    win.clearTimeout(showTimer);
    showTimer = null;
    pending = null;
    if (currentId === id && !card.hidden) {
      if (source === 'focus' && !describedNode) show(id, trigger, source);
      return;
    }
    pending = { id, trigger, source };
    showTimer = win.setTimeout(() => {
      const next = pending;
      pending = null;
      showTimer = null;
      if (next) show(next.id, next.trigger, next.source);
    }, 180);
  }

  listen(root, 'pointerover', event => {
    if (!hoverMedia.matches || event.pointerType === 'touch' || event.buttons) return;
    const trigger = element(event.target)?.closest('.node[data-system]');
    if (!trigger || !root.contains(trigger) || trigger.contains(event.relatedTarget)) return;
    requestShow(trigger.dataset.system, trigger, 'hover');
  });
  listen(root, 'pointerout', event => {
    const trigger = element(event.target)?.closest('.node[data-system]');
    if (!trigger || trigger.contains(event.relatedTarget)) return;
    if (dismissedId === trigger.dataset.system) dismissedId = null;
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
    if (restoringFocus || Date.now() - recentPointerDown < 500) return;
    const node = element(event.target)?.closest('.node[data-system]');
    if (node && root.contains(node)) requestShow(node.dataset.system, node, 'focus');
  });
  listen(root, 'focusout', event => {
    const node = element(event.target)?.closest('.node[data-system]');
    if (!node || node.contains(event.relatedTarget)) return;
    if (dismissedId === node.dataset.system) dismissedId = null;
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
    const action = element(event.target)?.closest('[data-preview-action]')?.dataset.previewAction;
    if (!action || !currentId) return;
    const id = currentId;
    const node = currentNode;
    const focusWasInside = card.contains(doc.activeElement);
    dismissedId = action === 'close' ? id : null;
    hide();
    if (focusWasInside) restoreFocus(node);
    if (action === 'details') openSystem(id);
  });
  listen(doc, 'pointerdown', event => {
    recentPointerDown = Date.now();
    if (!card.contains(event.target)) hide();
  }, true);
  listen(doc, 'keydown', event => {
    if (event.key === 'Escape' && (!card.hidden || pending)) {
      const node = currentNode;
      const focusWasInside = card.contains(doc.activeElement);
      dismissedId = currentId || pending?.id;
      hide();
      if (focusWasInside) restoreFocus(node);
      event.preventDefault();
      event.stopPropagation();
    }
    if (event.key === 'F2' && root.contains(doc.activeElement)) {
      const focusedNode = element(doc.activeElement)?.closest('.node[data-system]');
      if (card.hidden && !pending && focusedNode) {
        dismissedId = null;
        show(focusedNode.dataset.system, focusedNode, 'focus');
      }
      if (pending) {
        const next = pending;
        win.clearTimeout(showTimer);
        showTimer = null;
        pending = null;
        show(next.id, next.trigger, 'focus');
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
