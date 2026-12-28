import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { readCornerBundle } from '../apps/web/src/components/editorial/circuit-corner-bundle.ts';
import { sha256 } from '../packages/editorial-policy/src/index.ts';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const dir = 'apps/web/src/components/editorial/circuit-corners/', base = 'docs/editorial/circuit-corners/';
const ids = json(`${dir}index.json`), bundles = ids.map(id => json(`${dir}${id}.json`));
const structures = readdirSync(`${base}layouts`).map(f => json(`${base}layouts/${f}`));
const artwork = new Map(json('apps/web/src/components/circuit-layout-manifest.json').map(a => [a.layout_id, a]));
const facts = json(`${base}archive/f1db-v2026.17.0-corner-facts.json`);

test('the corner bundles are what the ingest writes from checked dossiers', () => {
  execFileSync('python3', ['scripts/ingest-corner-content.py', '--check'], { stdio: 'pipe' });
  assert.deepEqual(readdirSync(dir).filter(f => f !== 'index.json').sort(), ids.map(id => `${id}.json`).sort());
});

test('every marked corner stands on an outline of its own circuit', () => {
  for (const s of structures) for (const c of s.corners) {
    assert.ok(Object.keys(c.at).length, `${s.circuit_id} ${c.key}: no layout`);
    for (const [layout, spot] of Object.entries(c.at)) {
      assert.ok(layout.startsWith(`${s.circuit_id}-`) && artwork.has(layout) && existsSync(`apps/web/public${artwork.get(layout).path}`), layout);
      assert.ok(spot.points.every(([x, y]) => x >= 0 && x <= 500 && y >= 0 && y <= 500), `${layout} ${c.key}`);
    }
  }
});

test('turn numbers appear only for the layout of a dated map, complete and in lap order', () => {
  for (const s of structures) {
    const layouts = [...new Set(s.corners.flatMap(c => Object.keys(c.at)))];
    for (const layout of layouts) {
      const numbers = s.corners.flatMap(c => c.at[layout]?.numbers ?? []), map = s.numbering[layout];
      if (!map) { assert.deepEqual(numbers, [], layout); continue; }
      assert.ok(map.source.startsWith('https://') && Number.isInteger(map.year), layout);
      assert.deepEqual(numbers, numbers.map((_, i) => i + 1), layout);
    }
  }
});

test('every published circuit reads back, shows all its layouts and links only races of the shown layout', () => {
  for (const b of bundles) {
    assert.ok(readCornerBundle(b, b.circuit_id), b.circuit_id);
    assert.deepEqual(b.layouts.map(l => l.id).sort(), [...new Set(structures.find(s => s.circuit_id === b.circuit_id).corners.flatMap(c => Object.keys(c.at)))].sort());
    for (const l of b.layouts) for (const c of l.corners) for (const { race } of c.parts) if (race) assert.equal(facts.layout_of[race.key], l.id, `${l.id} ${c.key} ${race.key}`);
  }
});

test('a number leaking to an undated layout, a changed text and a foreign circuit are refused', () => {
  const [bundle] = bundles; if (!bundle) return;
  const sign = b => { const { edition, ...text } = b; edition.content_sha256 = sha256(JSON.stringify(text)); return b; };
  const change = (edit, signed = true) => { const copy = structuredClone(bundle); edit(copy); return readCornerBundle(signed ? sign(copy) : copy, bundle.circuit_id); };
  assert.ok(change(() => {}));
  const old = bundle.layouts.findIndex(l => !l.numbering), named = bundle.layouts.findIndex(l => l.numbering);
  if (old >= 0) assert.equal(change(b => { b.layouts[old].corners[0].numbers = [1]; }), null);
  if (named >= 0) assert.equal(change(b => { b.layouts[named].numbering = null; }), null);
  assert.equal(change(b => { b.research_limitations += '.'; }, false), null);
  assert.equal(readCornerBundle(bundle, 'somewhere-else'), null);
});
