import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { sensitiveItems } from '../scripts/content-factory.mjs';
import { publisher } from '../scripts/content-factory-sensitive.mjs';

for (const cat of ['circuits', 'constructors']) test(`${cat}: every shown sensitive sentence has the second check, and it is not a human approval`, () => {
  const items = sensitiveItems(cat);
  assert.ok(items.length > 50);
  for (const { key, owner, verdict } of items) {
    const s = verdict?.sensitive, at = `${owner} ${key}`;
    assert.equal(s?.status, 'AI_VERIFIED', at);
    assert.equal(verdict.verdict, 'supported', at);
    assert.match(s.checker, /^sens-checker-/, at);
    assert.ok(s.evidence.length || verdict.f1db, at);
    if (s.basis === 'two_independent') assert.ok(new Set(s.evidence.map(e => publisher(e.url))).size >= 2, at);
    else assert.ok(['authoritative_primary', 'not_sensitive'].includes(s.basis) && s.why, at);
  }
  assert.doesNotMatch(JSON.stringify(items.map(i => i.verdict)), /HUMAN_APPROVED/);
});

test('reader text uses one Ukrainian spelling per name', () => {
  const { entries } = JSON.parse(readFileSync('docs/editorial/names/uk-name-registry.json', 'utf8'));
  assert.equal(new Set(entries.map(e => e.key)).size, entries.length);
  const dir = 'apps/web/src/components/editorial/', text = [...readdirSync(`${dir}circuit-dossiers`).map(f => `circuit-dossiers/${f}`), 'constructor-encyclopedia.json'].map(f => readFileSync(dir + f, 'utf8')).join('\n');
  // Берн is also a city, so that alias cannot be searched for as a bare word.
  for (const e of entries) for (const alias of e.aliases) if (alias !== 'Берн') assert.doesNotMatch(text, new RegExp(`(?<![\\p{L}'’])${alias}(?![\\p{L}'’])`, 'u'), `${alias} → ${e.uk}`);
});
