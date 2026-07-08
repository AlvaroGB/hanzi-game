import { describe, it, expect, beforeEach } from 'vitest';
import {
  getPlan, isPro, isTrialing, isTrialEnded, trialDaysLeft,
  setLocalPlan, planFromProfile,
  resolvePlan,
  markEntitlementVerified, resetEntitlementVerification, PLAN_KEY,
} from './plan.js';
import { buildInitialAccessProfile, buildFreeAccessProfile } from '../utils/access.js';

// plan.js reads/writes localStorage and keeps an in-memory "verified this
// session" flag. Node has neither, so we install a fresh in-memory store and
// reset the session flag before every test to keep them independent.
beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  resetEntitlementVerification();
});

const DAY = 24 * 60 * 60 * 1000;

// A live paid subscription, as the Firestore access profile stores it.
const paidProfile = {
  accessStatus: 'active',
  accessTier: 'individual',
  accessPlan: 'pro_individual',
};

// A canceled subscription — Stripe's webhook has flipped the status. The tier
// field may still linger, which is exactly the stale-cache trap we defend.
const canceledProfile = {
  accessStatus: 'canceled',
  accessTier: 'individual',
  accessPlan: 'pro_individual',
};

describe('planFromProfile', () => {
  it('marks a live paid subscription as Pro with no TTL (until:null)', () => {
    const plan = planFromProfile(paidProfile);
    expect(plan.pro).toBe(true);
    expect(plan.trialing).toBe(false);
    expect(plan.until).toBe(null);
  });

  it('marks an active trial as Pro + trialing with the trial-end TTL', () => {
    const now = Date.now();
    const profile = buildInitialAccessProfile({ now });
    const plan = planFromProfile(profile);
    expect(plan.pro).toBe(true);
    expect(plan.trialing).toBe(true);
    expect(plan.until).toBe(profile.trialEndsAt);
    expect(plan.trialDaysLeft).toBeGreaterThan(0);
  });

  it('does not grant Pro for a canceled subscription', () => {
    expect(planFromProfile(canceledProfile).pro).toBe(false);
  });

  it('gives a time-boxed gift a self-expiring TTL (until === accessExpiresAt)', () => {
    // A calendar-month admin gift: Pro now, with until set to the expiry so the
    // client cache revokes it by the clock even offline, like a trial.
    const accessExpiresAt = Date.now() + 30 * DAY;
    const gift = {
      accessStatus: 'active',
      accessTier: 'individual',
      accessPlan: 'pro_individual',
      grantSource: 'gift',
      accessExpiresAt,
    };
    const plan = planFromProfile(gift);
    expect(plan.pro).toBe(true);
    expect(plan.trialing).toBe(false);
    expect(plan.until).toBe(accessExpiresAt);
  });

  it('leaves a forever gift with until:null (leans on the live listener)', () => {
    const gift = {
      accessStatus: 'active',
      accessTier: 'individual',
      accessPlan: 'pro_individual',
      grantSource: 'gift',
      accessExpiresAt: null,
    };
    const plan = planFromProfile(gift);
    expect(plan.pro).toBe(true);
    expect(plan.until).toBe(null);
  });

  it('flags a spent trial as { pro:false, trialEnded:true }', () => {
    // A trial that started 8 days ago: still status `trialing`, but its 7-day
    // trialEndsAt clock has run out — no Pro, but we remember it was a trial.
    const profile = buildInitialAccessProfile({ now: Date.now() - 8 * DAY });
    const plan = planFromProfile(profile);
    expect(plan.pro).toBe(false);
    expect(plan.trialEnded).toBe(true);
  });

  it('does NOT flag a plain free account (never trialed) as trialEnded', () => {
    const plan = planFromProfile(buildFreeAccessProfile({}));
    expect(plan.pro).toBe(false);
    expect(plan.trialEnded).toBeUndefined();
  });

  it('does NOT flag a canceled paid sub as trialEnded (it never trialed here)', () => {
    expect(planFromProfile(canceledProfile).trialEnded).toBeUndefined();
  });
});

describe('isTrialEnded (spent-trial nudge)', () => {
  it('is true when the cache holds a spent-trial plan (trialEnded:true)', () => {
    setLocalPlan(planFromProfile(buildInitialAccessProfile({ now: Date.now() - 8 * DAY })));
    expect(isTrialEnded()).toBe(true);
  });

  it('is true when a still-cached trialing plan has passed its until clock', () => {
    // The listener hasn't re-mirrored yet, but the trial lapsed by the clock —
    // the nudge should still show (getPlan() reports this plan expired).
    setLocalPlan({ pro: true, trialing: true, until: Date.now() - 1000 });
    expect(getPlan().pro).toBe(false);
    expect(isTrialEnded()).toBe(true);
  });

  it('is false for an active trial', () => {
    setLocalPlan({ pro: true, trialing: true, until: Date.now() + 3 * DAY });
    expect(isTrialEnded()).toBe(false);
  });

  it('is false for a plain free plan and when there is no cache', () => {
    setLocalPlan({ pro: false });
    expect(isTrialEnded()).toBe(false);
    localStorage.removeItem(PLAN_KEY);
    expect(isTrialEnded()).toBe(false);
  });
});

