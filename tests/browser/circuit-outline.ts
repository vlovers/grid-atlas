import { expect, type Page } from '@playwright/test';
import rights from '../../apps/web/src/components/circuit-outline-rights.json';
import corners from '../../apps/web/src/components/editorial/circuit-corners/index.json';

/**
 * The owner confirmed the outlines by Jules Roy whose origin is proven (docs/media/historical-circuit-svg-provenance.md), and nothing else.
 * So a circuit page without published photographs may hold these files only, each with its attribution, and the race visual
 * shows the outline of exactly the selected layout, or none.
 */
export async function expectConfirmedOutlinesOnly(page: Page, selectedLayout: string | null) {
  const images = await page.getByTestId('circuit-dossier').locator('img').evaluateAll(nodes => nodes.map(node => ({
    src: node.getAttribute('src') ?? '', credit: node.closest('figure')?.querySelector('[data-testid="circuit-outline-credit"]')?.textContent ?? '' })));
  for (const { src, credit } of images) {
    const id = /^\/circuit-layouts\/([a-z0-9-]+)\.svg$/.exec(src)?.[1] ?? '';
    expect(Object.hasOwn(rights.files, id), `unconfirmed image ${src}`).toBe(true);
    expect(credit, src).toMatch(/Jules Roy.*F1DB.*CC BY 4\.0.*Grid Atlas/);
  }
  const visual = page.getByTestId('circuit-track-visual').locator('img');
  if (selectedLayout) await expect(visual).toHaveAttribute('src', `/circuit-layouts/${selectedLayout}.svg`);
  else await expect(visual).toHaveCount(0);
}

/** A circuit has either the checked corner reference or the notice that explains why there is none. */
export async function expectCornerSection(page: Page, circuitId: string) {
  const published = (corners as string[]).includes(circuitId);
  await expect(page.getByTestId(published ? 'corner-explorer' : 'circuit-corner-status')).toBeVisible();
  await expect(page.getByTestId(published ? 'circuit-corner-status' : 'corner-explorer')).toHaveCount(0);
}
