// Entitlement check — does the signed-in user currently hold an active Pro
// subscription? Mirrors api/checkout.js: talks to Stripe's REST API directly
// (no `stripe` dependency), and stays dormant until STRIPE_SECRET_KEY is set.
//
// No database: at checkout we stamp the caller's Firebase uid into the
// subscription metadata, so here we find their subscription with Stripe Search
// keyed on that uid. Returns { pro, until, plan } which the client caches via
// plan.js. On any misconfiguration / error we report `pro: false` rather than
// erroring, so the UI degrades to the free tier instead of crashing.
import { applyGuards } from './_guard.js';

const STRIPE_BASE = 'https://api.stripe.com/v1';

function stripeConfigured() {
  return !!process.env.STRIPE_SECRET_KEY;
}

function planForPrice(priceId) {
  if (!priceId) return null;
  if (priceId === process.env.STRIPE_PRICE_ANNUAL) return 'annual';
  if (priceId === process.env.STRIPE_PRICE_MONTHLY) return 'monthly';
  return null;
}

async function stripeGet(path) {
  const resp = await fetch(`${STRIPE_BASE}${path}`, {
    headers: { 'Authorization': `Bearer ${process.env.STRIPE_SECRET_KEY}` },
  });
  const data = await resp.json();
  if (!resp.ok) {
    const err = new Error(data?.error?.message || `Stripe ${resp.status}`);
    err.status = resp.status;
    throw err;
  }
  return data;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Entitlement is per-account, so a verified uid is required regardless of the
  // global REQUIRE_AUTH flag.
  const guard = await applyGuards(req, res, { limit: 30 });
  if (!guard.ok) return;
  if (!guard.uid) return res.status(401).json({ error: 'Please sign in.' });

  // Paywall backend not wired up → everyone is on the free tier. Not an error.
  if (!stripeConfigured()) return res.status(200).json({ pro: false });

  try {
    const query = `metadata["uid"]:"${guard.uid}"`;
    const result = await stripeGet(`/subscriptions/search?query=${encodeURIComponent(query)}&limit=10`);
    const subs = Array.isArray(result?.data) ? result.data : [];
    // active or trialing counts as Pro; past_due/canceled/incomplete do not.
    const active = subs.find(s => s.status === 'active' || s.status === 'trialing');
    if (!active) return res.status(200).json({ pro: false });

    const priceId = active.items?.data?.[0]?.price?.id || active.plan?.id || null;
    return res.status(200).json({
      pro: true,
      until: active.current_period_end ? active.current_period_end * 1000 : null,
      plan: planForPrice(priceId),
    });
  } catch (err) {
    console.error('Entitlement error:', err?.status, err?.message || err);
    // Don't claim Pro on error; let the client keep whatever it already cached.
    return res.status(200).json({ pro: false, error: 'entitlement_unavailable' });
  }
}
