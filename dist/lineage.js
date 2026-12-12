export function edgeActive(edge, child, year) {
  // This is a cumulative historical atlas: an older base remains part of a project's history.
  // `until` describes the period of use, rather than erasing its ancestry after that date.
  return child.year <= year && (edge.since ?? child.year) <= year;
}

export function buildIndex(systems) {
  const byId = new Map(systems.map(s => [s.id, s]));
  const children = new Map(systems.map(s => [s.id, []]));
  for (const s of systems) for (const edge of s.parents || []) {
    if (byId.has(edge.id)) children.get(edge.id).push({ system: s, edge });
  }
  return { byId, children };
}

export function selectBranch(systems, rootId, { depth = 3, influence = false, year = 2026, index } = {}) {
  const { byId, children } = index || buildIndex(systems);
  const root = byId.get(rootId);
  if (!root || root.year > year) return { nodes: [], generation: new Map(), ancestors: new Set(), total: 0 };
  const generation = new Map([[rootId, 0]]);
  const allDescendants = new Set([rootId]);
  const queue = [rootId];
  const allowed = (edge, child) => edgeActive(edge, child, year) && (influence || edge.type !== 'influence');
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    for (const { system, edge } of children.get(id) || []) {
      if (!allowed(edge, system) || allDescendants.has(system.id)) continue;
      allDescendants.add(system.id); queue.push(system.id);
      generation.set(system.id, generation.get(id) + 1);
    }
  }
  const shown = new Set([...allDescendants].filter(id => !depth || generation.get(id) <= depth));
  // Immediate sources give context without pulling unrelated sibling branches into the focused tree.
  const ancestors = new Set();
  for (const edge of root.parents || []) if (byId.has(edge.id) && byId.get(edge.id).year <= year && allowed(edge, root) && !shown.has(edge.id)) {
    shown.add(edge.id); ancestors.add(edge.id); generation.set(edge.id, -1);
  }
  return { nodes: systems.filter(s => shown.has(s.id)), generation, ancestors, total: allDescendants.size - 1 };
}

const order = (a, b) => a.year - b.year || a.name.localeCompare(b.name);
const priority = { lineage: 0, kernel: 1, influence: 2 };

function layoutForest(nodes, rootId, generations) {
  const byId = new Map();
  for (const node of nodes) byId.set(node.id, node);
  const primary = new Map(), childMap = new Map(), component = new Map();
  function rootOf(id) {
    let root = id;
    while (component.has(root)) root = component.get(root);
    while (id !== root) {
      const parent = component.get(id);
      component.set(id, root);
      id = parent;
    }
    return root;
  }
  for (const node of nodes) {
    let choices = node.parents;
    if (!choices?.length) continue;
    if (choices.length > 1) {
      choices = choices.filter(p => byId.has(p.id)).sort((a, b) =>
        priority[a.type] - priority[b.type] || byId.get(b.id).year - byId.get(a.id).year);
    }
    for (const edge of choices) {
      const parent = byId.get(edge.id);
      if (!parent || parent === node) continue;
      const allowed = rootId ? (generations.get(edge.id) ?? 0) < (generations.get(node.id) ?? 0)
        : edge.type !== 'influence' || parent.year <= node.year;
      if (!allowed) continue;
      // Each node chooses a parent once. An edge back into its component would close a cycle.
      const root = rootOf(edge.id);
      if (root === node.id) continue;
      component.set(node.id, root);
      primary.set(node.id, edge.id);
      let kids = childMap.get(edge.id);
      if (!kids) childMap.set(edge.id, kids = []);
      kids.push(node);
      break;
    }
  }
  for (const kids of childMap.values()) if (kids.length > 1) kids.sort(order);
  return { primary, childMap };
}

