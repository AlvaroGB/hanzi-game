// Client side of the Pro subscription flow.
//
// startCheckout() asks the serverless /api/checkout endpoint for a Stripe
// Checkout session and redirects the browser to it. refreshEntitlement() asks
// /api/entitlement whether the signed-in user currently has an active
// subscription and caches the result via plan.js. Both degrade gracefully when
// the backend isn't configured yet (e.g. local dev, or before Stripe keys are
// set) so the UI can surface an honest message instead of crashing.

import { authHeaders } from '../firebase';
import { setLocalPlan } from './plan.js';

async function postJson(url, body) {
  const resp = await fetch(url, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body || {}),
  });
  const ct = resp.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    // Dev SPA fallback (no such API route) returns HTML — treat as "not set up".
    throw new Error('Checkout isn’t available in this build yet.');
  }
  const data = await resp.json();
  if (!resp.ok || data.error) throw new Error(data.error || `Checkout failed (${resp.status})`);
  return data;
}

// Create a Checkout session and redirect. `plan` is 'monthly' | 'annual'.
export async function startCheckout(plan = 'monthly') {
  const data = await postJson('/api/checkout', {
    plan,
    returnUrl: window.location.origin,
  });
  if (data.url) {
    window.location.href = data.url;
    return true;
  }
  throw new Error('Checkout session could not be created.');
}

// Refresh the cached entitlement from the server (Stripe-derived). Returns the
// plan object. Safe to call on sign-in and on return from checkout.
export async function refreshEntitlement() {
  try {
    const data = await postJson('/api/entitlement', {});
    const plan = data && data.pro
      ? { pro: true, until: data.until || null, plan: data.plan || null, email: data.email || null }
      : { pro: false };
    setLocalPlan(plan);
    return plan;
  } catch {
    // Endpoint absent/unreachable → leave the cached plan untouched.
    return null;
  }
}
