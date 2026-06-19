// Entitlement check — does the signed-in user currently hold an active Pro
// subscription? Talks to Stripe's REST API directly (no `stripe` dependency).
import { applyGuards } from '../_guard.js';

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

export async function handleEntitlement(req, res) {
  const guard = await applyGuards(req, res, { limit: 30 });
  if (!guard.ok) return;
  if (!guard.uid) return res.status(401).json({ error: 'Please sign in.' });

  if (!stripeConfigured()) return res.status(200).json({ pro: false });

  try {
    const query = `metadata["uid"]:"${guard.uid}"`;
    const result = await stripeGet(`/subscriptions/search?query=${encodeURIComponent(query)}&limit=10`);
    const subs = Array.isArray(result?.data) ? result.data : [];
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
    return res.status(200).json({ pro: false, error: 'entitlement_unavailable' });
  }
}