import { defineConfig, devices } from '@playwright/test';

// The sites are built and served by e2e/global-setup.mjs (static files, dependency-free server).
// Locally, without system browser libraries: `. scripts/browser-env.sh` first. In CI: `playwright install --with-deps chromium`.
export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.spec\.mjs/,
  globalSetup: './e2e/global-setup.mjs',
  fullyParallel: true,
  workers: 2, // more parallel Chromium instances crash on small CI machines
  retries: 1, // one retry: a full parallel run occasionally hits a slow first load
  reporter: [['list']],
  outputDir: 'test-results',
  use: { trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
