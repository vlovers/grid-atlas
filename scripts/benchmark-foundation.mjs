#!/usr/bin/env node
/** Reproducible, read-only full-archive HTTP/sitemap measurements. */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const [api, output, web] = process.argv.slice(2);
if (!api || !output) throw new Error('Usage: node scripts/benchmark-foundation.mjs API_ORIGIN OUTPUT [WEB_ORIGIN]');
const read = async path => {
  const response = await fetch(new URL(path, api), { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Unexpected API status '+response.status+' at '+path);
  return (await response.json()).data;
};
const resolveId = async (kind,q) => (await read(`/api/${kind}?${new URLSearchParams({q})}`)).find(row=>row.external_id===q)?.id;
const driver = await resolveId('drivers','michael-schumacher');
const team = await resolveId('constructors','ferrari');
const circuit = await resolveId('circuits','monaco');
if (!driver || !team || !circuit) throw new Error('Requires genuine imported F1DB identities');
const paths = [
  '/api/drivers?limit=100', '/api/constructors?limit=100', '/api/circuits?limit=100',
  '/api/drivers?q=Jim%20Clark', '/api/search?q=Schumacher',
  `/api/drivers/${driver}/career`, `/api/constructors/${team}/career`,
  `/api/circuits/${circuit}/technical-history`, '/api/seasons/1960/lineups',
  `/api/explorer/constructors/${team}/connections?year=1960`,
  `/api/explorer/constructors/${team}/compare?fromYear=1960&toYear=1961`,
  '/api/lineage/network',
];
const summarize = values => { values.sort((a,b)=>a-b); return {p50_ms:values[Math.floor(values.length*.5)],p95_ms:values[Math.floor(values.length*.95)],max_ms:values.at(-1)}; };
const report = { environment: 'localhost; warm sequential samples; no production capacity claim', samples: 10, api: {}, sitemap: {}, pages: {} };
for (const path of paths) {
  const durations=[];
  for (let i=0;i<12;i++) { const t=performance.now(); await read(path); if(i>1)durations.push(performance.now()-t); }
  report.api[path]=summarize(durations);
}
const sourcePath='apps/web/src/lib/sitemap.ts';
const load = async source => {
  source=source.replace("'../components/stories/release-model.ts'", JSON.stringify(pathToFileURL(resolve('apps/web/src/components/stories/release-model.ts')).href));
  return (await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'))).sitemapPaths;
};
const versions={before:execFileSync('git',['show','origin/main:'+sourcePath],{encoding:'utf8'}),after:readFileSync(sourcePath,'utf8')};
for(const [name,source]of Object.entries(versions)) {
  const sitemap=await load(source); const durations=[]; let count=0, calls=0;
  for(let i=0;i<5;i++) {let n=0;const t=performance.now();count=(await sitemap(path=>{n++;return read(path);})).length;if(i)durations.push(performance.now()-t);calls=n;}
  report.sitemap[name]={...summarize(durations),paths:count,api_calls:calls};
}
if(web)for(const path of [`/en/drivers/${driver}`,`/uk/constructors/${team}`,`/en/circuits/${circuit}`,`/en/atlas?kind=constructor&id=${team}&year=1960`,`/uk/time-machine?kind=constructor&id=${team}&from=1960&to=1961`]) {
 const durations=[];let bytes;
 for(let i=0;i<4;i++){const t=performance.now();const response=await fetch(new URL(path,web));if(!response.ok)throw new Error('Page failed '+path);const html=await response.text();bytes=Buffer.byteLength(html);if(i)durations.push(performance.now()-t);}
 report.pages[path]={...summarize(durations),html_bytes:bytes};
}
writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
