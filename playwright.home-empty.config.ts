import { defineConfig } from '@playwright/test';
import base from './playwright.config';
export default defineConfig({ ...base, testDir: './tests/home-empty',
  outputDir: 'test-results/home-empty',
  projects: base.projects!.filter(project => project.name !== 'webkit-reliability'),
  webServer: (base.webServer as Array<object>).map((server, index) => index === 0
    ? { ...server, env: { GRID_ATLAS_BROWSER_EMPTY_RESULTS: '1' } } : server),
});
