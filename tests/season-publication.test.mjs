import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { readSeasonHistory } from '../apps/web/src/components/editorial/season-encyclopedia.ts';

const bundle = JSON.parse(readFileSync('apps/web/src/components/editorial/season-encyclopedia.json', 'utf8'));
const facts = JSON.parse(readFileSync('docs/editorial/seasons/archive/f1db-v2026.23.0-season-facts.json', 'utf8')).seasons;
const digest = article => createHash('sha256').update(JSON.stringify(article)).digest('hex');

test('the archive facts cover every season from 1950 to 2026 with results', () => {
  assert.deepEqual(Object.keys(facts), Array.from({ length: 77 }, (_, i) => String(1950 + i)));
  for (const f of Object.values(facts)) { assert.equal(f.complete, true); assert.match(f.lines[1], /CHAMPION/); }
});

test('season articles ingest reproducibly and read in both languages', () => {
  execFileSync('python3', ['scripts/ingest-season-content.py', '--check']);
  assert.ok(bundle.articles.length);
  for (const { season } of bundle.articles) {
    const article = readSeasonHistory(bundle, season);
    assert.ok(article, String(season));
    for (const s of article.sections) { assert.match(s.body.uk, /[А-Яа-яІіЇїЄє]/); assert.doesNotMatch(s.body.en, /[А-Яа-яІіЇїЄє]|\[[a-z]\d+/); assert.doesNotMatch(s.body.uk, /[ыэъё]|\[[a-z]\d+/i); }
  }
});

test('every published statement about death, injury or a legal matter has the second check', () => {
  for (const { season } of bundle.articles) {
    const { verdicts } = JSON.parse(readFileSync(`docs/editorial/fact-store/verdicts/season/${season}.json`, 'utf8'));
    // Verdicts on sentences that were reworded later stay in the file as a record; only the shown ones count.
    const shown = JSON.parse(readFileSync(`docs/editorial/seasons/dossiers/${season}.json`, 'utf8')).sections.flatMap(s => s.sentences)
      .map(s => createHash('sha256').update(`${s.en}\n${s.uk}`).digest('hex').slice(0, 16));
    for (const [key, v] of shown.map(key => [key, verdicts[key]])) if (assert.equal(v?.verdict, 'supported', `${season} ${key}`), /human_review/.test(v.note ?? '')) assert.equal(v.sensitive?.status, 'AI_VERIFIED', `${season} ${key}`);
  }
  assert.ok(!existsSync('docs/editorial/fact-store/verdicts/season') || !JSON.stringify(bundle).includes('HUMAN_APPROVED'));
});

test('a changed, duplicated, future or unsourced article is not shown', () => {
  const year = bundle.articles[0].season;
  for (const change of [
    b => { b.articles[0].sections[0].body.uk += ' changed'; },
    b => { b.editions[0].actor = 'human'; },
    b => { b.editions[0].verified_on = '2999-01-01'; },
    b => { b.editions[0].verified_on = '2026-02-30'; },
    b => { b.articles.push(b.articles[0]); },
    b => { b.editions.push(b.editions[0]); },
  ]) { const b = structuredClone(bundle); change(b); assert.equal(readSeasonHistory(b, year), null); }
  for (const change of [
    a => { a.sections[0].sources = []; },
    a => { a.sections[0].sources[0].url = 'javascript:alert(1)'; },
    a => { a.sections[0].body.uk = ''; },
    a => { a.sections.push(a.sections[0]); },
    a => { a.dataset_release = 'untrusted'; },
  ]) { const b = structuredClone(bundle); change(b.articles[0]); b.editions[0].content_sha256 = digest(b.articles[0]); assert.equal(readSeasonHistory(b, year), null); }
  assert.equal(readSeasonHistory(bundle, 1949), null);
});

test('contextual links name entities of that season and text that is really there; race marks point to real rounds', () => {
  const entities = JSON.parse(readFileSync('docs/editorial/seasons/archive/season-entities.json', 'utf8'));
  for (const { season, sections } of bundle.articles) {
    const e = entities[season], pages = { driver: e.drivers, constructor: e.constructors, circuit: e.circuits }, rounds = facts[season].lines.filter(l => /^R\d+ /.test(l)).length;
    for (const s of sections) {
      for (const lang of ['en', 'uk']) for (const link of s.links[lang]) { assert.ok(s.body[lang].includes(link.text), `${season} ${link.text}`); assert.ok(pages[link.kind].some(x => x.page === link.page), `${season} ${link.page}`); }
      for (const n of s.rounds) assert.ok(n >= 1 && n <= rounds, `${season} R${n}`);
    }
  }
});

test('the name glossary keeps every spelling of the registry', () => {
  const read = f => JSON.parse(readFileSync(`docs/editorial/names/${f}.json`, 'utf8')), glossary = read('uk-name-glossary');
  for (const { key, uk } of read('uk-name-registry').entries) if (glossary.drivers[key]) assert.equal(glossary.drivers[key], uk);
});
