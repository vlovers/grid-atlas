import { expect, test } from '@playwright/test';

/** Switching theme may recolour but must never move anything: every visible element keeps its box. */
const geometry = () => [...document.querySelectorAll('main *, [data-testid="app-shell"] nav *, header *')]
  .filter(el => el.getClientRects().length && !el.closest('[data-testid="theme-toggle"]'))
  .slice(0, 400)
  .map(el => { const r = el.getBoundingClientRect(); return [el.tagName, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(':'); });

for (const locale of ['en', 'uk'] as const) {
  for (const [name, path] of [['home', ''], ['constructors', '/constructors'], ['driver profile', '/drivers/72']] as const) {
    for (const width of [1440, 390]) {
      test(`${locale} ${name} at ${width}px has identical geometry in dark and light`, async ({ browser }) => {
        const boxes: string[][] = [];
        for (const scheme of ['dark', 'light'] as const) {
          const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce' });
          const page = await context.newPage();
          await page.addInitScript(value => localStorage.setItem('grid-atlas-theme', value), scheme);
          await page.goto(`/${locale}${path}`, { waitUntil: 'networkidle' });
          await page.reload({ waitUntil: 'networkidle' }); // fonts use display:optional; measure with them cached in both themes
          await page.evaluate(() => document.fonts.ready);
          await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
          boxes.push(await page.evaluate(geometry));
          await context.close();
        }
        expect(boxes[0].length).toBeGreaterThan(20);
        expect(boxes[1].length).toBe(boxes[0].length);
        // Sub-pixel text metrics may round differently between two renders; anything over 2px is a real layout change.
        const drift = boxes[0].flatMap((box, index) => {
          const [tag, ...a] = box.split(':'); const [otherTag, ...b] = boxes[1][index].split(':');
          return tag !== otherTag || a.some((value, i) => Math.abs(Number(value) - Number(b[i])) > 2) ? [`${box} vs ${boxes[1][index]}`] : [];
        });
        expect(drift).toEqual([]);
      });
    }
  }
}
