/* eslint-env node */
import crypto from 'node:crypto';
import {
  ACCESS_GRANT_SOURCES,
  ACCESS_STATUSES,
  ACCESS_TIERS,
  getAccessGrantSource,
  getAccessLabel,
  getResolvedAccessTier,
  isSupportedAccessAssignment,
  normalizeAccessAssignment,
  normalizeAccessProfile,
} from '../../src/utils/access.js';
import { requireUser } from '../_lib/auth.js';
import {
  ensureUserProfileServer,
  getPendingAccessGrantByEmail,
  isAdminEmail,
  normalizeGrantEmail,
  upsertPendingAccessGrant,
} from '../_lib/access.js';
import { adminAuth, adminDb, FieldValue } from '../_lib/firebaseAdmin.js';
import { assertMethod, readJson, sendJson } from '../_lib/http.js';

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
const ALLOWED_RECORDING_TYPES = new Set(['word', 'sentence']);
const USER_LIST_LIMIT = 1000;

// Coerce a timestamp-ish value (epoch millis number, or a Firestore Timestamp)
// into epoch millis, or null when absent/unparseable. Keeps the response shape
// a plain number|null the frontend can rely on.
function coerceMillis(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value.toMillis === 'function') return value.toMillis();
  return null;
}

function assertAdminEmail(email) {
  if (!isAdminEmail(email)) {
    const error = new Error('Admin access required');
    error.statusCode = 403;
    throw error;
  }
}

function normalizeRequestedRole(role) {
  if (role === 'customer' || role === '' || role === undefined) return null;
  return role;
}

// Parse the optional `durationMonths` for a time-boxed gift/license grant.
// null / absent / 0 / 'forever' / '' → 0 (forever, no expiry). Otherwise a
// positive integer 1..60 months; anything else is a 400. Returns a month count.
function parseDurationMonths(value) {
  if (value === null || value === undefined || value === '' || value === 0 || value === '0' || value === 'forever') {
    return 0;
  }
  const months = Number(value);
  if (!Number.isInteger(months) || months < 1 || months > 60) {
    const error = new Error('Unsupported duration');
    error.statusCode = 400;
    throw error;
  }
  return months;
}

function normalizeString(value, maxLength = 400) {
  const normalized = String(value || '').trim();
  return normalized ? normalized.slice(0, maxLength) : '';
}

function buildSentenceKey(text) {
  return crypto.createHash('sha1').update(normalizeString(text, 2000)).digest('hex').slice(0, 16);
}

