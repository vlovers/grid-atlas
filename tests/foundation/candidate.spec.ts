import { test, expect } from '@playwright/test';
import { readFileSync,readdirSync } from 'node:fs';
const api='http://127.0.0.1:3411/api';
const folder='apps/web/src/components/editorial/circuit-dossiers/';
const dossiers=readdirSync(folder).filter(f=>f.endsWith('.json')).map(f=>JSON.parse(readFileSync(folder+f,'utf8')));
const escaped=(value:string)=>value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll("'",'&#x27;').replaceAll('<','&lt;').replaceAll('>','&gt;');
test('upgraded 2026 has all completed rounds and final source classifications',async({request})=>{
 const races=(await(await request.get(`${api}/seasons/2026/races?limit=100`)).json()).data;
 expect(races).toHaveLength(23);expect(races.map((r:{round:number})=>r.round)).toEqual(Array.from({length:23},(_,i)=>i+1));
 for(const race of races){const response=await request.get(`${api}/races/${race.id}/results?limit=100`);expect(response.status()).toBe(200);expect((await response.json()).data.length).toBeGreaterThan(0);}
 for(const [q,kind,external] of [['Шарль Леклер','drivers','charles-leclerc'],['Макларен','constructors','mclaren'],['Монако','circuits','monaco'],['2026','seasons','2026'],['1172','races','1172']]) {
  const response=await request.get(`${api}/search?${new URLSearchParams({q,limit:'100'})}`);expect(response.status()).toBe(200);
  const matches=(await response.json()).data;expect(matches.some((row:{kind:string;external_id:string})=>row.kind===kind&&row.external_id===external),q).toBe(true);
 }
 for(const kind of ['drivers','constructors']){
  const rows=(await(await request.get(`${api}/seasons/2026/standings/${kind}`)).json()).data;
  expect(rows.length).toBeGreaterThan(0);expect(rows.every((r:{classification_status:string;release_tag:string})=>r.classification_status==='source_reported_final'&&r.release_tag==='v2026.23.0')).toBe(true);
  expect(rows.filter((r:{championship_won:boolean})=>r.championship_won)).toHaveLength(1);
 }
});
for(const locale of ['en','uk'] as const){
 test(`${locale}: all 78 snapshot dossiers remain source-linked after upgrade`,async({request})=>{
  const circuits=(await(await request.get(`${api}/circuits?limit=100`)).json()).data;
  expect(circuits).toHaveLength(78);expect(dossiers).toHaveLength(78);
  for(const dossier of dossiers){
   const circuit=circuits.find((row:{external_id:string})=>row.external_id===dossier.circuit_id);expect(circuit,dossier.circuit_id).toBeTruthy();
   const response=await request.get(`/${locale}/circuits/${circuit.id}`);expect(response.status(),dossier.circuit_id).toBe(200);
   const html=await response.text();expect(html,dossier.circuit_id).toContain('data-testid="circuit-dossier-sections"');
   expect(html,dossier.circuit_id).toContain(escaped(dossier.sections[0].sources[0].url));
  }
 });
 test(`${locale}: final 2026 and familiar-name global search render accurately`,async({page,request})=>{
  const austin=(await(await request.get(`${api}/circuits?q=austin`)).json()).data.find((row:{external_id:string})=>row.external_id==='austin');
  await page.goto(`/${locale}/circuits/${austin.id}`);
  await expect(page.getByTestId('circuit-source-release')).toContainText('v2026.23.0');
  await expect(page.getByTestId('circuit-source-release')).not.toContainText(locale==='uk'?'попередні':'provisional');
  await page.goto(`/${locale}/seasons/2026`);
  await expect(page.getByTestId('season-cover')).toContainText(locale==='uk'?'Підсумки чемпіонату':'Championship results');
  await expect(page.getByTestId('season-cover')).not.toContainText(locale==='uk'?'Попередній':'Provisional');
  const rows=(await(await request.get(`${api}/search?q=Jim%20Clark`)).json()).data;
  const driver=rows.find((row:{kind:string;external_id:string})=>row.kind==='drivers'&&row.external_id==='jim-clark');expect(driver).toBeTruthy();
  await page.goto(`/${locale}/search?q=Clark%20Jim`);
  const link=page.getByTestId('global-search').locator(`a[href="/${locale}/drivers/${driver.id}"]`);await expect(link).toBeVisible();await link.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/${locale}/drivers/${driver.id}$`));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
 });
}
