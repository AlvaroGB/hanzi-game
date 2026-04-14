/* eslint-env node */
import {
  ACCESS_GRANT_SOURCES,
  ACCESS_STATUSES,
  ACCESS_TIERS,
  isSupportedAccessAssignment,
  normalizeAccessAssignment,
  normalizeAccessProfile,
} from '../../src/utils/access.js';
import { requireUser } from '../_lib/auth.js';
import {
  ensureUserProfileServer,
  getPendingAccessGrantByEmail,
  normalizeGrantEmail,
  upsertPendingAccessGrant,
} from '../_lib/access.js';
import { adminAuth, adminDb } from '../_lib/firebaseAdmin.js';
import { assertMethod, readJson, sendJson } from '../_lib/http.js';

const DEFAULT_ADMIN_EMAILS = ['alvaro.mieres@gmail.com'];
const ALLOWED_ROLE_VALUES = new Set([null, 'student', 'teacher']);
const ALLOWED_TIER_VALUES = new Set([
  ACCESS_TIERS.FREE,
  ACCESS_TIERS.INDIVIDUAL,
  ACCESS_TIERS.TEACHER,
  ACCESS_TIERS.BUSINESS,
]);
const ALLOWED_GRANT_VALUES = new Set([
  ACCESS_GRANT_SOURCES.FREE,
  ACCESS_GRANT_SOURCES.GIFT,
  ACCESS_GRANT_SOURCES.BILLING,
]);

function getAdminEmails() {
  const raw = process.env.ADMIN_EMAILS || process.env.ACCESS_ADMIN_EMAILS || '';
  const parsed = raw
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_ADMIN_EMAILS;
}

function assertAdminEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized || !getAdminEmails().includes(normalized)) {
    const error = new Error('Admin access required');
    error.statusCode = 403;
    throw error;
  }
}

function normalizeRequestedRole(role) {
  if (role === 'customer' || role === '' || role === undefined) return null;
  return role;
}

function buildResponseTarget({ userRecord, profile }) {
  const normalized = normalizeAccessProfile(profile, {
    email: userRecord?.email || profile?.email || null,
    displayName: userRecord?.displayName || profile?.displayName || null,
  });

  return {
    uid: userRecord?.uid || null,
    email: normalized.email || null,
    displayName: normalized.displayName || null,
    role: normalized.role || null,
    accessTier: normalized.accessTier,
    grantSource: normalized.grantSource,
    accessPlan: normalized.accessPlan,
    accessStatus: normalized.accessStatus,
    organizationId: normalized.organizationId || null,
    seatLimit: normalized.seatLimit || null,
    hasSignedIn: Boolean(userRecord?.uid),
  };
}

async function lookupTargetByEmail(email) {
  const normalizedEmail = normalizeGrantEmail(email);
  if (!normalizedEmail) {
    const error = new Error('Email is required');
    error.statusCode = 400;
    throw error;
  }

  let userRecord;
  try {
    userRecord = await adminAuth.getUserByEmail(normalizedEmail);
  } catch (error) {
    if (error?.code === 'auth/user-not-found') {
      const pendingGrant = await getPendingAccessGrantByEmail(normalizedEmail);
      if (pendingGrant) {
        return {
          userRecord: null,
          profile: pendingGrant,
          ref: null,
        };
      }

      return {
        userRecord: null,
        profile: {
          email: normalizedEmail,
          displayName: null,
          role: null,
          accessTier: ACCESS_TIERS.FREE,
          grantSource: ACCESS_GRANT_SOURCES.FREE,
          accessPlan: 'free',
          accessStatus: ACCESS_STATUSES.FREE,
          organizationId: null,
          seatLimit: null,
          lifecycleFlags: {},
        },
        ref: null,
      };
    }
    throw error;
  }
  const ensured = await ensureUserProfileServer({
    uid: userRecord.uid,
    email: userRecord.email || normalizedEmail,
    displayName: userRecord.displayName || null,
  });

  return {
    userRecord,
    profile: ensured.profile,
    ref: ensured.ref || adminDb.collection('users').doc(userRecord.uid),
  };
}

