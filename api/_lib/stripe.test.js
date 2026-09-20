import { afterEach, describe, expect, it } from 'vitest';
import { stripeConfigError } from './stripe.js';

afterEach(() => {
  delete process.env.STRIPE_SECRET_KEY;
});

describe('stripeConfigError', () => {
  it('reports missing secret key', () => {
    delete process.env.STRIPE_SECRET_KEY;
    expect(stripeConfigError()).toBe('Missing STRIPE_SECRET_KEY');
  });

  it('is null when the secret key is set', () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_placeholder';
    expect(stripeConfigError()).toBeNull();
  });
});

