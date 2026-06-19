// Entitlement / paywall model (consumer subscription: free tier + 7-day trial +
// Pro unlock).
//
// DORMANT BY DEFAULT. The whole paywall is off unless explicitly enabled, so the
// live app keeps everything free until real payments exist — we never lock out
// current users before they can actually pay. Enable it by either:
//   • building with VITE_PAYWALL=1, or
//   • setting localStorage 'hanzi_paywall' = '1' (handy for previewing).
//
// Pro entitlement is cached in localStorage under 'hanzi_plan' as
//   { pro, until, trialing, trialDaysLeft, status, plan, cancelAtPeriodEnd }
// and is derived from the signed-in user's Firestore access profile (the same
// record the Stripe webhook updates — see api/billing + api/webhooks/stripe.js).
// The cache lets the UI render instantly and work offline between profile reads.
//
// Trials are a Firestore timestamp, NOT a Stripe object: a new account starts in
// `trialing` with `trialEndsAt = signup + 7d` (buildInitialAccessProfile). No
// webhook ends it — `isTrialActive`/the `until` TTL below expire it by the
// clock. Paying converts the account to an `active` Stripe subscription.

import {
  normalizeAccessProfile,
  hasPaidAccess,
  isTrialActive,
  getTrialDaysRemaining,
} from '../utils/access.js';

export const PLAN_KEY = 'hanzi_plan';
const PAYWALL_FLAG_KEY = 'hanzi_paywall';

// Features reserved for Pro. Everything not listed here is always free.
export const PRO_FEATURES = new Set(['teahouse', 'bloom', 'hsk2', 'hsk3']);

// HSK levels available on the free tier.
export const FREE_HSK_LEVELS = [1];

// Display pricing for the paywall. Single source for the minimal UI copy; the
// real charge (and local-currency presentment) is set by the Stripe price the
// checkout resolves by lookup key. Keep in sync with the Stripe products.
export const PRO_PRICES = {
  monthly: { id: 'monthly', label: 'Monthly', amount: '$9.99', cadence: '/mo' },
  annual: {
    id: 'annual', label: 'Annual', amount: '$79.99', cadence: '/yr',
    sub: '$6.67/mo · save 33%', badge: 'Best value',
  },
};

export const TRIAL_DAYS = 7;

export function paywallEnabled() {
  try {
    if (import.meta.env && import.meta.env.VITE_PAYWALL === '1') return true;
    return localStorage.getItem(PAYWALL_FLAG_KEY) === '1';
  } catch { return false; }
}

export function getPlan() {
  try {
    const raw = localStorage.getItem(PLAN_KEY);
    if (!raw) return { pro: false };
    const p = JSON.parse(raw);
    if (!p || !p.pro) return { pro: false };
    if (p.until && Date.now() > p.until) return { pro: false, expired: true };
    return p;
  } catch { return { pro: false }; }
}

export function isPro() {
  return getPlan().pro === true;
}

// Cache an entitlement (derived from the Firestore profile, or after checkout).
export function setLocalPlan(plan) {
  try { localStorage.setItem(PLAN_KEY, JSON.stringify(plan || { pro: false })); } catch {}
}

// Derive the cached-plan shape from a raw Firestore users/{uid} profile doc.
// Pro is true for an active subscription OR an active 7-day trial (hasPaidAccess
// covers both). `until` is a client-side expiry guard: for a trial it's the
// trial end (nothing else revokes a no-card trial, so the clock must); for a
// paid sub it's left null and the live profile listener handles downgrades.
export function planFromProfile(profile) {
  const norm = normalizeAccessProfile(profile || {});
  if (!hasPaidAccess(norm)) return { pro: false };
  const trialing = isTrialActive(norm);
  return {
    pro: true,
    trialing,
    trialDaysLeft: trialing ? getTrialDaysRemaining(norm) : 0,
    status: norm.accessStatus,
    plan: norm.accessPlan,
    cancelAtPeriodEnd: Boolean(norm.subscriptionCancelAtPeriodEnd),
    until: trialing ? (norm.trialEndsAt || null) : null,
  };
}

// True while the user is on the free 7-day trial (not a paid subscriber).
export function isTrialing() {
  const p = getPlan();
  return Boolean(p.pro && p.trialing);
}

// Whole days left in the trial (0 if not trialing).
export function trialDaysLeft() {
  const p = getPlan();
  return p.pro && p.trialing ? (p.trialDaysLeft || 0) : 0;
}

export function clearPlan() {
  try { localStorage.removeItem(PLAN_KEY); } catch {}
}

// Is a given feature gated right now? True only when the paywall is live, the
// user isn't Pro, and the feature is a Pro feature.
export function isLocked(feature) {
  if (!paywallEnabled()) return false;
  if (isPro()) return false;
  return PRO_FEATURES.has(feature);
}

// Which HSK levels the user may actually study/browse, given their plan.
export function allowedHskLevels(selected) {
  const sel = Array.isArray(selected) && selected.length ? selected : [1];
  if (!paywallEnabled() || isPro()) return sel;
  return sel.filter(l => FREE_HSK_LEVELS.includes(l)).length
    ? sel.filter(l => FREE_HSK_LEVELS.includes(l))
    : [1];
}

// Is an HSK level itself a Pro feature (for lock badges in pickers)?
export function isHskLevelLocked(level) {
  if (!paywallEnabled() || isPro()) return false;
  return !FREE_HSK_LEVELS.includes(level);
}
