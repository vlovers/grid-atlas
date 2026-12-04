import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseMediaRegistry, selectMediaCollection } from '../apps/web/src/components/media/registry.ts';

const batch = JSON.parse(readFileSync('docs/media/batch-2026-12-research.json', 'utf8'));
const subjects = [...new Map(batch.assets.map(a => [`${a.subject.type}:${a.subject.id}`, a.subject])).values()];
const open = /^(CC0|CC BY(-SA)? [0-9.]+( de)?|Public domain)$/;

test('December research batch covers the priority subjects and parses under the candidate lane', () => {
  const parsed = parseMediaRegistry(batch, subjects, '2026-12-04', 'candidates');
  assert.equal(parsed.assets.length, 12);
  for (const id of ['ayrton-senna', 'ferrari', 'mclaren', 'mercedes', 'williams', 'monza']) assert.ok(subjects.some(s => s.id === id), id);
});

test('every record names creator, exact Commons page, open licence and revision, and stays unpublished', () => {
  for (const a of batch.assets) {
    assert.match(a.file_page_url, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    assert.ok(a.creator && !a.creator.includes('&amp;'), a.id);
    assert.match(a.license.identifier, open, a.id);
    assert.match(a.source_revision, /oldid=\d+; original SHA-1 [0-9a-f]{40}/);
    assert.equal(a.status, 'candidate'); assert.equal(a.review, null);
    assert.deepEqual(a.delivery, { local_path: null, remote_url: null });
    assert.equal(a.ai_generated, false);
    assert.deepEqual(selectMediaCollection([a], a.subject), []);
    if (a.license.identifier === 'Public domain') assert.ok(a.license.restrictions.some(r => /PD-Italy/.test(r)), a.id);
  }
});
