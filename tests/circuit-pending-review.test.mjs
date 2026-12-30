import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const load = path => JSON.parse(readFileSync(path, 'utf8'));
const { items } = load('docs/editorial/circuit-evidence/pending-review.json');

test('a corrected sentence waits for its checker: sourced, bilingual, not shown and without a verdict', () => {
  for (const item of items) {
    const dossier = load(`apps/web/src/components/editorial/circuit-dossiers/${item.circuit_id}.json`);
    const section = dossier.sections.find(entry => entry.id === item.section);
    assert.ok(section, item.section);
    assert.equal(item.status, 'independent_review_pending');
    assert.ok(new Set(item.sources.map(source => source.publisher)).size > 1, 'two independent publishers');
    for (const locale of ['en', 'uk']) {
      assert.ok(item.text[locale].length > 40);
      assert.equal(section.text[locale].includes(item.replaces[locale]), false, 'the outdated sentence is gone');
      assert.equal(section.text[locale].includes(item.text[locale]), false, 'an unchecked sentence is not published');
    }
    const key = createHash('sha256').update(`${item.text.en}\n${item.text.uk}`).digest('hex').slice(0, 16);
    assert.equal(key in load(`docs/editorial/fact-store/verdicts/circuit/${item.circuit_id}.json`).verdicts, false);
  }
});
