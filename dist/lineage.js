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

export function selectBranch(systems, rootId, { depth = 3, influence = false, year = 2026 } = {}) {
  const { byId, children } = buildIndex(systems);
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

export function layoutTree(nodes, rootId = null, generations = new Map()) {
  const byId = new Map(nodes.map(s => [s.id, s]));
  const order = (a, b) => a.year - b.year || a.name.localeCompare(b.name);
  const primary = new Map();
  const priority = { lineage: 0, kernel: 1, influence: 2 };
  for (const s of nodes) {
    const choices = (s.parents || []).filter(p => byId.has(p.id) && p.id !== s.id)
      .sort((a, b) => (priority[a.type] - priority[b.type]) || (byId.get(b.id).year - byId.get(a.id).year));
    const suitable = rootId ? choices.filter(p => (generations.get(p.id) ?? 0) < (generations.get(s.id) ?? 0)) : choices.filter(p => p.type !== 'influence' || byId.get(p.id).year <= s.year);
    for (const p of suitable) {
      const seen = new Set([s.id]); let cursor = p.id; let cycle = false;
      while (cursor) { if (seen.has(cursor)) { cycle = true; break; } seen.add(cursor); cursor = primary.get(cursor); }
      if (!cycle) { primary.set(s.id, p.id); break; }
    }
  }
  const childMap = new Map(nodes.map(s => [s.id, []]));
  for (const [child, parent] of primary) childMap.get(parent).push(byId.get(child));
  for (const children of childMap.values()) children.sort(order);
  const roots = nodes.filter(s => !primary.has(s.id)).sort(order);
  const positions = {}; const ranks = new Map(); let row = 0;
  function place(s, rank) {
    ranks.set(s.id, rank);
    const kids = childMap.get(s.id);
    if (!kids.length) { positions[s.id] = { x: 115 + rank * 240, y: 90 + row * 88 }; row++; return; }
    for (const child of kids) place(child, rank + 1);
    positions[s.id] = { x: 115 + rank * 240, y: (positions[kids[0].id].y + positions[kids.at(-1).id].y) / 2 };
  }
  for (const root of roots) { place(root, 0); row += .65; }
  // No node is allowed to disappear even if input contains an unusual cyclic relationship.
  for (const s of nodes) if (!positions[s.id]) { positions[s.id] = { x: 115, y: 90 + row++ * 88 }; ranks.set(s.id, 0); }
  return { positions, width: Math.max(600, ...Object.values(positions).map(p => p.x + 160)), height: Math.max(440, row * 88 + 90), ranks };
}
