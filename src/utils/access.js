export const ACCESS_PLANS = {
  FREE: 'free',
  GIFT: 'gift',
  PRO_INDIVIDUAL: 'pro_individual',
  PRO_TEACHER: 'pro_teacher',
  BUSINESS: 'business',
};

export const ACCESS_STATUSES = {
  FREE: 'free',
  TRIALING: 'trialing',
  ACTIVE: 'active',
  PAST_DUE: 'past_due',
  CANCELED: 'canceled',
};

export const ACCESS_TIERS = {
  FREE: 'free',
  INDIVIDUAL: 'individual',
  TEACHER: 'teacher',
  BUSINESS: 'business',
};

export const ACCESS_GRANT_SOURCES = {
  FREE: 'free',
  TRIAL: 'trial',
  GIFT: 'gift',
  BILLING: 'billing',
  DEBUG: 'debug',
};

export const MARKETING_CONSENT_STATUSES = {
  UNKNOWN: 'unknown',
  PENDING: 'pending_confirmation',
  SUBSCRIBED: 'subscribed',
  UNSUBSCRIBED: 'unsubscribed',
};

export const TRIAL_LENGTH_DAYS = 7;
export const FREE_SMART_TRAINING_LIMIT = 1;
export const DEFAULT_POLICY_VERSION = '2026-04-13';
export const DEFAULT_TEACHER_SEAT_LIMIT = 30;
export const LAUNCH_GIFT_CUSTOMER_ACCESS = false;

export const PRICE_LOOKUP_KEYS = {
  pro_individual_monthly: 'pro_individual_monthly',
  pro_individual_yearly: 'pro_individual_yearly',
  pro_teacher_monthly: 'pro_teacher_monthly',
  pro_teacher_yearly: 'pro_teacher_yearly',
};

export const DISPLAY_PRICES = {
  free: {
    amount: 'Free',
    cadence: '',
    sessions: '1 smart training / day',
    note: 'Radar free practice locked',
  },
  pro_individual_monthly: {
    amount: '$9.99',
    cadence: '/month',
    note: 'Unlimited smart training',
  },
  pro_individual_yearly: {
    amount: '$79.99',
    cadence: '/year',
    equivalent: '$6.67/mo billed yearly',
    savings: 'Save 33%',
  },
  pro_teacher_monthly: {
    amount: '€24.99',
    cadence: '/month',
    seats: 'Up to 30 active students',
  },
  pro_teacher_yearly: {
    amount: '€199',
    cadence: '/year',
    seats: 'Up to 30 active students',
    equivalent: '€16.58/mo billed yearly',
    savings: 'Save 34%',
  },
  business_100: {
    amount: 'From €599',
    cadence: '/year',
    seats: 'Up to 100 active students',
  },
  business_250: {
    amount: 'From €1,299',
    cadence: '/year',
    seats: 'Up to 250 active students',
  },
};

export function getSupportedAccessTiersForRole(role = null) {
  if (role === 'teacher') {
    return [
      ACCESS_TIERS.FREE,
      ACCESS_TIERS.INDIVIDUAL,
      ACCESS_TIERS.TEACHER,
      ACCESS_TIERS.BUSINESS,
    ];
  }
  return [
    ACCESS_TIERS.FREE,
    ACCESS_TIERS.INDIVIDUAL,
  ];
}

export function getSupportedGrantSourcesForTier(accessTier = ACCESS_TIERS.FREE) {
  if (accessTier === ACCESS_TIERS.FREE) {
    return [ACCESS_GRANT_SOURCES.FREE];
  }
  if (accessTier === ACCESS_TIERS.BUSINESS) {
    return [ACCESS_GRANT_SOURCES.BILLING];
  }
  return [
    ACCESS_GRANT_SOURCES.GIFT,
    ACCESS_GRANT_SOURCES.BILLING,
  ];
}

export function normalizeAccessAssignment({
  role = null,
  accessTier = ACCESS_TIERS.FREE,
  grantSource = ACCESS_GRANT_SOURCES.FREE,
} = {}) {
  const supportedTiers = getSupportedAccessTiersForRole(role);
  const normalizedTier = supportedTiers.includes(accessTier)
    ? accessTier
    : supportedTiers.includes(ACCESS_TIERS.INDIVIDUAL)
      ? ACCESS_TIERS.INDIVIDUAL
      : ACCESS_TIERS.FREE;
  const supportedGrants = getSupportedGrantSourcesForTier(normalizedTier);
  const normalizedGrant = supportedGrants.includes(grantSource)
    ? grantSource
    : supportedGrants[0];

  return {
    role,
    accessTier: normalizedTier,
    grantSource: normalizedGrant,
  };
}

