import { describe, expect, it } from 'vitest';

import {
  ACCESS_GRANT_SOURCES,
  ACCESS_PLANS,
  ACCESS_STATUSES,
  ACCESS_TIERS,
  buildFreeAccessProfile,
  LAUNCH_GIFT_CUSTOMER_ACCESS,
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
} from './access.js';

describe('resolveAccessCapabilities', () => {
  it('defaults launch customers to gifted paid access', () => {
    expect(LAUNCH_GIFT_CUSTOMER_ACCESS).toBe(true);

    const profile = buildFreeAccessProfile();

    expect(profile.accessTier).toBe(ACCESS_TIERS.INDIVIDUAL);
    expect(profile.grantSource).toBe(ACCESS_GRANT_SOURCES.GIFT);
    expect(profile.accessStatus).toBe(ACCESS_STATUSES.ACTIVE);
    expect(profile.accessPlan).toBe(ACCESS_PLANS.PRO_INDIVIDUAL);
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

  it('upgrades legacy free customer records into launch gift access', () => {
    const normalized = normalizeAccessProfile({
      accessTier: ACCESS_TIERS.FREE,
      grantSource: ACCESS_GRANT_SOURCES.FREE,
      accessPlan: ACCESS_PLANS.FREE,
      accessStatus: ACCESS_STATUSES.FREE,
    });

    expect(normalized.accessTier).toBe(ACCESS_TIERS.INDIVIDUAL);
    expect(normalized.grantSource).toBe(ACCESS_GRANT_SOURCES.GIFT);
    expect(normalized.accessPlan).toBe(ACCESS_PLANS.PRO_INDIVIDUAL);
    expect(normalized.accessStatus).toBe(ACCESS_STATUSES.ACTIVE);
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
