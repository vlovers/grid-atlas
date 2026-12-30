import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { mediaFingerprint, selectMediaCollection } from '../apps/web/src/components/media/registry.ts';
import { crops, describe } from '../scripts/media_factory/package.mjs';
import { linkProblems } from '../scripts/media_factory/identities.mjs';
import { audit, derive, samePicture, widths } from '../scripts/media_factory/pipeline.mjs';
import { framesOf, isPriority, placesOf, sequences, siteOrder } from '../scripts/media_factory/placement.mjs';
import { approvedAssets, publicationPayload } from '../scripts/media_factory/publication.ts';
import { check } from '../scripts/media_factory/check-decisions.mjs';
import { addSizes, paths, present, publish, withdraw } from '../scripts/media_factory/registry-files.mjs';
import { auditPublicMedia } from '../scripts/validate-media-registry.mjs';

const sharp = createRequire(createRequire(path.resolve('apps/web/package.json')).resolve('next'))('sharp');
const sum = bytes => createHash('sha256').update(bytes).digest('hex'), day = '2026-12-29';
const folder = t => { const at = mkdtempSync(path.join(tmpdir(), 'media-files-')); t.after(() => rmSync(at, { recursive: true, force: true })); return at; };
// synthetic records and drawn pictures: no real photograph, person or approval
const text = { uk: 'Синтетичний запис', en: 'Synthetic record' };
const record = (id, change = {}) => ({ id, subject: { type: 'driver', id: 'synthetic' }, kind: 'photograph', ai_generated: false, historical_context: { year: 1965, description: 'Synthetic', source_url: 'https://example.org/a' }, source_url: 'https://example.org/a', file_page_url: 'https://example.org/a',
  creator: 'Synthetic', attribution: 'Synthetic', license: { identifier: 'CC0 1.0', url: 'https://example.org/l', restrictions: [] }, image: { mime: 'image/jpeg', width: 2000, height: 1000 }, status: 'candidate', review: null, delivery: { local_path: null, remote_url: null },
  source_revision: 'r', inspected_on: '2026-12-28', content_sha256: 'a'.repeat(64), modifications: 'resized', rights_note: 'note', alt: text, caption: text, layout: null, ...change });
const proof = (id, change = {}) => ({ id, roles: ['gallery'], checks: [], cover: null, picture: 'period_race', evidence_level: 'A1', quality: { rating: 2 }, focus: [0.5, 0.5], links: { drivers: ['synthetic'], constructors: [], circuits: [], races: [], seasons: [] }, web: { sha256: 'b'.repeat(64), width: 1600, height: 800, bytes: 1 }, ...change });
const noise = (w, h, seed = 7) => { const px = Buffer.alloc(w * h * 3); let v = seed; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { if (!(x % 40) && !(y % 40)) v = (v * 48271) % 2147483647; const at = (y * w + x) * 3, cell = ((Math.floor(x / 120) * 73 + Math.floor(y / 120) * 151 + seed * 31) * 2654435761 >>> 0) % 256; px[at] = cell; px[at + 1] = (cell + v % 9) % 256; px[at + 2] = 255 - cell; } return sharp(px, { raw: { width: w, height: h, channels: 3 } }); };

test('the first record of a subject is its cover: a face of the racing years for a driver, a checked cover for the others', () => {
  const all = [['later', { roles: ['portrait'], picture: 'after_career' }], ['car', { roles: ['hero'], cover: { fit: 'wide', top: true } }], ['set', {}], ['near', { roles: ['editorial', 'portrait'] }], ['pair', { roles: ['portrait'], links: { drivers: ['synthetic', 'other'] } }], ['face', { roles: ['portrait'] }]];
  const order = type => siteOrder(all.map(([id]) => record(id, { subject: { type, id: 'synthetic' } })), new Map(all.map(([id, c]) => [id, proof(id, c)]))).map(a => a.id);
  assert.deepEqual(order('driver'), ['face', 'pair', 'car', 'near', 'later', 'set']);
  assert.equal(order('constructor')[0], 'car');
  assert.equal(isPriority(proof('x', { roles: ['portrait'] })), true);
  assert.equal(isPriority(proof('x', { roles: ['portrait'], checks: ['tobacco'] })), false);
  assert.equal(isPriority(proof('x', { cover: { fit: 'wide', top: false } })), false);
});