export default async function handler(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

  try {
    const { userRecord } = await requireUser(req);
    assertAdminEmail(userRecord.email);

    const body = await readJson(req);
    const action = body.action || 'lookup';

    if (action === 'lookup') {
      const { userRecord: targetRecord, profile } = await lookupTargetByEmail(body.email);
      return sendJson(res, 200, { ok: true, target: buildResponseTarget({ userRecord: targetRecord, profile }) });
    }

    if (action === 'assign') {
      const requestedRole = normalizeRequestedRole(body.role);
      const requestedTier = body.accessTier;
      const requestedGrantSource = body.grantSource;

      if (!ALLOWED_ROLE_VALUES.has(requestedRole)) {
        return sendJson(res, 400, { error: 'Unsupported role' });
      }
      if (!ALLOWED_TIER_VALUES.has(requestedTier)) {
        return sendJson(res, 400, { error: 'Unsupported access tier' });
      }
      if (!ALLOWED_GRANT_VALUES.has(requestedGrantSource)) {
        return sendJson(res, 400, { error: 'Unsupported grant source' });
      }
      if (!isSupportedAccessAssignment({
        role: requestedRole,
        accessTier: requestedTier,
        grantSource: requestedGrantSource,
      })) {
        return sendJson(res, 400, { error: 'Unsupported role, tier, and grant combination' });
      }

      const normalizedAssignment = normalizeAccessAssignment({
        role: requestedRole,
        accessTier: requestedTier,
        grantSource: requestedGrantSource,
      });

      const { userRecord: targetRecord, ref } = await lookupTargetByEmail(body.email);
      const assignedBy = userRecord.email || userRecord.uid;

      if (!targetRecord || !ref) {
        const { grant } = await upsertPendingAccessGrant({
          email: body.email,
          role: normalizedAssignment.role,
          accessTier: normalizedAssignment.accessTier,
          grantSource: normalizedAssignment.grantSource,
          assignedBy,
        });
        return sendJson(res, 200, {
          ok: true,
          target: buildResponseTarget({
            userRecord: null,
            profile: grant,
          }),
          pending: true,
        });
      }

      const { grant } = await upsertPendingAccessGrant({
        email: targetRecord.email || body.email,
        role: normalizedAssignment.role,
        accessTier: normalizedAssignment.accessTier,
        grantSource: normalizedAssignment.grantSource,
        assignedBy,
      });

      await ref.set({
        role: grant.role ?? null,
        accessTier: grant.accessTier,
        grantSource: grant.grantSource,
        accessPlan: grant.accessPlan,
        accessStatus: grant.accessStatus,
        trialStartedAt: null,
        trialEndsAt: null,
        billingCustomerId: grant.billingCustomerId ?? null,
        subscriptionId: grant.subscriptionId ?? null,
        subscriptionCurrentPeriodEnd: grant.subscriptionCurrentPeriodEnd ?? null,
        subscriptionCancelAtPeriodEnd: grant.subscriptionCancelAtPeriodEnd ?? false,
        organizationId: grant.organizationId ?? null,
        seatLimit: grant.seatLimit ?? null,
        lastAdminAccessUpdateAt: grant.lastAdminAccessUpdateAt,
        lifecycleFlags: grant.lifecycleFlags || {},
      }, { merge: true });
      const updatedSnap = await ref.get();

      return sendJson(res, 200, {
        ok: true,
        target: buildResponseTarget({
          userRecord: targetRecord,
          profile: updatedSnap.exists ? updatedSnap.data() : grant,
        }),
      });
    }

    return sendJson(res, 400, { error: 'Unsupported action' });
  } catch (error) {
    console.error('/api/admin/access failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Admin access update failed' });
  }
}
