import { describe, it, expect, beforeEach } from 'vitest';
import {
  getPlan, isPro, isTrialing, setLocalPlan, planFromProfile,
  ownerPlan, resolvePlan,
  markEntitlementVerified, resetEntitlementVerification, PLAN_KEY,
} from './plan.js';
import { buildInitialAccessProfile } from '../utils/access.js';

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
});

describe('owner / admin plan (resolvePlan + ownerPlan)', () => {
  it('ownerPlan is a forever Pro plan (no trial, no TTL) that getPlan trusts', () => {
    const plan = ownerPlan();
    expect(plan.pro).toBe(true);
    expect(plan.trialing).toBe(false);
    expect(plan.until).toBe(null);
    // Cache it the way the listener does, then confirm isPro() reads true. A
    // no-TTL paid plan needs the session marked verified or getPlan treats it as
    // unverified — the listener calls markEntitlementVerified() right after.
    setLocalPlan(plan);
    markEntitlementVerified();
    expect(isPro()).toBe(true);
  });

  it('resolvePlan forces Pro for the admin EVEN with a canceled billing profile', () => {
    // The exact prod bug: owner whose Firestore doc is not paid was locked out.
    expect(planFromProfile(canceledProfile).pro).toBe(false);
    const plan = resolvePlan(canceledProfile, { isAdmin: true });
    expect(plan.pro).toBe(true);
    expect(plan.owner).toBe(true);
  });

  it('resolvePlan defers to the profile for a non-admin (no free Pro)', () => {
    expect(resolvePlan(canceledProfile, { isAdmin: false }).pro).toBe(false);
    expect(resolvePlan(paidProfile, { isAdmin: false }).pro).toBe(true);
    expect(resolvePlan(canceledProfile).pro).toBe(false); // default isAdmin:false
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
