#!/usr/bin/env node
// Exhaustive opt-in test against checksum-verified F1DB and a real API.
const { execFileSync } = require('node:child_process');
const { writeFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const [archive, checksums, base, output] = process.argv.slice(2);
assert.ok(archive && checksums && base && output, 'Usage: node scripts/audit-archive-search.cjs ARCHIVE CHECKSUMS API_ORIGIN OUTPUT');
const source = JSON.parse(execFileSync('python3', ['-c', `
import sys,json,zipfile
from pathlib import Path
sys.path.insert(0,'packages/data-importer')
from import_seasons import verified_seasons
verified_seasons(sys.argv[1],sys.argv[2])
with zipfile.ZipFile(sys.argv[1]) as z:
 print(json.dumps({k:json.loads(z.read(next(n for n in z.namelist() if Path(n).name=='f1db-'+k+'.json'))) for k in ['drivers','constructors','circuits','entrants','races','seasons']}))
`, archive, checksums], { maxBuffer: 8e6 }));
const report = { release: process.env.F1DB_RELEASE ?? 'v2026.17.0', entities: {}, queries: 0, failures: [], durations_ms: [] };
const read = async path => {
  const started = performance.now();
  const response = await fetch(new URL('/api/'+path, base), { signal: AbortSignal.timeout(8000) });
  assert.equal(response.status, 200, path);
  report.durations_ms.push(performance.now()-started);
  report.queries++;
  return (await response.json()).data;
};
(async () => {
  for (const [kind, records] of Object.entries(source).filter(([kind]) => ['drivers','constructors','circuits'].includes(kind))) {
    report.entities[kind] = records.length;
    for (const record of records) {
      const name = record.name;
      const queries = new Set([name, record.fullName, name.split(/\s+/).reverse().join(' '), name.normalize('NFKD').replace(/\p{M}/gu, '')]);
      for (const query of queries) {
        if (!query) continue;
        const rows = await read(`${kind}?${new URLSearchParams({ q: query, limit: '100' })}`);
        if (!rows.some(row => row.external_id === record.id)) report.failures.push({ kind, id: record.id, query, found: rows.map(row=>row.external_id) });
      }
    }
  }
  report.global_entities = {};
  for (const [kind, records] of Object.entries(source)) {
    report.global_entities[kind] = records.length;
    for (const record of records) {
      const external = String(kind === 'seasons' ? record.year : record.id);
      const rows = await read(`search?${new URLSearchParams({q:external,limit:'100'})}`);
      if (!rows.some(row=>row.kind===kind && row.external_id===external)) report.failures.push({kind,id:external,query:external,endpoint:'search'});
    }
  }
  const values=report.durations_ms.sort((a,b)=>a-b);
  report.latency_ms={p50: values[Math.floor(values.length*.5)],p95:values[Math.floor(values.length*.95)],max:values.at(-1)};
  delete report.durations_ms;
  writeFileSync(output, JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({ ...report, failures:report.failures.slice(0,5) }));
  assert.equal(report.failures.length,0,'Every source identity must be discoverable: see '+output);
})().catch(error=>{console.error(error);process.exitCode=1;});
