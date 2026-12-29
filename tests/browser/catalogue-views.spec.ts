import { expect, test } from '@playwright/test';

for (const locale of ['uk', 'en'] as const) {
  const list = locale === 'uk' ? 'Список' : 'List', pictures = locale === 'uk' ? 'Фотографії' : 'Pictures';
  test(`${locale}: pictures and list are two views of the same drivers`, async ({ page }) => {
    await page.goto(`/${locale}/drivers?sort=wins`);
    const cards = page.locator('.driver-grid'), names = await cards.locator('h2').allTextContents();
    await expect(cards).toHaveAttribute('data-view', 'pictures');
    // no photograph is approved in the test archive: every card keeps its place with initials
    await expect(cards.locator('img')).toHaveCount(0);
    await expect(cards.locator('a > span[aria-hidden]')).toHaveCount(names.length);
    await page.getByRole('link', { name: list, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/drivers\\?sort=wins&view=list$`));
    await expect(cards).toHaveAttribute('data-view', 'list');
    expect(await cards.locator('h2').allTextContents()).toEqual(names);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await page.getByRole('searchbox').fill(names[0]); await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/view=list/);
    await expect(page.getByRole('link', { name: pictures, exact: true })).not.toHaveAttribute('aria-current');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
  test(`${locale}: circuits stay with their outlines and have no second view`, async ({ page }) => {
    await page.goto(`/${locale}/circuits`);
    await expect(page.getByRole('link', { name: list, exact: true })).toHaveCount(0);
  });
}
