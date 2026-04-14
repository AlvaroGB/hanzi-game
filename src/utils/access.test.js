import { describe, expect, it } from 'vitest';

import {
  ACCESS_GRANT_SOURCES,
  ACCESS_PLANS,
  ACCESS_STATUSES,
  ACCESS_TIERS,
  buildFreeAccessProfile,
  LAUNCH_GIFT_CUSTOMER_ACCESS,
  getSupportedGrantSourcesForTier,
  getSupportedAccessTiersForRole,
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
