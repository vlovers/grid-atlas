import test from 'node:test';
import assert from 'node:assert/strict';
import { seasonIsProvisional } from '../apps/web/src/lib/season-status.ts';
test('season finality follows both audited standings, retaining conservative missing/unknown states', () => {
  assert.equal(seasonIsProvisional(2026,[{classification_status:'provisional'}]),true);
  assert.equal(seasonIsProvisional(2026,[{classification_status:'source_reported_final'}]),false);
  assert.equal(seasonIsProvisional(2026,[{classification_status:'source_reported_final'},{classification_status:'provisional'}]),true);
  assert.equal(seasonIsProvisional(2026,[{classification_status:'unknown'}]),true);
  assert.equal(seasonIsProvisional(2026,[]),true);
  assert.equal(seasonIsProvisional(1950,[]),false);
});
