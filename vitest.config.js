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
    // Full vocab bank before tests (production boots HSK ≤1 only).
    setupFiles: ['src/test/setupVocab.js'],
    // node is sufficient for pure unit tests (srs logic etc); no DOM needed
  },
});
