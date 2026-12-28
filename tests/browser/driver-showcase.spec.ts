import { test, expect } from '@playwright/test';

for (const locale of ['uk', 'en'] as const) {
  test(`${locale}: reusable driver showcase merges same-race milestones and preserves shared-car evidence`, async ({ page }) => {
    await page.goto(`/${locale}/drivers/1`);
    const profile = page.getByTestId('driver-showcase');
    await expect(profile.getByRole('heading', { level: 1 })).toHaveText('driver-a');
    await expect(profile.locator('#driver-moments > ol > li')).toHaveCount(1);
    await expect(profile.locator('#driver-moments')).toContainText(locale === 'uk' ? /спільний автомобіль/i : /shared car/i);
    await expect(profile.locator('#driver-moments h3 a')).toHaveAttribute('href', `/${locale}/races/1`);
    await expect(profile.locator('a[href*="/time-machine?"]')).toHaveCount(0);
    await expect(profile.locator('details[open]')).toHaveCount(0);
    const biographyStatus = profile.locator('#driver-biography details').filter({ has: page.locator('summary', { hasText: locale === 'uk' ? 'Біографію ще не опубліковано' : 'Biography not available yet' }) });
    await expect(biographyStatus).not.toHaveAttribute('open');
    await biographyStatus.locator('summary').press('Enter');
    await expect(biographyStatus.locator('p')).toBeVisible();
    await expect(profile.locator('#driver-seasons table')).toBeVisible();
    await expect(profile.locator('#driver-seasons tbody tr')).toHaveCount(1);
    await page.goto(`/${locale}/drivers/1?season=2199&season=1950`);
    await expect(profile.locator('#driver-season h3').first()).toContainText('1950');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });

  test(`${locale}: an unrelated driver without results has no invented season, team, race or championship`, async ({ page }) => {
    await page.goto(`/${locale}/drivers/3`);
    const profile = page.getByTestId('driver-showcase');
    await expect(profile.getByRole('heading', { level: 1 })).toHaveText('Synthetic Driver 001');
    await expect(profile.locator('#driver-moments > ol > li')).toHaveCount(0);
    await expect(profile.locator('#driver-teams > li')).toHaveCount(0);
    await expect(profile.locator('a[href*="/time-machine?"]')).toHaveCount(0);
    await expect(profile.locator('a[href*="/races/"]')).toHaveCount(0);
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}
