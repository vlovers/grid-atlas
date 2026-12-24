import { test, expect } from '@playwright/test';
import { storyCopy } from '../../apps/web/src/components/stories/copy';
for (const locale of ['uk', 'en'] as const) {
  test(`${locale}: real empty-result fixture retains honest seasonal fallback`, async ({ page }) => {
    await page.goto(`/${locale}`);
    const home = page.getByTestId('atlas-home');
    await expect(home.getByTestId('home-season-cover')).toBeVisible();
    await expect(home.getByTestId('home-race-cover')).toHaveCount(0);
    await expect(home.getByText(storyCopy[locale].noMoments, { exact: true })).toBeVisible();
    await expect(home.getByTestId('home-season-cover').locator(`a[href="/${locale}/seasons/1950"]`)).toBeVisible();
    await expect(home.locator('a[href*="/races/"]')).toHaveCount(0);
    await expect(page.locator('main h1')).toHaveCount(1);
  });
}
