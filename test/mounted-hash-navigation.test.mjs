import assert from 'node:assert/strict';
import test from 'node:test';

import {JSDOM} from 'jsdom';
import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import {ApplicationWorkflowsView} from '../src/application-workflows-view.ts';
import {parseHashState} from '../src/url-state.ts';
import {WorkflowWorkspace} from '../src/workflow-workspace.tsx';

const workflow = {
  metadata: {name: 'demo', namespace: 'workflows'},
  status: {
    nodes: {
      build: {id: 'build', name: 'demo.build', displayName: 'build', type: 'Pod', phase: 'Succeeded'},
      serve: {id: 'serve', name: 'demo.serve', displayName: 'serve', type: 'Pod', phase: 'Running'},
      report: {id: 'report', name: 'demo.report', displayName: 'report', type: 'Pod', phase: 'Failed'}
    }
  }
};

function installDom(hash = '') {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', {url: `https://argocd.example/app${hash}`});
  const previous = new Map();
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Event', 'HashChangeEvent', 'CustomEvent']) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {configurable: true, value: dom.window[key], writable: true});
  }
  return {
    container: dom.window.document.querySelector('#root'),
    window: dom.window,
    navigate(nextHash) {
      dom.window.history.replaceState(null, '', `/app${nextHash}`);
      dom.window.dispatchEvent(new dom.window.HashChangeEvent('hashchange'));
    },
    cleanup() {
      act(() => { ReactDOM.unmountComponentAtNode(dom.window.document.querySelector('#root')); });
      dom.window.close();
      for (const [key, descriptor] of previous) {
        if (descriptor === undefined) delete globalThis[key];
        else Object.defineProperty(globalThis, key, descriptor);
      }
    }
  };
}

async function render(element, container) {
  await act(async () => {
    ReactDOM.render(element, container);
    await Promise.resolve();
  });
}

async function navigate(dom, hash) {
  await act(async () => {
    dom.navigate(hash);
    await Promise.resolve();
  });
}

function pressed(container, label) {
  return container.querySelector(`button[aria-pressed="true"]`)?.textContent === label;
}

