import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { mediaFingerprint } from '../apps/web/src/components/media/registry.ts';
import { readLibrary } from '../scripts/media_factory/library.mjs';
import { publicationPayload } from '../scripts/media_factory/publication.ts';

const base = 'docs/media/media-factory', library = readLibrary([`${base}/batch-500`, ...readdirSync(`${base}/library`).sort().map(part => `${base}/library/${part}`)]);

test('the library is whole: every record has its proof of rights and none is approved or delivered', () => {
  const { assets, entries } = library, proofs = new Set(entries.map(e => e.id));
  assert.equal(assets.length, 2753); assert.equal(proofs.size, 2753);
  for (const a of assets) {
    assert.ok(proofs.has(a.id), a.id); assert.equal(a.status, 'candidate'); assert.equal(a.review, null);
    assert.deepEqual(a.delivery, { local_path: null, remote_url: null });
  }
});

test('decisions of the reviewer stay valid: the signed fingerprint of every record is unchanged', () => {
  const web = new Map(library.entries.map(e => [e.id, e.web]));
  const prints = library.assets.map(a => `${a.id} ${mediaFingerprint(publicationPayload(a, web.get(a.id)))}`).sort();
  // Another value here voids decisions already made. Change it only together with a new review of the changed records.
  assert.equal(createHash('sha256').update(prints.join('\n')).digest('hex'), 'c409f7acad673c48eec90367df1ba878930c2746301224e2cba691f914158ddd');
});

test('no photograph of the library is in the repository, and the site does not read the library', () => {
  const files = execFileSync('git', ['ls-files', base, 'scripts/media_factory', 'apps/web/public'], { encoding: 'utf8' }).split('\n');
  assert.deepEqual(files.filter(f => /\.(jpe?g|png|webp|avif|tiff?|gif)$/i.test(f)), []);
  assert.equal(existsSync('apps/web/public/media'), false, 'nothing is published yet');
  assert.throws(() => execFileSync('git', ['grep', '-lE', 'media-factory|media_factory', '--', 'apps/web/src/**/*.ts', 'apps/web/src/**/*.tsx', 'apps/web/src/**/*.mjs', 'apps/api/src'], { encoding: 'utf8' }), 'neither the site nor the API mentions it');
});
