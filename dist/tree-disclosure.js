// Pure visibility rules for in-place tree disclosure. No input is mutated.
// `scopeIds`, when supplied, is a strict boundary for both traversal and output.
// `hidden` contains nodes hidden by collapse, not every node absent from the view.

function createIndex(systems) {
  const byId = new Map();
  for (const system of systems || []) if (system && typeof system.id === 'string') byId.set(system.id, system);
  const children = new Map([...byId.keys()].map(id => [id, []]));
  for (const system of byId.values()) for (const edge of system.parents || []) {
    if (byId.has(edge.id)) children.get(edge.id).push({ system, edge });
  }
  return { byId, children };
}

export function createDisclosureGraph(index, { year = 2026, influence = false, scopeIds } = {}) {
  const parsedYear = Number(year), asOf = Number.isNaN(parsedYear) ? 2026 : parsedYear;
  const byId = index?.byId instanceof Map ? index.byId : new Map();
  const ids = new Set(), children = new Map(), parents = new Map();
  for (const [id, system] of byId) {
    if (Number.isFinite(system.year) && system.year <= asOf && (!scopeIds || scopeIds.has(id))) ids.add(id);
  }
  for (const parentId of ids) for (const { system, edge } of index?.children?.get(parentId) || []) {
    const typeAllowed = edge.type === 'lineage' || edge.type === 'kernel' || (influence && edge.type === 'influence');
    // Historical relationships remain part of ancestry after an optional `until`.
    if (!typeAllowed || !ids.has(system.id) || parentId === system.id || (edge.since ?? system.year) > asOf) continue;
    let down = children.get(parentId), up = parents.get(system.id);
    if (!down) children.set(parentId, down = new Set());
    if (!up) parents.set(system.id, up = new Set());
    down.add(system.id);
    up.add(parentId);
  }
  return { ids, children, parents };
}

function reachable(start, links, blocked = new Set()) {
  const result = new Set(), queue = [start], seen = new Set([start]);
  for (let i = 0; i < queue.length; i++) for (const id of links.get(queue[i]) || []) {
    if (seen.has(id) || blocked.has(id)) continue;
    seen.add(id); result.add(id); queue.push(id);
  }
  return result;
}

function descendants(id, graph) {
  if (!graph.children.has(id)) return new Set();
  // A malformed cycle must not fold an upstream/source node or traverse through
  // that source into an unrelated branch. Ordinary acyclic data is unaffected.
  const protectedAncestors = reachable(id, graph.parents);
  protectedAncestors.add(id);
  return reachable(id, graph.children, protectedAncestors);
}

/**
 * Apply disclosure to an existing overview/family/branch selection.
 *
 * Expanded nodes reveal their direct children only when the node is visible.
 * Newly revealed children recurse only if explicitly present in `expanded`.
 * Collapsed nodes hide every reachable descendant, even if it has other parents.
 * Collapse wins over expansion; a collapsed descendant remains collapsed when
 * an ancestor is reopened. Keep both state sets and delete only the reopened ID
 * from `collapsed` to restore the previous nested expansion state.
 *
 * Base entries may be system objects or IDs. Results use canonical objects and
 * the input systems' order. Unknown IDs, future nodes and self-edges are ignored.
 */
export function applyDisclosure(systems, baseNodes, {
  expanded = new Set(), collapsed = new Set(), year = 2026, influence = false, scopeIds, index: prebuiltIndex, graph: prebuiltGraph
} = {}) {
  const index = prebuiltIndex || createIndex(systems), graph = prebuiltGraph || createDisclosureGraph(index, { year, influence, scopeIds });
  const hidden = new Set();
  for (const id of collapsed) for (const childId of descendants(id, graph)) hidden.add(childId);

  const visibleIds = new Set();
  for (const item of baseNodes || []) {
    const id = typeof item === 'string' ? item : item?.id;
    if (graph.ids.has(id) && !hidden.has(id)) visibleIds.add(id);
  }
  const queue = [...visibleIds];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    if (!expanded.has(id) || collapsed.has(id)) continue;
    for (const childId of graph.children.get(id) || []) {
      if (hidden.has(childId) || visibleIds.has(childId)) continue;
      visibleIds.add(childId); queue.push(childId);
    }
  }
  return { nodes: [...index.byId.values()].filter(system => visibleIds.has(system.id)), hidden, visibleIds };
}

/**
 * Counts for +/- controls. `systemsIndex` accepts the existing buildIndex()
 * result ({byId: Map, children: Map}); visibleIds is the current view's ID Set.
 * Hidden direct children enable + only if another collapsed root does not block
 * them. The current node's own blocker is ignored so it can be reopened.
 * Any visible reachable descendants enable -.
 * Reachability uses the same year, influence, scope and cycle rules as collapse.
 */
export function createDisclosureReader(systemsIndex, visibleIds = new Set(), options = {}) {
  const graph = options.graph || createDisclosureGraph(systemsIndex, options);
  // This reader belongs to one render. Snapshot its inputs and keep all caches
  // inside the closure so later years, language changes and views cannot go stale.
  const visible = new Set(visibleIds), collapsed = new Set(options.collapsed || []);
  const descendantCache = new Map(), blockerCounts = new Map();
  const readDescendants = id => {
    if (!descendantCache.has(id)) descendantCache.set(id, descendants(id, graph));
    return descendantCache.get(id);
  };
  for (const collapsedId of collapsed) for (const childId of readDescendants(collapsedId)) {
    blockerCounts.set(childId, (blockerCounts.get(childId) || 0) + 1);
  }

  return id => {
    const directIds = new Set(graph.children.get(id) || []);
    // Returned Sets are independent: a consumer cannot mutate cached ancestry.
    const descendantIds = new Set(readDescendants(id));
    const visibleDirectIds = new Set(), hiddenDirectIds = new Set(), visibleDescendantIds = new Set();
    for (const childId of directIds) {
      if (visible.has(childId)) visibleDirectIds.add(childId);
      else {
        const ownBlocker = collapsed.has(id) && descendantIds.has(childId) ? 1 : 0;
        if ((blockerCounts.get(childId) || 0) <= ownBlocker) hiddenDirectIds.add(childId);
      }
    }
    for (const childId of descendantIds) if (visible.has(childId)) visibleDescendantIds.add(childId);
    return {
      directIds, descendantIds, visibleDirectIds, hiddenDirectIds, visibleDescendantIds,
      directCount: directIds.size,
      descendantCount: descendantIds.size,
      visibleDirectCount: visibleDirectIds.size,
      hiddenDirectCount: hiddenDirectIds.size,
      visibleDescendantCount: visibleDescendantIds.size,
      canExpand: hiddenDirectIds.size > 0,
      canCollapse: visibleDescendantIds.size > 0
    };
  };
}

// Preserve the one-off API; renderers should share one reader across their nodes.
export function disclosureInfo(id, systemsIndex, visibleIds = new Set(), options = {}) {
  return createDisclosureReader(systemsIndex, visibleIds, options)(id);
}
