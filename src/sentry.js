// Optional Sentry — only initializes when VITE_SENTRY_DSN is set at build time.
// Keeps local/dev free of noise and avoids loading Sentry when not configured.
// See docs/TOOLING.md.

import * as Sentry from '@sentry/react';

const dsn = typeof import.meta !== 'undefined' && import.meta.env
  ? import.meta.env.VITE_SENTRY_DSN
  : '';

export function initSentry() {
  if (!dsn || typeof window === 'undefined') return false;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE || 'production',
    // Keep traces light — learning app, not a high-volume SaaS dashboard.
    tracesSampleRate: Number(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE || 0.1),
    // Don't send PII from Google profile by default.
    sendDefaultPii: false,
  });
  return true;
}

export { Sentry };