test('mounted Workflow workspace reconciles external hash navigation and ignores its own hash patch', async () => {
  const dom = installDom('#argoflow:run.view=list');
  try {
    await render(React.createElement(WorkflowWorkspace, {workflow}), dom.container);
    assert.equal(pressed(dom.container, 'List'), true);

    await navigate(dom, '#argoflow:run.view=grid&argoflow:run.q=rep&argoflow:run.phases=Failed&argoflow:run.node=report');

    assert.equal(pressed(dom.container, 'Grid'), true);
    assert.equal(dom.container.querySelector('input[type="search"]').value, 'rep');
    assert.equal(dom.container.querySelector('[aria-label="Remove Failed filter"]')?.textContent, 'Failed×');
    assert.equal(dom.container.querySelector('[aria-label="Selected node details"] h4')?.textContent, 'report');
    assert.deepEqual([...dom.container.querySelectorAll('.wf-status-cell')].map(cell => cell.getAttribute('aria-label')), ['report: Failed']);

    const gridState = parseHashState(dom.window.location.hash);
    await act(async () => {
      dom.container.querySelector('.wf-segmented button:nth-child(3)').dispatchEvent(new dom.window.MouseEvent('click', {bubbles: true}));
      await Promise.resolve();
    });
    assert.deepEqual(parseHashState(dom.window.location.hash), gridState);
    assert.equal(pressed(dom.container, 'Grid'), true);
    assert.equal(dom.container.querySelector('[aria-label="Selected node details"] h4')?.textContent, 'report');

    // A local change after external navigation must not be rolled back by the
    // hash state the view itself just patched.
    await act(async () => {
      dom.container.querySelector('.wf-segmented button:nth-child(2)').dispatchEvent(new dom.window.MouseEvent('click', {bubbles: true}));
      await Promise.resolve();
    });
    assert.equal(pressed(dom.container, 'List'), true);
    assert.equal(parseHashState(dom.window.location.hash)['run.view'], 'list');
    assert.equal(dom.container.querySelector('input[type="search"]').value, 'rep');
    assert.equal(dom.container.querySelector('[aria-label="Workflow nodes"] [role="table"]')?.getAttribute('aria-rowcount'), '2');
    assert.equal(dom.container.querySelector('[aria-label="Selected node details"] h4')?.textContent, 'report');

    // Absent keys must clear the previous query, phase and node selection in
    // the mounted view, rather than reusing the mount-time default node.
    await navigate(dom, '#argoflow:run.view=list');
    assert.equal(pressed(dom.container, 'List'), true);
    assert.equal(dom.container.querySelector('input[type="search"]').value, '');
    assert.equal(dom.container.querySelector('[aria-label^="Remove "]'), null);
    assert.equal(dom.container.querySelector('[aria-label="Workflow nodes"] [role="table"]')?.getAttribute('aria-rowcount'), '4');
    assert.equal(dom.container.querySelector('[aria-label="Selected node details"]'), null);

    await navigate(dom, '#argoflow:run.view=invalid&argoflow:run.phases=invalid&argoflow:run.node=missing');

    assert.equal(pressed(dom.container, 'DAG'), true);
    assert.equal(dom.container.querySelector('input[type="search"]').value, '');
    assert.equal(dom.container.querySelector('[aria-label^="Remove "]'), null);
    assert.equal(dom.container.querySelector('[aria-label="Selected node details"]'), null);

    await act(async () => {
      dom.container.querySelector('.wf-segmented button:nth-child(3)').dispatchEvent(new dom.window.MouseEvent('click', {bubbles: true}));
      await Promise.resolve();
    });
    assert.equal(pressed(dom.container, 'Grid'), true);
    assert.equal(parseHashState(dom.window.location.hash)['run.view'], 'grid');
  } finally {
    dom.cleanup();
  }
});

