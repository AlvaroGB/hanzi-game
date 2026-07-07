import { describe, expect, it } from 'vitest';

import {
  ACCESS_GRANT_SOURCES,
  ACCESS_PLANS,
  ACCESS_STATUSES,
  ACCESS_TIERS,
  buildFreeAccessProfile,
  buildInitialAccessProfile,
  LAUNCH_GIFT_CUSTOMER_ACCESS,
  TRIAL_LENGTH_DAYS,
  getAccessGrantSource,
  getAccessLabel,
  getResolvedAccessTier,
  getSupportedGrantSourcesForTier,
  getSupportedAccessTiersForRole,
  hasPaidAccess,
  isEntitledAccessStatus,
  isSupportedAccessAssignment,
  normalizeAccessAssignment,
  normalizeAccessProfile,
  resolveAccessCapabilities,
  shouldForceGiftCustomerAccess,
} from './access.js';

describe('resolveAccessCapabilities', () => {
  it('defaults a new consumer sign-up to the 7-day trial instead of gifted Pro', () => {
    expect(LAUNCH_GIFT_CUSTOMER_ACCESS).toBe(false);
    // Consumers (role !== 'teacher') are no longer force-gifted permanent Pro.
    expect(shouldForceGiftCustomerAccess(null)).toBe(false);

    const now = Date.now();
    const profile = buildInitialAccessProfile({ now });

    expect(profile.accessStatus).toBe(ACCESS_STATUSES.TRIALING);
    expect(profile.grantSource).toBe(ACCESS_GRANT_SOURCES.TRIAL);
    expect(profile.accessTier).toBe(ACCESS_TIERS.FREE);
    expect(profile.accessPlan).toBe(ACCESS_PLANS.FREE);
    expect(profile.trialStartedAt).toBe(now);
    expect(profile.trialEndsAt).toBe(now + TRIAL_LENGTH_DAYS * 24 * 60 * 60 * 1000);
    // A live trial still resolves to full (individual) access.
    expect(getResolvedAccessTier(profile, null, now)).toBe(ACCESS_TIERS.INDIVIDUAL);
    expect(hasPaidAccess(profile, now)).toBe(true);
  });

  it('still grants gifted teachers full teacher access (gift path preserved)', () => {
    const profile = normalizeAccessProfile({
      role: 'teacher',
      accessPlan: ACCESS_PLANS.GIFT,
      accessStatus: ACCESS_STATUSES.ACTIVE,
    });

    expect(profile.grantSource).toBe(ACCESS_GRANT_SOURCES.GIFT);
    expect(profile.accessTier).toBe(ACCESS_TIERS.TEACHER);
    expect(getResolvedAccessTier(profile, 'teacher')).toBe(ACCESS_TIERS.TEACHER);
    expect(hasPaidAccess(profile)).toBe(true);
  });

  it('treats gifted customers as individual paid access with support CTA eligibility', () => {
    const profile = {
      ...buildFreeAccessProfile(),
      accessPlan: ACCESS_PLANS.GIFT,
      accessStatus: ACCESS_STATUSES.ACTIVE,
    };

    const capabilities = resolveAccessCapabilities({
      profile,
      role: 'customer',
      studiedWords: 12,
    });

    expect(capabilities.tier).toBe(ACCESS_TIERS.INDIVIDUAL);
    expect(capabilities.grantSource).toBe(ACCESS_GRANT_SOURCES.GIFT);
    expect(capabilities.hasPaidAccess).toBe(true);
    expect(capabilities.showSupportDeveloper).toBe(true);
    expect(capabilities.canOpenTeacherDashboard).toBe(false);
  });

  it('treats gifted teachers as teacher access without support CTA', () => {
    const profile = {
      ...buildFreeAccessProfile({ role: 'teacher' }),
      accessTier: ACCESS_TIERS.TEACHER,
      accessPlan: ACCESS_PLANS.GIFT,
      accessStatus: ACCESS_STATUSES.ACTIVE,
      grantSource: ACCESS_GRANT_SOURCES.GIFT,
    };

    const capabilities = resolveAccessCapabilities({
      profile,
      role: 'teacher',
      studiedWords: 25,
    });

    expect(capabilities.tier).toBe(ACCESS_TIERS.TEACHER);
    expect(capabilities.grantSource).toBe(ACCESS_GRANT_SOURCES.GIFT);
    expect(capabilities.hasPaidAccess).toBe(true);
    expect(capabilities.showSupportDeveloper).toBe(false);
    expect(capabilities.canOpenTeacherDashboard).toBe(true);
    expect(capabilities.showSecondaryTeacherDashboard).toBe(false);
  });

  it('keeps teacher billing access distinct from gifted customer launch access', () => {
    const profile = {
      ...buildFreeAccessProfile({ role: 'teacher' }),
      accessTier: ACCESS_TIERS.TEACHER,
      accessPlan: ACCESS_PLANS.PRO_TEACHER,
      accessStatus: ACCESS_STATUSES.ACTIVE,
      grantSource: ACCESS_GRANT_SOURCES.BILLING,
    };

    const capabilities = resolveAccessCapabilities({
      profile,
      role: 'teacher',
      studiedWords: 50,
    });

    expect(capabilities.tier).toBe(ACCESS_TIERS.TEACHER);
    expect(capabilities.grantSource).toBe(ACCESS_GRANT_SOURCES.BILLING);
    expect(capabilities.hasPaidAccess).toBe(true);
    expect(capabilities.showSupportDeveloper).toBe(false);
  });

  it('normalizes legacy gift records into tier plus grant source', () => {
    const normalized = normalizeAccessProfile({
      role: 'teacher',
      accessPlan: ACCESS_PLANS.GIFT,
      accessStatus: ACCESS_STATUSES.ACTIVE,
    });

    expect(normalized.accessTier).toBe(ACCESS_TIERS.TEACHER);
    expect(normalized.grantSource).toBe(ACCESS_GRANT_SOURCES.GIFT);
    expect(normalized.accessPlan).toBe(ACCESS_PLANS.PRO_TEACHER);
  });

  it('leaves legacy free customer records on the free tier (no launch-gift upgrade)', () => {
    const normalized = normalizeAccessProfile({
      accessTier: ACCESS_TIERS.FREE,
      grantSource: ACCESS_GRANT_SOURCES.FREE,
      accessPlan: ACCESS_PLANS.FREE,
      accessStatus: ACCESS_STATUSES.FREE,
    });

    expect(normalized.accessTier).toBe(ACCESS_TIERS.FREE);
    expect(normalized.grantSource).toBe(ACCESS_GRANT_SOURCES.FREE);
    expect(normalized.accessPlan).toBe(ACCESS_PLANS.FREE);
    expect(normalized.accessStatus).toBe(ACCESS_STATUSES.FREE);
    expect(hasPaidAccess(normalized)).toBe(false);
  });

  it('limits free tier to free grant only', () => {
    expect(getSupportedGrantSourcesForTier(ACCESS_TIERS.FREE)).toEqual([ACCESS_GRANT_SOURCES.FREE]);
    expect(isSupportedAccessAssignment({
      role: null,
      accessTier: ACCESS_TIERS.FREE,
      grantSource: ACCESS_GRANT_SOURCES.GIFT,
    })).toBe(false);

    expect(normalizeAccessAssignment({
      role: null,
      accessTier: ACCESS_TIERS.FREE,
      grantSource: ACCESS_GRANT_SOURCES.GIFT,
    })).toMatchObject({
      accessTier: ACCESS_TIERS.FREE,
      grantSource: ACCESS_GRANT_SOURCES.FREE,
    });
  });

  it('limits business access to teachers with billing grant', () => {
    expect(getSupportedAccessTiersForRole('customer')).not.toContain(ACCESS_TIERS.BUSINESS);
    expect(isSupportedAccessAssignment({
      role: null,
      accessTier: ACCESS_TIERS.BUSINESS,
      grantSource: ACCESS_GRANT_SOURCES.BILLING,
    })).toBe(false);
    expect(isSupportedAccessAssignment({
      role: 'teacher',
      accessTier: ACCESS_TIERS.BUSINESS,
      grantSource: ACCESS_GRANT_SOURCES.GIFT,
    })).toBe(false);

    expect(normalizeAccessAssignment({
      role: 'teacher',
      accessTier: ACCESS_TIERS.BUSINESS,
      grantSource: ACCESS_GRANT_SOURCES.GIFT,
    })).toMatchObject({
      accessTier: ACCESS_TIERS.BUSINESS,
      grantSource: ACCESS_GRANT_SOURCES.BILLING,
    });
  });
});

