/* global process */
import { defineConfig, devices } from '@playwright/test';

const defaultBaseURL = 'http://127.0.0.1:4173';
const baseURL = process.env.PLAYWRIGHT_BASE_URL || defaultBaseURL;
const parsedBaseURL = new URL(baseURL);
const isLocalBaseURL = ['127.0.0.1', 'localhost'].includes(parsedBaseURL.hostname);

if (!isLocalBaseURL) {
  throw new Error(`Refusing to run Playwright against non-local base URL: ${baseURL}`);
}

// E2E against the Vite preview server. Unit tests stay on Vitest (`npm test`).
// Guest flows only — no Firebase login, Stripe, or AI keys required.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  workers: process.env.CI ? 1 : undefined,
  timeout: 60_000,
  expect: { timeout: 12_000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        // Build WITHOUT Firebase keys so firebaseConfigured is false and the
        // hard sign-in TitleScreen does not lock out guest E2E (see MinimalApp).
        // Production builds still embed real VITE_FIREBASE_* from the env.
        command: process.env.PLAYWRIGHT_SKIP_BUILD
          ? 'npm run preview -- --host 127.0.0.1 --port 4173'
          : 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173',
        url: 'http://127.0.0.1:4173',
        reuseExistingServer: !process.env.CI,
        timeout: 300_000,
        env: {
          ...process.env,
          VITE_FIREBASE_API_KEY: '',
          VITE_FIREBASE_AUTH_DOMAIN: '',
          VITE_FIREBASE_PROJECT_ID: '',
          VITE_FIREBASE_STORAGE_BUCKET: '',
          VITE_FIREBASE_MESSAGING_SENDER_ID: '',
          VITE_FIREBASE_APP_ID: '',
          VITE_SENTRY_DSN: '',
        },
      },
});
