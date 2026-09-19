import { describe, expect, it } from 'vitest';
import { CHECKOUT_UNAVAILABLE_COPY, isCheckoutUnavailable } from './checkout.js';

describe('isCheckoutUnavailable', () => {
  it('treats 503 and missing-key errors as the Ko-fi fallback', () => {
    expect(isCheckoutUnavailable({ status: 503, message: 'Missing STRIPE_SECRET_KEY' })).toBe(true);
    expect(isCheckoutUnavailable({ message: 'Missing STRIPE_SECRET_KEY' })).toBe(true);
    expect(isCheckoutUnavailable({ message: "Checkout isn’t available in this build yet." })).toBe(true);
    expect(isCheckoutUnavailable({ message: CHECKOUT_UNAVAILABLE_COPY })).toBe(true);
  });

  it('does not treat auth or generic failures as a Ko-fi fallback', () => {
    expect(isCheckoutUnavailable({ status: 401, message: 'Not signed in' })).toBe(false);
    expect(isCheckoutUnavailable({ status: 500, message: 'Checkout failed' })).toBe(false);
    expect(isCheckoutUnavailable(null)).toBe(false);
  });
});
