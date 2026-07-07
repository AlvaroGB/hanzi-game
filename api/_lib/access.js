/* eslint-env node */
import {
  ACCESS_GRANT_SOURCES,
  ACCESS_PLANS,
  ACCESS_STATUSES,
  ACCESS_TIERS,
  DEFAULT_POLICY_VERSION,
  DEFAULT_TEACHER_SEAT_LIMIT,
  MARKETING_CONSENT_STATUSES,
  buildInitialAccessProfile,
  getLegacyAccessPlanForTier,
  isEntitledAccessStatus,
  normalizeAccessProfile,
} from '../../src/utils/access.js';
import { adminDb, FieldValue } from './firebaseAdmin.js';

const PRICE_LOOKUP_TO_PLAN = {
  pro_individual_monthly: { accessPlan: ACCESS_PLANS.PRO_INDIVIDUAL, interval: 'monthly' },
  pro_individual_yearly: { accessPlan: ACCESS_PLANS.PRO_INDIVIDUAL, interval: 'yearly' },
  pro_teacher_monthly: { accessPlan: ACCESS_PLANS.PRO_TEACHER, interval: 'monthly' },
  pro_teacher_yearly: { accessPlan: ACCESS_PLANS.PRO_TEACHER, interval: 'yearly' },
};

export function getPlanFromLookupKey(lookupKey) {
  return PRICE_LOOKUP_TO_PLAN[lookupKey] || null;
}

export function getSeatLimitForPlan(accessPlan) {
  if (accessPlan === ACCESS_PLANS.BUSINESS) {
    return Number(process.env.BUSINESS_DEFAULT_SEAT_LIMIT || 100);
  }
  return Number(process.env.TEACHER_DEFAULT_SEAT_LIMIT || DEFAULT_TEACHER_SEAT_LIMIT);
}

export function normalizeGrantEmail(email) {
  return String(email || '').trim().toLowerCase();
}

const DEFAULT_ADMIN_EMAILS = ['alvaro.mieres@gmail.com'];

function getAdminEmails() {
  const raw = process.env.ADMIN_EMAILS || process.env.ACCESS_ADMIN_EMAILS || '';
  const parsed = raw
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_ADMIN_EMAILS;
}

/**
 * Canonical admin allow-list check. Honors DEFAULT_ADMIN_EMAILS plus the
 * ADMIN_EMAILS / ACCESS_ADMIN_EMAILS env overrides (case-insensitive, trimmed).
 * Single source of truth — api/admin/access.js and the classes endpoints both
 * import this.
 */
export function isAdminEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;
  return getAdminEmails().includes(normalized);
}

function getPendingAccessGrantRef(email) {
  return adminDb.collection('pendingAccessGrants').doc(normalizeGrantEmail(email));
}

function buildAccessGrantUpdates({
  role = null,
  accessTier = ACCESS_TIERS.FREE,
  grantSource = ACCESS_GRANT_SOURCES.FREE,
  accessExpiresAt = null,
  assignedBy = null,
  previousLifecycleFlags = {},
}) {
  const accessStatus = accessTier === ACCESS_TIERS.FREE && grantSource === ACCESS_GRANT_SOURCES.FREE
    ? ACCESS_STATUSES.FREE
    : ACCESS_STATUSES.ACTIVE;
  const accessPlan = getLegacyAccessPlanForTier(accessTier, accessStatus);
  const updates = {
    role,
    accessTier,
    grantSource,
    accessPlan,
    accessStatus,
    // Time-boxed gift/license expiry (epoch-ms) or null for forever. Only a
    // gift grant may carry a real value; FREE/revoke forces it null below.
    accessExpiresAt: typeof accessExpiresAt === 'number' ? accessExpiresAt : null,
    trialStartedAt: null,
    trialEndsAt: null,
    lastAdminAccessUpdateAt: Date.now(),
    lifecycleFlags: {
      ...(previousLifecycleFlags || {}),
      adminAccessAssignedAt: Date.now(),
      adminAccessAssignedBy: assignedBy,
    },
  };

  // A free tier or a free grant (revoke) never carries an expiry — always null.
  // Gifts keep the passed accessExpiresAt (forever = null, or a real timestamp).
  if (accessTier === ACCESS_TIERS.FREE || grantSource === ACCESS_GRANT_SOURCES.FREE) {
    updates.accessExpiresAt = null;
  }

  if (accessTier === ACCESS_TIERS.FREE || grantSource === ACCESS_GRANT_SOURCES.GIFT) {
    updates.billingCustomerId = null;
    updates.subscriptionId = null;
    updates.subscriptionCurrentPeriodEnd = null;
    updates.subscriptionCancelAtPeriodEnd = false;
  }

  if (accessTier === ACCESS_TIERS.TEACHER || accessTier === ACCESS_TIERS.BUSINESS) {
    updates.seatLimit = getSeatLimitForPlan(accessPlan);
  }

  if (accessTier === ACCESS_TIERS.FREE || accessTier === ACCESS_TIERS.INDIVIDUAL) {
    updates.organizationId = null;
  }

  return updates;
}

