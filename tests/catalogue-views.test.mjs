import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { catalogueParams, PAGE_SIZE, pageHref, PICTURE_PAGE_SIZE } from '../apps/web/src/lib/catalogue.ts';

test('the view of a catalogue lives in its address and keeps search, filters, order and page', () => {
  const asked = catalogueParams({ q: 'senna', decade: '1980', achievement: 'champion', place: 'Brazil', sort: 'wins', view: 'list', page: '2' });
  assert.equal(asked.view, 'list');
  assert.deepEqual(asked.filters, { decade: '1980', achievement: 'champion', place: 'Brazil', sort: 'wins' }, 'the view is not a filter');
  assert.equal(pageHref('/drivers', asked.page, asked.q, asked.filters, asked.view), '/drivers?q=senna&decade=1980&achievement=champion&place=Brazil&sort=wins&view=list&page=2');
  assert.equal(catalogueParams({ view: 'anything' }).view, undefined);
  assert.equal(pageHref('/drivers', 1), '/drivers', 'the usual view has the usual address');
});

test('a page of pictures holds whole rows, a page of text holds a hundred', () => {
  for (const columns of [8, 6, 3, 2]) assert.equal(PICTURE_PAGE_SIZE % columns, 0);
  assert.deepEqual([catalogueParams({ page: '3' }, true)].map(p => [p.size, p.offset]), [[48, 96]]);
  assert.deepEqual([catalogueParams({ page: '3', view: 'list' }, true)].map(p => [p.size, p.offset]), [[PAGE_SIZE, 200]]);
  assert.equal(catalogueParams({ page: '3' }).offset, 200, 'circuits and other lists are unchanged');
});

test('photographs of a catalogue are credited, a missing one is neutral, and circuits keep their outlines', () => {
  const page = readFileSync('apps/web/src/components/catalogue.tsx', 'utf8'), face = readFileSync('apps/web/src/components/atlas/catalogue-face.tsx', 'utf8');
  assert.match(page, /data-testid="catalogue-credits"/); assert.match(page, /c\.asset\.creator/); assert.match(page, /rel="license noreferrer"/);
  assert.match(page, /photosOf\(\{ type: kind === 'drivers'/, 'only photographs that passed the registry');
  assert.match(page, /kind === 'circuits' && <Outline/); assert.match(page, /people && !view \? new Map/);
  assert.match(page, /name="view" value=\{view\}/, 'a new search keeps the view');
  assert.match(face, /if \(!asset\) return <span className=\{styles\.initials\} aria-hidden="true">/);
  assert.match(readFileSync('apps/web/src/i18n/metadata.ts', 'utf8'), /Boolean\(view\)/, 'the second view is not indexed twice');
});
