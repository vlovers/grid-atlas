import { test, expect } from '@playwright/test';
import uk from '../../apps/web/messages/uk.json';
import en from '../../apps/web/messages/en.json';

for (const [locale, messages] of [['uk', uk], ['en', en]] as const) {
  test(`${locale}: all five archive detail routes work directly and through internal links`, async ({ page }) => {
    const errors: string[] = [];
    // A direct navigation can cancel speculative Next.js RSC prefetches from the
    // preceding route. Scope each route to its own page so WebKit does not
    // report those cancelled speculative requests as errors on another route.
    for (const route of ['/drivers/1', '/constructors/1', '/circuits/1', '/races/1', '/seasons/1950']) {
      const routePage = await page.context().newPage();
      routePage.on('pageerror', error => errors.push(`${route}: ${error.message}`));
      const response = await routePage.goto(`/${locale}${route}`);
      expect(response?.status(), route).toBe(200);
      await expect(routePage.locator('main h1')).toBeVisible();
      await expect(routePage.getByRole('heading', { name: messages.UI.errorTitle })).toHaveCount(0);
      const link = routePage.locator(`main a[href^="/${locale}/"]`).filter({ hasText: /.+/ }).first();
      const href = await link.getAttribute('href');
      await link.click();
      await expect(routePage).toHaveURL(new RegExp(`${href!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
      await expect(routePage.locator('main h1')).toBeVisible();
      await expect(routePage.getByRole('heading', { name: messages.UI.errorTitle })).toHaveCount(0);
      await routePage.close();
    }
    expect(errors).toEqual([]);
  });

  test(`${locale}: optional editorial outage leaves a working profile and an explicit status`, async ({ page }) => {
    expect((await page.goto(`/${locale}/drivers/2`))?.status()).toBe(200);
    await expect(page.getByTestId('driver-showcase')).toBeVisible();
    await expect(page.getByTestId('editorial-unavailable')).toBeVisible();
    await expect(page.getByRole('heading', { name: messages.UI.errorTitle })).toHaveCount(0);
    await expect(page.locator('main a[href*="/races/"]').first()).toBeAttached();
  });

  test(`${locale}: infrastructure outages remain errors for every detail type`, async ({ page }) => {
    for (const route of ['/drivers/1', '/constructors/1', '/circuits/1', '/races/1', '/seasons/1950']) {
      await page.goto(`http://127.0.0.1:3341/${locale}${route}`);
      await expect(page.getByRole('heading', { name: messages.UI.errorTitle })).toBeVisible();
      await expect(page.getByRole('button', { name: messages.UI.retry })).toBeVisible();
      await expect(page.getByRole('heading', { name: messages.UI.notFoundTitle })).toHaveCount(0);
    }
  });
}

test('scrolling a page full of links asks the server for nothing until a link is pressed', async ({ page }) => {
  const early: string[] = [];
  page.on('request', request => { if (request.url().includes('_rsc=')) early.push(request.url()); });
  for (const path of ['/en/seasons', '/en/seasons/1950', '/en/drivers/1', '/en/stories']) {
    await page.goto(path);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(400);
  }
  expect(early).toEqual([]);
});
