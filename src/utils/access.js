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
    amount: '€8.99',
    cadence: '/month',
    note: 'Unlimited smart training',
  },
  pro_individual_yearly: {
    amount: '€69.99',
    cadence: '/year',
    equivalent: '€5.83/mo billed yearly',
    savings: 'Save 35%',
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
  now = Date.now(),
} = {}) {
  return {
    email,
    displayName,
    preferredLanguage,
    role: null,
    accessPlan: ACCESS_PLANS.FREE,
    accessStatus: ACCESS_STATUSES.TRIALING,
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
} = {}) {
  return {
    email,
    displayName,
    preferredLanguage,
    role: null,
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
  };
}

export function normalizeAccessProfile(data = {}, defaults = {}) {
  const base = {
    ...buildInitialAccessProfile(defaults),
    ...data,
  };

  return {
    ...base,
    role: base.role ?? null,
    accessPlan: base.accessPlan || ACCESS_PLANS.FREE,
    accessStatus: base.accessStatus || ACCESS_STATUSES.FREE,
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

export function hasPaidAccess(profile, now = Date.now()) {
  if (!profile) return false;
  if (isTrialActive(profile, now)) return true;
  if (profile.accessPlan === ACCESS_PLANS.GIFT && profile.accessStatus === ACCESS_STATUSES.ACTIVE) return true;
  return profile.accessStatus === ACCESS_STATUSES.ACTIVE
    && profile.accessPlan !== ACCESS_PLANS.FREE;
}

export function hasTeacherAccess(profile, now = Date.now()) {
  if (!profile) return false;
  if (isTrialActive(profile, now)) return true;
  return profile.accessStatus === ACCESS_STATUSES.ACTIVE
    && (profile.accessPlan === ACCESS_PLANS.PRO_TEACHER || profile.accessPlan === ACCESS_PLANS.BUSINESS);
}

export function hasGiftAccess(profile) {
  return profile?.accessPlan === ACCESS_PLANS.GIFT
    && profile?.accessStatus === ACCESS_STATUSES.ACTIVE;
}

export function getTrialDaysRemaining(profile, now = Date.now()) {
  if (!isTrialActive(profile, now)) return 0;
  return Math.max(1, Math.ceil((profile.trialEndsAt - now) / (24 * 60 * 60 * 1000)));
}

export function getAccessLabel(profile, now = Date.now()) {
  if (!profile) return 'Free';
  if (isTrialActive(profile, now)) return `Trial: ${getTrialDaysRemaining(profile, now)} day${getTrialDaysRemaining(profile, now) === 1 ? '' : 's'} left`;
  if (profile.accessPlan === ACCESS_PLANS.GIFT && profile.accessStatus === ACCESS_STATUSES.ACTIVE) return 'Gift';
  if (profile.accessPlan === ACCESS_PLANS.PRO_TEACHER && profile.accessStatus === ACCESS_STATUSES.ACTIVE) return 'Teacher';
  if (profile.accessPlan === ACCESS_PLANS.BUSINESS && profile.accessStatus === ACCESS_STATUSES.ACTIVE) return 'Business';
  if (profile.accessPlan === ACCESS_PLANS.PRO_INDIVIDUAL && profile.accessStatus === ACCESS_STATUSES.ACTIVE) return 'Pro';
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