export function layoutTree(nodes, rootId = null, generations = new Map()) {
  const { primary, childMap } = layoutForest(nodes, rootId, generations);
  const roots = nodes.filter(s => !primary.has(s.id)).sort(order);
  const positions = {}; const ranks = new Map(); let row = 0;
  function place(s, rank) {
    ranks.set(s.id, rank);
    const kids = childMap.get(s.id);
    if (!kids?.length) { positions[s.id] = { x: 115 + rank * 240, y: 90 + row * 88 }; row++; return; }
    for (const child of kids) place(child, rank + 1);
    positions[s.id] = { x: 115 + rank * 240, y: (positions[kids[0].id].y + positions[kids.at(-1).id].y) / 2 };
  }
  for (const root of roots) { place(root, 0); row += .65; }
  // No node is allowed to disappear even if input contains an unusual cyclic relationship.
  for (const s of nodes) if (!positions[s.id]) { positions[s.id] = { x: 115, y: 90 + row++ * 88 }; ranks.set(s.id, 0); }
  return { positions, width: Math.max(600, ...Object.values(positions).map(p => p.x + 160)), height: Math.max(440, row * 88 + 90), ranks };
}

export function layoutChronoTree(nodes, { rootId = null, generations = new Map(), events = [], showEvents = true, maxYear = 2026 } = {}) {
  const { primary, childMap } = layoutForest(nodes, rootId, generations);
  const familyOrder = ['early', 'unix', 'bsd', 'linux', 'apple', 'windows', 'mobile', 'embedded', 'independent', 'china'];
  const famRank = s => { const i = familyOrder.indexOf(s.family); return i < 0 ? 99 : i; };
  const roots = nodes.filter(s => !primary.has(s.id)).sort((a, b) => famRank(a) - famRank(b) || order(a, b));

  const visibleEvents = showEvents ? events.filter(e => e.year <= maxYear) : [];
  let minYear = Infinity, endYear = -Infinity;
  for (const s of nodes) { minYear = Math.min(minYear, s.year); endYear = Math.max(endYear, s.endYear || s.year); }
  for (const e of visibleEvents) { minYear = Math.min(minYear, e.year); endYear = Math.max(endYear, e.year); }
  if (!Number.isFinite(minYear)) { minYear = 1951; endYear = maxYear; }
  minYear = Math.max(1951, Math.min(minYear, maxYear) - 1);
  endYear = Math.max(endYear, minYear + 10);

  const pxPerYear = 200;
  const padLeft = 48;
  const yearToX = y => padLeft + (y - minYear) * pxPerYear;

  // Pack historical events into compact top rows right below the sticky year ruler.
  const eventPositions = {};
  const eventRows = [];
  const evWidth = 184, evGap = 12, evTop = 58, evStep = 36;
  for (const e of [...visibleEvents].sort((a, b) => a.year - b.year || a.title.localeCompare(b.title))) {
    const x = yearToX(e.year);
    const x1 = x, x2 = x + evWidth;
    let r = eventRows.findIndex(lastEnd => x1 >= lastEnd + evGap);
    if (r < 0) r = eventRows.length;
    eventRows[r] = x2;
    eventPositions[e.id] = { x, y: evTop + r * evStep, width: evWidth };
  }
  const eventBandHeight = eventRows.length ? evTop + eventRows.length * evStep + 18 : 44;

  // Compute subtree sizes so major continuations can be preferred on a parent's row.
  const subSize = new Map();
  function calcSize(id) {
    let total = 1;
    for (const child of childMap.get(id) || []) total += calcSize(child.id);
    subSize.set(id, total);
    return total;
  }
  for (const root of roots) calcSize(root.id);

  // Edge-safe compact horizontal tracks:
  // Each node reserves `[edgeStartX, nodeRightX]` on its row so NO orthogonal bus edge ever crosses
  // an unrelated card, while non-overlapping eras can safely share vertical space to prevent huge sparse grids.
  const rows = []; // rows[r] = [[x1, x2], ...]
  const rowMaxX = [];
  const positions = {};
  const rowStep = 66;
  const cardHalf = 74;
  const slotRight = 194; // 148px card + disclosure buttons + gap
  const unrelatedGap = 140; // generous breathing gap before another branch can use the same row
  const placed = new Set();

  function canFit(r, x1, x2) {
    const intervals = rows[r];
    if (!intervals) return true;
    if (x1 >= rowMaxX[r]) return true;
    for (const [a, b] of intervals) if (x1 < b && x2 > a) return false;
    return true;
  }
  function reserve(r, x1, x2) {
    while (rows.length <= r) { rows.push([]); rowMaxX.push(-Infinity); }
    rows[r].push([x1, x2]);
    if (x2 > rowMaxX[r]) rowMaxX[r] = x2;
  }
  function allocRow(startRow, x1, x2) {
    for (let r = startRow; r < rows.length; r++) {
      if (canFit(r, x1, x2)) { reserve(r, x1, x2); return r; }
    }
    const r = Math.max(startRow, rows.length);
    reserve(r, x1, x2);
    return r;
  }

  function pickContinuation(s, kids) {
    const eligible = kids.filter(c => !placed.has(c.id) && c.year >= s.year + 1);
    if (!eligible.length) return null;
    const edgeKind = c => {
      const e = (c.parents || []).find(p => p.id === s.id);
      return e?.type === 'lineage' ? 0 : e?.type === 'kernel' ? 1 : 2;
    };
    return [...eligible].sort((a, b) =>
      edgeKind(a) - edgeKind(b) ||
      (subSize.get(b.id) - subSize.get(a.id)) ||
      (a.year - b.year) ||
      a.name.localeCompare(b.name)
    )[0];
  }

  function placeSubtree(s, preferredRow, parentBusX = null, minRow = 0) {
    if (placed.has(s.id)) return preferredRow;
    placed.add(s.id);
    const left = yearToX(s.year);
    const edgeLeft = parentBusX != null ? Math.min(parentBusX - 6, left - 4) : left - unrelatedGap;
    const r = allocRow(Math.max(minRow, preferredRow), edgeLeft, left + slotRight);
    positions[s.id] = { x: left + cardHalf, y: eventBandHeight + 40 + r * rowStep };
    const kids = (childMap.get(s.id) || []).filter(c => !placed.has(c.id));
    if (!kids.length) return r + 1;
    const myBusX = left + 148 + 32;
    const cont = pickContinuation(s, kids);
    let nextRow = r + 1;
    if (cont) {
      // Continuation tries to stay on the exact same row `r`, reserving the connector segment.
      nextRow = Math.max(nextRow, placeSubtree(cont, r, left + 148, r));
    }
    for (const child of kids) {
      if (child === cont || placed.has(child.id)) continue;
      nextRow = Math.max(nextRow, placeSubtree(child, nextRow, myBusX, r + 1));
    }
    return nextRow;
  }

  let familyMinRow = 0;
  let prevFam = null;
  for (const root of roots) {
    if (placed.has(root.id)) continue;
    if (prevFam !== null && root.family !== prevFam) familyMinRow = rows.length;
    placeSubtree(root, familyMinRow, null, familyMinRow);
    prevFam = root.family;
  }
  for (const s of nodes) if (!placed.has(s.id)) placeSubtree(s, rows.length, null, 0);

  const rowCount = Math.max(1, rows.length);
  const maxX = Math.max(
    yearToX(endYear) + 240,
    ...Object.values(positions).map(p => p.x + 170),
    ...Object.values(eventPositions).map(p => p.x + p.width + 60)
  );
  const maxY = Math.max(460, eventBandHeight + 40 + rowCount * rowStep + 56);
  return {
    positions,
    primaryParent: primary,
    eventPositions,
    visibleEvents,
    eventBandHeight,
    minYear,
    maxYear: endYear,
    pxPerYear,
    padLeft,
    yearToX,
    width: maxX,
    height: maxY,
    ranks: new Map(),
  };
}
