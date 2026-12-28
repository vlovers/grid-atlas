import { displayName } from './display-name';
import { chooseOption } from '../browser/select-option';
import { mediaCollectionCopy } from '../../apps/web/src/components/media/collection-copy';
import { test, expect } from '@playwright/test';

for (const locale of ['en', 'uk'] as const) {
  test(`${locale}: McLaren dossier selects 1988 and its first recorded season without JavaScript`, async ({ browser, request }) => {
    const api = 'http://127.0.0.1:3350/api';
    const matches = (await (await request.get(`${api}/constructors?q=mclaren&limit=5`)).json()).data;
    const team = matches.find((row: { external_id: string }) => row.external_id === 'mclaren');
    expect(team).toBeTruthy();
    const seasons = (await (await request.get(`${api}/constructors/${team.id}/seasons`)).json()).data;
    expect(seasons.some((row: { year: number }) => row.year === 1988)).toBe(true);
    const firstYear = Math.min(...seasons.map((row: { year: number }) => row.year));
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    try {
      await page.goto(`http://127.0.0.1:3351/${locale}/constructors/${team.id}?season=1988`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(displayName('constructors', team, locale));
      const picker = page.locator('#constructor-season-select');
      await expect(picker).toHaveValue('1988');
      const roster = page.getByRole('list', { name: locale === 'uk' ? 'Пілоти команди в обраному сезоні' : 'Constructor drivers in selected season' });
      const actual = (await (await request.get(`${api}/constructors/${team.id}/seasons/1988/drivers`)).json()).data;
      await expect(roster.locator('h3 a')).toHaveCount(actual.length);
      await expect(page.getByTestId('championship-constructors-career')).toBeVisible();
      await chooseOption(picker, String(firstYear));
      await page.getByRole('button', { name: locale === 'uk' ? 'Показати сезон' : 'Show the season', exact: true }).press('Enter');
      await expect(picker).toHaveValue(String(firstYear));
      await expect(page).toHaveURL(new RegExp(`season=${firstYear}#constructor-season$`));
      const firstRoster = (await (await request.get(`${api}/constructors/${team.id}/seasons/${firstYear}/drivers`)).json()).data;
      await expect(roster.locator('h3 a')).toHaveCount(firstRoster.length);
      await expect(page.locator('main img')).toHaveCount(0);
      await expect(page.getByTestId('editorial-empty-media')).toContainText(mediaCollectionCopy[locale].empty);
    } finally { await context.close(); }
  });
}

for (const locale of ['uk', 'en'] as const) {
  test(`${locale}: early season and race cards reflow at 200 percent text without clipping`, async ({ page, request }) => {
    const response = await request.get('http://127.0.0.1:3350/api/seasons/1950/races?limit=100');
    expect(response.ok()).toBe(true);
    const races = (await response.json()).data;
    expect(races.length).toBeGreaterThan(0);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    for (const route of ['/seasons/1950', `/races/${races[0].id}`]) {
      await page.goto(`/${locale}${route}`);
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator('main h1')).toHaveCount(1);
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    }
  });
}
