import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync, existsSync} from 'node:fs';
import {dirname, join} from 'node:path';
import test from 'node:test';

const read = path => readFileSync(path, 'utf8');
const readme = read('README.md');
const changelog = read('CHANGELOG.md');
const workflow = read('.github/workflows/ci-release.yml');
const current = changelog.match(/^## \[(v\d+\.\d+\.\d+)\]/m)?.[1];

test('installation examples and release evidence follow the latest stable release', () => {
  assert.ok(current, 'Expected a dated stable release heading in CHANGELOG.md');
  // CI checks out complete history. Local source archives and shallow clones can lack tags.
  if (process.env.GITHUB_ACTIONS === 'true') {
    const latest = execFileSync('git', ['tag', '--merged', 'HEAD', '--sort=-version:refname'], {encoding: 'utf8'})
      .split('\n').find(tag => /^v\d+\.\d+\.\d+$/.test(tag));
    if (latest) assert.equal(current, latest, 'Refresh CHANGELOG.md from GitHub Releases');
  }
  const pins = [...readme.matchAll(/(?:image: ghcr\.io\/nickmaccarthy\/argoflow:|releases\/download\/|^tag=)(v[\d.]+)/gm)];
  assert.ok(pins.length >= 5, 'Expected both image examples, both archive URLs and the verification tag');
  for (const [, tag] of pins) assert.equal(tag, current, 'Stale README release example');
  assert.ok(readme.includes('(docs/release-evidence-' + current.slice(1) + '.md)'));
  assert.ok(changelog.includes('/releases/tag/' + current + ')'));
});

test('compatibility table and badge reflect the CI install matrix', () => {
  const matrix = workflow.match(/^ +argocd: \[(.+)\]/m)?.[1];
  assert.ok(matrix, 'Cannot find the Argo CD matrix');
  const versions = matrix.match(/\d+\.\d+\.\d+/g);
  const workflows = workflow.match(/^ +version=v([\d.]+)$/m)?.[1];
  const events = workflow.match(/argo-events\/v([\d.]+)\/manifests/)?.[1];
  assert.ok(versions && workflows && events, 'Cannot find pinned CI versions');
  const rows = [...readme.matchAll(/^\| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \|/gm)];
  assert.deepEqual(rows.map(row => row.slice(1)), versions.map(v => [v, workflows, events]));
  assert.ok(readme.includes('Tested with Argo CD ' + versions.join(' and ')));
  assert.ok(readme.includes('Argo%20CD-' + versions.join('%20%7C%20') + '-'));
});

test('operator docs, screenshots and agent instructions have working local links', () => {
  const evidence = 'docs/release-evidence-' + current.slice(1) + '.md';
  for (const file of ['README.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'SECURITY.md', 'AGENTS.md', evidence]) {
    for (const [, href] of read(file).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^https?:/.test(href)) continue;
      const [path, anchor] = href.split('#');
      const target = path ? join(dirname(file), path) : file;
      assert.ok(existsSync(target), file + ' links to missing ' + target);
      if (anchor) {
        const ids = [...read(target).matchAll(/^#+ (.+)$/gm)].map(([, title]) =>
          title.toLowerCase().replace(/[^\w -]/g, '').replaceAll(' ', '-'));
        assert.ok(ids.includes(anchor), file + ' links to missing heading ' + href);
      }
    }
  }
  assert.ok(read('AGENTS.md').includes('(.agents/rule)'));
});
