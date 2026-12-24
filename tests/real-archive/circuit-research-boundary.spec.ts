import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const folder = 'apps/web/src/components/editorial/';
const research = ['extra', 'next20', 'final33'].flatMap(name => JSON.parse(readFileSync(`${folder}circuit-${name}-stories.json`, 'utf8')));
const release = JSON.parse(readFileSync(`${folder}circuit-release.json`, 'utf8'));
const publicStories = ['extra', 'next20', 'final33'].flatMap(name => JSON.parse(readFileSync(`${folder}archive-summaries/circuit-${name}-stories.json`, 'utf8')));

// Circuits outside this cohort use the older page, which shows the narrative moments next to the dossier.
const cohort = new Set(JSON.parse(readFileSync(`${folder}circuit-targets.json`, 'utf8')).targets.map((row: { circuit_id: string }) => row.circuit_id));

for (const locale of ['en', 'uk'] as const) {
  test(`${locale}: every actual circuit keeps unreviewed candidate prose outside public routes`, async ({ page, request }) => {
    test.setTimeout(180_000);
    const circuits = (await (await request.get('http://127.0.0.1:3350/api/circuits?limit=100')).json()).data;
    expect(circuits).toHaveLength(78);
    for (const circuit of circuits) {
      const response = await request.get(`/` + locale + `/circuits/${circuit.id}`);
      expect(response.status(), circuit.external_id).toBe(200);
      const html = await response.text();
      expect(html, circuit.external_id).not.toContain('data-candidate-position');
      expect(html, circuit.external_id).not.toContain('bend-review-');
      expect(html, circuit.external_id).not.toContain('data-testid="circuit-article-reader"');
      const draft = research.find(story => story.id === circuit.external_id);
      const existing = publicStories.find(story => story.id === circuit.external_id);
      if (draft && existing && draft.description[locale] !== existing.description[locale]) {
        // Assert exact prose after HTML entity decoding through the real browser.
        await page.goto(`/${locale}/circuits/${circuit.id}`);
        await expect(page.getByTestId('circuit-corner-guide')).toHaveCount(0);
        await expect(page.locator('body')).not.toContainText(draft.description[locale]);
        // Owner policy 2026-12-01: a circuit with a valid automated edition shows that edition; every other circuit
        // keeps its existing public summary. Research drafts never appear either way.
        const automated = release.editions.some((edition: { circuit_id: string; actor: string }) => edition.circuit_id === circuit.external_id && edition.actor === 'automated');
        await expect(page.getByTestId('circuit-moments')).toHaveCount(automated && cohort.has(circuit.external_id) ? 0 : 1);
        if (!automated) {
          await expect(page.getByTestId('circuit-biography')).toContainText(existing.description[locale]);
          await expect(page.getByTestId('circuit-moments')).not.toContainText(existing.description[locale]);
          await expect(page.getByTestId('circuit-moments').locator('a[href="' + existing.source + '"]')).toHaveCount(1);
        }
      }
      const article = await request.get(`http://127.0.0.1:3350/api/circuits/${circuit.id}/article?locale=${locale}`);
      expect(article.status()).toBe(404);
      expect(article.headers()['cache-control']).toContain('no-store');
    }
  });
}