export function isSupportedAccessAssignment({
  role = null,
  accessTier = ACCESS_TIERS.FREE,
  grantSource = ACCESS_GRANT_SOURCES.FREE,
} = {}) {
  const supportedTiers = getSupportedAccessTiersForRole(role);
  if (!supportedTiers.includes(accessTier)) return false;
  const supportedGrants = getSupportedGrantSourcesForTier(accessTier);
  return supportedGrants.includes(grantSource);
}

export function getAccessTierFromPlan(accessPlan, role = null) {
  if (accessPlan === ACCESS_PLANS.PRO_INDIVIDUAL) return ACCESS_TIERS.INDIVIDUAL;
  if (accessPlan === ACCESS_PLANS.PRO_TEACHER) return ACCESS_TIERS.TEACHER;
  if (accessPlan === ACCESS_PLANS.BUSINESS) return ACCESS_TIERS.BUSINESS;
  if (accessPlan === ACCESS_PLANS.GIFT) return role === 'teacher' ? ACCESS_TIERS.TEACHER : ACCESS_TIERS.INDIVIDUAL;
  return ACCESS_TIERS.FREE;
}

export function getLegacyAccessPlanForTier(accessTier, accessStatus = ACCESS_STATUSES.FREE) {
  if (accessStatus === ACCESS_STATUSES.FREE) return ACCESS_PLANS.FREE;
  if (accessTier === ACCESS_TIERS.BUSINESS) return ACCESS_PLANS.BUSINESS;
  if (accessTier === ACCESS_TIERS.TEACHER) return ACCESS_PLANS.PRO_TEACHER;
  if (accessTier === ACCESS_TIERS.INDIVIDUAL) return ACCESS_PLANS.PRO_INDIVIDUAL;
  return ACCESS_PLANS.FREE;
}

export function shouldForceGiftCustomerAccess(role = null) {
  return LAUNCH_GIFT_CUSTOMER_ACCESS && role !== 'teacher';
}

export function startOfDayKey(date = new Date()) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

export function addDays(timestamp, days) {
  return timestamp + (days * 24 * 60 * 60 * 1000);
}

export function buildInitialAccessProfile({
  email = null,
  displayName = null,
  preferredLanguage = 'en',
  role = null,
  now = Date.now(),
} = {}) {
  if (shouldForceGiftCustomerAccess(role)) {
    return {
      email,
      displayName,
      preferredLanguage,
      role,
      accessTier: ACCESS_TIERS.INDIVIDUAL,
      grantSource: ACCESS_GRANT_SOURCES.GIFT,
      accessPlan: ACCESS_PLANS.PRO_INDIVIDUAL,
      accessStatus: ACCESS_STATUSES.ACTIVE,
      accessExpiresAt: null,
      trialStartedAt: null,
      trialEndsAt: null,
      billingCustomerId: null,
      subscriptionId: null,
      subscriptionCurrentPeriodEnd: null,
      subscriptionCancelAtPeriodEnd: false,
      organizationId: null,
      seatLimit: DEFAULT_TEACHER_SEAT_LIMIT,
      marketingConsent: {
        status: MARKETING_CONSENT_STATUSES.UNKNOWN,
        source: null,
        requestedAt: null,
        confirmedAt: null,
        legalTextVersion: DEFAULT_POLICY_VERSION,
      },
      lastActiveAt: now,
      lifecycleFlags: {},
    };
  }
  return {
    email,
    displayName,
    preferredLanguage,
    role,
    accessTier: ACCESS_TIERS.FREE,
    grantSource: ACCESS_GRANT_SOURCES.TRIAL,
    accessPlan: ACCESS_PLANS.FREE,
    accessStatus: ACCESS_STATUSES.TRIALING,
    accessExpiresAt: null,
    trialStartedAt: now,
    trialEndsAt: addDays(now, TRIAL_LENGTH_DAYS),
    billingCustomerId: null,
    subscriptionId: null,
    organizationId: null,
    seatLimit: DEFAULT_TEACHER_SEAT_LIMIT,
    marketingConsent: {
      status: MARKETING_CONSENT_STATUSES.UNKNOWN,
      source: null,
      requestedAt: null,
      confirmedAt: null,
      legalTextVersion: DEFAULT_POLICY_VERSION,
    },
    lastActiveAt: now,
    lifecycleFlags: {},
  };
}

