// Real Chromium against the local HTTPS containers; no fixture server.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [origin,output]=process.argv.slice(2);
if(new URL(origin).hostname!=='localhost'||new URL(origin).protocol!=='https:')throw Error('Local HTTPS origin required');
await mkdir(output,{recursive:true});
const browser=await chromium.launch();
const receipt=[];
try {
  const context=await browser.newContext({ignoreHTTPSErrors:true}); // Self-signed local certificate only; Python separately verifies it.
  const api=async endpoint=>{const response=await context.request.get(origin+endpoint);if(!response.ok())throw Error(endpoint);return response.json();};
  const ferrari=(await api('/api/constructors?q=Ferrari')).data.find(row=>row.external_id==='ferrari');
  const avus=(await api('/api/circuits?q=AVUS')).data.find(row=>row.external_id==='avus');
  const senna=(await api('/api/drivers?q=Senna')).data.find(row=>row.external_id==='ayrton-senna');
  for(const [width,locale,kind,entity,marker] of [
    [320,'en','constructors',ferrari,'constructor-history'],[1440,'uk','circuits',avus,'circuit-dossier-sections'],
    [320,'uk','drivers',senna,null],
  ]) {
    const page=await context.newPage();await page.setViewportSize({width,height:900});
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    const url=`${origin}/${locale}/${kind}/${entity.id}`;
    const response=await page.goto(url,{waitUntil:'networkidle'});
    if(response.status()!==200)throw Error('Page status '+response.status());
    await page.locator('h1').waitFor();if(marker)await page.locator(`[data-testid="${marker}"]`).waitFor();
    if(kind==='drivers')await page.locator('[data-testid="driver-archive-overview"]').waitFor();
    const dimensions=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));
    if(dimensions.document>width+1)throw Error('Horizontal overflow '+url+' '+JSON.stringify(dimensions));
    if(errors.length)throw Error(JSON.stringify(errors));
    const canonical=await page.locator('link[rel=canonical]').getAttribute('href');
    if(canonical!==url)throw Error('Canonical '+canonical);
    const other=locale==='en'?'uk':'en';
    const alternate=await page.locator(`link[rel=alternate][hreflang="${other}"]`).getAttribute('href');
    if(alternate!==url.replace('/'+locale+'/','/'+other+'/'))throw Error('Language alternate');
    await page.screenshot({path:path.join(output,`${kind}-${locale}-${width}.png`),fullPage:true});
    receipt.push({url,width,status:response.status(),overflow:false,pageErrors:errors.length,canonical,alternate});
    await page.close();
  }
  await writeFile(path.join(output,'browser.json'),JSON.stringify({localOnly:true,pages:receipt},null,2)+'\n');
  console.log(JSON.stringify(receipt));
} finally {await browser.close();}
