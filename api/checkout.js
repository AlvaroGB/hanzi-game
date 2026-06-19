// Stripe Checkout — start a Pro subscription. Talks to Stripe's REST API
// directly (form-encoded), so there's NO `stripe` npm dependency and nothing to
// install. Dormant until STRIPE_SECRET_KEY + a price id are set in the env, so
// a stock deploy simply reports "not set up" instead of erroring.
//
// The subscription is tied to the caller's verified Firebase uid (via the shared
// guard) through client_reference_id and subscription metadata, so the
// entitlement endpoint can later look it up with no database.
import { applyGuards } from './_guard.js';

const STRIPE_BASE = 'https://api.stripe.com/v1';

function priceFor(plan) {
  return plan === 'annual'
    ? (process.env.STRIPE_PRICE_ANNUAL || process.env.STRIPE_PRICE_MONTHLY)
    : (process.env.STRIPE_PRICE_MONTHLY || process.env.STRIPE_PRICE_ANNUAL);
}

export function stripeConfigured() {
  return !!(process.env.STRIPE_SECRET_KEY && (process.env.STRIPE_PRICE_MONTHLY || process.env.STRIPE_PRICE_ANNUAL));
}

// Minimal form-encoder for the flat (already bracket-named) param map.
function encodeForm(params) {
  return Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

export async function createCheckoutSession({ uid, plan = 'monthly', returnUrl }) {
  const price = priceFor(plan);
  const origin = (returnUrl || '').replace(/\/$/, '') || '';
  const params = {
    mode: 'subscription',
    'line_items[0][price]': price,
    'line_items[0][quantity]': '1',
    success_url: `${origin}/?checkout=success`,
    cancel_url: `${origin}/?checkout=cancel`,
    client_reference_id: uid,
    'metadata[uid]': uid,
    'subscription_data[metadata][uid]': uid,
    allow_promotion_codes: 'true',
  };

  const resp = await fetch(`${STRIPE_BASE}/checkout/sessions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: encodeForm(params),
  });
  const data = await resp.json();
  if (!resp.ok) {
    const err = new Error(data?.error?.message || `Stripe ${resp.status}`);
    err.status = resp.status;
    throw err;
  }
  return { url: data.url, id: data.id };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Checkout always requires a signed-in account (the subscription is keyed to
  // the uid), regardless of the global REQUIRE_AUTH flag.
  const guard = await applyGuards(req, res, { limit: 10 });
  if (!guard.ok) return;
  if (!guard.uid) return res.status(401).json({ error: 'Please sign in to subscribe.' });

  if (!stripeConfigured()) {
    return res.status(503).json({ error: 'Subscriptions aren’t enabled yet.' });
  }

  try {
    const { plan = 'monthly', returnUrl } = req.body || {};
    const session = await createCheckoutSession({ uid: guard.uid, plan, returnUrl });
    return res.status(200).json(session);
  } catch (err) {
    console.error('Checkout error:', err?.status, err?.message || err);
    return res.status(err?.status >= 400 && err?.status < 600 ? err.status : 500)
      .json({ error: 'Could not start checkout. Please try again.' });
  }
}