// Billing-status gating for a STORED paid tier. These profiles are passed raw
// (unnormalized) — the same shape getResolvedAccessTier / hasPaidAccess see when
// a Firestore doc still carries accessTier: individual/teacher after the Stripe
// webhook writes a non-active status. See the LAUNCH_GIFT_CUSTOMER_ACCESS note
// below for why we use role: 'teacher' when normalization is involved.
describe('getResolvedAccessTier billing-status gating', () => {
  it('isEntitledAccessStatus grants ACTIVE, TRIALING, PAST_DUE and denies FREE, CANCELED', () => {
    expect(isEntitledAccessStatus(ACCESS_STATUSES.ACTIVE)).toBe(true);
    expect(isEntitledAccessStatus(ACCESS_STATUSES.TRIALING)).toBe(true);
    expect(isEntitledAccessStatus(ACCESS_STATUSES.PAST_DUE)).toBe(true);
    expect(isEntitledAccessStatus(ACCESS_STATUSES.FREE)).toBe(false);
    expect(isEntitledAccessStatus(ACCESS_STATUSES.CANCELED)).toBe(false);
  });

  it('drops a stored individual tier to FREE once the subscription is canceled', () => {
    const profile = {
      role: 'teacher', // avoid launch-gift force so we exercise the real path
      accessTier: ACCESS_TIERS.INDIVIDUAL,
      accessPlan: ACCESS_PLANS.PRO_INDIVIDUAL,
      accessStatus: ACCESS_STATUSES.CANCELED,
      grantSource: ACCESS_GRANT_SOURCES.BILLING,
      subscriptionId: 'sub_123',
    };

    expect(getResolvedAccessTier(profile)).toBe(ACCESS_TIERS.FREE);
    expect(hasPaidAccess(profile)).toBe(false);
    expect(getAccessLabel(profile)).toBe('Free');
  });

  it('resolves an active trial to a paid tier even when the stored accessTier is FREE', () => {
    // The shape buildInitialAccessProfile writes for a fresh sign-up: FREE tier,
    // TRIALING status, live trialEndsAt. The trial must grant Pro, not FREE.
    const now = Date.now();
    const trial = {
      accessTier: ACCESS_TIERS.FREE,
      accessPlan: ACCESS_PLANS.FREE,
      accessStatus: ACCESS_STATUSES.TRIALING,
      grantSource: ACCESS_GRANT_SOURCES.TRIAL,
      trialStartedAt: now,
      trialEndsAt: now + TRIAL_LENGTH_DAYS * 24 * 60 * 60 * 1000,
    };

    expect(getResolvedAccessTier(trial, null, now)).toBe(ACCESS_TIERS.INDIVIDUAL);
    expect(getResolvedAccessTier(trial, 'teacher', now)).toBe(ACCESS_TIERS.TEACHER);
    expect(hasPaidAccess(trial, now)).toBe(true);

    // Once the trial clock has expired, it drops back to FREE.
    const expired = now + (TRIAL_LENGTH_DAYS + 1) * 24 * 60 * 60 * 1000;
    expect(getResolvedAccessTier(trial, null, expired)).toBe(ACCESS_TIERS.FREE);
    expect(hasPaidAccess(trial, expired)).toBe(false);
  });

  it('keeps a stored tier while PAST_DUE (Stripe dunning = grace period)', () => {
    const profile = {
      role: 'teacher',
      accessTier: ACCESS_TIERS.INDIVIDUAL,
      accessPlan: ACCESS_PLANS.PRO_INDIVIDUAL,
      accessStatus: ACCESS_STATUSES.PAST_DUE,
      grantSource: ACCESS_GRANT_SOURCES.BILLING,
      subscriptionId: 'sub_123',
    };

    expect(getResolvedAccessTier(profile)).toBe(ACCESS_TIERS.INDIVIDUAL);
    expect(hasPaidAccess(profile)).toBe(true);
    // Label stays informative — the user should see there's a billing problem.
    expect(getAccessLabel(profile)).toBe('Billing issue');
  });

  it('drops a stored teacher tier to FREE once canceled', () => {
    const profile = {
      role: 'teacher',
      accessTier: ACCESS_TIERS.TEACHER,
      accessPlan: ACCESS_PLANS.PRO_TEACHER,
      accessStatus: ACCESS_STATUSES.CANCELED,
      grantSource: ACCESS_GRANT_SOURCES.BILLING,
      subscriptionId: 'sub_456',
    };

    expect(getResolvedAccessTier(profile)).toBe(ACCESS_TIERS.FREE);
    expect(hasPaidAccess(profile)).toBe(false);
  });

  it('denies entitlement (hasPaidAccess=false) via the normalized profile the AI gate reads', () => {
    // api/_ai/entitlement.js normalizes the raw doc, then checks hasPaidAccess.
    // A teacher role is required so LAUNCH_GIFT_CUSTOMER_ACCESS does not force
    // the doc to gift/ACTIVE/Pro (that force only masks non-teacher docs today).
    const canceled = normalizeAccessProfile({
      role: 'teacher',
      accessTier: ACCESS_TIERS.TEACHER,
      accessPlan: ACCESS_PLANS.PRO_TEACHER,
      accessStatus: ACCESS_STATUSES.CANCELED,
      grantSource: ACCESS_GRANT_SOURCES.BILLING,
      subscriptionId: 'sub_789',
    });
    expect(hasPaidAccess(canceled)).toBe(false);

    const pastDue = normalizeAccessProfile({
      role: 'teacher',
      accessTier: ACCESS_TIERS.TEACHER,
      accessPlan: ACCESS_PLANS.PRO_TEACHER,
      accessStatus: ACCESS_STATUSES.PAST_DUE,
      grantSource: ACCESS_GRANT_SOURCES.BILLING,
      subscriptionId: 'sub_789',
    });
    expect(hasPaidAccess(pastDue)).toBe(true);
  });

  // Mirrors api/webhooks/stripe.js mapStripeStatus (unexported, behind
  // firebase-admin/stripe imports, so we can't import it under the src-only
  // vitest include). If that mapping changes, keep this table in sync — it
  // documents the Stripe-status -> entitlement contract the webhook writes.
  it('maps every Stripe subscription status to the right entitlement outcome', () => {
    const mapStripeStatus = (status) => {
      if (status === 'trialing') return ACCESS_STATUSES.TRIALING;
      if (status === 'active') return ACCESS_STATUSES.ACTIVE;
      if (status === 'past_due') return ACCESS_STATUSES.PAST_DUE;
      if (status === 'unpaid' || status === 'canceled' || status === 'incomplete_expired') return ACCESS_STATUSES.CANCELED;
      return ACCESS_STATUSES.FREE;
    };
    const grants = {
      active: true,
      trialing: true, // grace/dunning window still open
      past_due: true, // Stripe still retrying -> keep access
      unpaid: false, // dunning exhausted -> drop access
      canceled: false,
      incomplete_expired: false,
    };
    for (const [stripeStatus, shouldGrant] of Object.entries(grants)) {
      // A stored teacher tier (real-world post-cancellation doc shape), status
      // set from the webhook mapping. Teacher role dodges the launch-gift force.
      const profile = {
        role: 'teacher',
        accessTier: ACCESS_TIERS.TEACHER,
        accessPlan: ACCESS_PLANS.PRO_TEACHER,
        accessStatus: mapStripeStatus(stripeStatus),
        grantSource: ACCESS_GRANT_SOURCES.BILLING,
        subscriptionId: 'sub_map',
        // trialing needs a live trialEndsAt to resolve as paid
        trialEndsAt: Date.now() + 3 * 24 * 60 * 60 * 1000,
      };
      expect(hasPaidAccess(profile), `stripe status ${stripeStatus}`).toBe(shouldGrant);
    }
  });
});