export async function getPendingAccessGrantByEmail(email) {
  const normalizedEmail = normalizeGrantEmail(email);
  if (!normalizedEmail) return null;
  const snap = await getPendingAccessGrantRef(normalizedEmail).get();
  if (!snap.exists) return null;
  return { id: snap.id, ...snap.data() };
}

export async function upsertPendingAccessGrant({
  email,
  role = null,
  accessTier = ACCESS_TIERS.FREE,
  grantSource = ACCESS_GRANT_SOURCES.FREE,
  accessExpiresAt = null,
  assignedBy = null,
}) {
  const normalizedEmail = normalizeGrantEmail(email);
  if (!normalizedEmail) {
    const error = new Error('Email is required');
    error.statusCode = 400;
    throw error;
  }

  const ref = getPendingAccessGrantRef(normalizedEmail);
  const existingSnap = await ref.get();
  const existing = existingSnap.exists ? existingSnap.data() : null;
  const updates = buildAccessGrantUpdates({
    role,
    accessTier,
    grantSource,
    accessExpiresAt,
    assignedBy,
    previousLifecycleFlags: existing?.lifecycleFlags,
  });

  await ref.set({
    email: normalizedEmail,
    ...updates,
    createdAt: existing?.createdAt || Date.now(),
    updatedAt: Date.now(),
    consumedAt: null,
    consumedByUid: null,
  }, { merge: true });

  const savedSnap = await ref.get();
  return { ref, grant: savedSnap.data() };
}

async function consumePendingAccessGrant({ email, uid }) {
  const normalizedEmail = normalizeGrantEmail(email);
  if (!normalizedEmail) return null;

  const ref = getPendingAccessGrantRef(normalizedEmail);
  const snap = await ref.get();
  if (!snap.exists) return null;

  const grant = snap.data();
  await ref.set({
    consumedAt: Date.now(),
    consumedByUid: uid || null,
  }, { merge: true });
  return grant;
}

