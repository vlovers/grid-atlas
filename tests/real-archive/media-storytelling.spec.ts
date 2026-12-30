import { test, expect } from '@playwright/test';

const api = 'http://127.0.0.1:3350';
for (const locale of ['uk', 'en'] as const) {
  test(`${locale}: visual stories open exact races, circuits and paired season perspectives without publishing media`, async ({ page, request, isMobile }, info) => {
    const errors: string[] = []; const remote: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', r => { if (new URL(r.url()).hostname !== '127.0.0.1') remote.push(r.url()); });
    const findDriver = async (key: string) => (await (await request.get(`${api}/api/drivers?q=${key}&limit=10`)).json()).data.find((row: { external_id: string }) => row.external_id === key);
    const senna = await findDriver('ayrton-senna');
    const career = (await (await request.get(`${api}/api/drivers/${senna.id}/career?locale=${locale}`)).json()).data[0];
    const firstWin = career.milestones.first_win;
    await page.setViewportSize(isMobile ? { width: 375, height: 812 } : { width: 1440, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}`);
    const home = page.getByTestId('atlas-home');
    const race = async (season: number, round: number) => (await (await request.get(`${api}/api/seasons/${season}/races`)).json()).data.find((row: { round: number }) => row.round === round);
    const lead = await race(1989, 2);
    await expect(home.getByTestId('home-lead-story').locator(`a[href="/${locale}/races/${lead.id}#race-story"]`)).toBeVisible();
    for (const [season, round] of [[1975, 8], [1957, 6], [1975, 13], [1964, 2]]) await expect(home.locator(`#front-page a[href="/${locale}/races/${(await race(season, round)).id}"]`)).toBeVisible();
    await expect(home.locator(`#home-drivers a[href="/${locale}/drivers/${senna.id}"]`)).toBeVisible();
    await home.locator('#home-stories a').first().scrollIntoViewIfNeeded();
    await expect(home.locator('#home-stories a[href*="/stories/moments/"]').first()).toBeVisible();
    await page.screenshot({ path: info.outputPath(`media-home-${locale}.png`), fullPage: true, scale: 'css' });
    await home.getByTestId('home-lead-story').getByRole('link').press('Enter');
    await expect(page.getByTestId('race-story')).toBeVisible();
    await page.goto(`/${locale}/drivers/${senna.id}`);
    const profile = page.getByTestId('driver-showcase');
    await expect(profile.locator(`#driver-moments a[href="/${locale}/races/${firstWin.race.id}"]`)).toBeVisible();
    await expect(profile.getByTestId('driver-overview').locator('a[href*="#race-story"]').first()).toBeVisible();
    await profile.locator('#driver-timeline > details > summary').press('Enter');
    await expect(profile.locator('#driver-timeline a[href*="/explorer/drivers/"]').first()).toBeVisible();
    await expect(profile.locator('img')).toHaveCount(0);
    expect((await request.get(`${api}/api/drivers/${senna.id}/article?locale=${locale}`)).status()).toBe(404);
    expect(errors).toEqual([]); expect(remote).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}