// Time-boxed admin gift/license grants carry accessExpiresAt (epoch-ms | null).
// A future expiry still entitles; a past expiry resolves to FREE; null = forever.
// The 7-day trial (trialEndsAt) and Stripe billing (accessStatus) must be
// unaffected — they always store accessExpiresAt: null.
describe('getResolvedAccessTier accessExpiresAt (time-boxed gift) gating', () => {
  const DAY = 24 * 60 * 60 * 1000;

  function giftProfile(accessExpiresAt) {
    // Real post-grant doc shape written by api/_lib/access.js for a Pro gift.
    return {
      role: null,
      accessTier: ACCESS_TIERS.INDIVIDUAL,
      accessPlan: ACCESS_PLANS.PRO_INDIVIDUAL,
      accessStatus: ACCESS_STATUSES.ACTIVE,
      grantSource: ACCESS_GRANT_SOURCES.GIFT,
      accessExpiresAt,
    };
  }

  it('a gift with a future expiry still resolves to Pro (individual)', () => {
    const now = Date.now();
    const profile = giftProfile(now + 30 * DAY);
    expect(getResolvedAccessTier(profile, null, now)).toBe(ACCESS_TIERS.INDIVIDUAL);
    expect(hasPaidAccess(profile, now)).toBe(true);
    expect(getAccessGrantSource(profile, now)).toBe(ACCESS_GRANT_SOURCES.GIFT);
  });

  it('the same gift with a past expiry resolves to FREE and reads as free', () => {
    const now = Date.now();
    const profile = giftProfile(now - 1000);
    expect(getResolvedAccessTier(profile, null, now)).toBe(ACCESS_TIERS.FREE);
    expect(hasPaidAccess(profile, now)).toBe(false);
    expect(getAccessLabel(profile, now)).toBe('Free');
    expect(getAccessGrantSource(profile, now)).toBe(ACCESS_GRANT_SOURCES.FREE);
  });

  it('a gift with accessExpiresAt: null is forever (still Pro)', () => {
    const now = Date.now();
    const profile = giftProfile(null);
    expect(getResolvedAccessTier(profile, null, now)).toBe(ACCESS_TIERS.INDIVIDUAL);
    expect(hasPaidAccess(profile, now)).toBe(true);
    expect(getAccessLabel(profile, now)).toBe('Gift');
  });

  it('an active trial is unaffected by a null/absent accessExpiresAt', () => {
    const now = Date.now();
    // Fresh trial shape; no accessExpiresAt at all.
    const trial = {
      accessTier: ACCESS_TIERS.FREE,
      accessPlan: ACCESS_PLANS.FREE,
      accessStatus: ACCESS_STATUSES.TRIALING,
      grantSource: ACCESS_GRANT_SOURCES.TRIAL,
      trialStartedAt: now,
      trialEndsAt: now + TRIAL_LENGTH_DAYS * DAY,
    };
    expect(getResolvedAccessTier(trial, null, now)).toBe(ACCESS_TIERS.INDIVIDUAL);
    expect(hasPaidAccess(trial, now)).toBe(true);
    // Even an explicit null accessExpiresAt must not gate an active trial.
    const trialWithNull = { ...trial, accessExpiresAt: null };
    expect(getResolvedAccessTier(trialWithNull, null, now)).toBe(ACCESS_TIERS.INDIVIDUAL);
    expect(hasPaidAccess(trialWithNull, now)).toBe(true);
  });

  it('survives a normalize round-trip as number|null', () => {
    const now = Date.now();
    const normalizedFuture = normalizeAccessProfile(giftProfile(now + 10 * DAY));
    expect(normalizedFuture.accessExpiresAt).toBe(now + 10 * DAY);
    expect(hasPaidAccess(normalizedFuture, now)).toBe(true);

    const normalizedForever = normalizeAccessProfile(giftProfile(null));
    expect(normalizedForever.accessExpiresAt).toBe(null);

    // A doc that never had the field normalizes to null (field always exists).
    const legacy = normalizeAccessProfile({
      role: 'teacher',
      accessTier: ACCESS_TIERS.TEACHER,
      accessPlan: ACCESS_PLANS.PRO_TEACHER,
      accessStatus: ACCESS_STATUSES.ACTIVE,
      grantSource: ACCESS_GRANT_SOURCES.BILLING,
    });
    expect(legacy.accessExpiresAt).toBe(null);
  });
});
