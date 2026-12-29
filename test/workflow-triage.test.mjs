import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeWorkflowNodes} from '../src/workflow-nodes.ts';
import {collapseBoundaries, diagnostics, failurePath, failureSummary, workflowsHref} from '../src/workflow-triage.ts';
import {timelineRange} from '../src/workflow-timeline.tsx';
import {telemetryDetail} from '../src/telemetry.ts';

const start = '2026-01-01T00:00:00Z';
const finish = '2026-01-01T00:01:00Z';
const normalize = nodes => normalizeWorkflowNodes({status: {nodes}});

test('earliest recorded failure prefers a pod over a simultaneous DAG failure and skips recovered attempts', () => {
  const nodes = normalize({
    root: {type: 'DAG', phase: 'Failed', finishedAt: finish, children: ['retry', 'task']},
    retry: {type: 'Retry', phase: 'Succeeded', children: ['bad', 'good']},
    bad: {phase: 'Failed', finishedAt: start},
    good: {phase: 'Succeeded'},
    task: {type: 'Pod', phase: 'Error', finishedAt: finish, children: ['root']},
    unknown: {phase: 'Failed', finishedAt: 'invalid'}
  });
  const summary = failureSummary(nodes);
  assert.equal(summary.first.id, 'task');
  assert.equal(summary.count, 4);
  assert.deepEqual(failurePath(nodes, 'task'), new Set(['task', 'root']));
  assert.equal(failureSummary([nodes[2]], nodes).recoveredOnly, true);
  assert.equal(failureSummary([nodes.at(-1)]).timed, false);
});

test('nested collapse preserves edges to other groups and handles cyclic input', () => {
  const nodes = normalize({
    a: {children: ['b']}, b: {boundaryID: 'a', children: ['c']},
    c: {boundaryID: 'b', children: ['d']}, d: {}
  });
  const collapsed = collapseBoundaries(nodes, new Set(['a', 'b']));
  assert.deepEqual(collapsed.map(n => [n.id, n.children]), [['a', ['d']], ['d', []]]);
  assert.equal(collapseBoundaries(nodes, new Set()).length, 4);
  assert.doesNotThrow(() => collapseBoundaries(normalize({a: {boundaryID:'b'}, b: {boundaryID:'a'}}), new Set(['a'])));
});

test('timeline advances only running nodes and omits invalid, missing or reversed intervals', () => {
  const nodes = normalize({
    a: {startedAt: start, finishedAt: finish},
    b: {startedAt: finish, phase: 'Running'},
    c: {startedAt: start, phase: 'Failed'},
    d: {startedAt: finish, finishedAt: start},
    e: {startedAt: 'nope', phase: 'Running'}
  });
  const range = timelineRange(nodes, Date.parse(finish) + 30000);
  assert.equal(range.span, 90000);
  assert.deepEqual([...range.bars.keys()], ['a', 'b']);
  assert.equal(range.bars.get('b').from, range.bars.get('a').to);
});

test('diagnostics and timeline telemetry drop arbitrary strings and workflow data', () => {
  const nodes = normalize({secret: {name: 'secret', displayName: 'secret', message: 'secret',
    phase: 'Error', inputs: {parameters: [{name: 'secret'}]}, outputs: {artifacts: [{name: 'secret'}]}}});
  assert.deepEqual(JSON.parse(diagnostics(nodes, 'secret')), {
    phase: 'Unknown', nodes: 1, failedOrError: 1, retryGroups: 0, attempts: 1, failurePhase: 'Error'
  });
  const detail = telemetryDetail('workflow.ready', {view: 'timeline', feature: 'workflow-timeline', url: 'secret', message: 'secret'});
  assert.equal(detail.view, 'timeline');
  assert.equal(detail.feature, 'workflow-timeline');
  assert.doesNotMatch(JSON.stringify(detail), /secret/);
});

test('recovery links require a configured HTTPS base and valid resource names', () => {
  const base = 'https://ops.example/argo/';
  assert.equal(workflowsHref('ns', 'wf-1', base), base + 'workflows/ns/wf-1');
  for (const invalid of ['', 'javascript:alert(1)', 'https://user@host', 'https://host/?key=value', '/argo']) {
    assert.equal(workflowsHref('ns', 'wf', invalid), undefined);
  }
  assert.equal(workflowsHref('ns', '../admin', base), undefined);
});

test('a recovered nested attempt cannot obscure a later failure outside the retry', () => {
  const nodes = normalize({
    retry: {type: 'Retry', phase: 'Succeeded', children: ['old', 'new']},
    old: {type: 'DAG', phase: 'Failed', children: ['inner']},
    inner: {boundaryID: 'old', phase: 'Failed', finishedAt: start, children: ['later']},
    new: {phase: 'Succeeded'},
    later: {phase: 'Error', finishedAt: finish}
  });
  assert.equal(failureSummary(nodes).first.id, 'later');
  assert.equal(failureSummary([nodes[2]], nodes).recoveredOnly, true);
});
