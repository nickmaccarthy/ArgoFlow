import type {WorkflowNode} from './workflow-nodes';
import {workflowPhase} from './workflow-resource';

export function failureSummary(nodes: WorkflowNode[], all = nodes) {
  const failures = nodes.filter(node => node.phase === 'Failed' || node.phase === 'Error');
  // A successful retry can leave failed attempts in an otherwise healthy run.
  const recovered = new Set(all.filter(n => n.type === 'Retry' && n.phase === 'Succeeded').flatMap(n => n.retryChildren));
  // Retry attempts may themselves be DAG or Steps boundaries. Descend via
  // boundary membership only, since graph edges can reach later tasks.
  const members = new Map<string, string[]>();
  for (const n of all) {
    if (!n.boundaryId) continue;
    if (!members.has(n.boundaryId)) members.set(n.boundaryId, []);
    members.get(n.boundaryId)!.push(n.id);
  }
  for (const id of recovered) {
    for (const member of members.get(id) ?? []) recovered.add(member);
  }
  const candidates = failures.filter(n => !recovered.has(n.id));
  let first: WorkflowNode | undefined;
  let earliest = Infinity;
  for (const node of candidates) {
    const end = Date.parse(node.finishedAt || '');
    if (end < earliest || (end === earliest && node.type === 'Pod' && first?.type !== 'Pod')) {
      earliest = end;
      first = node;
    }
  }
  return {count: failures.length, first: first ?? candidates[0] ?? failures[0], timed: Number.isFinite(earliest), recoveredOnly: failures.length > 0 && !candidates.length};
}

export function failurePath(nodes: WorkflowNode[], target?: string) {
  const parents = new Map<string, string[]>();
  for (const node of nodes) {
    for (const id of [...node.children, ...node.outboundNodes]) {
      if (!parents.has(id)) parents.set(id, []);
      parents.get(id)!.push(node.id);
    }
  }
  const path = new Set<string>();
  const pending = target ? [target] : [];
  while (pending.length) {
    const id = pending.pop()!;
    if (path.has(id)) continue;
    path.add(id);
    for (const parent of parents.get(id) ?? []) pending.push(parent);
  }
  return path;
}

// Collapse only declared boundaries. Preserve incoming/outgoing dependencies
// across a hidden group, and never infer membership from the display name.
export function collapseBoundaries(nodes: WorkflowNode[], collapsed: Set<string>) {
  if (!collapsed.size) return nodes;
  const byId = new Map(nodes.map(n => [n.id, n]));
  const owners = new Map<string, string>();
  for (const node of nodes) {
    let owner = node.id;
    let parent = node.boundaryId;
    const seen = new Set([node.id]);
    while (parent && byId.has(parent) && !seen.has(parent)) {
      seen.add(parent);
      if (collapsed.has(parent)) owner = parent;
      parent = byId.get(parent)?.boundaryId;
    }
    // A malformed boundary cycle must not hide all of its members.
    owners.set(node.id, parent && seen.has(parent) ? node.id : owner);
  }
  const edges = new Map<string, Set<string>>();
  for (const node of nodes) {
    const from = owners.get(node.id)!;
    if (!edges.has(from)) edges.set(from, new Set());
    for (const id of [...node.children, ...node.outboundNodes]) {
      const to = owners.get(id);
      if (to && to !== from) edges.get(from)!.add(to);
    }
  }
  return nodes.filter(n => owners.get(n.id) === n.id).map(n => ({
    ...n, children: [...edges.get(n.id)!], outboundNodes: []
  }));
}

export function diagnostics(nodes: WorkflowNode[], phase?: string) {
  const {count, first} = failureSummary(nodes);
  const from = Date.parse(first?.startedAt || '');
  const to = Date.parse(first?.finishedAt || '');
  // Construct from an allowlist. Even display names can contain expanded parameters.
  return JSON.stringify({
    phase: workflowPhase(phase),
    nodes: nodes.length,
    failedOrError: count,
    retryGroups: nodes.filter(n => n.type === 'Retry').length,
    attempts: first?.attempts,
    failurePhase: first?.phase,
    failureDurationMs: to >= from ? to - from : undefined
  }, null, 2);
}

declare global {
  interface Window { argoFlowWorkflowsBaseUrl?: string }
}

export function workflowsHref(namespace?: string, name?: string,
  base = typeof window === 'undefined' ? undefined : window.argoFlowWorkflowsBaseUrl) {
  const valid = (s: string) => /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(s);
  if (!base || !namespace || !name || !valid(namespace) || !valid(name)) return undefined;
  try {
    const url = new URL(base);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return undefined;
    url.pathname = url.pathname.replace(/\/+$/, '') + '/workflows/' + namespace + '/' + name;
    return url.href;
  } catch {
    return undefined;
  }
}
