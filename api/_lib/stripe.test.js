import { afterEach, describe, expect, it, vi } from 'vitest';

const STRIPE_MODULE = './stripe.js';

afterEach(() => {
  vi.resetModules();
  delete process.env.STRIPE_SECRET_KEY;
});

describe('stripeConfigError', () => {
  it('reports missing secret key', async () => {
    delete process.env.STRIPE_SECRET_KEY;
    const { stripeConfigError } = await import(STRIPE_MODULE);
    expect(stripeConfigError()).toBe('Missing STRIPE_SECRET_KEY');
  });

  it('is null when the secret key is set', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_placeholder';
    const { stripeConfigError } = await import(STRIPE_MODULE);
    expect(stripeConfigError()).toBeNull();
  });
});
