import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/foundation',outputDir:'test-results/foundation',workers:1,retries:0,
  use:{baseURL:'http://127.0.0.1:3410',trace:'retain-on-failure'},
  projects:[{name:'desktop',use:{...devices['Desktop Chrome']}},{name:'mobile',use:{...devices['Pixel 7']}}],
  webServer:{command:'bash scripts/run-content-foundation.sh',url:'http://127.0.0.1:3410/en',reuseExistingServer:false},
});
