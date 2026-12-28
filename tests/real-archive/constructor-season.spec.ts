import { test, expect } from '@playwright/test';

for (const locale of ['uk', 'en'] as const) {
  test(`${locale}: constructor season selection works without JavaScript and uses only recorded years`, async ({ browser, request }) => {
    const [ferrari] = (await (await request.get('http://127.0.0.1:3350/api/constructors?q=ferrari&limit=5')).json()).data.filter((row: { external_id: string }) => row.external_id === 'ferrari');
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    try {
      await page.goto(`http://127.0.0.1:3351/${locale}/constructors/${ferrari.id}?season=1949`);
      const picker = page.locator('#constructor-season-select');
      await expect(picker.locator('option[value="1949"]')).toHaveCount(0);
      await picker.selectOption('1975');
      await page.getByRole('button', { name: locale === 'uk' ? 'Показати сезон' : 'Show the season', exact: true }).press('Enter');
      await expect(page).toHaveURL(new RegExp(`/${locale}/constructors/${ferrari.id}\\?season=1975#constructor-season$`));
      await expect(picker).toHaveValue('1975');
      await expect(page.locator('#constructor-season-title')).toContainText('1975');
    } finally { await context.close(); }
  });
}
