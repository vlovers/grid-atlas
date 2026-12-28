import assert from 'node:assert/strict';
import test from 'node:test';
import { champion, finalRacePoints, titleRace } from '../apps/web/src/lib/title-race.ts';

// Championship of 2012 before and after Interlagos, F1DB v2026.23.0
const entry = (final, position, points = null) => ({ final, position, points });
const wins = (n, rest) => [...Array.from({ length: n }, () => entry(false, 1)), ...rest];
const season2012 = () => titleRace(2012, [{ id: 'vettel', name: 'Vettel', total: 281 }, { id: 'alonso', name: 'Alonso', total: 278 }, { id: 'raikkonen', name: 'Räikkönen', total: 207 }],
  new Map([['vettel', wins(5, [entry(true, 6, 8)])], ['alonso', wins(3, [entry(true, 2, 18)])], ['raikkonen', wins(1, [entry(true, 10, 1)])]]));

test('only seasons without dropped results and without a bonus point have a table', () => {
  for (const year of [1950, 1976, 1984, 1988, 1990, 2019, 2021, 2024]) assert.equal(finalRacePoints(year), null, year);
  assert.equal(finalRacePoints(1991)[0], 10); assert.equal(finalRacePoints(2008)[1], 8); assert.equal(finalRacePoints(2012)[0], 25);
  assert.equal(finalRacePoints(2014)[0], 50); // double points in Abu Dhabi, that season only
});
test('the last race of 2012: who was still in it, and every way it could have ended', () => {
  const race = season2012();
  assert.deepEqual(race.contenders.map(c => [c.id, c.before]), [['vettel', 273], ['alonso', 260]]);
  const title = (v, a) => champion(race, [v, a]).id;
  assert.equal(title(6, 2), 'vettel'); assert.equal(title(4, 1), 'vettel'); assert.equal(title(5, 1), 'alonso'); assert.equal(title(null, 3), 'alonso'); assert.equal(title(null, 4), 'vettel');
  const level = champion(race, [4, 1]); assert.equal(level.tie, true); assert.deepEqual(level.decidedBy, { place: 1, first: 5, second: 4 });
});
test('nothing is calculated when the table cannot repeat what was awarded', () => {
  const half = [{ id: 'a', name: 'A', total: 100 }, { id: 'b', name: 'B', total: 99 }];
  assert.equal(titleRace(1991, half, new Map([['a', [entry(true, 1, 5)]], ['b', [entry(true, 2, 3)]]])), null);
  assert.equal(titleRace(2012, half, new Map([['a', [entry(true, 1, 25)]]])), null);
});
test('a title decided earlier has no alternative ending', () => {
  assert.equal(titleRace(2013, [{ id: 'a', name: 'A', total: 397 }, { id: 'b', name: 'B', total: 242 }], new Map([['a', [entry(true, 1, 25)]], ['b', [entry(true, 3, 15)]]])), null);
});