export async function ensureUserProfileServer({
  uid,
  email = null,
  displayName = null,
  preferredLanguage = 'en',
}) {
  const userRef = adminDb.collection('users').doc(uid);
  const snap = await userRef.get();
  const normalizedEmail = normalizeGrantEmail(email);

  if (!snap.exists) {
    const pendingGrant = normalizedEmail
      ? await consumePendingAccessGrant({ email: normalizedEmail, uid })
      : null;
    const initial = buildInitialAccessProfile({
      email,
      displayName,
      preferredLanguage,
      now: Date.now(),
    });
    const mergedInitial = pendingGrant
      ? {
          ...initial,
          ...buildAccessGrantUpdates({
            role: pendingGrant.role ?? null,
            accessTier: pendingGrant.accessTier || ACCESS_TIERS.FREE,
            grantSource: pendingGrant.grantSource || ACCESS_GRANT_SOURCES.FREE,
            assignedBy: pendingGrant.lifecycleFlags?.adminAccessAssignedBy || null,
            previousLifecycleFlags: pendingGrant.lifecycleFlags,
          }),
          email,
          displayName,
          preferredLanguage,
          pendingGrantAppliedAt: Date.now(),
        }
      : initial;
    await userRef.set(mergedInitial, { merge: true });
    return { profile: mergedInitial, created: true, ref: userRef };
  }

  const profile = normalizeAccessProfile(snap.data(), { email, displayName, preferredLanguage });
  const updates = {};
  if (profile.email !== email) updates.email = email || null;
  if (profile.displayName !== displayName) updates.displayName = displayName || null;
  if (profile.preferredLanguage !== preferredLanguage) updates.preferredLanguage = preferredLanguage;
  if (snap.data()?.accessTier !== profile.accessTier) updates.accessTier = profile.accessTier;
  if (snap.data()?.grantSource !== profile.grantSource) updates.grantSource = profile.grantSource;
  if (snap.data()?.accessPlan !== profile.accessPlan) updates.accessPlan = profile.accessPlan;
  if (snap.data()?.accessStatus !== profile.accessStatus) updates.accessStatus = profile.accessStatus;
  if ((snap.data()?.trialStartedAt || null) !== profile.trialStartedAt) updates.trialStartedAt = profile.trialStartedAt;
  if ((snap.data()?.trialEndsAt || null) !== profile.trialEndsAt) updates.trialEndsAt = profile.trialEndsAt;
  if ((snap.data()?.billingCustomerId || null) !== profile.billingCustomerId) updates.billingCustomerId = profile.billingCustomerId;
  if ((snap.data()?.subscriptionId || null) !== profile.subscriptionId) updates.subscriptionId = profile.subscriptionId;
  if ((snap.data()?.subscriptionCurrentPeriodEnd || null) !== (profile.subscriptionCurrentPeriodEnd || null)) updates.subscriptionCurrentPeriodEnd = profile.subscriptionCurrentPeriodEnd || null;
  if (Boolean(snap.data()?.subscriptionCancelAtPeriodEnd) !== Boolean(profile.subscriptionCancelAtPeriodEnd)) updates.subscriptionCancelAtPeriodEnd = Boolean(profile.subscriptionCancelAtPeriodEnd);
  if ((snap.data()?.organizationId || null) !== profile.organizationId) updates.organizationId = profile.organizationId;
  if ((snap.data()?.seatLimit ?? null) !== profile.seatLimit) updates.seatLimit = profile.seatLimit;
  if (!profile.marketingConsent?.legalTextVersion) {
    updates.marketingConsent = {
      ...profile.marketingConsent,
      legalTextVersion: DEFAULT_POLICY_VERSION,
    };
  }
  if (Object.keys(updates).length > 0) {
    await userRef.set(updates, { merge: true });
  }

  return { profile: { ...profile, ...updates }, created: false, ref: userRef };
}

export async function syncSubscriptionToUser({
  uid,
  customerId,
  subscriptionId,
  accessPlan,
  accessStatus,
  trialEndsAt,
  currentPeriodEnd,
  cancelAtPeriodEnd = false,
}) {
  const userRef = adminDb.collection('users').doc(uid);
  // A canceled/unpaid subscription still carries the paid price lookup_key, so
  // `accessPlan` stays PRO_*. Self-heal the stored doc: when the billing status
  // no longer entitles access, persist accessTier/plan FREE so the doc can't
  // leak paid access even if a stale reader skips the resolver. A later
  // reactivation (customer.subscription.updated → active) re-derives the paid
  // tier from the still-present plan below, so this is safe to reverse.
  const entitled = isEntitledAccessStatus(accessStatus);
  const derivedTier = accessPlan === ACCESS_PLANS.BUSINESS
    ? ACCESS_TIERS.BUSINESS
    : accessPlan === ACCESS_PLANS.PRO_TEACHER
      ? ACCESS_TIERS.TEACHER
      : accessPlan === ACCESS_PLANS.PRO_INDIVIDUAL
        ? ACCESS_TIERS.INDIVIDUAL
        : ACCESS_TIERS.FREE;
  const accessTier = entitled ? derivedTier : ACCESS_TIERS.FREE;
  const grantSource = accessStatus === ACCESS_STATUSES.TRIALING
    ? ACCESS_GRANT_SOURCES.TRIAL
    : accessTier === ACCESS_TIERS.FREE
      ? ACCESS_GRANT_SOURCES.FREE
      : ACCESS_GRANT_SOURCES.BILLING;
  const persistedPlan = entitled
    ? (accessPlan || ACCESS_PLANS.FREE)
    : getLegacyAccessPlanForTier(accessTier, accessStatus || ACCESS_STATUSES.FREE);
  const updates = {
    billingCustomerId: customerId || null,
    subscriptionId: subscriptionId || null,
    accessTier,
    grantSource,
    accessPlan: persistedPlan,
    accessStatus: accessStatus || ACCESS_STATUSES.FREE,
    trialEndsAt: trialEndsAt || null,
    subscriptionCurrentPeriodEnd: currentPeriodEnd || null,
    subscriptionCancelAtPeriodEnd: Boolean(cancelAtPeriodEnd),
    updatedAt: Date.now(),
  };

  if (accessPlan === ACCESS_PLANS.PRO_TEACHER || accessPlan === ACCESS_PLANS.BUSINESS || accessStatus === ACCESS_STATUSES.TRIALING) {
    updates.seatLimit = getSeatLimitForPlan(accessPlan);
  }

  await userRef.set(updates, { merge: true });
  return updates;
}