export function buildFreeAccessProfile({
  email = null,
  displayName = null,
  preferredLanguage = 'en',
  role = null,
} = {}) {
  if (shouldForceGiftCustomerAccess(role)) {
    return {
      email,
      displayName,
      preferredLanguage,
      role,
      accessTier: ACCESS_TIERS.INDIVIDUAL,
      grantSource: ACCESS_GRANT_SOURCES.GIFT,
      accessPlan: ACCESS_PLANS.PRO_INDIVIDUAL,
      accessStatus: ACCESS_STATUSES.ACTIVE,
      trialStartedAt: null,
      trialEndsAt: null,
      billingCustomerId: null,
      subscriptionId: null,
      subscriptionCurrentPeriodEnd: null,
      subscriptionCancelAtPeriodEnd: false,
      organizationId: null,
      seatLimit: DEFAULT_TEACHER_SEAT_LIMIT,
      marketingConsent: {
        status: MARKETING_CONSENT_STATUSES.UNKNOWN,
        source: null,
        requestedAt: null,
        confirmedAt: null,
        legalTextVersion: DEFAULT_POLICY_VERSION,
      },
      lastActiveAt: null,
      lifecycleFlags: {},
    };
  }
  return {
    email,
    displayName,
    preferredLanguage,
    role,
    accessTier: ACCESS_TIERS.FREE,
    grantSource: ACCESS_GRANT_SOURCES.FREE,
    accessPlan: ACCESS_PLANS.FREE,
    accessStatus: ACCESS_STATUSES.FREE,
    trialStartedAt: null,
    trialEndsAt: null,
    billingCustomerId: null,
    subscriptionId: null,
    organizationId: null,
    seatLimit: DEFAULT_TEACHER_SEAT_LIMIT,
    marketingConsent: {
      status: MARKETING_CONSENT_STATUSES.UNKNOWN,
      source: null,
      requestedAt: null,
      confirmedAt: null,
      legalTextVersion: DEFAULT_POLICY_VERSION,
    },
    lastActiveAt: null,
    lifecycleFlags: {},
  };
}

export function normalizeMarketingConsent(consent = {}) {
  return {
    status: consent.status || MARKETING_CONSENT_STATUSES.UNKNOWN,
    source: consent.source || null,
    requestedAt: consent.requestedAt || null,
    confirmedAt: consent.confirmedAt || null,
    legalTextVersion: consent.legalTextVersion || DEFAULT_POLICY_VERSION,
    // One-time double-opt-in secret (api/marketing.js). Kept so the confirm
    // handler can match the link token; burned to null after successful confirm.
    confirmToken: typeof consent.confirmToken === 'string' ? consent.confirmToken : null,
  };
}

