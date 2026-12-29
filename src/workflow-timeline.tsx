import React from 'react';
import type {WorkflowNode} from './workflow-nodes';
import {formatDuration, workflowPhaseColor} from './workflow-resource';

const ROW = 38;
const WINDOW = 16;

export function timelineRange(nodes: WorkflowNode[], now: number) {
  let start = Infinity;
  let end = -Infinity;
  const bars = new Map<string, {from: number; to: number}>();
  for (const node of nodes) {
    const from = Date.parse(node.startedAt || '');
    const to = node.finishedAt ? Date.parse(node.finishedAt) : node.phase === 'Running' ? now : NaN;
    if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) continue;
    start = Math.min(start, from);
    end = Math.max(end, to);
    bars.set(node.id, {from, to});
  }
  return {bars, start, span: Math.max(1, end - start)};
}

export function WorkflowTimeline({nodes, all, selectedId, onSelect}: {
  nodes: WorkflowNode[]; all: WorkflowNode[]; selectedId?: string; onSelect(id: string): void;
}) {
  const [now, setNow] = React.useState(Date.now);
  const [offset, setOffset] = React.useState(0);
  const viewport = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!all.some(n => n.phase === 'Running' && !n.finishedAt)) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [all]);
  React.useLayoutEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0;
    setOffset(0);
  }, [nodes]);
  const {bars, start, span} = React.useMemo(() => timelineRange(all, now), [all, now]);
  if (!nodes.length) return <p role="status">No nodes match the current filters.</p>;
  const first = Math.max(0, Math.floor(offset / ROW) - 2);
  return <>
    <div className="wf-time-scale">
      <span>{nodes.length} nodes</span>
      <span>{bars.size ? [0, .25, .5, .75, 1].map(t =>
        <small key={t}>{Number((span * t / 1000).toFixed(3))}s</small>) : 'Timing unavailable'}</span>
      <span>Duration</span>
    </div>
    <div ref={viewport} aria-label="Workflow timeline" role="region" tabIndex={0}
      style={{maxHeight: ROW * 11, overflowY: 'auto'}} onScroll={e => setOffset(e.currentTarget.scrollTop)}>
      <div style={{height: nodes.length * ROW, position: 'relative'}}>
        {nodes.slice(first, first + WINDOW).map((node, i) => {
          const bar = bars.get(node.id);
          const duration = bar && formatDuration(node.startedAt, node.finishedAt, now);
          const label = node.displayName + ' · ' + node.phase + ' · ' + (duration || 'Timing unavailable');
          return <button className="wf-time-row" key={node.id} type="button" aria-label={label}
            title={label} aria-pressed={node.id === selectedId} onClick={() => onSelect(node.id)}
            style={{top: (first + i) * ROW, height: ROW}}>
            <span>{node.displayName}</span>
            <span className="wf-time-track">{bar && <span style={{
              left: Math.min(99.8, 100 * (bar.from - start) / span) + '%',
              width: 100 * (bar.to - bar.from) / span + '%',
              background: workflowPhaseColor(node.phase)
            }} />}</span>
            <span>{duration || '—'}<small>{node.phase}</small></span>
          </button>;
        })}
      </div>
    </div>
  </>;
}