test('every place takes the first photograph of the right time, and the next one after a refusal', () => {
  const site = { home: { lead: '1', rivals: ['2', '3'], drivers: ['synthetic'], constructors: [] }, stories: [{ slug: 's', title: 'S', races: ['2'], drivers: [], years: [1965] }] };
  // the rules of the site itself are replaced by the simplest ones: the first photograph of the year
  const choose = { seasonPhotos: (open, year) => ({ cover: open.find(a => a.historical_context.year === year) }), storyPhotos: open => ({ cover: open[0], text: open.slice(1, 3) }) };
  const race = { type: 'race', id: '2' }, links = { drivers: ['synthetic'], constructors: [], circuits: [], races: ['2'], seasons: [1965] };
  const all = [['old', { picture: 'after_career', links }], ['face', { links }], ['own', { links }], ['spare', { links }]], records = all.map(([id]) => record(id, id === 'own' || id === 'spare' ? { subject: race } : {})), evidence = new Map(all.map(([id, c]) => [id, proof(id, c)]));
  const list = sequences(records, evidence, site, {}, choose), of = (id, gone) => placesOf(records.find(a => a.id === id), list, new Set(gone)).map(p => p.frame), ids = key => list.find(s => s.key === key).ids;
  assert.deepEqual(ids('race:2'), ['own', 'spare', 'face'], 'its own first, then a driver there; never a later picture');
  assert.deepEqual(ids('season:1965'), ['old', 'face', 'own', 'spare']);
  assert.deepEqual(of('own'), ['home-big', 'race-cover', 'text']); assert.deepEqual(of('spare'), ['text']); assert.deepEqual(ids('text:s'), ['face', 'own']); assert.deepEqual(of('spare', ['own']), ['home-big', 'race-cover']);
  assert.deepEqual(of('old').slice(0, 3), ['home-face', 'driver-cover', 'catalogue-driver']); assert.deepEqual(of('face'), ['gallery', 'text'], 'one of several in the text of the story');
  const ratios = Object.fromEntries('driver-cover team-cover race-cover season-cover story-cover text circuit-cover gallery home-lead home-big home-rest home-face home-season catalogue-driver catalogue-team'.split(' ').map(k => [k, k === 'circuit-cover' ? 2.4 : null]));
  assert.deepEqual(framesOf(ratios)['circuit-cover'], { wide: [1438, 2.4, null], phone: [388, 1.6, null] });
  assert.throws(() => framesOf({ ...ratios, gallery: undefined, text: 1 }) && framesOf({}), /no such frame/);
  const [one] = describe([record('x')], new Map([['x', proof('x', { focus: [1, 0.5] })]]), []);
  assert.equal(one.file, '/media/driver/x.webp');
  assert.deepEqual(one.missing_for_publication, []);
  assert.deepEqual(crops(1600, 800, [1, 0.5])['3:4'], [0.625, 0, 0.375, 1]);
});

test('links must exist in the release and agree with each other', () => {
  const rows = { driver: new Map([['synthetic', {}]]), constructor: new Map(), circuit: new Map([['here', {}], ['there', {}]]), race: new Map([['9', { year: 1965, circuitId: 'here' }]]) }, archive = { release: 'test', rows };
  const links = { drivers: ['synthetic'], constructors: [], circuits: ['here'], races: ['9'], seasons: [1965] };
  assert.deepEqual(linkProblems(record('x'), proof('x', { links }), archive), []);
  assert.match(linkProblems(record('x'), proof('x', { links: { ...links, circuits: ['there'] } }), archive)[0], /not held/);
  assert.match(linkProblems(record('x', { subject: { type: 'driver', id: 'nobody' } }), proof('x', { links }), archive).join(), /unknown driver nobody.*not among/);
  assert.match(linkProblems(record('x', { historical_context: { year: 1970, description: 'd', source_url: 'https://example.org/a' } }), proof('x', { links }), archive)[0], /1965/);
});

