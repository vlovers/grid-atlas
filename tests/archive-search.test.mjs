import test from 'node:test';
import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
const { normalizeSearch, rankedIdentities, searchScore } = await import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(readFileSync('apps/api/src/search.ts', 'utf8').replace("import reviewedNames from './search-names.json';", 'const reviewedNames = '+readFileSync('apps/api/src/search-names.json','utf8')+';'))).toString('base64'));
const identities = [
  { id: '1', name: 'James Clark Jr.', common_name: 'Jim Clark', external_id: 'jim-clark' },
  { id: '2', name: 'Michael Schumacher', external_id: 'michael-schumacher' },
  { id: '3', name: 'Ralf Schumacher', external_id: 'ralf-schumacher' },
  { id: '4', name: 'Kimi-Matias Räikkönen', common_name: 'Kimi Räikkönen', external_id: 'kimi-raikkonen' },
  { id: '5', name: 'Lewis Carl Davidson Hamilton', common_name: 'Lewis Hamilton', external_id: 'lewis-hamilton' },
];
for (const [id, queries] of [
  ['1', ['Jim Clark', 'Clark Jim', 'Джим Кларк', 'James Clark Jr.', 'Clrak Jim']],
  ['2', ['Michael Schumacher', 'Schumacher Michael', 'Міхаель Шумахер', 'Shumacher', 'Schumahcer']],
  ['4', ['Kimi Raikkonen', 'Raikkonen Kimi', 'Кімі Райкконен', 'Kimi Räikkönen']],
  ['5', ['Lewis Hamilton', 'Hamilton Lewis', 'Льюїс Гамільтон', 'Льюіс Гемілтон', 'Lewsi Hamilton']],
]) test(`search input variants resolve ${id}`, () => {
  for (const query of queries) assert.equal(rankedIdentities(identities, query)[0]?.id, id, query);
});
test('normalization is independent of host locale and preserves literal input semantics', () => {
  assert.equal(normalizeSearch('  Räikkönen—Łódź  '), 'raikkonen lodz');
  for (const q of ['%', '_', '!!!', 'zzzunrelated', 'Jim Jim', "'; DROP TABLE"]) assert.equal(rankedIdentities(identities, q).length, 0, q);
  assert.equal(searchScore(identities[0], ''), Infinity);
});
test('exact identity ranks before fragments and bounded fuzzy matches; equal scores have deterministic order', () => {
  assert.deepEqual(rankedIdentities(identities, 'Schumacher').map(x => x.id), ['2', '3']);
  const rows = [{ id:'8', name:'alpha', external_id:'a' }, { id:'9', name:'Alpha', external_id:'b' }];
  assert.deepEqual(rankedIdentities(rows, 'alpha').map(x => x.id), ['9', '8']);
  assert.equal(rankedIdentities(identities, 'Jim').length, 1);
  assert.equal(rankedIdentities(identities, 'Jm').length, 0);
});

test('reordered circuit names reserve long tokens before short prefixes', () => {
  const imola = { id: '1', name: 'Autodromo Enzo e Dino Ferrari', external_id: 'imola' };
  assert.equal(rankedIdentities([imola], 'Ferrari Dino e Enzo')[0]?.id, '1');
});

test('existing reviewed Ukrainian name forms remain searchable without changing editorial files', () => {
  const registry=JSON.parse(readFileSync('docs/editorial/names/uk-name-table.json','utf8'));
  assert.deepEqual(JSON.parse(readFileSync('apps/api/src/search-names.json','utf8')), Object.fromEntries(registry.entries.filter(row=>row.review?.status==='approved').map(row=>[row.key,[...new Set([...row.full_forms,...row.surname_forms])]])));
  for(const row of registry.entries.filter(row=>row.review?.status==='approved')) {
    const identity={id:'1',name:row.en,external_id:row.key};
    for(const form of [...row.full_forms,...row.surname_forms]) assert.equal(rankedIdentities([identity],form)[0]?.id,'1',form);
  }
  assert.equal(rankedIdentities([{id:'1',name:'Pierre Gasly',external_id:'pierre-gasly'}],"П’єр Гаслі")[0]?.id,'1');
});

test('prototype-named external IDs remain ordinary unknown identities', () => {
  for(const external_id of ['constructor','__proto__','toString']) {
    assert.equal(rankedIdentities([{id:'1',name:'Fixture',external_id}], 'Fixture')[0]?.id,'1');
  }
});

test('normalization memoization follows live field corrections and never caches result membership', () => {
  const identity={id:'1',name:'Old Fixture',external_id:'fixture'};
  assert.equal(rankedIdentities([identity],'Old Fixture')[0]?.id,'1');
  identity.name='New Identity';
  assert.equal(rankedIdentities([identity],'Old Fixture').length,0);
  assert.equal(rankedIdentities([identity],'New Identity')[0]?.id,'1');
  for(let i=0;i<4200;i++) rankedIdentities([{id:String(i+2),name:'Distinct '+i,external_id:'hint-'+i}], 'Distinct');
  assert.equal(rankedIdentities([identity],'New Identity')[0]?.id,'1');
});