export function normalizeAccessProfile(data = {}, defaults = {}) {
  const base = {
    ...buildInitialAccessProfile(defaults),
    ...data,
  };
  const role = base.role ?? null;
  if (shouldForceGiftCustomerAccess(role)) {
    return {
      ...base,
      email: base.email || defaults.email || null,
      displayName: base.displayName || defaults.displayName || null,
      preferredLanguage: base.preferredLanguage || defaults.preferredLanguage || 'en',
      role,
      accessTier: ACCESS_TIERS.INDIVIDUAL,
      grantSource: ACCESS_GRANT_SOURCES.GIFT,
      accessPlan: ACCESS_PLANS.PRO_INDIVIDUAL,
      accessStatus: ACCESS_STATUSES.ACTIVE,
      accessExpiresAt: null,
      trialStartedAt: null,
      trialEndsAt: null,
      billingCustomerId: null,
      subscriptionId: null,
      subscriptionCurrentPeriodEnd: null,
      subscriptionCancelAtPeriodEnd: false,
      organizationId: null,
      seatLimit: typeof base.seatLimit === 'number' ? base.seatLimit : DEFAULT_TEACHER_SEAT_LIMIT,
      marketingConsent: normalizeMarketingConsent(base.marketingConsent),
      lifecycleFlags: typeof base.lifecycleFlags === 'object' && base.lifecycleFlags ? base.lifecycleFlags : {},
      lastActiveAt: base.lastActiveAt || null,
    };
  }
  const accessStatus = base.accessStatus || ACCESS_STATUSES.FREE;
  const accessTier = Object.values(ACCESS_TIERS).includes(data?.accessTier)
    ? data.accessTier
    : getAccessTierFromPlan(base.accessPlan, role);
  const grantSource = Object.values(ACCESS_GRANT_SOURCES).includes(data?.grantSource)
    ? data.grantSource
    : accessStatus === ACCESS_STATUSES.TRIALING
      ? ACCESS_GRANT_SOURCES.TRIAL
      : base.accessPlan === ACCESS_PLANS.GIFT
        ? ACCESS_GRANT_SOURCES.GIFT
        : accessStatus === ACCESS_STATUSES.ACTIVE && accessTier !== ACCESS_TIERS.FREE
          ? ACCESS_GRANT_SOURCES.BILLING
          : ACCESS_GRANT_SOURCES.FREE;
  const accessPlan = getLegacyAccessPlanForTier(accessTier, accessStatus);

  return {
    ...base,
    role,
    accessTier,
    grantSource,
    accessPlan,
    accessStatus,
    accessExpiresAt: typeof base.accessExpiresAt === 'number' ? base.accessExpiresAt : null,
    trialStartedAt: base.trialStartedAt || null,
    trialEndsAt: base.trialEndsAt || null,
    billingCustomerId: base.billingCustomerId || null,
    subscriptionId: base.subscriptionId || null,
    organizationId: base.organizationId || null,
    seatLimit: typeof base.seatLimit === 'number' ? base.seatLimit : DEFAULT_TEACHER_SEAT_LIMIT,
    preferredLanguage: base.preferredLanguage || defaults.preferredLanguage || 'en',
    marketingConsent: normalizeMarketingConsent(base.marketingConsent),
    lifecycleFlags: typeof base.lifecycleFlags === 'object' && base.lifecycleFlags ? base.lifecycleFlags : {},
    email: base.email || defaults.email || null,
    displayName: base.displayName || defaults.displayName || null,
    lastActiveAt: base.lastActiveAt || null,
  };
}

export function isTrialActive(profile, now = Date.now()) {
  return profile?.accessStatus === ACCESS_STATUSES.TRIALING
    && typeof profile?.trialEndsAt === 'number'
    && profile.trialEndsAt > now;
}

// Which access statuses grant a paid tier. ACTIVE and TRIALING obviously do;
// PAST_DUE does too because Stripe's dunning window IS the grace period (we keep
// access while Stripe retries the card). FREE and CANCELED do NOT — CANCELED
// means the subscription is gone, and Stripe's `unpaid` (dunning exhausted) is
// remapped to CANCELED by the webhook. Both code paths in getResolvedAccessTier
// must agree on this set so a stored paid tier can't outlive the entitlement.
export function isEntitledAccessStatus(accessStatus) {
  return accessStatus === ACCESS_STATUSES.ACTIVE
    || accessStatus === ACCESS_STATUSES.TRIALING
    || accessStatus === ACCESS_STATUSES.PAST_DUE;
}

// A time-boxed admin gift/license grant carries an `accessExpiresAt` epoch-ms.
// Once that moment passes the grant no longer entitles and resolves to FREE.
// `null`/absent means no expiry (forever). This applies ONLY to admin
// gift/license grants — the 7-day trial is governed by trialEndsAt and Stripe
// billing by accessStatus, both of which store accessExpiresAt: null.
export function isAccessExpired(profile, now = Date.now()) {
  return typeof profile?.accessExpiresAt === 'number' && profile.accessExpiresAt <= now;
}

