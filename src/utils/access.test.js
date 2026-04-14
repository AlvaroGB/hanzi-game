import { describe, expect, it } from 'vitest';

import {
  ACCESS_GRANT_SOURCES,
  ACCESS_PLANS,
  ACCESS_STATUSES,
  ACCESS_TIERS,
  buildFreeAccessProfile,
  getSupportedGrantSourcesForTier,
  getSupportedAccessTiersForRole,
  isSupportedAccessAssignment,
  normalizeAccessAssignment,
  normalizeAccessProfile,
  resolveAccessCapabilities,
} from './access.js';

describe('resolveAccessCapabilities', () => {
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
      ...buildFreeAccessProfile(),
      accessPlan: ACCESS_PLANS.GIFT,
      accessStatus: ACCESS_STATUSES.ACTIVE,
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

  it('treats paid non-gift access as paid without support CTA', () => {
    const profile = {
      ...buildFreeAccessProfile(),
      accessPlan: ACCESS_PLANS.PRO_INDIVIDUAL,
      accessStatus: ACCESS_STATUSES.ACTIVE,
    };

    const capabilities = resolveAccessCapabilities({
      profile,
      role: 'customer',
      studiedWords: 50,
    });

    expect(capabilities.tier).toBe(ACCESS_TIERS.INDIVIDUAL);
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
