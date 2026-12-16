import { test, expect } from '@playwright/test';

for (const locale of ['uk', 'en']) {
  test(`${locale}: technical catalogues search and preserve source semantics`, async ({ page }) => {
    for (const [kind, id] of [['cars', 'mclaren-mp4-4'], ['engines', 'honda-ra168e-15-v6-t'], ['engine-manufacturers', 'honda'], ['tyre-manufacturers', 'goodyear']]) {
      await page.goto(`/${locale}/${kind}`);
      await expect(page.getByTestId('technical-catalogue')).toBeVisible();
      await expect(page.locator('main h1')).toHaveCount(1);
      const response = await page.goto(`/${locale}/${kind}/${id}`);
      expect(response?.status()).toBe(200);
      await expect(page.getByTestId('technical-dossier')).toBeVisible();
      await expect(page.locator('#sources')).toContainText('v2026.17.0');
      await expect(page.locator('#results')).toContainText(locale === 'uk' ? 'точних підтверджень' : 'exact race-to-model', { ignoreCase: true });
      await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveCount(1);
      await expect(page.locator('link[rel="alternate"][hreflang="uk"]')).toHaveCount(1);
      await expect(page.locator('script[type="application/ld+json"]')).not.toHaveCount(0);
    }
    await page.goto(`/${locale}/cars`);
    await page.getByRole('textbox', { name: locale === 'uk' ? 'Пошук за назвою' : 'Search by name' }).fill('MP4/4');
    await page.getByRole('button', { name: locale === 'uk' ? 'Знайти записи' : 'Find records' }).press('Enter');
    await expect(page).toHaveURL(/q=MP4%2F4/);
    await expect(page.getByTestId('technical-catalogue')).toContainText('MP4/4');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    const missing = await page.goto(`/${locale}/cars/no-such-canonical-car`);
    expect(missing?.status()).toBe(404);
  });
  test(`${locale}: technical dossier reflows and has accessible headings`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto(`/${locale}/cars/mclaren-mp4-4`);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await expect(page.locator('main h1')).toHaveCount(1);
    await page.getByRole('navigation', { name: locale === 'uk' ? 'На цій сторінці' : 'On this page' }).getByRole('link').first().press('Enter');
    await expect(page).toHaveURL(/#overview$/);
  });
}
