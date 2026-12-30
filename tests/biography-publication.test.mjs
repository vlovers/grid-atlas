import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { readBiography } from '../apps/web/src/components/editorial/driver-biography-bundle.ts';
import { needsSecondCheck } from '../scripts/content-factory-sensitive.mjs';
import { sha256 } from '../packages/editorial-policy/src/index.ts';

const json = path => JSON.parse(readFileSync(path, 'utf8')), files = dir => existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')) : [];
const READY = 'docs/editorial/drivers/ready/', SITE = 'apps/web/src/components/editorial/driver-biographies/';
const ready = files(READY).map(f => json(READY + f)), decisions = json('docs/editorial/drivers/publication.json').decisions, facts = json('docs/editorial/drivers/archive/f1db-v2026.23.0-driver-facts.json').drivers;

test('ready and published biographies are what the ingest writes from checked dossiers', () => {
  execFileSync('python3', ['scripts/ingest-driver-content.py', '--check'], { stdio: 'pipe' });
});

test('the site holds only texts with a decision of a person about their exact wording', () => {
  for (const d of decisions) assert.doesNotMatch(d.reviewer ?? '', /^$|\b(claude|gpt|gemini|ai|bot|model|assistant|automated|agent|checker)\b/i, d.driver);
  for (const f of files(SITE)) { const file = json(SITE + f), id = f.slice(0, -5);
    assert.ok(decisions.some(d => d.driver === id && d.decision === 'approved' && d.content_sha256 === file.edition.content_sha256), id);
    assert.ok(readBiography(file, id)?.approved, id); }
});

test('a checked text without that decision, a changed one and a foreign one are not shown', () => {
  const biography = { driver: 'x', dataset_release: 'v2026.23.0', research_limitations: '', sections: [{ id: 'biography-1', title: { en: 'A', uk: 'А' }, body: { en: 'B.', uk: 'Б.' }, links: { en: [], uk: [] }, sources: [{ url: 'https://example.org/', title: 'T', publisher: 'P', locator: 'L', accessed_on: '2026-12-30' }] }] };
  const digest = createHash('sha256').update(JSON.stringify(biography)).digest('hex'), edition = { driver: 'x', content_sha256: digest, actor: 'automated', decision: 'automated_verified', verified_on: '2026-12-30', f1db_release: 'v2026.23.0' }, approval = { content_sha256: digest, decision: 'approved', reviewer: 'A Person', on: '2026-12-30' };
  assert.equal(readBiography({ biography, edition }, 'x'), null);
  assert.equal(readBiography({ biography, edition }, 'x', true).approved, false);
  assert.equal(readBiography({ biography, edition, approval }, 'x').approved, true);
  assert.equal(readBiography({ biography, edition, approval }, 'y'), null);
  assert.equal(readBiography({ biography, edition, approval: { ...approval, content_sha256: 'other' } }, 'x'), null);
  assert.equal(readBiography({ biography: { ...biography, research_limitations: 'changed' }, edition, approval }, 'x', true), null);
});

test('every sentence has a verdict from somebody other than the writer and sensitive ones a second check', () => {
  for (const { biography: { driver } } of ready) { const d = json(`docs/editorial/drivers/dossiers/${driver}.json`), v = json(`docs/editorial/fact-store/verdicts/driver/${driver}.json`).verdicts;
    assert.ok(facts[driver], driver);
    for (const s of d.sections.flatMap(x => x.sentences)) { const verdict = v[sha256(`${s.en}\n${s.uk}`).slice(0, 16)]; assert.equal(verdict?.verdict, 'supported', `${driver}: ${s.en}`);
      if (needsSecondCheck(s.en, verdict)) { assert.equal(verdict.sensitive?.status, 'AI_VERIFIED', `${driver}: ${s.en}`); assert.notEqual(verdict.sensitive.checker, verdict.checker, `${driver}: ${s.en}`); } } }
});

test('biographies do not open alike, do not open with a birth date and leave no markup', () => {
  for (const loc of ['en', 'uk']) { const openings = new Map(), titles = new Map();
    for (const { biography: b } of ready) { const text = b.sections[0].body[loc], start = text.toLowerCase().split(/\s+/).slice(0, 5).join(' ');
      assert.ok(!openings.has(start), `${b.driver} and ${openings.get(start)} open with "${start}"`); openings.set(start, b.driver);
      assert.doesNotMatch(text.split(/(?<=[.!?])\s/)[0], /\b(was|were) born (on|in)\b|^[^.]{0,60}народи(вся|лася) \d/i, b.driver);
      for (const s of b.sections) { assert.doesNotMatch(s.title[loc] + s.body[loc], /\|\||\[[a-zA-Z]\d+|^#/, b.driver); assert.ok(!titles.has(s.title[loc]), `${b.driver}: title "${s.title[loc]}" of ${titles.get(s.title[loc])}`); titles.set(s.title[loc], b.driver); } } }
});

test('links point at canonical identities and stand in the text', () => {
  for (const { biography: b } of ready) for (const s of b.sections) for (const loc of ['en', 'uk']) for (const l of s.links[loc]) { assert.ok(s.body[loc].includes(l.text), `${b.driver}: ${l.text}`); if (l.kind === 'driver') assert.ok(facts[l.page] && l.page !== b.driver, `${b.driver}: ${l.page}`); }
});