test('mounted runs view clears an Application cursor before later hash navigation and reconciles valid fields', async () => {
  const dom = installDom('#argoflow:runs.source=Archive&argoflow:runs.cursor=A-page2&argoflow:runs.query=old');
  const callsA = [];
  const callsB = [];
  const page = cursor => ({
    rows: [], excluded: [], pageSize: 25, source: 'Archive', cursor, state: 'empty',
    capability: {live: 'available', archive: {state: 'available'}}
  });
  const archiveA = {capability: {state: 'available'}, fetchPage: async request => { callsA.push(request); return page(request.cursor); }};
  const archiveB = {capability: {state: 'available'}, fetchPage: async request => { callsB.push(request); return page(request.cursor); }};
  const applicationA = {metadata: {uid: 'app-a', namespace: 'argocd', name: 'a'}};
  const applicationB = {metadata: {uid: 'app-b', namespace: 'argocd', name: 'b'}};

  try {
    await render(React.createElement(ApplicationWorkflowsView, {application: applicationA, archive: archiveA, tree: {nodes: []}}), dom.container);
    assert.equal(callsA.at(-1)?.cursor, 'A-page2');

    await render(React.createElement(ApplicationWorkflowsView, {application: applicationB, archive: archiveB, tree: {nodes: []}}), dom.container);
    assert.equal(callsB.at(-1)?.cursor, undefined);
    assert.equal(parseHashState(dom.window.location.hash)['runs.cursor'], undefined);

    // A history/host navigation can reintroduce the outgoing cursor along with
    // a changed query. It must not become B's cursor even though B is mounted.
    await navigate(dom, '#argoflow:runs.source=Archive&argoflow:runs.cursor=A-page2&argoflow:runs.query=new');
    assert.equal(callsB.some(call => call.cursor === 'A-page2'), false);
    assert.equal(parseHashState(dom.window.location.hash)['runs.cursor'], undefined);
    assert.equal(dom.container.querySelector('[aria-label="Filter by name or template"]').value, 'new');

    // An in-session host-driven cursor change must declare the owner: an owner-less token
    // arriving while the Application is already rendered is not attributable and is left alone.
    await navigate(dom, '#argoflow:runs.source=Archive&argoflow:runs.cursor=B-page2&argoflow:runs.cursor.owner=app-b&argoflow:runs.phase=Failed&argoflow:runs.query=report&argoflow:runs.namespace=workflows&argoflow:runs.lifecycle=completed&argoflow:runs.from=2026-09-01&argoflow:runs.to=2026-09-26');
    assert.equal(callsB.at(-1)?.cursor, 'B-page2');
    assert.equal(dom.container.querySelector('[aria-label="Workflow run source"]').value, 'Archive');
    assert.equal(dom.container.querySelector('[aria-label="Filter by status"]').value, 'Failed');
    assert.equal(dom.container.querySelector('[aria-label="Filter by name or template"]').value, 'report');
    assert.equal(dom.container.querySelector('[aria-label="Filter by namespace"]').value, 'workflows');
    assert.equal(dom.container.querySelector('[aria-label="Filter active or completed runs"]').value, 'completed');
    assert.equal(dom.container.querySelector('[aria-label="Runs from date"]').value, '2026-09-01');
    assert.equal(dom.container.querySelector('[aria-label="Runs to date"]').value, '2026-09-26');

    const status = dom.container.querySelector('[aria-label="Filter by status"]');
    act(() => {
      status.value = 'Unknown';
      status.dispatchEvent(new dom.window.Event('change', {bubbles: true}));
    });
    assert.equal(parseHashState(dom.window.location.hash)['runs.phase'], 'Unknown');
    await navigate(dom, dom.window.location.hash);
    assert.equal(status.value, 'Unknown');

    await navigate(dom, '#argoflow:runs.source=invalid&argoflow:runs.phase=invalid&argoflow:runs.lifecycle=invalid');
    assert.equal(dom.container.querySelector('[aria-label="Workflow run source"]').value, 'Live');
    assert.equal(dom.container.querySelector('[aria-label="Filter by status"]').value, '');
    assert.equal(dom.container.querySelector('[aria-label="Filter active or completed runs"]').value, 'all');
    assert.equal(dom.container.querySelector('[aria-label="Filter by name or template"]').value, '');
  } finally {
    dom.cleanup();
  }
});

for (const priorEvent of [false, true]) {
  test(`coordinated navigation preserves the incoming cursor (prior hashchange: ${priorEvent})`, async () => {
    const dom = installDom('#argoflow:runs.source=Archive&argoflow:runs.cursor=A-page2');
    const callsA = [];
    const callsB = [];
    const page = cursor => ({
      rows: [], excluded: [], pageSize: 25, source: 'Archive', cursor, state: 'empty',
      capability: {live: 'available', archive: {state: 'available'}}
    });
    const archiveA = {capability: {state: 'available'}, fetchPage: async request => { callsA.push(request); return page(request.cursor); }};
    const archiveB = {capability: {state: 'available'}, fetchPage: async request => { callsB.push(request); return page(request.cursor); }};
    const applicationA = {metadata: {uid: 'app-a', namespace: 'argocd', name: 'a'}};
    const applicationB = {metadata: {uid: 'app-b', namespace: 'argocd', name: 'b'}};

    try {
      await render(React.createElement(ApplicationWorkflowsView, {application: applicationA, archive: archiveA, tree: {nodes: []}}), dom.container);
      assert.equal(callsA.at(-1)?.cursor, 'A-page2');

      // An earlier hash event must not cause a stale snapshot to be patched with B's owner.
      if (priorEvent) await navigate(dom, dom.window.location.hash + '&argoflow:runs.cursor.owner=app-a');

      // Model coordinated navigation: update the URL hash to B's cursor before B renders,
      // without dispatching hashchange (simulating the URL being updated first).
      dom.window.history.replaceState(null, '', '#argoflow:runs.source=Archive&argoflow:runs.cursor=B-page2');

      await render(React.createElement(ApplicationWorkflowsView, {application: applicationB, archive: archiveB, tree: {nodes: []}}), dom.container);

      assert.equal(callsB.some(call => call.cursor === 'A-page2'), false);
      // Dispatch that navigation's hashchange WITHOUT rewriting the hash: re-writing it
      // here would mask the regression, because the pre-fix switch effect deleted the
      // incoming cursor from the URL and a helper that re-sets it would restore it.
      await act(async () => {
        dom.window.dispatchEvent(new dom.window.HashChangeEvent('hashchange'));
        await Promise.resolve();
      });

      // The valid deep link survives: B-page2 is preserved in the hash.
      assert.equal(parseHashState(dom.window.location.hash)['runs.cursor'], 'B-page2');
      // B loads its page 2, not its first page.
      assert.equal(callsB.at(-1)?.cursor, 'B-page2');
      // The outgoing Application's token never crosses over.
      assert.equal(callsB.some(call => call.cursor === 'A-page2'), false);
      // A's last recorded cursor is unchanged.
      assert.equal(callsA.at(-1)?.cursor, 'A-page2');
    } finally {
      dom.cleanup();
    }
  });
}

