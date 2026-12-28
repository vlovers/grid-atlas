import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CIRCUIT_ARTWORK, confirmedOutlines } from '../apps/web/src/components/circuit-layout-registry.ts';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const manifest = json('apps/web/src/components/circuit-layout-manifest.json'), rights = json('apps/web/src/components/circuit-outline-rights.json');

test('the owner decision names its scope, and every shown outline has both proofs of origin', () => {
  assert.equal(rights.decision.decided_by, 'project owner');
  assert.match(rights.decision.scope, /only; not photographs, logos or any other media/);
  assert.equal(CIRCUIT_ARTWORK.size, manifest.length);
  for (const [id, asset] of CIRCUIT_ARTWORK) {
    assert.equal(rights.files[id].git_blob_sha, asset.source_git_blob_sha, id);
    assert.ok(rights.files[id].shape_overlap >= .95, id);
  }
});

test('an outline without confirmed origin stays hidden, whatever the reason', () => {
  const id = 'monaco-6', shown = edit => { const m = structuredClone(manifest), r = structuredClone(rights); edit(m.find(a => a.layout_id === id), r); return confirmedOutlines(m, r); };
  assert.ok(shown(() => {}).has(id));
  assert.equal(shown((_, r) => { delete r.files[id]; }).has(id), false);
  assert.equal(shown((_, r) => { r.files[id].git_blob_sha = '0'.repeat(40); }).has(id), false);
  assert.equal(shown((_, r) => { r.files[id].shape_overlap = .4; }).has(id), false);
  assert.equal(shown((_, r) => { r.files[id].shape_overlap = null; }).has(id), false);
  assert.equal(shown(a => { a.license = 'CC-BY-SA-4.0'; }).has(id), false);
  assert.equal(shown(a => { a.author = 'Somebody else'; }).has(id), false);
  assert.equal(shown(a => { a.path = '/media/photo.jpg'; }).has(id), false);
  assert.equal(shown((_, r) => { r.decision.status = 'withdrawn'; }).size, 0);
});

test('no page reaches the outlines or credits them past the one registry and the one attribution', () => {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'apps/web/src'], { encoding: 'utf8' }).split('\n').filter(f => /\.tsx?$/.test(f) && !f.includes('/preview/'));
  const holding = text => files.filter(f => readFileSync(f, 'utf8').includes(text));
  assert.deepEqual(holding('circuit-layout-manifest.json'), ['apps/web/src/components/circuit-layout-registry.ts']);
  assert.deepEqual(holding('/circuit-layouts/'), ['apps/web/src/components/circuit-layout-registry.ts']);
  const credit = readFileSync('apps/web/src/components/circuit-outline-credit.tsx', 'utf8');
  for (const part of [rights.author, rights.license_url, rights.origin.repository, 'interactive markers, numbering, styling', 'інтерактивні маркери, нумерація, оформлення']) assert.ok(credit.includes(part), part);
});