test('sizes keep the proportions, never exceed the original and never overwrite it', async t => {
  const at = folder(t), original = path.join(at, 'o.jpg'), copy = path.join(at, 'c.webp');
  await noise(1300, 870).jpeg({ quality: 95 }).toFile(original);
  await sharp(original).resize(800).webp({ quality: 80 }).toFile(copy);
  const before = sum(readFileSync(original));
  assert.deepEqual(widths(1300), [480, 960, 1300]); assert.deepEqual(widths(4000), [480, 960, 1440, 1920, 2560]); assert.deepEqual(widths(300), [300]);
  assert.equal((await samePicture(original, copy)).same, true);
  const other = path.join(at, 'other.jpg'), narrow = path.join(at, 'narrow.jpg');
  await noise(1300, 870, 99).jpeg().toFile(other); await sharp(original).extract({ left: 0, top: 0, width: 1000, height: 870 }).toFile(narrow);
  assert.equal((await samePicture(other, copy)).same, false, 'another picture'); assert.equal((await samePicture(narrow, copy)).same, false, 'a cropped picture');
  const files = await derive(original, path.join(at, 'sizes'));
  assert.deepEqual(files.map(f => f.name), ['480.avif', '480.webp', '960.avif', '960.webp', '1300.avif', '1300.webp', 'thumbnail.avif', 'thumbnail.webp']);
  for (const f of files) { assert.ok(Math.abs(f.height - f.width * 870 / 1300) <= 1); assert.equal(f.sha256, sum(readFileSync(path.join(at, 'sizes', f.name)))); }
  assert.equal(sum(readFileSync(original)), before);
});

test('the check of finished files notices what is absent, changed, foreign or without a credit', t => {
  const at = folder(t), put = (file, body) => { mkdirSync(path.dirname(path.join(at, file)), { recursive: true }); writeFileSync(path.join(at, file), body); return sum(Buffer.from(body)); };
  const manifest = { photographs: [{ id: 'x', folder: 'sizes/driver/x', original: { file: 'x.jpg', sha256: put('originals/x.jpg', 'o') }, signed: { path: '/media/driver/x.webp', sha256: put('site/media/driver/x.webp', 's') }, files: [{ name: '480.webp', sha256: put('sizes/driver/x/480.webp', 'w') }], credit: { attribution: 'a', license: 'l', license_url: 'u', source_url: 's' } }] };
  assert.deepEqual(audit(at, manifest), []);
  put('site/media/driver/y.webp', 'y'); put('sizes/driver/x/480.webp', 'changed'); rmSync(path.join(at, 'originals/x.jpg')); manifest.photographs[0].credit.attribution = '';
  assert.deepEqual(audit(at, manifest).sort(), ['absent: originals/x.jpg', 'changed: sizes/driver/x/480.webp', 'unknown: site/media/driver/y.webp', 'x: no attribution']);
});

/** A checkout with an empty registry and signed copies of three drawn pictures. */
async function checkout(t) {
  const root = folder(t), web = path.join(root, 'web'), at = paths(root), evidence = new Map(), assets = [];
  mkdirSync(web); for (const f of [at.registry, at.identities, at.log]) mkdirSync(path.dirname(f), { recursive: true });
  writeFileSync(at.registry, JSON.stringify({ schema_version: 2, lane: 'publication', assets: [] })); writeFileSync(at.identities, JSON.stringify({ source: {}, subjects: [], layouts: [] }));
  for (const [i, id] of ['set', 'face', 'extra'].entries()) {
    const { data, info } = await noise(400, 300, i + 3).webp().toBuffer({ resolveWithObject: true });
    writeFileSync(path.join(web, `${id}.webp`), data);
    evidence.set(id, proof(id, { roles: [id === 'face' ? 'portrait' : 'gallery'], web: { sha256: sum(data), width: info.width, height: info.height, bytes: data.length } }));
    assets.push(record(id));
  }
  const approve = (...ids) => approvedAssets(assets, Object.fromEntries([...evidence].map(([id, e]) => [id, e.web])), { reviewer: 'Synthetic Reviewer', reviewed_on: day, decisions: Object.fromEntries(ids.map(id => [id, { verdict: 'approve', note: 'synthetic', evidence_reviewed: true, fingerprint: mediaFingerprint(publicationPayload(assets.find(a => a.id === id), evidence.get(id).web)) }])) }, Object.fromEntries(assets.map(a => [a.id, []])));
  const run = (approved, write = true) => publish({ root, web, approved, evidence, subjects: [{ type: 'driver', id: 'synthetic' }], asOf: day, write });
  return { root, web, at, approve, run, evidence, assets, registry: () => JSON.parse(readFileSync(at.registry, 'utf8')), shown: () => selectMediaCollection(JSON.parse(readFileSync(at.registry, 'utf8')).assets, { type: 'driver', id: 'synthetic' }, day).map(a => a.id) };
}

test('publishing in several sittings keeps the order of the site; without --write nothing changes', async t => {
  const c = await checkout(t), before = readFileSync(c.at.registry, 'utf8');
  c.run(c.approve('set'), false);
  assert.equal(readFileSync(c.at.registry, 'utf8'), before); assert.equal(existsSync(path.join(c.at.files, 'media')), false);
  c.run(c.approve('set')); assert.deepEqual(c.shown(), ['set']);
  c.run(c.approve('face')); assert.deepEqual(c.shown(), ['face', 'set'], 'a later approval of the better cover takes the first place');
  auditPublicMedia(c.registry().assets, c.at.files);
});

