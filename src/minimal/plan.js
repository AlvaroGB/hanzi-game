// Entitlement / paywall model (consumer subscription: free tier + Pro unlock).
//
// DORMANT BY DEFAULT. The whole paywall is off unless explicitly enabled, so the
// live app keeps everything free until real payments exist — we never lock out
// current users before they can actually pay. Enable it by either:
//   • building with VITE_PAYWALL=1, or
//   • setting localStorage 'hanzi_paywall' = '1' (handy for previewing).
//
// Pro entitlement is cached in localStorage under 'hanzi_plan' as
//   { pro: true, until: <epoch ms | null>, plan: 'monthly'|'annual', email }
// and is refreshed from /api/entitlement (Stripe-derived) when signed in. The
// cache lets the UI render instantly and work offline between checks.

export const PLAN_KEY = 'hanzi_plan';
const PAYWALL_FLAG_KEY = 'hanzi_paywall';

// Features reserved for Pro. Everything not listed here is always free.
export const PRO_FEATURES = new Set(['teahouse', 'bloom', 'hsk2', 'hsk3']);

// HSK levels available on the free tier.
export const FREE_HSK_LEVELS = [1];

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

// Cache an entitlement (after a successful /api/entitlement check or checkout).
export function setLocalPlan(plan) {
  try { localStorage.setItem(PLAN_KEY, JSON.stringify(plan || { pro: false })); } catch {}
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
