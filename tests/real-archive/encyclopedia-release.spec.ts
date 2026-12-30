import { openLanguages } from '../browser/main-navigation';
import { test, expect, type Page } from '@playwright/test';

/** Release-convergence checks on the genuine import: SEO and social tags, indexing policy, language switching, layout and link targets. */
const api = 'http://127.0.0.1:3350/api';
const site = 'http://127.0.0.1:3351';
const widths = [320, 375, 390, 430, 768, 1280];

async function lookup(request: import('@playwright/test').APIRequestContext, kind: 'circuits' | 'constructors', external: string) {
  const rows = (await (await request.get(`${api}/${kind}?limit=100&offset=0`)).json()).data as { id: string; external_id: string }[];
  let all = rows;
  for (let offset = 100; kind === 'constructors' && offset < 400; offset += 100) all = all.concat((await (await request.get(`${api}/${kind}?limit=100&offset=${offset}`)).json()).data);
  const row = all.find(item => item.external_id === external);
  expect(row, `${kind}/${external}`).toBeTruthy();
  return row!.id;
}

async function tags(page: Page) {
  return page.evaluate(() => {
    const meta = (selector: string) => document.querySelector(selector)?.getAttribute('content') ?? null;
    const link = (rel: string) => document.querySelector(`link[rel="${rel}"]`)?.getAttribute('href') ?? null;
    return {
      title: document.title, canonical: link('canonical'), robots: meta('meta[name="robots"]'),
      ogTitle: meta('meta[property="og:title"]'), ogUrl: meta('meta[property="og:url"]'), ogLocale: meta('meta[property="og:locale"]'), twitter: meta('meta[name="twitter:card"]'),
      alternates: Object.fromEntries([...document.querySelectorAll('link[rel="alternate"][hreflang]')].map(node => [node.getAttribute('hreflang'), node.getAttribute('href')])),
    };
  });
}

for (const locale of ['en', 'uk'] as const) {
  test(`${locale}: entity, list and story pages expose canonical, hreflang and social tags`, async ({ page, request }) => {
    const circuit = await lookup(request, 'circuits', 'monza');
    for (const path of ['', '/drivers', '/circuits', `/circuits/${circuit}`, '/stories', '/time-machine', '/stories/moments/brawn-2009']) {
      await page.goto(`/${locale}${path}`);
      const found = await tags(page);
      const url = `${site}/${locale}${path}`;
      expect(found.canonical, path).toBe(url);
      expect(found.ogUrl, path).toBe(url);
      expect(found.ogTitle, path).toBeTruthy();
      expect(found.ogLocale, path).toBe(locale === 'uk' ? 'uk_UA' : 'en_GB');
      expect(found.twitter, path).toBe('summary');
      expect(found.alternates, path).toEqual({ uk: `${site}/uk${path}`, en: `${site}/en${path}`, 'x-default': `${site}/uk${path}` });
    }
  });

  test(`${locale}: same-named constructors get distinct titles and interactive explorer slices are not indexed`, async ({ page, request }) => {
    const [first, second] = [await lookup(request, 'constructors', 'racing-bulls'), await lookup(request, 'constructors', 'rb')];
    const titles = [];
    for (const id of [first, second]) { await page.goto(`/${locale}/constructors/${id}`); titles.push(await page.title()); }
    expect(new Set(titles).size, titles.join(' | ')).toBe(2);
    await page.goto(`/${locale}/explorer/constructors/${first}?year=2025`);
    expect((await tags(page)).robots).toContain('noindex');
    await page.goto(`/${locale}/explorer/drivers/1?year=2020`);
    expect((await tags(page)).robots).toContain('noindex');
  });

  test(`${locale}: brand fonts arriving late do not shift circuit pages (CLS under a slow mobile profile)`, async ({ page, request, context }) => {
    const circuit = await lookup(request, 'circuits', 'interlagos');
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver(list => { for (const entry of list.getEntries() as unknown as { hadRecentInput: boolean; value: number }[]) if (!entry.hadRecentInput) (window as unknown as { __cls: number }).__cls += entry.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(`/${locale}/circuits/${circuit}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05);
  });

  test(`${locale}: milestone years in linked lists stay on one line (target-size rule must not reflow component layouts)`, async ({ page, request }) => {
    const rows = (await (await request.get(`${api}/drivers?q=Senna&limit=5`)).json()).data as { id: string; external_id: string }[];
    const senna = rows.find(row => row.external_id === 'ayrton-senna');
    expect(senna).toBeTruthy();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/${locale}/drivers/${senna!.id}`, { waitUntil: 'networkidle' });
    const wrapped = await page.evaluate(() => [...document.querySelectorAll('li > a > time')].filter(node => {
      const box = node.getBoundingClientRect(); const size = parseFloat(getComputedStyle(node).fontSize);
      return box.height > size * 1.7;
    }).length);
    expect(wrapped).toBe(0);
  });

  test(`${locale}: language switch keeps the same entity`, async ({ page, request }) => {
    const circuit = await lookup(request, 'circuits', 'aintree');
    await page.goto(`/${locale}/circuits/${circuit}`);
    const other = locale === 'uk' ? 'en' : 'uk';
    await openLanguages(page);
    await page.locator(`a[href="/${other}/circuits/${circuit}"]`).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/${other}/circuits/${circuit}$`));
    await expect(page.locator('html')).toHaveAttribute('lang', other);
    await expect(page.getByTestId('circuit-dossier-sections')).toBeVisible();
  });

  test(`${locale}: key routes reflow at 320-1280px, load without console errors and keep 24px link targets in data tables`, async ({ page, request }) => {
    test.setTimeout(300_000);
    const circuits = await Promise.all(['aintree', 'monza', 'las-vegas', 'buenos-aires'].map(name => lookup(request, 'circuits', name)));
    const paths = ['', '/drivers', ...circuits.map(id => `/circuits/${id}`), '/seasons/1988', '/stories'];
    const errors: string[] = [];
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', error => errors.push(String(error)));
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of paths) {
        await page.goto(`/${locale}${path}`, { waitUntil: 'networkidle' });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(overflow, `${locale}${path} @${width}`).toBeLessThanOrEqual(1);
        if (path.startsWith('/circuits/')) {
          const small = await page.evaluate(() => [...document.querySelectorAll('[data-testid="circuit-history-table"] a')].filter(link => { const box = link.getBoundingClientRect(); return box.height > 0 && box.height < 24; }).length);
          expect(small, `${locale}${path} @${width}: history links under 24px`).toBe(0);
        }
      }
    }
    expect(errors).toEqual([]);
  });
}