describe('trialDaysLeft (live, derived from until)', () => {
  it('derives whole days left from `until`, ignoring the stale cached count', () => {
    const now = Date.now();
    setLocalPlan({ pro: true, trialing: true, until: now + 3 * DAY, trialDaysLeft: 99 });
    expect(trialDaysLeft(now)).toBe(3);
  });

  it('ceils a partial day (1.2 days left → 2)', () => {
    const now = Date.now();
    setLocalPlan({ pro: true, trialing: true, until: now + Math.round(1.2 * DAY) });
    expect(trialDaysLeft(now)).toBe(2);
  });

  it('floors at 1 while the trial is still active (a sliver of time left)', () => {
    const now = Date.now();
    setLocalPlan({ pro: true, trialing: true, until: now + 1000 });
    expect(trialDaysLeft(now)).toBe(1);
  });

  it('falls back to the cached count when there is no `until`', () => {
    setLocalPlan({ pro: true, trialing: true, trialDaysLeft: 4 });
    expect(trialDaysLeft()).toBe(4);
  });

  it('is 0 when not trialing', () => {
    setLocalPlan({ pro: true, trialing: false, until: null, verifiedAt: Date.now() });
    expect(trialDaysLeft()).toBe(0);
  });
});

describe('resolvePlan (single seam for the live entitlement listener)', () => {
  it('defers to the profile for regular users', () => {
    expect(resolvePlan(canceledProfile).pro).toBe(false);
    expect(resolvePlan(paidProfile).pro).toBe(true);
  });

  it('forces the owner Pro regardless of the profile (isAdmin)', () => {
    // The owner's Firestore doc isn't marked paid — deriving their plan from the
    // profile like everyone else walls the operator off their own Pro features
    // (Bloom, Tea House, HSK 2–3). Mirrors the server-side isAdminEmail bypass.
    const plan = resolvePlan(canceledProfile, { isAdmin: true });
    expect(plan.pro).toBe(true);
    expect(plan.owner).toBe(true);
    expect(plan.trialing).toBe(false);
    expect(plan.until).toBe(null);
  });

  it('owner plan survives getPlan without listener verification', () => {
    // A cached owner plan has until:null and trialing:false, which the
    // stale-paid-cache guard would otherwise treat as unverified on a fresh
    // launch. The owner flag exempts it — nothing can lapse for the operator.
    setLocalPlan(resolvePlan(canceledProfile, { isAdmin: true }));
    expect(getPlan().pro).toBe(true);
  });
});

describe('getPlan trial TTL', () => {
  it('self-expires a trial once its until has passed', () => {
    setLocalPlan({ pro: true, trialing: true, until: Date.now() - 1000 });
    const plan = getPlan();
    expect(plan.pro).toBe(false);
    expect(plan.expired).toBe(true);
    expect(isTrialing()).toBe(false);
  });

  it('serves a trial whose until is still in the future', () => {
    setLocalPlan({ pro: true, trialing: true, trialDaysLeft: 3, until: Date.now() + 3 * DAY });
    expect(getPlan().pro).toBe(true);
    expect(isTrialing()).toBe(true);
  });
});

describe('getPlan stale-cache hardening for a canceled-then-cached paid plan', () => {
  it('does NOT serve stale Pro from an unverified paid cache (no verifiedAt)', () => {
    // The exact bug: a paid plan cached with until:null. If the entitlement
    // listener never confirms it this session, an old cache must not keep
    // granting Pro forever once the subscription is gone.
    setLocalPlan({ pro: true, trialing: false, until: null });
    const plan = getPlan();
    expect(plan.pro).toBe(false);
    expect(plan.unverified).toBe(true);
    expect(isPro()).toBe(false);
  });

  it('keeps serving a paid plan verified recently (offline grace)', () => {
    // A legit Pro user briefly offline: last confirmed well within the grace
    // window → still trusted even though the listener hasn't fired this session.
    setLocalPlan({ pro: true, trialing: false, until: null, verifiedAt: Date.now() - DAY });
    expect(getPlan().pro).toBe(true);
    expect(isPro()).toBe(true);
  });

  it('stops trusting a paid plan whose last verification is beyond the grace window', () => {
    setLocalPlan({ pro: true, trialing: false, until: null, verifiedAt: Date.now() - 10 * DAY });
    expect(getPlan().pro).toBe(false);
    expect(getPlan().unverified).toBe(true);
  });

  it('trusts an unverified paid cache once the live listener confirms this session', () => {
    setLocalPlan({ pro: true, trialing: false, until: null });
    expect(getPlan().pro).toBe(false); // unverified before confirmation

    markEntitlementVerified();          // listener delivered the live profile
    expect(getPlan().pro).toBe(true);   // now trusted
  });

  it('stamps verifiedAt on the cache when the listener confirms, so a later launch trusts it within grace', () => {
    setLocalPlan({ pro: true, trialing: false, until: null });
    markEntitlementVerified();
    const cached = JSON.parse(localStorage.getItem(PLAN_KEY));
    expect(typeof cached.verifiedAt).toBe('number');

    // Simulate a fresh page load: session flag reset, but the stamp persists.
    resetEntitlementVerification();
    expect(getPlan().pro).toBe(true);
  });
});

describe('canceled-sub end-to-end: listener overwrites stale Pro cache', () => {
  it('replaces a cached paid plan with a non-Pro plan when the profile is canceled', () => {
    // Cache says Pro (from when the sub was active)…
    setLocalPlan({ pro: true, trialing: false, until: null, verifiedAt: Date.now() });
    expect(getPlan().pro).toBe(true);

    // …the live profile now reports canceled — the listener mirrors that in.
    setLocalPlan(planFromProfile(canceledProfile));
    markEntitlementVerified();
    expect(getPlan().pro).toBe(false);
    expect(isPro()).toBe(false);
  });
});
