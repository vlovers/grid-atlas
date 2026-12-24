#!/usr/bin/env node
/** Read-only binding checks using the existing Content Factory parsing contract. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadCorpus, displayedBlocks, extractClaims } from '../packages/editorial-evidence/src/index.ts';
import { sha256 } from '../packages/editorial-policy/src/index.ts';
import { isCircuitEditionApproved } from '../apps/web/src/components/editorial/circuit-release.ts';
const root=process.cwd(),corpus=loadCorpus(root),directory='docs/editorial/fact-store/verdicts/circuit';
let total=0,bound=0,humanReview=0;const stale=[],missing=[],unsupported=[],circuits=[];
for(const filename of readdirSync(directory).filter(f=>f.endsWith('.json'))) {
 const row=JSON.parse(readFileSync(`${directory}/${filename}`,'utf8'));
 const shown=displayedBlocks(root,corpus.blocks.filter(b=>b.circuit_id===row.circuit_id&&!b.kind.startsWith('corner')));
 const current=new Set(shown.flatMap(extractClaims).map(c=>sha256(`${c.en}\n${c.uk??''}`).slice(0,16)));
 for(const key of current) {
  if(!row.verdicts[key])missing.push({circuit:row.circuit_id,key});
  else if(row.verdicts[key].verdict!=='supported')unsupported.push({circuit:row.circuit_id,key});
 }
 for(const [key,verdict]of Object.entries(row.verdicts)) {
  total++;if(current.has(key))bound++;else stale.push({circuit:row.circuit_id,key});
  if(/human_review/.test(verdict.note??''))humanReview++;
 }
 circuits.push(row.circuit_id);
}
const dossiers=readdirSync('apps/web/src/components/editorial/circuit-dossiers').filter(f=>f.endsWith('.json')).map(f=>f.slice(0,-5));
const report={dossiers:dossiers.length,valid_existing_editions:dossiers.filter(isCircuitEditionApproved).length,circuits_with_verdicts:circuits.length,verdicts:total,current_bound_verdicts:bound,human_review_notes_preserved:humanReview,historical_unbound_verdicts:stale,missing_current_verdicts:missing,unsupported_current_verdicts:unsupported};
if(process.argv[2])writeFileSync(resolve(process.argv[2]),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));if(missing.length||unsupported.length||dossiers.length!==78||report.valid_existing_editions!==78)process.exitCode=1;