test('reverse host ordering keeps the incoming Application\'s owner-less cursor', async () => {
  const dom = installDom('#argoflow:runs.source=Archive&argoflow:runs.cursor=A-page2');
  const callsA = [];
  const callsB = [];
  const page = cursor => ({
    rows: [], excluded: [], pageSize: 25, source: 'Archive', cursor, state: 'empty',
    capability: {live: 'available', archive: {state: 'available'}}
  });
  const archiveA = {capability: {state: 'available'}, fetchPage: async request => { callsA.push(request); return page(request.cursor); }};
  const archiveB = {capability: {state: 'available'}, fetchPage: async request => { callsB.push(request); return page(request.cursor); }};
  const applicationA = {metadata: {uid: 'app-a', namespace: 'argocd', name: 'a'}};
  const applicationB = {metadata: {uid: 'app-b', namespace: 'argocd', name: 'b'}};

  try {
    await render(React.createElement(ApplicationWorkflowsView, {application: applicationA, archive: archiveA, tree: {nodes: []}}), dom.container);
    assert.equal(callsA.at(-1)?.cursor, 'A-page2');

    // The host writes the incoming Application's cursor WITHOUT an owner and flushes the
    // navigation while A is still rendered. A bare dispatch is required: navigate() rewrites
    // the hash, which would mask whether the still-rendered Application adopted the token.
    dom.window.history.replaceState(null, '', '#argoflow:runs.source=Archive&argoflow:runs.cursor=B-page2');
    await act(async () => {
      dom.window.dispatchEvent(new dom.window.HashChangeEvent('hashchange'));
      await Promise.resolve();
    });

    // A does not adopt an owner-less token that is not attributable to it: it keeps the page
    // it already held, so no new request is asserted — only that its last cursor is unchanged.
    assert.equal(callsA.at(-1)?.cursor, 'A-page2');
    // The token survives in the URL, left for the Application it belongs to.
    assert.equal(parseHashState(dom.window.location.hash)['runs.cursor'], 'B-page2');

    // Only now does the host render application B with its own archive.
    await render(React.createElement(ApplicationWorkflowsView, {application: applicationB, archive: archiveB, tree: {nodes: []}}), dom.container);

    // The switch labels the owner-less incoming token, so the link survives and is attributed.
    assert.equal(parseHashState(dom.window.location.hash)['runs.cursor'], 'B-page2');
    assert.equal(parseHashState(dom.window.location.hash)['runs.cursor.owner'], 'app-b');
    assert.equal(callsB.at(-1)?.cursor, 'B-page2');
    // Neither Application may use the other's token.
    assert.equal(callsB.some(call => call.cursor === 'A-page2'), false);
    assert.equal(callsA.some(call => call.cursor === 'B-page2'), false);
  } finally {
    dom.cleanup();
  }
});

