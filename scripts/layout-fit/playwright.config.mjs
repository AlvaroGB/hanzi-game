// Drill viewport-fit sweep. Localhost dev server only (guest mode):
//   npx vite --mode guest --port 5199 --strictPort --host 127.0.0.1
//   npx playwright test -c scripts/layout-fit/playwright.config.mjs
import { defineConfig } from '@playwright/test';

const baseURL = process.env.FIT_BASE_URL || 'http://127.0.0.1:5199';
if (!['127.0.0.1', 'localhost'].includes(new URL(baseURL).hostname)) {
  throw new Error(`Refusing to run the fit sweep against non-local ${baseURL}`);
}

export default defineConfig({
  testDir: '.',
  testMatch: /\.spec\.mjs$/,
  timeout: 240_000,
  workers: 3,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL,
    launchOptions: {
      executablePath: process.env.FIT_CHROME || '/usr/bin/google-chrome',
      args: ['--no-sandbox'],
    },
  },
});
