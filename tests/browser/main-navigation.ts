import type { Locator, Page } from '@playwright/test';

/** The main navigation as a reader reaches it: in the header on a wide screen, behind the menu button on a phone. */
export async function mainNavigation(page: Page, label: string): Promise<Locator> {
  const menu = page.getByTestId('site-header').locator('button[aria-haspopup="dialog"]');
  if (!await menu.isVisible()) return page.getByTestId('site-header').getByRole('navigation', { name: label });
  await menu.click();
  return page.getByRole('dialog').getByRole('navigation', { name: label });
}

/** The language links: in the header on a wide screen, in the menu on a phone. */
export async function openLanguages(page: Page): Promise<void> {
  const menu = page.getByTestId('site-header').locator('button[aria-haspopup="dialog"]');
  if (await menu.isVisible() && !await page.getByRole('dialog').isVisible()) await menu.click();
}
