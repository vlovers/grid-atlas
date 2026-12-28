import { test, expect } from '@playwright/test';

for (const locale of ['uk', 'en'] as const) {
  for (const width of [390, 1024, 1440] as const) {
    test(`${locale}: career chart at ${width}px is readable and links to recorded races`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(`/${locale}/drivers/2?season=1950`);
      const season = page.locator('#driver-season');
      await expect(season.locator('tbody tr').first()).toBeVisible();
      const links = season.locator('tbody a[href*="/races/"]');
      expect(await links.count()).toBeGreaterThan(0);
      const chart = page.getByTestId('driver-career-chart');
      // One start needs no chart; with several the slider reaches every one of them by keyboard.
      if (await chart.count()) {
        const slider = chart.getByRole('slider');
        await slider.focus();
        await page.keyboard.press('End');
        await expect(slider).toHaveAttribute('aria-valuetext', /.+/);
        await expect(chart.locator('a[href*="/races/"]')).toHaveCount(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    });
  }
  test(`${locale}: season results remain usable without JavaScript`, async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    try {
      await page.goto(`http://127.0.0.1:3340/${locale}/drivers/1?season=1950`);
      await expect(page.locator('#driver-season tbody a[href*="/races/"]').first()).toBeVisible();
      await expect(page.locator('#driver-seasons tbody th a')).toHaveAttribute('href', `/${locale}/seasons/1950`);
    } finally { await context.close(); }
  });
}
