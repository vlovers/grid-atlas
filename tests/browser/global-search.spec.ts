import { test, expect } from '@playwright/test';
import en from '../../apps/web/messages/en.json';
import uk from '../../apps/web/messages/uk.json';
for (const locale of ['en', 'uk']) {
  test(`${locale}: global search links real entity kinds and preserves locale by keyboard`, async ({ page }) => {
    await page.goto(`/${locale}/search?q=alpha`);
    const results = page.getByTestId('global-search');
    await expect(results.getByRole('link', { name: 'alpha', exact: true })).toHaveCount(2);
    await expect(results.locator(`a[href="/${locale}/constructors/1"]`)).toBeVisible();
    await expect(results.locator(`a[href="/${locale}/entrants/1"]`)).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `http://127.0.0.1:3340/${locale}/search`);
    await page.locator('#archive-query').fill('1950');
    await results.getByRole('button').press('Enter');
    await expect(results.locator(`a[href="/${locale}/seasons/1950"]`)).toBeVisible();
    await page.locator('#archive-query').fill('race shared car Synthetic');
    await results.getByRole('button').press('Enter');
    await expect(results.getByRole('link', { name: 'Synthetic shared-car race' })).toHaveAttribute('href', `/${locale}/races/1`);
    await results.getByRole('link', { name: 'Synthetic shared-car race' }).press('Enter');
    await expect(page).toHaveURL(new RegExp(`/${locale}/races/1$`));
  });
  test(`${locale}: global search handles Unicode and punctuation without wildcard semantics`, async ({ page }) => {
    await page.goto(`/${locale}/search?q=%25`);
    const results = page.getByTestId('global-search');
    await expect(results.getByRole('link', { name: '100%_ Test Circuit' })).toHaveAttribute('href', `/${locale}/circuits/1`);
    await page.locator('#archive-query').fill('Немає такого результату');
    await results.getByRole('button').press('Enter');
    await expect(results.locator('li')).toHaveCount(0);
    await expect(results).toContainText((locale === 'uk' ? uk : en).UI.noMatches);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}
