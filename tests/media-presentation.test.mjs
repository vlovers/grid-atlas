import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { contemporary, racePhotos, seasonPhotos, storyPhotos, takenAt, takePhoto } from '../apps/web/src/components/media/choose.ts';
import { FRAMES } from '../apps/web/src/components/media/frames.ts';
import { validateRenditions } from '../apps/web/src/components/media/local-file.mjs';
import { filesOf, NO_PRESENTATION, parsePresentation, parseRenditions, presentationOf } from '../apps/web/src/components/media/presentation.ts';
import { mediaFingerprint, selectMediaCollection } from '../apps/web/src/components/media/registry.ts';
import { auditPublicMedia } from '../scripts/validate-media-registry.mjs';

const day = '2026-12-01', sha = value => createHash('sha256').update(value).digest('hex');
/** Synthetic records: invented people, races and rights, only to exercise the choice. */
function asset(id, type, subject, year, change = {}) {
  const row = { id, subject: { type, id: subject }, kind: 'photograph', ai_generated: false, historical_context: { year, description: 'Synthetic context', source_url: 'https://example.org/context' },
    source_url: 'https://example.org/source', file_page_url: 'https://example.org/file', creator: 'Synthetic author', attribution: 'Synthetic author', license: { identifier: 'CC-BY-4.0', url: 'https://creativecommons.org/licenses/by/4.0/', restrictions: [] },
    image: { mime: 'image/webp', width: 1600, height: 1000 }, status: 'verified', review: null, delivery: { local_path: `/media/${type}/${id}.webp`, remote_url: null }, source_revision: '1', inspected_on: '2026-11-01', content_sha256: sha(id),
    modifications: 'Resized', rights_note: 'Synthetic', alt: { uk: 'Опис', en: 'Alt' }, caption: { uk: 'Підпис', en: 'Caption' }, layout: null, ...change };
  row.review = { actor: 'human', reviewer: 'Synthetic reviewer', reviewed_on: '2026-11-02', note: 'Checked', payload_sha256: mediaFingerprint(row) };
  return row;
}
const look = table => id => ({ ...NO_PRESENTATION, ...table[id] });
const ids = list => list.map(a => a.id);

