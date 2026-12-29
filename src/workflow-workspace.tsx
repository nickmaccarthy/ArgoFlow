import React from 'react';

import {WORKFLOW_PHASES, type WorkflowManifest, type WorkflowPhase} from './workflow-resource';
import {WorkflowTimeline} from './workflow-timeline';
import {failureSummary, diagnostics, workflowsHref} from './workflow-triage';
import {WorkflowDagView} from './workflow-dag-view';
import {encodeNodePhases, filterWorkflowNodes, NODE_PHASES_HASH_KEY, normalizeWorkflowNodes, orderWorkflowNodesForDisplay} from './workflow-nodes';
import type {WorkflowNode} from './workflow-nodes';
import {WorkflowNodeDetails, WorkflowNodeFilters, WorkflowNodeGrid, WorkflowNodeList} from './workflow-nodes-view';
import {emitExtensionTelemetry} from './telemetry';
import {useHashState} from './url-state';
import {
  decodeWorkspaceHash,
  defaultSelectedNodeId,
  WORKSPACE_NODE_HASH_KEY,
  WORKSPACE_QUERY_HASH_KEY,
  WORKSPACE_VIEW_HASH_KEY,
  type WorkspaceViewMode
} from './workflow-view-state';

export const DAG_NODE_LIMIT = 250;