export function getAccessGrantSource(profile, now = Date.now()) {
  if (!profile) return ACCESS_GRANT_SOURCES.FREE;
  // An expired time-boxed gift reads as free (not "gift"). Trials carry
  // accessExpiresAt: null so they're never caught here.
  if (isAccessExpired(profile, now)) return ACCESS_GRANT_SOURCES.FREE;
  const hasActiveEntitlement = profile.accessStatus === ACCESS_STATUSES.ACTIVE
    && getAccessTierFromPlan(profile.accessPlan, profile.role ?? null) !== ACCESS_TIERS.FREE;
  if (
    profile.grantSource
    && Object.values(ACCESS_GRANT_SOURCES).includes(profile.grantSource)
    && !(profile.grantSource === ACCESS_GRANT_SOURCES.FREE && hasActiveEntitlement)
  ) {
    return profile.grantSource;
  }
  if (isTrialActive(profile, now)) return ACCESS_GRANT_SOURCES.TRIAL;
  if (profile.accessPlan === ACCESS_PLANS.GIFT && profile.accessStatus === ACCESS_STATUSES.ACTIVE) {
    return ACCESS_GRANT_SOURCES.GIFT;
  }
  if (profile.accessStatus === ACCESS_STATUSES.ACTIVE && getResolvedAccessTier(profile, profile.role ?? null, now) !== ACCESS_TIERS.FREE) {
    return ACCESS_GRANT_SOURCES.BILLING;
  }
  return ACCESS_GRANT_SOURCES.FREE;
}

export function getResolvedAccessTier(profile, role = null, now = Date.now()) {
  if (!profile) return ACCESS_TIERS.FREE;
  const derivedTierFromPlan = getAccessTierFromPlan(profile.accessPlan, role);
  if (
    profile.accessTier
    && Object.values(ACCESS_TIERS).includes(profile.accessTier)
    && !(profile.accessTier === ACCESS_TIERS.FREE && profile.accessStatus === ACCESS_STATUSES.ACTIVE && derivedTierFromPlan !== ACCESS_TIERS.FREE)
    // A fresh trial profile is stored with accessTier FREE + status TRIALING
    // (see buildInitialAccessProfile). Don't let that stored FREE tier swallow
    // the trial: fall through to the isTrialActive branch below, which derives
    // the real trial tier (individual/teacher). Without this a trialing user
    // resolves to FREE and gets none of the Pro features the trial promises.
    && !(profile.accessTier === ACCESS_TIERS.FREE && isTrialActive(profile, now))
  ) {
    // A stored paid tier only counts while the billing status still entitles it.
    // Without this, a CANCELED/unpaid subscriber kept their stored Pro tier
    // forever because the doc still carried accessTier: individual/teacher.
    if (!isEntitledAccessStatus(profile.accessStatus)) return ACCESS_TIERS.FREE;
    // A time-boxed admin gift/license expires by the clock even while its
    // (ACTIVE) status still "entitles" — an expired gift resolves to FREE.
    if (isAccessExpired(profile, now)) return ACCESS_TIERS.FREE;
    return profile.accessTier;
  }
  if (isTrialActive(profile, now)) {
    return role === 'teacher' ? ACCESS_TIERS.TEACHER : ACCESS_TIERS.INDIVIDUAL;
  }
  if (!isEntitledAccessStatus(profile.accessStatus)) return ACCESS_TIERS.FREE;
  if (isAccessExpired(profile, now)) return ACCESS_TIERS.FREE;
  return derivedTierFromPlan;
}

export function hasPaidAccess(profile, now = Date.now()) {
  return getResolvedAccessTier(profile, null, now) !== ACCESS_TIERS.FREE;
}

export function hasTeacherAccess(profile, now = Date.now()) {
  const tier = getResolvedAccessTier(profile, null, now);
  return tier === ACCESS_TIERS.TEACHER || tier === ACCESS_TIERS.BUSINESS;
}

export function hasGiftAccess(profile) {
  return getAccessGrantSource(profile) === ACCESS_GRANT_SOURCES.GIFT;
}

export function getTrialDaysRemaining(profile, now = Date.now()) {
  if (!isTrialActive(profile, now)) return 0;
  return Math.max(1, Math.ceil((profile.trialEndsAt - now) / (24 * 60 * 60 * 1000)));
}

