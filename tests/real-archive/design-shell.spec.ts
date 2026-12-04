import { test, expect, type Page } from '@playwright/test';

/** Application shell and the Ayrton Senna page in both themes, on the genuine archive. */
const api = 'http://127.0.0.1:3350/api';

async function sennaId(request: import('@playwright/test').APIRequestContext) {
  const rows = (await (await request.get(`${api}/drivers?q=Senna&limit=5`)).json()).data as { id: string; external_id: string }[];
  const row = rows.find(item => item.external_id === 'ayrton-senna');
  expect(row).toBeTruthy();
  return row!.id;
}
const channel = (value: string) => { const v = Number(value) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const luminance = (rgb: string) => { const [r, g, b] = rgb.match(/[\d.]+/g)!.map(Number); return 0.2126 * channel(String(r)) + 0.7152 * channel(String(g)) + 0.0722 * channel(String(b)); };
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
async function colour(page: Page, selector: string, property: 'color' | 'backgroundColor') {
  return page.locator(selector).first().evaluate((node, prop) => getComputedStyle(node)[prop as 'color'], property);
}

for (const locale of ['en', 'uk'] as const) {
  for (const scheme of ['dark', 'light'] as const) {
    test.describe(`${locale} ${scheme}`, () => {
      test.use({ colorScheme: scheme });

      test('follows the system theme and meets AA contrast on the Senna page', async ({ page, request }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(`/${locale}/drivers/${await sennaId(request)}`, { waitUntil: 'networkidle' });
        const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        expect(luminance(bg) > 0.5).toBe(scheme === 'light');
        await expect(page.getByRole('heading', { level: 1 })).toContainText('Senna');
        await expect(page.getByTestId("statistic-strip").locator("dd")).toHaveCount(4);
        const ink = await colour(page, 'h1', 'color');
        const muted = await colour(page, '[data-testid="editorial-hero"] p', 'color');
        const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent-ink').trim());
        expect(contrast(ink, bg)).toBeGreaterThanOrEqual(7);
        expect(contrast(muted, bg)).toBeGreaterThanOrEqual(4.5);
        const probe = await page.evaluate(value => { const span = document.createElement('span'); span.style.color = value; document.body.append(span); const out = getComputedStyle(span).color; span.remove(); return out; }, accent);
        expect(contrast(probe, bg)).toBeGreaterThanOrEqual(4.5);
        const primary = page.locator('[data-testid="editorial-hero"] a').first();
        expect(contrast(await primary.evaluate(node => getComputedStyle(node).color), await primary.evaluate(node => getComputedStyle(node).backgroundColor))).toBeGreaterThanOrEqual(4.5);
      });

      test('desktop shell: persistent sidebar, entity navigation and global search', async ({ page, request }) => {
        const id = await sennaId(request);
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(`/${locale}/drivers/${id}`, { waitUntil: 'networkidle' });
        const sidebar = page.getByTestId('site-header');
        await expect(sidebar).toBeVisible();
        const nav = page.getByTestId('main-navigation');
        await expect(nav.getByRole('link')).toHaveCount(9);
        await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
        await page.mouse.wheel(0, 1600);
        await expect(sidebar).toBeInViewport();
        await page.keyboard.press('Control+K');
        const dialog = page.getByTestId('global-search');
        await expect(dialog).toBeVisible();
        await dialog.getByRole('combobox').fill('Senna');
        const first = dialog.getByRole('option').first();
        await expect(first).toContainText('Ayrton Senna');
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(new RegExp(`/${locale}/drivers/${id}$`));
        await expect(dialog).toBeHidden();
      });

      test('search is keyboard operable, bounded and reports empty and error states', async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(`/${locale}/drivers`, { waitUntil: 'networkidle' });
        await page.keyboard.press('/');
        const dialog = page.getByTestId('global-search');
        await expect(dialog).toBeVisible();
        const field = dialog.getByRole('combobox');
        await field.fill('zzzzqqq');
        await expect(dialog.getByRole('status')).not.toHaveText('', { timeout: 5000 });
        await expect(dialog.getByRole('option')).toHaveCount(0);
        await field.fill('1988');
        await expect(dialog.getByRole('option').first()).toContainText('1988');
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        const response = await page.request.get(`/${locale}/search?q=${'x'.repeat(200)}`);
        expect((await response.json()).items).toEqual([]);
        expect(response.headers()['x-robots-tag']).toBe('noindex');
      });

      test('mobile shell: top bar, bottom tabs, no overflow at 320-430px', async ({ page, request }) => {
        const id = await sennaId(request);
        for (const width of [320, 375, 390, 430]) {
          await page.setViewportSize({ width, height: 800 });
          await page.goto(`/${locale}/drivers/${id}`, { waitUntil: 'networkidle' });
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `@${width}`).toBeLessThanOrEqual(1);
          const nav = page.getByTestId('main-navigation');
          const box = (await nav.boundingBox())!;
          expect(box.y + box.height, `tab bar sits at the bottom @${width}`).toBeGreaterThanOrEqual(790);
          await expect(page.getByRole('button', { name: /Search|Пошук/ }).first()).toBeVisible();
          await expect(page.getByTestId('theme-toggle')).toBeVisible();
          await expect(nav.getByRole('link', { name: locale === 'uk' ? 'Пілоти' : 'Drivers', exact: true })).toBeVisible();
        }
      });
    });
  }

  test(`${locale}: the theme choice persists and applies before first paint`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/${locale}`, { waitUntil: 'networkidle' });
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(luminance(await page.evaluate(() => getComputedStyle(document.body).backgroundColor))).toBeGreaterThan(0.5);
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
}