test('a changed file stops the publication before the registry is touched', async t => {
  const c = await checkout(t), before = readFileSync(c.at.registry, 'utf8'), approved = c.approve('set', 'face');
  writeFileSync(path.join(c.web, 'face.webp'), readFileSync(path.join(c.web, 'extra.webp')));
  assert.throws(() => c.run(approved), /checksum mismatch/);
  assert.equal(readFileSync(c.at.registry, 'utf8'), before); assert.equal(existsSync(path.join(c.at.files, 'media')), false);
});

test('a withdrawn photograph leaves the site and never comes back under the same id', async t => {
  const c = await checkout(t), go = (change = {}) => withdraw({ root: c.root, ids: ['face'], by: 'Synthetic Person', reason: 'synthetic', on: day, write: true, ...change });
  c.run(c.approve('set', 'face'));
  assert.throws(() => go({ by: '' }), /name of a person/); assert.throws(() => go({ ids: ['nobody'] }), /not in the public registry/);
  go({ write: false }); assert.deepEqual(c.shown(), ['face', 'set']);
  go(); assert.deepEqual(c.shown(), ['set'], 'the next photograph becomes the cover');
  assert.equal(existsSync(path.join(c.at.files, 'media/driver/face.webp')), false);
  const kept = c.registry().assets.find(a => a.id === 'face');
  assert.equal(kept.status, 'withdrawn'); assert.equal(kept.review.reviewer, 'Synthetic Reviewer');
  assert.equal(JSON.parse(readFileSync(c.at.log, 'utf8')).withdrawals[0].reason, 'synthetic');
  auditPublicMedia(c.registry().assets, c.at.files);
  assert.throws(() => c.run(c.approve('face')), /never returns/); assert.throws(() => go(), /already withdrawn/);
});

test('a new crop, new links and a new order keep every approval', async t => {
  const c = await checkout(t), shown = () => JSON.parse(readFileSync(c.at.presentation, 'utf8')).records;
  c.run(c.approve('set', 'face'));
  assert.deepEqual(shown().face, { focus: [0.5, 0.5], people: ['synthetic'], races: [], picture: 'period_race' });
  const signed = new Map(c.registry().assets.map(a => [a.id, a]));
  Object.assign(c.evidence.get('face'), { focus: [0.2, 0.7], roles: ['gallery'] }); c.evidence.get('set').roles = ['portrait'];
  assert.deepEqual(present({ root: c.root, evidence: c.evidence, write: false }), { changed: ['face'], moved: true });
  assert.deepEqual(shown().face.focus, [0.5, 0.5]);
  present({ root: c.root, evidence: c.evidence, write: true });
  assert.deepEqual(shown().face.focus, [0.2, 0.7]);
  assert.deepEqual(c.shown(), ['set', 'face'], 'another cover, both still approved');
  for (const a of c.registry().assets) assert.deepEqual(a, signed.get(a.id), 'the signed record is untouched');
  // the decision itself also survives, so the same file publishes again
  c.run(c.approve('set', 'face'));
  withdraw({ root: c.root, ids: ['face'], by: 'Synthetic Person', reason: 'synthetic', on: day, write: true });
  assert.deepEqual(Object.keys(shown()), ['set']);
});

test('a change of the licence, the source, the author or the picture needs a new review', async t => {
  const c = await checkout(t), web = Object.fromEntries([...c.evidence].map(([id, e]) => [id, e.web])), checks = { face: [] }, face = c.assets.find(a => a.id === 'face');
  const decisions = { reviewer: 'Synthetic Reviewer', reviewed_on: day, decisions: { face: { verdict: 'approve', note: 'synthetic', evidence_reviewed: true, fingerprint: mediaFingerprint(publicationPayload(face, web.face)) } } };
  const pass = (change, copy = web.face) => approvedAssets([{ ...face, ...change }], { face: copy }, decisions, checks);
  assert.equal(pass({}).length, 1);
  for (const change of [{ license: { ...face.license, identifier: 'CC BY 4.0' } }, { license: { ...face.license, url: 'https://example.org/other' } }, { license: { ...face.license, restrictions: ['new'] } }, { source_url: 'https://example.org/b' }, { file_page_url: 'https://example.org/b' },
    { creator: 'Another' }, { attribution: 'Another' }, { rights_note: 'Another level of evidence' }, { source_revision: 'r2' }, { subject: { type: 'driver', id: 'other' } }]) assert.throws(() => pass(change), /changed after it was reviewed/, JSON.stringify(change));
  assert.throws(() => pass({}, { ...web.face, sha256: 'c'.repeat(64) }), /changed after it was reviewed/, 'other bytes');
  assert.throws(() => approvedAssets([face], { face: web.face }, decisions, { face: ['rights'] }), /open checks/, 'a new doubt about the rights');
  const stale = check(decisions, [{ ...face, creator: 'Another' }], [c.evidence.get('face')]);
  assert.deepEqual([stale.approved, stale.refused.length], [0, 1]);
});