export function getAccessLabel(profile, now = Date.now()) {
  if (!profile) return 'Free';
  if (isTrialActive(profile, now)) return `Trial: ${getTrialDaysRemaining(profile, now)} day${getTrialDaysRemaining(profile, now) === 1 ? '' : 's'} left`;
  // An expired time-boxed gift renders as Free, not "Gift"/"Pro".
  if (isAccessExpired(profile, now)) return 'Free';
  const tier = getResolvedAccessTier(profile, profile.role ?? null, now);
  const grantSource = getAccessGrantSource(profile, now);
  if (grantSource === ACCESS_GRANT_SOURCES.GIFT && profile.accessStatus === ACCESS_STATUSES.ACTIVE) return 'Gift';
  if (tier === ACCESS_TIERS.TEACHER && profile.accessStatus === ACCESS_STATUSES.ACTIVE) return 'Teacher';
  if (tier === ACCESS_TIERS.BUSINESS && profile.accessStatus === ACCESS_STATUSES.ACTIVE) return 'Business';
  if (tier === ACCESS_TIERS.INDIVIDUAL && profile.accessStatus === ACCESS_STATUSES.ACTIVE) return 'Pro';
  if (profile.accessStatus === ACCESS_STATUSES.PAST_DUE) return 'Billing issue';
  return 'Free';
}

export function getSmartTrainingDailyLimit(profile, now = Date.now()) {
  return hasPaidAccess(profile, now) ? Number.POSITIVE_INFINITY : FREE_SMART_TRAINING_LIMIT;
}

export function canStartSmartTraining(profile, smartTrainingSessionsStarted = 0, now = Date.now()) {
  const limit = getSmartTrainingDailyLimit(profile, now);
  if (!Number.isFinite(limit)) {
    return { allowed: true, limit, remaining: Number.POSITIVE_INFINITY };
  }
  const remaining = Math.max(0, limit - smartTrainingSessionsStarted);
  return {
    allowed: remaining > 0,
    limit,
    remaining,
  };
}

export function shouldGateFreePractice(profile, now = Date.now()) {
  return !hasPaidAccess(profile, now);
}

export function resolveAccessCapabilities({
  profile,
  role = null,
  smartTrainingSessionsStarted = 0,
  studiedWords = 0,
  firstSmartTrainingCompleted = false,
  now = Date.now(),
  supportThreshold = 10,
} = {}) {
  const grantSource = getAccessGrantSource(profile, now);
  const tier = getResolvedAccessTier(profile, role, now);
  const paid = tier !== ACCESS_TIERS.FREE;
  const teacherTier = tier === ACCESS_TIERS.TEACHER || tier === ACCESS_TIERS.BUSINESS;
  const gift = grantSource === ACCESS_GRANT_SOURCES.GIFT;
  const smartTrainingGate = canStartSmartTraining(profile, smartTrainingSessionsStarted, now);
  const canOpenTeacherDashboard = role === 'teacher' && (teacherTier || gift);

  return {
    tier,
    grantSource,
    accessLabel: getAccessLabel(profile, now),
    hasPaidAccess: paid,
    hasTeacherAccess: teacherTier,
    hasGiftAccess: gift,
    freePracticeLocked: !paid,
    smartTrainingGate,
    canOpenTeacherDashboard,
    showSupportDeveloper: studiedWords >= supportThreshold && gift && tier === ACCESS_TIERS.INDIVIDUAL,
    showSecondaryTeacherDashboard: role === 'teacher' && teacherTier && !gift,
    skillMapUnlocked: firstSmartTrainingCompleted || role === 'teacher',
  };
}

export function getTeacherSeatLimit(profile) {
  return typeof profile?.seatLimit === 'number' ? profile.seatLimit : DEFAULT_TEACHER_SEAT_LIMIT;
}

export function getDailyUsageDocId(uid, date = new Date()) {
  return `${uid}_${startOfDayKey(date)}`;
}

export function getGuestDailyUsageKey(date = new Date()) {
  return `hanzi_free_usage_${startOfDayKey(date)}`;
}

export function getCheckoutLookupKey(plan, interval = 'monthly') {
  if (plan === ACCESS_PLANS.PRO_TEACHER) {
    return interval === 'yearly' ? PRICE_LOOKUP_KEYS.pro_teacher_yearly : PRICE_LOOKUP_KEYS.pro_teacher_monthly;
  }
  return interval === 'yearly' ? PRICE_LOOKUP_KEYS.pro_individual_yearly : PRICE_LOOKUP_KEYS.pro_individual_monthly;
}