test('failed workflow links, boundary controls and safe copy work together', async () => {
  const dom = installDom();
  try {
    dom.window.argoFlowWorkflowsBaseUrl = 'https://ops.example/argo';
    let copied;
    Object.defineProperty(dom.window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
    const run = {metadata: workflow.metadata, status: {phase: 'Failed', nodes: {
      root: {type: 'DAG', children: ['retry']},
      retry: {type: 'Retry', boundaryID: 'root', children: ['first', 'last']},
      first: {type: 'Pod', boundaryID: 'root', phase: 'Failed', finishedAt: '2026-05-01T00:00:00Z', message: 'sensitive'},
      last: {type: 'Pod', boundaryID: 'root', phase: 'Error', finishedAt: '2026-05-01T00:01:00Z'}
    }}};
    await render(React.createElement(WorkflowWorkspace, {workflow: run, podHref: n => '/logs/' + n.id}), dom.container);
    const find = selector => dom.container.querySelector(selector);
    assert.equal(find('.wf-triage a').getAttribute('href'), '/logs/first');
    assert.equal(find('.wf-triage a[target]').href, 'https://ops.example/argo/workflows/workflows/demo');
    assert.equal(dom.container.querySelectorAll('g[data-path=true]').length, 3);
    assert.match(find('g[data-failure=true]').textContent, /Try 1\/2/);
    const select = find('select[aria-label="Toggle workflow boundary"]');
    act(() => {
      select.value = 'root';
      select.dispatchEvent(new dom.window.Event('change', {bubbles: true}));
    });
    assert.equal(dom.container.querySelectorAll('g[role=button]').length, 1);
    const click = text => [...dom.container.querySelectorAll('button')].find(b => b.textContent.includes(text)).click();
    act(() => { click('Expand all'); click('Earliest recorded failure'); });
    assert.equal(find('.wf-node-details h4').textContent, 'first');
    await act(async () => { click('Copy diagnostics'); });
    assert.equal(JSON.parse(copied).failedOrError, 2);
    assert.doesNotMatch(copied, /sensitive|first|demo/);
  } finally { dom.cleanup(); }
});

test('timeline deep links, filters and scrolls to the last of 5,000 nodes with bounded rows', async () => {
  const dom = installDom('#argoflow:run.view=timeline');
  try {
    const nodes = Object.fromEntries(Array.from({length: 5000}, (_, i) => ['n' + i, {
      phase: i === 42 ? 'Error' : 'Succeeded', startedAt: '2026-01-01T00:00:00Z', finishedAt: '2026-01-01T00:01:00Z'
    }]));
    await render(React.createElement(WorkflowWorkspace, {workflow: {status: {nodes}}}), dom.container);
    const rows = () => dom.container.querySelectorAll('.wf-time-row');
    const port = dom.container.querySelector('[aria-label="Workflow timeline"]');
    assert.equal(pressed(dom.container, 'Timeline'), true);
    assert.ok(rows().length <= 16);
    act(() => {
      port.scrollTop = 4989 * 38;
      port.dispatchEvent(new dom.window.Event('scroll'));
    });
    assert.match(rows()[rows().length - 1].textContent, /n4999/);
    await render(React.createElement(WorkflowWorkspace, {workflow: {status: {nodes: {...nodes}}}}), dom.container);
    assert.match(rows()[rows().length - 1].textContent, /n4999/);
    await navigate(dom, '#argoflow:run.view=timeline&argoflow:run.phases=Error');
    assert.equal(rows().length, 1);
    assert.equal(dom.container.querySelector('[aria-label="Workflow timeline"]').scrollTop, 0);
    act(() => { rows()[0].click(); });
    assert.equal(parseHashState(dom.window.location.hash)['run.node'], 'n42');
  } finally { dom.cleanup(); }
});
