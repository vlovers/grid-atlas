import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const home = readFileSync('apps/web/src/app/[locale]/page.tsx', 'utf8');
const scale = readFileSync('apps/web/src/components/home/scale-data.ts', 'utf8');
const map = readFileSync('apps/web/src/components/home/circuit-map.tsx', 'utf8');
const css = readFileSync('apps/web/src/components/home/home.module.css', 'utf8');
const outline = readFileSync('apps/web/src/components/kit/outline.tsx', 'utf8');
const manifest = JSON.parse(readFileSync('apps/web/src/components/circuit-layout-manifest.json', 'utf8'));

test('home circuit illustrations require the exact archived layout identities', () => {
  // A line is drawn only for a layout id the archive reports, and only when the rights registry holds that file.
  assert.match(outline, /layout && CIRCUIT_ARTWORK\.has\(layout\) \? .* : null/);
  assert.match(home, /outlinePath\(c\.last_layout\?\.id\) \? c\.last_layout!\.id : null/);
  assert.match(scale, /Boolean\(id && outlinePath\(id\)\)/);
  assert.match(home, /<Outline layout=\{x\.race\.external_layout_id\}/);
  assert.match(map, /current\.layout && paths\[current\.layout\] &&/);
  assert.doesNotMatch(home + map, /circuit-outline-paths\.json/);
});

test('home imagery preserves author license and readable circuit names', () => {
  // Author, licence and changes come from the one shared attribution (tests/circuit-outline-rights.test.mjs).
  assert.match(outline, /<CircuitOutlineCredit source=\{first\.source_url\}/);
  assert.match(home, /<OutlineCredit layouts=/);
  assert.match(map, /href=\{`\/circuits\/\$\{current\.id\}`\}>\{current\.name\}/);
  assert.match(map, /<label>[\s\S]*<select/, 'every circuit can be chosen without pointing at the map');
  assert.match(map, /Natural Earth/);
  assert.match(css, /fill: var\(--ink\)/, 'the map follows the theme');
  assert.ok(manifest.length >= 150, 'Expected pinned historical circuit outlines');
});
