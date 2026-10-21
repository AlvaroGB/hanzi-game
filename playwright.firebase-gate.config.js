/* global process */
import { defineConfig, devices } from '@playwright/test';

// Guest sign-in gate E2E with Firebase CONFIGURED (fake keys), so
// `firebaseConfigured` is true and the TitleScreen gate is live. The main
// config builds without Firebase, so it can never exercise this path.
// Every non-localhost request is aborted inside the specs: nothing reaches
// real Firebase / Google, and nobody ever signs in.
const port = 4174;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e-firebase',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  workers: process.env.CI ? 1 : undefined,
  timeout: 90_000,
  expect: { timeout: 12_000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'chromium-phone-390',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${port} --strictPort`,
    url: `${baseURL}/app/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      ...process.env,
      // Fake, non-empty values: enough for initializeApp() offline. Never real keys.
      VITE_FIREBASE_API_KEY: 'e2e-fake-api-key',
      VITE_FIREBASE_AUTH_DOMAIN: '127.0.0.1',
      VITE_FIREBASE_PROJECT_ID: 'duomian-e2e-fake',
      VITE_FIREBASE_STORAGE_BUCKET: 'duomian-e2e-fake.appspot.com',
      VITE_FIREBASE_MESSAGING_SENDER_ID: '1',
      VITE_FIREBASE_APP_ID: '1:1:web:e2efake',
      VITE_SENTRY_DSN: '',
    },
  },
});
