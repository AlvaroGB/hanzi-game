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
  ACCESS_STATUSES,
} from '../utils/access.js';

export const PLAN_KEY = 'hanzi_plan';
const DAY_MS = 24 * 60 * 60 * 1000;
const PAYWALL_FLAG_KEY = 'hanzi_paywall';

// Offline grace for an unverified paid plan. A paid subscription caches with
// `until: null` and leans on the live entitlement listener to revoke it when the
// sub lapses (canceled/unpaid). If the listener never confirms this session
// (offline, errored, or unmounted), we still trust a *recently* confirmed cache
// so a legit Pro user briefly offline isn't locked out — but past this window an
// unconfirmed paid cache is treated as unverified and stops granting Pro, so a
// canceled sub can't serve stale Pro forever. Online, the listener re-verifies in
// seconds and this window never comes into play.
const VERIFY_GRACE_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

// In-memory, per-page-load: has the live entitlement listener confirmed the
// signed-in user's Firestore profile yet this session? Reset on every reload.
let sessionVerified = false;

// Called by the entitlement listener (checkout.js) after it mirrors a fresh
// live profile into the cache. Marks this session verified and stamps the cached
// paid plan with the confirmation time so the offline grace above can trust it on
// a later, listener-less launch.
export function markEntitlementVerified() {
  sessionVerified = true;
  try {
    const raw = localStorage.getItem(PLAN_KEY);
    if (!raw) return;
    const p = JSON.parse(raw);
    if (p && p.pro) {
      p.verifiedAt = Date.now();
      localStorage.setItem(PLAN_KEY, JSON.stringify(p));
    }
  } catch {}
}

// Test/analytics seam: has the live profile been confirmed this session?
export function isEntitlementVerified() {
  return sessionVerified;
}

// Reset the session-verified flag. Exists for tests; also safe to call on
// sign-out so a new identity re-verifies from scratch.
export function resetEntitlementVerification() {
  sessionVerified = false;
}

function verifiedRecently(verifiedAt) {
  return typeof verifiedAt === 'number' && (Date.now() - verifiedAt) < VERIFY_GRACE_MS;
}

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

// Soft-launch checkout (no autónomo/Stripe legal setup required yet). Pro is
// sold as a monthly membership on Ko-fi and unlocked by hand: a subscriber is
// granted access by email through the admin console (api/admin/access.js)
// within ~24h. Company seats use the same gift-grant path (bulk paste in Admin).
// Stripe Checkout remains implemented (api/billing + webhooks) for a later hard
// launch; the minimal Paywall intentionally does not call it until then.
// KOFI_URL is where the paywall sends a signed-in user once their trial is spent.
export const KOFI_URL = 'https://ko-fi.com/alvarogarcia3724';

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
    // Trial (or any plan carrying a TTL) self-expires by the clock.
    if (p.until && Date.now() > p.until) return { pro: false, expired: true };
    // Defensive re-verify for paid plans. A paid subscription caches with
    // `until: null` and relies on the live listener to revoke it when the sub
    // lapses; a canceled sub caches `{ pro:true, until:null }` and — if the
    // listener never confirms this session — would otherwise serve Pro forever.
    // So a paid, non-trial plan is trusted only while the listener has confirmed
    // the live profile this session OR the last confirmation is within the
    // offline grace window. Either way the listener re-verifies (and re-grants)
    // the instant it connects, so a genuinely-offline Pro user isn't locked out.
    // The owner plan is exempt: there's no subscription to lapse, and the client
    // gate is cosmetic anyway (the server re-checks isAdminEmail on every call).
    if (!p.until && !p.trialing && !p.owner && !sessionVerified && !verifiedRecently(p.verifiedAt)) {
      return { pro: false, unverified: true };
    }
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
  if (!hasPaidAccess(norm)) {
    // Preserve *why* there's no Pro so the UI can tell a spent trial ("your
    // 7-day trial ended") apart from a plain free account that never trialed. A
    // profile still flagged `trialing` whose trialEndsAt clock has run out is a
    // spent trial — nothing server-side flips the status, the clock does.
    if (norm.accessStatus === ACCESS_STATUSES.TRIALING
        && typeof norm.trialEndsAt === 'number' && norm.trialEndsAt <= Date.now()) {
      return { pro: false, trialEnded: true };
    }
    return { pro: false };
  }
  const trialing = isTrialActive(norm);
  return {
    pro: true,
    trialing,
    trialDaysLeft: trialing ? getTrialDaysRemaining(norm) : 0,
    status: norm.accessStatus,
    plan: norm.accessPlan,
    cancelAtPeriodEnd: Boolean(norm.subscriptionCancelAtPeriodEnd),
    // A trial expires by its trialEndsAt clock; a time-boxed admin gift/license
    // expires by its accessExpiresAt clock (so it self-revokes in the cache even
    // offline, like a trial). A forever gift and a paid sub both leave until:null
    // and lean on the live entitlement listener for downgrades.
    until: trialing ? (norm.trialEndsAt || null) : (norm.accessExpiresAt || null),
  };
}

