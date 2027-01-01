import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'src/**/*.{test,spec}.{js,jsx,ts,tsx}',
      'api/**/*.{test,spec}.{js,jsx,ts,tsx}',
    ],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.claude/**',
      '**/hanzi-game/**',
      '**/test-results/**',
      '**/tmp/**'
    ],
    globals: true,
    // Unit tests must never be able to initialise the real Firebase project.
    env: {
      VITE_FIREBASE_API_KEY: '',
      VITE_FIREBASE_AUTH_DOMAIN: '',
      VITE_FIREBASE_PROJECT_ID: '',
      VITE_FIREBASE_STORAGE_BUCKET: '',
      VITE_FIREBASE_MESSAGING_SENDER_ID: '',
      VITE_FIREBASE_APP_ID: '',
    },
    // Full vocab bank before tests (production boots HSK ≤1 only).
    setupFiles: ['src/test/setupVocab.js'],
    // node is sufficient for pure unit tests (srs logic etc); no DOM needed
  },
});