test('display data never touches what a person signed and cannot open a picture', () => {
  const registry = readFileSync('apps/web/src/components/media/registry.ts', 'utf8'), a = asset('signed', 'driver', 'one', 1960);
  assert.doesNotMatch(registry, /rendition|focus|from '\.\/presentation/);
  assert.equal(mediaFingerprint(a), a.review.payload_sha256);
  assert.notEqual(mediaFingerprint({ ...a, focus: [0, 0] }), a.review.payload_sha256, 'inside the record it would void every signature');
  const unsigned = { ...a, review: null }, candidate = { ...a, status: 'candidate' };
  for (const closed of [unsigned, candidate]) assert.deepEqual(selectMediaCollection([closed], a.subject, day), []);
  assert.deepEqual(presentationOf('unknown'), NO_PRESENTATION, 'without a record the site still works');
});

test('the stored display files are valid, and a damaged one stops the build', () => {
  for (const [name, parse] of [['presentation', parsePresentation], ['renditions', parseRenditions]]) assert.deepEqual(parse(JSON.parse(readFileSync(`apps/web/src/components/media/${name}.json`, 'utf8'))), {}, `${name} stays empty until photographs are approved`);
  const good = { focus: [.5, .2], people: ['one'], races: ['470'], picture: 'period_race' }, wrap = record => ({ schema_version: 1, records: { a: record } });
  assert.deepEqual(parsePresentation(wrap(good)), { a: good });
  for (const bad of [{ ...good, focus: [1.2, 0] }, { ...good, focus: [.5] }, { ...good, picture: 'race' }, { ...good, people: ['One Name'] }, { ...good, approved: true }, null]) assert.throws(() => parsePresentation(wrap(bad)));
  const file = { path: '/media/w480/driver/a.webp', type: 'image/webp', width: 480, height: 300, sha256: sha('x') };
  assert.ok(parseRenditions(wrap({ source_sha256: sha('a'), files: [file] })));
  for (const bad of [{ ...file, path: '/media/driver/a.webp' }, { ...file, path: '/media/w480/driver/b.webp' }, { ...file, type: 'image/avif' }, { ...file, path: '/media/w480/driver/../a.webp' }, { ...file, sha256: 'x' }]) assert.throws(() => parseRenditions(wrap({ source_sha256: sha('a'), files: [bad] })));
});

test('sizes of another file, another shape or a larger width are ignored', () => {
  const a = asset('a', 'driver', 'one', 1960), file = (width, height) => ({ path: `/media/w${width}/driver/a.webp`, type: 'image/webp', width, height, sha256: sha('x') });
  const use = (source, files) => filesOf(a, { a: { source_sha256: source, files } }).map(f => f.width);
  assert.deepEqual(use(a.content_sha256, [file(960, 600), file(480, 300)]), [480, 960]);
  assert.deepEqual(use(sha('other'), [file(480, 300)]), []);
  assert.deepEqual(use(a.content_sha256, [file(480, 480), file(2560, 1600)]), []);
});

test('files on disk: sizes are allowed only for a published photograph with the recorded bytes', () => {
  const root = mkdtempSync(join(tmpdir(), 'grid-atlas-sizes-'));
  try {
    mkdirSync(join(root, 'media/w480/driver'), { recursive: true }); writeFileSync(join(root, 'media/w480/driver/a.webp'), 'small');
    const a = asset('a', 'driver', 'one', 1960), record = { source_sha256: a.content_sha256, files: [{ path: '/media/w480/driver/a.webp', sha256: sha('small') }] };
    assert.deepEqual(validateRenditions(a, record, root), ['/media/w480/driver/a.webp']);
    assert.throws(() => validateRenditions({ ...a, status: 'withdrawn' }, record, root), /not published/);
    assert.throws(() => validateRenditions(a, { ...record, source_sha256: sha('old') }, root), /another file/);
    assert.throws(() => validateRenditions(a, { ...record, files: [{ ...record.files[0], sha256: sha('changed') }] }, root), /checksum/);
    assert.throws(() => auditPublicMedia([], root), /unregistered/);
    assert.throws(() => auditPublicMedia([], root, { a: record }), /not published/);
  } finally { rmSync(root, { recursive: true }); }
});

test('a race shows its own photographs, then those taken there, never another race or a later show', () => {
  const table = { car: { races: ['470'], picture: 'period_race' }, other: { races: ['471'], picture: 'period_race' }, museum: { races: ['470'], picture: 'exhibit' } };
  const rows = [asset('car', 'constructor', 'team', 1989), asset('other', 'driver', 'one', 1989), asset('museum', 'constructor', 'team', 2019)];
  assert.deepEqual(ids(racePhotos(rows, '470', day, look(table))), ['car']);
  assert.deepEqual(ids(racePhotos([...rows, asset('own', 'race', '470', 1989)], '470', day, look(table))), ['own']);
  assert.deepEqual(ids(racePhotos(rows, '999', day, look(table))), []);
  assert.equal(contemporary(rows[2], look(table)), false); assert.equal(takenAt(rows[0], '470', look(table)), true);
});

test('a page takes a photograph once, and only from its own year', () => {
  const rows = [asset('a', 'driver', 'one', 1960), asset('b', 'driver', 'one', 1961), asset('late', 'driver', 'one', 1960)], see = look({ late: { picture: 'after_career' } }), used = new Set(), year = y => [a => a.historical_context.year === y];
  assert.equal(takePhoto(rows, used, year(1960), see)?.id, 'a');
  assert.equal(takePhoto(rows, used, year(1960), see), undefined, 'neither twice nor from after the career');
  assert.equal(takePhoto(rows, used, year(1975), see), undefined);
});

test('a season opens with its champion and never with another year', () => {
  const rows = [asset('start', 'race', '1', 1975), asset('group', 'race', '2', 1975), asset('champion', 'race', '2', 1975), asset('next', 'race', '3', 1976), asset('portrait', 'driver', 'champ', 1975)];
  const see = look({ group: { people: ['one', 'two', 'champ'], races: ['2'] }, champion: { people: ['champ'], races: ['2'] } });
  assert.equal(seasonPhotos(rows, 1975, 'champ', see).cover?.id, 'champion');
  assert.equal(seasonPhotos(rows, 1975, null, see).cover?.id, 'start');
  assert.deepEqual(ids(seasonPhotos(rows, 1975, null, see).all), ['start', 'group', 'champion']);
  assert.equal(seasonPhotos(rows, 1950, null, see).cover, undefined);
});

test('a story of one race opens only with that race; its text may add named context of the same year', () => {
  const story = { people: ['hero', 'rival'], races: ['1034'], years: [2020] }, there = { races: ['1034'], people: ['somebody'], picture: 'period_race' };
  const see = look({ own: { people: ['hero'], races: ['1034'], picture: 'period_race' }, own2: { people: ['hero'], races: ['1034'], picture: 'period_race' }, a: { people: ['hero'], races: ['1027'], picture: 'period_race' }, b: { people: ['rival'], races: ['1028'], picture: 'period_race' }, c: { people: ['hero'], races: ['1029'], picture: 'period_race' },
    testing: { people: ['hero'], picture: 'period' }, old: { people: ['hero'], races: ['1050'], picture: 'period_race' }, portrait: there, view: there });
  const driver = (id, year = 2020) => asset(id, 'driver', id === 'portrait' ? 'somebody' : 'hero', year), pick = (list, s = story) => { const { cover, text } = storyPhotos(list, s, see); return [cover?.id, ids(text)]; };
  assert.deepEqual(pick([driver('a')]), [undefined, ['a']], 'another race never opens the story, but may stand in the text');
  assert.deepEqual(pick([driver('a'), driver('b'), driver('c')])[1].length, 2, 'context stays context: two photographs at most');
  assert.deepEqual(pick([asset('start', 'race', '1034', 2020), asset('start2', 'race', '1034', 2020), asset('start3', 'race', '1034', 2020), driver('a')]), ['start', ['start2', 'start3']], 'the race itself is enough');
  assert.deepEqual(pick([driver('testing'), driver('old', 2021)]), [undefined, []], 'neither a test nor another year');
  assert.deepEqual(pick([driver('a'), driver('own2'), driver('own')]), ['own2', ['a']], 'its own race first; equals keep the order of the registry, one frame of a moment');
  assert.deepEqual(pick([driver('portrait'), asset('view', 'race', '1034', 2020)]), [undefined, ['view']], 'somebody else at this race is never the cover, and a portrait of them is not shown');
  assert.deepEqual(pick([asset('start', 'race', '1034', 2020)])[0], 'start', 'the race itself may open its story');
  assert.deepEqual(pick([driver('a')], { ...story, races: ['1034', '1035'] })[0], 'a', 'the story of a season may open with its hero');
  assert.deepEqual(pick([driver('own')], { ...story, years: [] }), [undefined, []]);
});

test('a photograph of another race is named under the picture', () => {
  const page = readFileSync('apps/web/src/app/[locale]/stories/moments/[slug]/page.tsx', 'utf8'), credit = readFileSync('apps/web/src/components/media/credit.tsx', 'utf8');
  assert.equal(page.split('described={art.elsewhere.has(').length - 1, 2, 'under the cover and in the text');
  assert.match(credit, /described && <span className=\{styles\.described\}>\{asset\.caption\[locale\]\}/);
});

test('the frames shared with the acceptance page are plain numbers', () => {
  assert.equal(FRAMES['driver-cover'], null, 'a cover is shown whole');
  for (const [name, ratio] of Object.entries(FRAMES)) assert.ok(ratio === null || (ratio > .5 && ratio < 3), name);
});
