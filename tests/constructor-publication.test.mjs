import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readConstructorHistory } from '../apps/web/src/components/editorial/constructor-encyclopedia.ts';
const path='apps/web/src/components/editorial/constructor-encyclopedia.json';
const bundle=JSON.parse(readFileSync(path,'utf8'));
const profiles=JSON.parse(readFileSync('docs/editorial/constructors/encyclopedia-187/profiles.json','utf8')).profiles;

test('all 187 canonical constructors ingest reproducibly and expose both real language manuscripts',()=>{
  execFileSync('python3',['scripts/ingest-constructor-content.py','--check']);
  assert.equal(bundle.articles.length,187);
  assert.deepEqual(bundle.articles.map(a=>a.constructor_id),profiles.map(p=>p.constructor_id));
  for (const p of profiles) {
    const article=readConstructorHistory(bundle,p.constructor_id);
    assert.ok(article,p.constructor_id);
    assert.equal(article.name,p.identity.name);
    assert.deepEqual(article.activity_seasons,p.activity_seasons);
    for (const section of article.sections) {
      assert.ok(section.body.en.trim());assert.match(section.body.uk,/[А-Яа-яІіЇїЄє]/);
      assert.ok(section.sources.length);
      assert.doesNotMatch(section.body.en,/\[\w+-[A-Z]\]|\*\*\d/);
    }
  }
});

test('changed, duplicate, wrong-identity and unverified editions never expose history',()=>{
  const id=bundle.articles[0].constructor_id;
  for (const change of [
    b=>{b.articles[0].sections[0].body.uk+=' changed';},
    b=>{b.editions[0].actor='human';},
    b=>{b.editions[0].checks.en_uk_parity=false;},
    b=>{delete b.editions[0].checks.source_references;},
    b=>{b.editions[0].verified_on='2999-01-01';},
    b=>{b.editions[0].verified_on='2026-02-30';},
    b=>{b.articles.push(b.articles[0]);},
    b=>{b.editions.push(b.editions[0]);},
  ]) { const b=structuredClone(bundle);change(b);assert.equal(readConstructorHistory(b,id),null); }
  assert.equal(readConstructorHistory(bundle,'not-a-constructor'),null);
});

test('malformed provenance or locale is rejected even with a freshly computed content hash',()=>{
  for (const change of [
    a=>{a.sections[0].sources[0].url='javascript:alert(1)';},
    a=>{a.sections[0].sources[0].accessed_on='2026-02-30';},
    a=>{a.sections[0].body.uk='';},
    a=>{a.sections[0].sources=[];},
    a=>{a.sections[0].sources[0].locator='';},
    a=>{a.sections.push(a.sections[0]);},
    a=>{a.dataset_release='untrusted';},
  ]) {
    const b=structuredClone(bundle);change(b.articles[0]);
    b.editions[0].content_sha256=createHash('sha256').update(JSON.stringify(b.articles[0])).digest('hex');
    assert.equal(readConstructorHistory(b,b.articles[0].constructor_id),null);
  }
});

test('constructor attribution caveats and original statistical foundation remain distinct',()=>{
  assert.match(readConstructorHistory(bundle,'epperly').sections.map(s=>s.body.en).join(' '),/Salih/);
  assert.match(readConstructorHistory(bundle,'krakau').sections[0].body.en,/Harry Merkel/);
  for (const id of ['ats','ats-wheels','lotus','lotus-f1','lotus-racing','first']) assert.ok(readConstructorHistory(bundle,id));
  assert.equal(readConstructorHistory(bundle,'first').activity_seasons[0],1989);
});