export async function ensureOrganizationForTeacher({
  ownerUid,
  profile,
  name,
}) {
  const normalized = normalizeAccessProfile(profile);
  if (normalized.organizationId) {
    const orgRef = adminDb.collection('organizations').doc(normalized.organizationId);
    const orgSnap = await orgRef.get();
    if (orgSnap.exists) return { id: orgRef.id, ...orgSnap.data() };
  }

  const orgRef = adminDb.collection('organizations').doc();
  const org = {
    name: name || `${normalized.displayName || 'Teacher'} Studio`,
    planType: normalized.accessPlan === ACCESS_PLANS.BUSINESS ? ACCESS_PLANS.BUSINESS : ACCESS_PLANS.PRO_TEACHER,
    ownerUserId: ownerUid,
    seatLimit: getSeatLimitForPlan(normalized.accessPlan),
    seatCount: 0,
    billingCustomerId: normalized.billingCustomerId || null,
    subscriptionId: normalized.subscriptionId || null,
    status: normalized.accessStatus,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  await orgRef.set(org);
  await adminDb.collection('users').doc(ownerUid).set({
    organizationId: orgRef.id,
    seatLimit: org.seatLimit,
  }, { merge: true });
  await adminDb.collection('organizationMembers').doc(`${orgRef.id}_${ownerUid}`).set({
    organizationId: orgRef.id,
    userId: ownerUid,
    memberRole: 'owner',
    status: 'active',
    createdAt: Date.now(),
  }, { merge: true });
  return { id: orgRef.id, ...org };
}

export async function claimOrganizationSeat({ organizationId, userId }) {
  const orgMemberRef = adminDb.collection('organizationMembers').doc(`${organizationId}_${userId}`);
  const orgMemberSnap = await orgMemberRef.get();
  if (orgMemberSnap.exists && orgMemberSnap.data()?.status === 'active') return { alreadyClaimed: true };

  const orgRef = adminDb.collection('organizations').doc(organizationId);
  const orgSnap = await orgRef.get();
  if (!orgSnap.exists) throw new Error('Organization not found');
  const org = orgSnap.data();

  if ((org.seatCount || 0) >= (org.seatLimit || DEFAULT_TEACHER_SEAT_LIMIT)) {
    const error = new Error('No seats remaining');
    error.code = 'seat_limit_reached';
    throw error;
  }

  await orgMemberRef.set({
    organizationId,
    userId,
    memberRole: 'student',
    status: 'active',
    createdAt: Date.now(),
  }, { merge: true });
  await orgRef.set({
    seatCount: FieldValue.increment(1),
    updatedAt: Date.now(),
  }, { merge: true });
  await adminDb.collection('users').doc(userId).set({
    organizationId,
  }, { merge: true });
  return { alreadyClaimed: false };
}

export function buildBrevoAttributes(profile = {}) {
  const normalized = normalizeAccessProfile(profile);
  return {
    DISPLAY_NAME: normalized.displayName || '',
    PLAN: normalized.accessPlan || ACCESS_PLANS.FREE,
    ACCESS_STATUS: normalized.accessStatus || ACCESS_STATUSES.FREE,
    ROLE: normalized.role || '',
    LANGUAGE: normalized.preferredLanguage || 'en',
    TRIAL_ENDS_AT: normalized.trialEndsAt || '',
    MARKETING_STATUS: normalized.marketingConsent?.status || MARKETING_CONSENT_STATUSES.UNKNOWN,
    // Engagement/insight attributes — let Brevo segment by activity, not just
    // plan. Epoch-ms (same convention as TRIAL_ENDS_AT above). LAST_ACTIVE_AT
    // powers the dormant re-engagement segment; TRIAL_STARTED_AT is the signup
    // cohort proxy; GRANT_SOURCE distinguishes free vs trial vs billing vs gift.
    LAST_ACTIVE_AT: normalized.lastActiveAt || '',
    TRIAL_STARTED_AT: normalized.trialStartedAt || '',
    GRANT_SOURCE: normalized.grantSource || '',
  };
}