function normalizeAudioDebugPayload(body) {
  const recordingType = normalizeString(body.recordingType, 32);
  if (!ALLOWED_RECORDING_TYPES.has(recordingType)) {
    const error = new Error('Unsupported recording type');
    error.statusCode = 400;
    throw error;
  }

  const vocabIdRaw = body.vocabId;
  const vocabId = Number.isInteger(vocabIdRaw)
    ? vocabIdRaw
    : Number.isFinite(Number(vocabIdRaw)) ? Number(vocabIdRaw) : null;
  const hanzi = normalizeString(body.hanzi, 64);
  const pinyin = normalizeString(body.pinyin, 128);
  const english = normalizeString(body.english, 280);
  const sentenceText = recordingType === 'sentence' ? normalizeString(body.sentenceText, 500) : '';
  const uiLocation = normalizeString(body.uiLocation, 80);
  const sourceWordIdRaw = body.sourceWordId;
  const sourceWordId = Number.isInteger(sourceWordIdRaw)
    ? sourceWordIdRaw
    : Number.isFinite(Number(sourceWordIdRaw)) ? Number(sourceWordIdRaw) : null;

  if (recordingType === 'word' && !vocabId && !hanzi) {
    const error = new Error('Word flags require vocabId or hanzi');
    error.statusCode = 400;
    throw error;
  }
  if (recordingType === 'sentence' && !sentenceText) {
    const error = new Error('Sentence flags require sentence text');
    error.statusCode = 400;
    throw error;
  }

  const audioKey = recordingType === 'word'
    ? `word:${vocabId || hanzi}`
    : `sentence:${buildSentenceKey(sentenceText)}`;

  return {
    recordingType,
    audioKey,
    vocabId,
    hanzi,
    pinyin,
    english,
    sentenceText,
    uiLocation,
    sourceWordId,
  };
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
    accessExpiresAt: coerceMillis(normalized.accessExpiresAt),
    accessLabel: getAccessLabel(normalized),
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

    if (action === 'audio-debug-flag') {
      const payload = normalizeAudioDebugPayload(body);
      const ref = adminDb.collection('audioDebugQueue').doc(payload.audioKey.replace(/[^a-zA-Z0-9:_-]/g, '_'));
      const existing = await ref.get();
      const actor = userRecord.email || userRecord.uid;

      await ref.set({
        docType: 'audioDebugFlag',
        status: 'flagged',
        recordingType: payload.recordingType,
        audioKey: payload.audioKey,
        vocabId: payload.vocabId,
        hanzi: payload.hanzi || null,
        pinyin: payload.pinyin || null,
        english: payload.english || null,
        sentenceText: payload.sentenceText || null,
        uiLocation: payload.uiLocation || null,
        sourceWordId: payload.sourceWordId || null,
        lastFlaggedAt: FieldValue.serverTimestamp(),
        lastFlaggedBy: actor,
        flagCount: FieldValue.increment(1),
        flaggedBy: FieldValue.arrayUnion(actor),
        ...(existing.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
      }, { merge: true });

      return sendJson(res, 200, {
        ok: true,
        queued: true,
        id: ref.id,
        audioKey: payload.audioKey,
      });
    }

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

      // Optional expiry for a time-boxed gift/license. Rejected (400) if invalid.
      // Only a Pro gift grant carries a real expiry; FREE/revoke stays forever
      // (null). Offset is a calendar-month add from now — Date is fine in a
      // normal serverless handler (this is not a workflow/replay context).
      const durationMonths = parseDurationMonths(body.durationMonths);
      let accessExpiresAt = null;
      if (
        durationMonths > 0
        && normalizedAssignment.grantSource === ACCESS_GRANT_SOURCES.GIFT
        && normalizedAssignment.accessTier !== ACCESS_TIERS.FREE
      ) {
        const d = new Date();
        d.setMonth(d.getMonth() + durationMonths);
        accessExpiresAt = d.getTime();
      }

      const { userRecord: targetRecord, ref } = await lookupTargetByEmail(body.email);
      const assignedBy = userRecord.email || userRecord.uid;

      if (!targetRecord || !ref) {
        const { grant } = await upsertPendingAccessGrant({
          email: body.email,
          role: normalizedAssignment.role,
          accessTier: normalizedAssignment.accessTier,
          grantSource: normalizedAssignment.grantSource,
          accessExpiresAt,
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
        accessExpiresAt,
        assignedBy,
      });

      await ref.set({
        role: grant.role ?? null,
        accessTier: grant.accessTier,
        grantSource: grant.grantSource,
        accessPlan: grant.accessPlan,
        accessStatus: grant.accessStatus,
        accessExpiresAt: grant.accessExpiresAt ?? null,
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

    if (action === 'list') {
      const snapshot = await adminDb.collection('users').limit(USER_LIST_LIMIT).get();
      const truncated = snapshot.size >= USER_LIST_LIMIT;

      const users = snapshot.docs.map((snap) => {
        const data = snap.data() || {};
        const profile = normalizeAccessProfile(data, {
          email: data.email || null,
          displayName: data.displayName || null,
        });
        const role = profile.role ?? null;

        return {
          uid: snap.id,
          email: profile.email || data.email || null,
          displayName: profile.displayName || null,
          role,
          accessTier: getResolvedAccessTier(profile, role),
          grantSource: getAccessGrantSource(profile),
          accessPlan: profile.accessPlan,
          accessStatus: profile.accessStatus,
          accessExpiresAt: coerceMillis(profile.accessExpiresAt),
          accessLabel: getAccessLabel(profile),
          trialEndsAt: coerceMillis(profile.trialEndsAt),
          lastActiveAt: coerceMillis(profile.lastActiveAt),
          createdAt: coerceMillis(data.createdAt),
        };
      });

      // Firestore orderBy silently drops docs missing the sort field, so sort
      // in-memory instead: most-recently-active first, docs with no
      // lastActiveAt sorted last.
      users.sort((a, b) => (b.lastActiveAt ?? -Infinity) - (a.lastActiveAt ?? -Infinity));

      return sendJson(res, 200, { ok: true, users, count: users.length, truncated });
    }

    return sendJson(res, 400, { error: 'Unsupported action' });
  } catch (error) {
    console.error('/api/admin/access failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Admin access update failed' });
  }
}
