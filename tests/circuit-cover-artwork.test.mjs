import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const file = path => readFileSync(new URL(path, root), 'utf8');
const manifest = JSON.parse(file('apps/web/src/components/circuit-layout-manifest.json'));

test('all cover options originate in the pinned licensed local SVG manifest', () => {
  assert.ok(manifest.length >= 150);
  const ids = new Set();
  for (const asset of manifest) {
    assert.match(asset.layout_id, /^[a-z0-9-]+$/);
    assert.equal(ids.has(asset.layout_id), false, 'duplicate layout: ' + asset.layout_id);
    ids.add(asset.layout_id);
    assert.equal(asset.path, '/circuit-layouts/' + asset.layout_id + '.svg');
    assert.match(asset.source_url, /^https:\/\/github\.com\/f1db\/f1db\/blob\/v2026\.17\.0\/src\/assets\/circuits\/white-outline\/[a-z0-9-]+\.svg$/);
    assert.match(asset.source_git_blob_sha, /^[a-f0-9]{40}$/);
    assert.equal(asset.author, 'Jules Roy');
    assert.equal(asset.license, 'CC-BY-4.0');
    assert.ok(existsSync(new URL('apps/web/public' + asset.path, root)), 'missing local SVG: ' + asset.path);
  }
});

test('legacy artwork lookup stays identity-bound while circuit reader requires independent publication', () => {
  const source = file('apps/web/src/components/circuit-layout-registry.ts');
  assert.match(source, /CIRCUIT_ARTWORK\.get\(layout\.external_layout_id\)/);
  assert.match(source, /eligible\.find\(entry => entry\.layout\.effective\)/);
  assert.match(source, /\?\.artwork \?\? null/);
  const page = file('apps/web/src/components/editorial/circuit-production-page.tsx');
  assert.match(page, /readCircuitPublication\(circuit.external_id, layouts, readerEvents\)/);
  assert.match(page, /assets=\{publication\}/);
  assert.doesNotMatch(page, /selectCircuitCoverArtwork|CircuitCover|CircuitLayoutGallery|circuit-layout-manifest/);
});

test('every circuit cover has bilingual alt text, attribution and an honest state without an outline', () => {
  const cover = file('apps/web/src/components/circuit/layout-cover.tsx');
  assert.match(cover, /Контур траси/);
  assert.match(cover, /Circuit outline/);
  assert.match(cover, /role="img" aria-label=/);
  assert.match(cover, /layout\?\.d && <figure/, 'no outline, no figure: nothing is drawn in its place');
  assert.match(cover, /<figcaption>\{credit\}<\/figcaption>/);
  const credit = file('apps/web/src/components/circuit-outline-credit.tsx');
  assert.match(credit, /href=\{source\}/);
  assert.match(credit, /creativecommons\.org\/licenses\/by\/4\.0/);
  assert.match(credit, /noopener noreferrer/);
});

test('cover remains responsive and respects forced-color mode', () => {
  const css = file('apps/web/src/components/editorial/circuit-corner-map.module.css');
  assert.match(css, /@media ?\(max-width: ?\d+px\)/);
  assert.match(css, /@media ?\(forced-colors: ?active\)/);
});
