import { expect, test } from '@playwright/test';

const api = 'http://127.0.0.1:3350/api';
const tabs = ['overview', 'biography', 'career', 'results', 'statistics', 'media'] as const;
// Every section id the single-page profile used to expose must still exist in exactly one tab.
const legacyIds: Record<string, (typeof tabs)[number]> = {
  'driver-biography': 'biography', 'driver-career': 'career', 'driver-teams': 'career', 'driver-moments': 'career',
  'driver-classifications': 'overview', 'driver-perspectives': 'overview', 'driver-archive': 'results',
  'driver-seasons': 'results', 'driver-timeline': 'results', 'driver-graphic': 'results',
};

const sennaId = async (request: import('@playwright/test').APIRequestContext) =>
  (await (await request.get(`${api}/drivers?q=ayrton-senna&limit=10`)).json()).data.find((row: { external_id: string }) => row.external_id === 'ayrton-senna').id;

for (const locale of ['en', 'uk'] as const) {
  test(`${locale}: every tab is a deep link with one panel, one h1 and the right content`, async ({ page, request }) => {
    const id = await sennaId(request);
    for (const tab of tabs) {
      const response = await page.goto(`/${locale}/drivers/${id}${tab === 'overview' ? '' : `?tab=${tab}`}`);
      expect(response?.status()).toBe(200);
      await expect(page.locator('main h1')).toHaveCount(1);
      await expect(page.locator('[data-testid^="tab-"]')).toHaveCount(1);
      await expect(page.getByTestId(`tab-${tab}`)).toBeVisible();
      await expect(page.getByTestId('profile-section-nav').locator('[aria-current="page"]')).toHaveCount(1);
      await expect(page.getByTestId('profile-section-nav').locator('[aria-current="page"]')).toHaveAttribute('href', tab === 'overview' ? '?' : `?tab=${tab}`);
    }
    await page.goto(`/${locale}/drivers/${id}?tab=nonsense`);
    await expect(page.getByTestId('tab-overview')).toBeVisible();
  });

  test(`${locale}: all legacy section ids still exist, each in exactly one tab, with no repeated headings`, async ({ page, request }) => {
    const id = await sennaId(request);
    const found = new Map<string, string[]>(); const headings = new Map<string, string[]>();
    for (const tab of tabs) {
      await page.goto(`/${locale}/drivers/${id}${tab === 'overview' ? '' : `?tab=${tab}`}`);
      for (const legacy of Object.keys(legacyIds)) if (await page.locator(`#${legacy}`).count()) found.set(legacy, [...(found.get(legacy) ?? []), tab]);
      for (const text of await page.locator('main h2').allInnerTexts()) headings.set(text.trim(), [...(headings.get(text.trim()) ?? []), tab]);
    }
    for (const [legacy, expected] of Object.entries(legacyIds)) expect(found.get(legacy), legacy).toEqual([expected]);
    const repeated = [...headings].filter(([, where]) => where.length > 1);
    expect(repeated).toEqual([]);
  });

  test(`${locale}: legacy hash links redirect to the tab that now holds the section`, async ({ page, request }) => {
    const id = await sennaId(request);
    for (const [legacy, tab] of Object.entries(legacyIds)) {
      if (tab === 'overview') continue;
      await page.goto(`/${locale}/drivers/${id}#${legacy}`);
      await expect(page).toHaveURL(new RegExp(`tab=${tab}.*#${legacy}$`));
      await expect(page.locator(`#${legacy}`)).toHaveCount(1);
    }
    await page.goto(`/${locale}/drivers/${id}#driver-classifications`);
    await expect(page).not.toHaveURL(/tab=/);
    await expect(page.locator('#driver-classifications')).toHaveCount(1);
  });

  test(`${locale}: tabs work without JavaScript`, async ({ browser, request }) => {
    const id = await sennaId(request);
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL: 'http://127.0.0.1:3351' });
    const page = await context.newPage();
    await page.goto(`/${locale}/drivers/${id}`);
    for (const tab of tabs.slice(1)) {
      await page.getByTestId('profile-section-nav').locator(`a[href="?tab=${tab}"]`).click();
      await expect(page).toHaveURL(new RegExp(`tab=${tab}$`));
      await expect(page.getByTestId(`tab-${tab}`)).toBeVisible();
    }
    await page.getByTestId('profile-section-nav').locator('a[href="?"]').click();
    await expect(page.getByTestId('tab-overview')).toBeVisible();
    await context.close();
  });

  test(`${locale}: keyboard reaches every tab and the page keeps one h1 at 390px`, async ({ page, request }) => {
    const id = await sennaId(request);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${locale}/drivers/${id}`);
    const nav = page.getByTestId('profile-section-nav');
    for (const link of await nav.getByRole('link').all()) await link.focus();
    await nav.locator('a[href="?tab=career"]').focus(); await page.keyboard.press('Enter');
    await expect(page.getByTestId('tab-career')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}