// The owner/admin account is always fully Pro on the client — mirrors the
// server-side isAdminEmail bypass in api/_ai/entitlement.js so the operator is
// never blocked by their own paywall on ANY surface (Bloom, Tea House, HSK 2–3,
// locked Tales, the Settings badge). A "forever" plan: no trial clock, no TTL.
// The owner's Firestore doc is NOT marked paid, so deriving from the profile
// like everyone else walls the operator off (that regression shipped once).
export function ownerPlan() {
  return {
    pro: true,
    trialing: false,
    trialDaysLeft: 0,
    status: 'active',
    plan: 'pro_individual',
    cancelAtPeriodEnd: false,
    until: null,
    owner: true,
  };
}

// Resolve the cached plan for a signed-in user: the owner is unconditionally Pro;
// everyone else derives from their Firestore access profile. Single seam so the
// admin unlock lives in one place (checkout.js calls this from the live listener).
export function resolvePlan(profile, { isAdmin = false } = {}) {
  return isAdmin ? ownerPlan() : planFromProfile(profile);
}

// True while the user is on the free 7-day trial (not a paid subscriber).
export function isTrialing() {
  const p = getPlan();
  return Boolean(p.pro && p.trialing);
}

// Whole days left in the trial (0 if not trialing). Derive from the trial-end
// timestamp (`until`) so it stays live on a long session or a cached load —
// the cached `trialDaysLeft` was computed when the profile was last read and
// goes stale by the clock. Ceil of the ms remaining, floored at 1 while the
// trial is still active (so an active trial never reads "0 days left"); fall
// back to the cached count only if there's no `until` to compute from.
export function trialDaysLeft(now = Date.now()) {
  const p = getPlan();
  if (!(p.pro && p.trialing)) return 0;
  if (typeof p.until === 'number') {
    const msLeft = p.until - now;
    return msLeft > 0 ? Math.max(1, Math.ceil(msLeft / DAY_MS)) : 0;
  }
  return p.trialDaysLeft || 0;
}

// True when a signed-in trial has been spent (the 7-day clock ran out) and the
// user hasn't upgraded — distinct from a plain free account that never trialed,
// so the trial-ended nudge only shows to someone who actually had the trial.
// Reads the raw cache directly: getPlan() collapses every non-Pro plan to
// { pro:false } and would drop the trialEnded marker planFromProfile stamps.
// Also treats a still-cached *trialing* plan whose `until` has passed as ended,
// so the nudge appears the instant the trial lapses — before the entitlement
// listener re-mirrors the profile into the cache.
export function isTrialEnded(now = Date.now()) {
  try {
    const raw = localStorage.getItem(PLAN_KEY);
    if (!raw) return false;
    const p = JSON.parse(raw);
    if (!p) return false;
    if (p.pro) return Boolean(p.trialing && typeof p.until === 'number' && now > p.until);
    return p.trialEnded === true;
  } catch { return false; }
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