test('a saved file brings back only whole decisions of the same person about unchanged records', () => {
  const box = {}; new Function('globalThis', readFileSync('scripts/media_factory/decisions-merge.js', 'utf8'))(box);
  const items = ['a', 'b', 'c', 'held', 'gap'].map(id => ({ id, print: `p-${id}`, checks: id === 'held' ? ['tobacco'] : [], gaps: id === 'gap' ? ['no author'] : [] })), yes = (id, change = {}) => ({ verdict: 'approve', note: 'n', evidence_reviewed: true, resolved: [], batch: null, fingerprint: `p-${id}`, ...change });
  const file = { reviewer: 'One', decisions: { a: yes('a'), b: yes('b', { verdict: 'reject', note: '' }), c: yes('c', { fingerprint: 'old' }), held: yes('held'), gap: yes('gap'), other: yes('other') } }, own = { a: yes('a', { verdict: 'reject' }) };
  const { merged, report } = box.mergeDecisions(own, file, items, 'One');
  assert.deepEqual(report, { added: 1, same: 0, different: 1, stale: ['c'], invalid: ['held', 'gap'], elsewhere: 1 });
  assert.equal(merged.a.verdict, 'reject'); assert.deepEqual(Object.keys(merged).sort(), ['a', 'b', 'other']); assert.deepEqual(Object.keys(own), ['a']);
  assert.equal(box.mergeDecisions({}, { ...file, decisions: { held: yes('held', { resolved: ['tobacco'] }) } }, items, '').report.added, 1);
  assert.equal(box.mergeDecisions({}, { ...file, decisions: { a: yes('a', { note: ' ' }), b: yes('b', { evidence_reviewed: false }), c: null } }, items, '').report.invalid.length, 3);
  assert.throws(() => box.mergeDecisions({}, file, items, 'Two'), /інша людина/);
  for (const bad of [null, [], {}, { decisions: [] }]) assert.throws(() => box.mergeDecisions({}, bad, items, ''), /не файл рішень/);
});

test('sizes belong to the signed file, never exceed it and leave with the photograph', async t => {
  const c = await checkout(t), out = path.join(c.root, 'made'), e = c.evidence.get('face'), original = path.join(c.root, 'o.jpg'), folder = 'sizes/driver/face', rows = () => JSON.parse(readFileSync(c.at.renditions, 'utf8')).records;
  await noise(1000, 750, 4).jpeg().toFile(original);
  const files = await derive(original, path.join(out, folder)), list = (signed = e.web.sha256) => writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ photographs: [{ id: 'face', folder, signed: { sha256: signed }, files }] }));
  list(); assert.deepEqual(addSizes({ root: c.root, files: out, write: true }), {}, 'nothing for a photograph that is not approved');
  c.run(c.approve('set', 'face')); const before = readFileSync(c.at.registry, 'utf8');
  addSizes({ root: c.root, files: out, write: true });
  assert.deepEqual(rows().face.files.map(f => f.path), ['/media/w320/driver/face.avif', '/media/w320/driver/face.webp'], 'the signed file is 400 px wide');
  assert.equal(rows().face.source_sha256, e.web.sha256); assert.equal(readFileSync(c.at.registry, 'utf8'), before);
  const gone = () => rows().face === undefined && !existsSync(path.join(c.at.files, 'media/w320/driver/face.webp'));
  list('0'.repeat(64)); addSizes({ root: c.root, files: out, write: true }); assert.ok(gone(), 'sizes of another file are not used');
  list(); addSizes({ root: c.root, files: out, write: true }); assert.ok(!gone());
  withdraw({ root: c.root, ids: ['face'], by: 'Synthetic Person', reason: 'synthetic', on: day, write: true }); assert.ok(gone());
});
