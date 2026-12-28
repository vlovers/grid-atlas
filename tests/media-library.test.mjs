import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { mediaFingerprint } from '../apps/web/src/components/media/registry.ts';
import { LIBRARY_PAGE, libraryPage, mediaFor, publishedMedia, readLibraryFilter } from '../apps/web/src/components/media/library.ts';

const day = '2026-12-01';
/** Synthetic records: invented people, places and rights, only to exercise the gate. */
function asset(id, subject, year, change = {}, reviewed = true) {
  const row = { id, subject, kind: 'photograph', ai_generated: false, historical_context: { year, description: 'Synthetic context', source_url: 'https://example.org/context' },
    source_url: 'https://example.org/source', file_page_url: 'https://example.org/file', creator: 'Synthetic author', attribution: 'Synthetic author', license: { identifier: 'CC-BY-4.0', url: 'https://creativecommons.org/licenses/by/4.0/', restrictions: [] },
    image: { mime: 'image/jpeg', width: 1600, height: 1000 }, status: 'verified', review: null, delivery: { local_path: `/media/${id}.jpg`, remote_url: null }, source_revision: '1', inspected_on: '2026-11-01', content_sha256: 'a'.repeat(64),
    modifications: 'Resized', rights_note: 'Synthetic', alt: { uk: 'Опис', en: 'Alt' }, caption: { uk: 'Підпис', en: 'Caption' }, layout: null, ...change };
  if (reviewed) row.review = { actor: 'human', reviewer: 'Synthetic reviewer', reviewed_on: '2026-11-02', note: 'Checked', payload_sha256: mediaFingerprint(row) };
  return row;
}
const race = { type: 'race', id: '453' }, driver = { type: 'driver', id: 'synthetic-driver' };

test('the library shows only pictures approved by a person with complete rights', () => {
  const good = asset('good', race, 1988);
  assert.deepEqual(publishedMedia([good], day).map(a => a.id), ['good']);
  assert.deepEqual(publishedMedia([asset('no-review', race, 1988, {}, false)], day), []);
  assert.deepEqual(publishedMedia([asset('candidate', race, 1988, { status: 'candidate' })], day), []);
  assert.deepEqual(publishedMedia([asset('withdrawn', race, 1988, { status: 'withdrawn' })], day), []);
  assert.deepEqual(publishedMedia([asset('no-author', race, 1988, { creator: null })], day), []);
  assert.deepEqual(publishedMedia([{ ...good, caption: { uk: 'Змінено', en: 'Changed' } }], day), [], 'a change after the review closes the picture');
  assert.deepEqual(publishedMedia([good, good], day), [], 'an ambiguous id is not shown');
  assert.deepEqual(publishedMedia([asset('drawing', driver, 1988, { kind: 'car-illustration' })], day), [], 'an illustration is not a portrait');
});

test('filters, order and pages are bounded; undated pictures stand last', () => {
  const rows = [asset('undated', driver, null), asset('b', race, 1991), asset('a', driver, 1988), ...Array.from({ length: LIBRARY_PAGE }, (_, i) => asset(`many-${String(i).padStart(2, '0')}`, race, 1970))];
  const all = libraryPage(rows, {});
  assert.equal(all.total, LIBRARY_PAGE + 3); assert.equal(all.pages, 2); assert.equal(all.items.length, LIBRARY_PAGE);
  assert.deepEqual(libraryPage(rows, { page: 99 }).items.map(a => a.id), ['a', 'b', 'undated']);
  assert.deepEqual(libraryPage(rows, { type: 'driver', decade: 1980 }).items.map(a => a.id), ['a']);
  assert.deepEqual(all.decades, [1970, 1980, 1990]);
  assert.deepEqual(readLibraryFilter({ type: 'driver', decade: '1980', page: '2' }), { type: 'driver', decade: 1980, page: 2 });
  assert.deepEqual(readLibraryFilter({ type: 'season', decade: '1985', page: '0', x: ['1'] }), {});
});

test('a story takes the pictures of its races first and then of its people', () => {
  const rows = [asset('person', driver, 1988), asset('moment', race, 1988), asset('other', { type: 'race', id: '9' }, 1988)];
  assert.deepEqual(mediaFor([race, driver], rows, day).map(a => a.id), ['moment', 'person']);
});

test('the public library is closed to search while it is empty and never reads candidates', () => {
  const page = readFileSync('apps/web/src/app/[locale]/media/page.tsx', 'utf8'), library = readFileSync('apps/web/src/components/media/library.ts', 'utf8');
  assert.match(page, /routeMetadata\(locale, '\/media', !open\)/);
  assert.doesNotMatch(page + library, /candidates\.json|docs\/media/);
  assert.match(readFileSync('apps/web/src/lib/sitemap.ts', 'utf8'), /if \(publishedMedia\(\)\.length\) paths\.add\('\/media'\)/);
});
