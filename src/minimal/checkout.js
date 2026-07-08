// Client side of the Pro subscription flow (Backend B — api/billing/*).
//
//   • startCheckout(interval)   → POST /api/billing/checkout, redirect to Stripe.
//   • openCustomerPortal()      → POST /api/billing/customer-portal, redirect to
//                                 Stripe's billing portal (change card / cancel).
//   • subscribeEntitlement(uid) → live-subscribe to the user's Firestore access
//                                 profile and keep the cached plan in sync. This
//                                 is how the app learns the user became Pro after
//                                 a webhook lands, with no polling.
//
// Entitlement is read from Firestore (the record the Stripe webhook writes), not
// a bespoke HTTP endpoint — so checkout, renewals, cancellations and the 7-day
// trial all flow through one real-time source of truth. Everything degrades
// gracefully when the backend isn't configured yet (local dev / pre-Stripe).

import { authHeaders, onUserProfile } from '../firebase';
import { ACCESS_PLANS } from '../utils/access.js';
import { setLocalPlan, resolvePlan, markEntitlementVerified } from './plan.js';
import { isAdmin } from './admin.js';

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
  if (!resp.ok || data.error) throw new Error(data.error || `Request failed (${resp.status})`);
  return data;
}

// Create a Checkout session and redirect. `interval` is 'monthly' | 'annual'
// (mapped to Stripe's 'monthly' | 'yearly' lookup-key convention).
export async function startCheckout(interval = 'monthly') {
  const data = await postJson('/api/billing/checkout', {
    plan: ACCESS_PLANS.PRO_INDIVIDUAL,
    interval: interval === 'annual' ? 'yearly' : interval,
  });
  if (data.url) {
    window.location.href = data.url;
    return true;
  }
  throw new Error('Checkout session could not be created.');
}

// Seed/refresh the server-owned profile on sign-in. The server (Admin SDK)
// creates a new account's profile in the 7-day trial and corrects entitlement
// drift — fields the client isn't allowed to write (firestore.rules). Safe to
// call every sign-in; degrades silently if the backend isn't configured yet.
export async function bootstrapAccount() {
  try {
    return await postJson('/api/account/bootstrap', {});
  } catch {
    return null;
  }
}

// Open Stripe's customer portal so the user can update their card or cancel.
export async function openCustomerPortal() {
  const data = await postJson('/api/billing/customer-portal', {});
  if (data.url) {
    window.location.href = data.url;
    return true;
  }
  throw new Error('Could not open the subscription portal.');
}

// Live-subscribe to the signed-in user's access profile and mirror it into the
// cached plan. Returns an unsubscribe fn. `onChange` fires after each refresh so
// the caller can re-render. Picking up a post-checkout upgrade is automatic: the
// webhook writes the profile, the listener fires, the cache updates.
export function subscribeEntitlement(uid, onChange, user = null) {
  if (!uid) {
    setLocalPlan({ pro: false });
    onChange?.({ pro: false });
    return () => {};
  }
  // The owner account is always Pro client-side (see resolvePlan / ownerPlan),
  // regardless of what its billing profile says — so the operator can't be locked
  // out of their own Pro features.
  const admin = isAdmin(user);
  return onUserProfile(uid, (profile) => {
    const plan = resolvePlan(profile, { isAdmin: admin });
    setLocalPlan(plan);
    // The live profile just confirmed the entitlement — mark the session
    // verified and stamp the cache so getPlan() trusts a paid plan without
    // needing the listener again until the offline grace lapses.
    markEntitlementVerified();
    onChange?.(plan);
  });
}
