/* eslint-env node */
import Stripe from 'stripe';

let stripeClient = null;

/** Stable reason when live Stripe env is incomplete. Callers must 503 this. */
export function stripeConfigError() {
  if (!process.env.STRIPE_SECRET_KEY) return 'Missing STRIPE_SECRET_KEY';
  return null;
}

export function getStripe() {
  const missing = stripeConfigError();
  if (missing) {
    throw new Error(missing);
  }
  if (stripeClient) return stripeClient;
  stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2026-02-25.clover',
  });
  return stripeClient;
}
