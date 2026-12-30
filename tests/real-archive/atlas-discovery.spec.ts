import { knownName } from './display-name';
import { displayName } from './display-name';
import { test, expect } from '@playwright/test';

const api = 'http://127.0.0.1:3350';
for (const locale of ['uk', 'en'] as const) {
  test(`${locale}: museum discovery follows pinned identities, imported eras and a valid comparison`, async ({ page, request, isMobile }, testInfo) => {
    const identities = (await (await request.get(`${api}/api/drivers?q=ayrton-senna&limit=10`)).json()).data;
    const senna = identities.find((d: { external_id: string }) => d.external_id === 'ayrton-senna');
    expect(senna).toBeTruthy();
    const seasons = (await (await request.get(`${api}/api/seasons`)).json()).data;
    const driverSeasons = (await (await request.get(`${api}/api/drivers/${senna.id}/seasons`)).json()).data;
    const years: number[] = driverSeasons.map((s: { year: number }) => s.year).sort((a: number, b: number) => a - b);
    await page.setViewportSize(isMobile ? { width: 375, height: 812 } : { width: 1440, height: 1000 });
    const remote: string[] = [];
    page.on('request', r => { if (new URL(r.url()).hostname !== '127.0.0.1') remote.push(r.url()); });
    await page.goto(`/${locale}`);
    const home = page.getByTestId('atlas-home');
    await expect(home.getByTestId('home-lead-story')).toBeVisible();
    await expect(home).toContainText(new Intl.NumberFormat(locale).format(seasons.length));
    const latest = Math.max(...seasons.map((s: { year: number }) => s.year));
    const scale = home.getByTestId('home-season-scale'), slider = scale.getByRole('slider');
    await expect(slider).toHaveAttribute('max', String(seasons.length - 1));
    await slider.focus();
    await page.keyboard.press('End');
    const open = scale.locator('a[href*="/seasons/"]');
    await expect(open).toHaveAttribute('href', `/${locale}/seasons/${latest}`);
    await open.click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/seasons/${latest}$`));
    await page.goBack();
    await expect(home).toBeVisible();
    // The map lists every raced circuit and the list reaches each without pointing at the map.
    await expect(home.getByTestId('home-circuit-map').locator('option')).toHaveCount(78);
    await home.getByTestId('home-circuit-map').getByRole('button', { name: locale === 'uk' ? 'Європа' : 'Europe', exact: true }).click();
    await page.goto(`/${locale}/time-machine?kind=driver&id=${senna.id}&from=${years.at(-2)}&to=${years.at(-1)}`);
    await expect(page).toHaveURL(new RegExp(`/${locale}/time-machine\\?kind=driver&id=${senna.id}&from=${years.at(-2)}&to=${years.at(-1)}$`));
    await expect(page.getByRole('heading', { level: 2, name: knownName('driver', senna.name, locale), exact: true })).toBeVisible();
    await page.goto(`/${locale}`);
    await page.screenshot({ path: testInfo.outputPath(`atlas-${locale}.png`), fullPage: true, scale: 'css' });
    await home.getByRole('searchbox').fill('ayrton-senna');
    await home.getByRole('searchbox').press('Enter');
    await page.getByTestId('global-search').getByRole('link', { name: knownName('driver', senna.name, locale) }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/drivers/${senna.id}$`));
    await expect(page.getByTestId('driver-showcase').getByRole('heading', { level: 1 })).toHaveText(displayName('drivers', senna, locale));
    expect(remote).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}
