import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { raceKey, readRaceStory } from '../apps/web/src/components/editorial/race-story-bundle.ts';
import { needsSecondCheck } from '../scripts/content-factory-sensitive.mjs';
import { sha256 } from '../packages/editorial-policy/src/index.ts';

const dir = 'apps/web/src/components/editorial/race-stories/', json = path => JSON.parse(readFileSync(path, 'utf8'));
const bundles = readdirSync(dir).map(f => json(dir + f)), stories = bundles.flatMap(b => b.stories);
const facts = json('docs/editorial/races/archive/f1db-v2026.23.0-race-facts.json').races, tiers = json('docs/editorial/races/tiers.json');

test('the bundles are what the ingest writes from checked dossiers', () => {
  execFileSync('python3', ['scripts/ingest-race-content.py', '--check'], { stdio: 'pipe' });
});

test('every published story is readable, belongs to its race and has a tier', () => {
  for (const b of bundles) for (const s of b.stories) {
    assert.ok(readRaceStory(b, s.race), s.race);
    assert.ok(facts[s.race] && 'ABC'.includes(tiers[s.race]), s.race);
    assert.equal(raceKey(Number(s.race.slice(0, 4)), facts[s.race].round), s.race);
  }
});

test('a changed text, a foreign release and a duplicate are refused', () => {
  const bundle = bundles.find(b => b.stories.length); if (!bundle) return;
  const race = bundle.stories[0].race, change = edit => { const copy = structuredClone(bundle); edit(copy); return readRaceStory(copy, race); };
  assert.equal(change(b => { b.stories[0].sections[0].body.uk += '.'; }), null);
  assert.equal(change(b => { b.editions[0].actor = 'human'; }), null);
  assert.equal(change(b => { b.stories.push(b.stories[0]); }), null);
  assert.equal(change(b => { b.stories[0].dataset_release = 'v2026.23.0'; }), null);
});

test('every sentence has a verdict from somebody other than the writer and sensitive ones a second check', () => {
  for (const { race } of stories) {
    const d = json(`docs/editorial/races/dossiers/${race}.json`), v = json(`docs/editorial/fact-store/verdicts/race/${race}.json`).verdicts;
    for (const s of d.sections.flatMap(x => x.sentences)) {
      const verdict = v[sha256(`${s.en}\n${s.uk}`).slice(0, 16)];
      assert.equal(verdict?.verdict, 'supported', `${race}: ${s.en}`);
      if (needsSecondCheck(s.en, verdict)) { assert.equal(verdict.sensitive?.status, 'AI_VERIFIED', `${race}: ${s.en}`); assert.notEqual(verdict.sensitive.checker, verdict.checker, `${race}: ${s.en}`); }
    }
  }
});

test('stories do not open alike and do not copy sentences from the season article', () => {
  const season = new Set(json('apps/web/src/components/editorial/season-encyclopedia.json').articles.flatMap(a => a.sections.flatMap(s => [s.body.en, s.body.uk]).flatMap(t => t.split(/(?<=[.!?])\s+/))).filter(t => t.length > 60));
  for (const loc of ['en', 'uk']) {
    const near = new Map(), far = new Map(); // three words in the same or the next season, six words anywhere
    for (const s of stories) {
      const text = s.sections.map(x => x.body[loc]).join(' '), words = text.toLowerCase().split(/\s+/), year = Number(s.race.slice(0, 4)), start = words.slice(0, 3).join(' '), long = words.slice(0, 6).join(' ');
      for (const other of near.get(start) ?? []) assert.ok(Math.abs(Number(other.slice(0, 4)) - year) > 1, `${s.race} and ${other} open with "${start}"`);
      assert.ok(!far.has(long), `${s.race} and ${far.get(long)} open with "${long}"`); far.set(long, s.race); near.set(start, [...near.get(start) ?? [], s.race]);
      for (const sentence of text.split(/(?<=[.!?])\s+/)) assert.ok(!season.has(sentence), `${s.race} repeats the season article: ${sentence}`);
    }
  }
});
