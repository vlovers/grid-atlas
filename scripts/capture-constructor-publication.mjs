import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

// Run against verify-constructor-publication.py's real-archive report, never fixture IDs.
const origin=process.env.CONSTRUCTOR_WEB_ORIGIN;
assert.ok(origin && ['localhost','127.0.0.1'].includes(new URL(origin).hostname),'Explicit local production origin required');
const directory='docs/verification/constructors-publication';
const screenshotsOnly=process.argv.includes('--screenshots-only');
const captures=new Set(['ferrari-en-1440','krakau-uk-320','lotus-en-390','epperly-uk-834','first-en-320','cadillac-uk-1440']);
const coverage=JSON.parse(await readFile(`${directory}/coverage.json`,'utf8'));
assert.equal(coverage.web_origin,origin);
await mkdir(`${directory}/screenshots`,{recursive:true});
const browser=await chromium.launch();
const results=[], screenshots=[];
try {
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  for (const id of ['ferrari','mclaren','lotus','lotus-f1','lotus-racing','ats','ats-wheels','epperly','krakau','first','audi','cadillac']) {
    const row=coverage.routes.find(r=>r.constructor_id===id && r.locale==='en');
    assert.ok(row,id);
    for (const locale of ['en','uk']) {
      for (const width of [320,390,834,1440]) {
        const stem=`${id}-${locale}-${width}`;
        if (screenshotsOnly && !captures.has(stem)) continue;
        await page.setViewportSize({width,height:1000});
        const response=await page.goto(`${origin}/${locale}/constructors/${row.database_id}`,{waitUntil:'networkidle'});
        assert.equal(response.status(),200);
        const history=page.getByTestId('constructor-history');
        await history.waitFor();
        assert.equal(await history.getAttribute('data-constructor-id'),id);
        assert.equal(await page.getByTestId('constructor-history-section').count(),row.sections);
        const overflow=await page.evaluate(()=>({page:document.documentElement.scrollWidth,viewport:innerWidth}));
        assert.ok(overflow.page<=overflow.viewport+1,`${id}/${locale}/${width}: ${JSON.stringify(overflow)}`);
        assert.equal(await page.locator('img').evaluateAll(images=>images.filter(image=>!image.complete||image.naturalWidth===0).length),0);
        if (captures.has(stem)) {
          await page.screenshot({path:`${directory}/screenshots/${stem}-hero.jpg`,quality:85});
          await history.evaluate(element=>window.scrollTo({top:element.getBoundingClientRect().top+window.scrollY,behavior:'instant'}));
          await page.waitForFunction(()=>Math.abs(document.querySelector('#constructor-history').getBoundingClientRect().top)<2);
          await page.screenshot({path:`${directory}/screenshots/${stem}-history.jpg`,quality:85});
          screenshots.push(`${stem}-hero.jpg`,`${stem}-history.jpg`);
        }
        results.push({constructor_id:id,locale,width,status:response.status(),overflow:false,broken_images:0});
      }
      if (screenshotsOnly) continue;
      // Existing language control must preserve this constructor and its season query.
      const year=id==='ferrari'?1952:null;
      await page.goto(`${origin}/${locale}/constructors/${row.database_id}${year?'?season='+year:''}`);
      const other=locale==='en'?'uk':'en';
      await page.getByRole('link',{name:other==='uk'?'УКР — Українська':'EN — English',exact:true}).click();
      await page.waitForURL(`**/${other}/constructors/${row.database_id}${year?'?season='+year:''}`);
      await page.getByTestId('constructor-history').waitFor();
      assert.equal(await page.locator('html').getAttribute('lang'),other);
      // The disclosure is operable with the keyboard, with the original external references.
      const summary=page.locator('#constructor-history-sources > summary');
      await summary.focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('#constructor-history-sources').getAttribute('open'),'');
      assert.ok(await page.locator('#constructor-history-sources a').count());
      assert.match(await page.getByTestId('constructor-verification').innerText(),/F1DB v2026.17.0/);
    }
  }
  assert.deepEqual(errors,[],'Browser execution errors');
  if (screenshotsOnly) {
    const report=JSON.parse(await readFile(`${directory}/browser.json`,'utf8'));
    assert.equal(report.origin,origin);
    report.screenshots_checked_at=new Date().toISOString();
    report.screenshot_motion='reduced';
    await writeFile(`${directory}/browser.json`,JSON.stringify(report,null,2)+'\n');
  } else await writeFile(`${directory}/browser.json`,JSON.stringify({origin,engine:'Chromium / Playwright',
    checked_at:new Date().toISOString(),real_archive:true,checks:results.length,results,screenshots,
    language_switches:24,keyboard_source_disclosures:24,page_errors:errors,actual_deployed:0},null,2)+'\n');
  console.log(JSON.stringify({checks:results.length,screenshots:screenshots.length,language_switches:screenshotsOnly?0:24,page_errors:errors}));
} finally { await browser.close(); }
