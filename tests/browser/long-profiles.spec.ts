import { expect, test } from '@playwright/test';

test('a long profile keeps every section reachable and every row in the page', async ({ page }) => {
  await page.goto('/uk/drivers/1');
  const nav = page.getByTestId('profile-section-nav'), targets = await nav.getByRole('link').evaluateAll(links => links.map(link => (link as HTMLAnchorElement).hash));
  for (const hash of targets) await expect(page.locator(hash)).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});
