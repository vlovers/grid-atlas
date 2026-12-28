import assert from 'node:assert/strict';
import test from 'node:test';
import { mediaFingerprint, parseMediaRegistry } from '../apps/web/src/components/media/registry.ts';
import { approvedAssets, publicationPayload, SEPARATE_CHECKS } from '../scripts/media_factory/publication.ts';

// synthetic record: no real photograph, no real reviewer
const text = { uk: 'Синтетичний запис для тесту', en: 'Synthetic record for a test' };
const candidate = { id: 'synthetic-one', subject: { type: 'driver', id: 'synthetic' }, kind: 'photograph', ai_generated: false,
  historical_context: { year: 1965, description: 'Synthetic', source_url: 'https://example.org/a' }, source_url: 'https://example.org/a', file_page_url: 'https://example.org/a',
  creator: 'Synthetic', attribution: 'Synthetic', license: { identifier: 'CC0 1.0', url: 'https://example.org/l', restrictions: [] },
  image: { mime: 'image/jpeg', width: 2000, height: 1000 }, status: 'candidate', review: null, delivery: { local_path: null, remote_url: null },
  source_revision: 'r', inspected_on: '2026-12-28', content_sha256: 'a'.repeat(64), modifications: 'resized', rights_note: 'note', alt: text, caption: text, layout: null };
const web = { 'synthetic-one': { sha256: 'b'.repeat(64), width: 1600, height: 800, bytes: 1 } };
const fingerprint = mediaFingerprint(publicationPayload(candidate, web['synthetic-one']));
const none = { 'synthetic-one': [] };
const decide = change => ({ reviewer: 'Synthetic Reviewer', reviewed_on: '2026-12-29', decisions: { 'synthetic-one': { verdict: 'approve', note: 'synthetic reason', fingerprint, evidence_reviewed: true, batch: null, resolved: [], ...change } } });

test('an approval by a named person becomes a valid public record', () => {
  const assets = approvedAssets([candidate], web, decide({}), none);
  const registry = parseMediaRegistry({ schema_version: 2, lane: 'publication', assets }, [candidate.subject], '2026-12-29', 'publication');
  assert.equal(registry.assets[0].status, 'verified');
  assert.equal(registry.assets[0].delivery.local_path, '/media/driver/synthetic-one.webp');
});

test('nothing passes without a person, a reason, or the exact record that was reviewed', () => {
  assert.throws(() => approvedAssets([candidate], web, { ...decide({}), reviewer: ' ' }, none), /named reviewer/);
  assert.throws(() => approvedAssets([candidate], web, decide({ note: '' }), none), /needs a reason/);
  assert.throws(() => approvedAssets([{ ...candidate, creator: 'Someone else' }], web, decide({}), none), /changed after it was reviewed/);
  assert.deepEqual(approvedAssets([candidate], web, decide({ verdict: 'reject', note: '' }), none), []);
  assert.deepEqual(approvedAssets([candidate], web, { ...decide({}), decisions: {} }, none), []);
});

test('a group decision needs the proof of every picture and never closes a separate check', () => {
  const approve = (change, checks) => approvedAssets([candidate], web, decide(change), { 'synthetic-one': checks });
  assert.equal(approve({ batch: 'g1' }, []).length, 1);
  assert.throws(() => approve({ batch: 'g1', evidence_reviewed: false }, []), /proof of the rights was not opened/);
  for (const check of SEPARATE_CHECKS) {
    assert.throws(() => approve({ batch: 'g1', resolved: [check] }, [check]), /cannot be approved in a group/);
    assert.throws(() => approve({}, [check]), /open checks/);
    assert.equal(approve({ resolved: [check] }, [check]).length, 1);
  }
  assert.throws(() => approvedAssets([candidate], web, decide({}), {}), /separate checks is missing/);
});