export function WorkflowWorkspace({workflow, podHref}: {workflow: WorkflowManifest; podHref?: (node: WorkflowNode) => string | undefined}) {
  const [hashState, patchHash, externalRevision] = useHashState();
  const nodes = React.useMemo(() => orderWorkflowNodesForDisplay(normalizeWorkflowNodes(workflow)), [workflow]);
  const largeWorkflow = nodes.length > DAG_NODE_LIMIT;
  const defaultView: WorkspaceViewMode = largeWorkflow ? 'list' : 'dag';
  const [view, setView] = React.useState<WorkspaceViewMode>(() => decodeWorkspaceHash(hashState, {largeWorkflow, nodes}).view);
  const [query, setQueryRaw] = React.useState<string>(() => decodeWorkspaceHash(hashState, {largeWorkflow, nodes}).query);
  const [phases, setPhasesState] = React.useState<WorkflowPhase[]>(() => decodeWorkspaceHash(hashState, {largeWorkflow, nodes}).phases);
  const [selectedId, setSelectedId] = React.useState<string | undefined>(() => decodeWorkspaceHash(hashState, {largeWorkflow, nodes}).selectedId ?? defaultSelectedNodeId(nodes));
  const filtered = React.useMemo(() => filterWorkflowNodes(nodes, query, phases), [nodes, query, phases]);
  const {first, count, timed, recoveredOnly} = React.useMemo(() => failureSummary(filtered, nodes), [filtered, nodes]);
  const [copyStatus, setCopyStatus] = React.useState('');
  const runHref = workflowsHref(workflow.metadata?.namespace, workflow.metadata?.name);
  const podLink = first?.podName && podHref?.(first);
  async function copyDiagnostics() {
    try {
      await navigator.clipboard.writeText(diagnostics(nodes, workflow.status?.phase));
      setCopyStatus('Run diagnostics copied');
    } catch {
      setCopyStatus('Clipboard unavailable');
    }
  }
  const details = React.useRef<HTMLDivElement>(null);
  const selected = nodes.find(node => node.id === selectedId);

  const changeView = (next: WorkspaceViewMode) => {
    setView(next);
    // The default view stays out of the hash so clean URLs stay clean.
    patchHash({[WORKSPACE_VIEW_HASH_KEY]: next === defaultView ? undefined : next});
  };

  const selectNode = (id?: string) => {
    setSelectedId(id);
    patchHash({[WORKSPACE_NODE_HASH_KEY]: id});
  };
  const setQuery = (value: string) => {
    setQueryRaw(value);
    patchHash({[WORKSPACE_QUERY_HASH_KEY]: value || undefined});
  };
  // Both filter surfaces route through this wrapper so an active phase
  // selection survives a copied URL / hard reload (issue #6).
  const changePhases = (next: WorkflowPhase[]) => {
    setPhasesState(next);
    patchHash({[NODE_PHASES_HASH_KEY]: encodeNodePhases(next)});
  };

  // A workflow that grew past the DAG budget forces list view; keep the hash
  // truthful. The state initializer already coerces a deep-linked 'dag', so
  // the stale key must be detected through the hash itself, not just the state.
  React.useEffect(() => {
    if (largeWorkflow && (view === 'dag' || hashState[WORKSPACE_VIEW_HASH_KEY] === 'dag')) changeView('list');
  }, [largeWorkflow, view, hashState]);

  // External hash navigation (back/forward, manual edits, host-driven) is
  // authoritative: re-derive local state through the same codecs used on mount.
  // Keyed on externalRevision alone — own patches write through replaceState,
  // which never fires hashchange, so the view cannot fight its own writes. The
  // initial pass is skipped so the mount-time selection default survives.
  React.useEffect(() => {
    if (externalRevision === 0) return;
    const next = decodeWorkspaceHash(hashState, {largeWorkflow, nodes});
    setView(next.view);
    setQueryRaw(next.query);
    setPhasesState(next.phases);
    setSelectedId(next.selectedId);
  }, [externalRevision]);

  React.useEffect(() => emitExtensionTelemetry('workflow.ready', {
    feature: `workflow-${view}`,
    nodeCount: nodes.length,
    view
  }), [nodes.length, view]);

  return (
    <section className="wf-workspace" aria-label="Workflow nodes">
      <div className="wf-workspace-header">
        <h4>Workflow graph</h4>
        <div className="wf-segmented" aria-label="Node view" role="group">
          <button
            type="button"
            aria-pressed={view === 'dag'}
            aria-describedby={largeWorkflow ? 'large-workflow-notice' : undefined}
            disabled={largeWorkflow}
            title={largeWorkflow ? `DAG unavailable above ${DAG_NODE_LIMIT} nodes` : undefined}
            onClick={() => changeView('dag')}
          >DAG</button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => changeView('list')}>List</button>
          <button type="button" aria-pressed={view === 'grid'} onClick={() => changeView('grid')}>Grid</button>
          <button type="button" aria-pressed={view === 'timeline'} onClick={() => changeView('timeline')}>Timeline</button>
        </div>
      </div>
      <div className="wf-triage" data-failed={Boolean(first && !recoveredOnly)}>
        {first && <>
          <strong>{count} failed/error {count === 1 ? 'node' : 'nodes'}{filtered.length !== nodes.length ? ' in view' : ''}</strong>
          <button type="button" onClick={() => {
            selectNode(first.id);
            window.requestAnimationFrame?.(() => details.current?.scrollIntoView?.({block: 'nearest'}));
          }}>
            {recoveredOnly ? 'Recovered retry' : timed ? 'Earliest recorded failure' : 'Inspect failure'} · {first.displayName}
          </button>
          {first.attempts > 1 && <span>{first.attempts} attempts</span>}
          {podLink && <a className="wf-resource-link" href={podLink}>Pod logs</a>}
        </>}
        {runHref && <a href={runHref} className="wf-resource-link" target="_blank" rel="noopener noreferrer">Open in Argo Workflows ↗</a>}
        <button type="button" title="Copy counts, phases and failure duration" onClick={copyDiagnostics}>Copy diagnostics</button>
        <span role="status">{copyStatus}</span>
      </div>
      {!nodes.length ? <p role="status" aria-live="polite">No workflow nodes are available yet.</p> : <>
        <div className="wf-node-toolbar">
          <WorkflowNodeFilters
            query={query}
            selectedPhases={phases}
            phases={[...WORKFLOW_PHASES, 'Unknown']}
            setQuery={setQuery}
            setPhases={changePhases}
          />
        </div>
        {largeWorkflow ? <p id="large-workflow-notice" role="status">DAG is disabled above {DAG_NODE_LIMIT} nodes; use List for details, Grid for status or Timeline for durations.</p> : null}
        {view === 'dag' && !largeWorkflow ? (
          <WorkflowDagView failureId={recoveredOnly ? undefined : first?.id} nodes={filtered} selectedId={selectedId} onSelect={selectNode} />
        ) : view === 'timeline' ? (
          <WorkflowTimeline key={JSON.stringify([query, phases])} all={nodes} nodes={filtered} selectedId={selectedId} onSelect={selectNode} />
        ) : view === 'grid' ? (
          <WorkflowNodeGrid nodes={filtered} selectedId={selectedId} onSelect={selectNode} onFilterPhases={changePhases} />
        ) : (
          <WorkflowNodeList nodes={filtered} onSelect={selectNode} />
        )}
        <div ref={details}>
          {selected ? <WorkflowNodeDetails node={selected} onSelect={selectNode} podHref={podHref} /> : null}
        </div>
      </>}
    </section>
  );
}
