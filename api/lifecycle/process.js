/* eslint-env node */
import { adminDb } from '../_lib/firebaseAdmin.js';
import { sendJson } from '../_lib/http.js';
import { canReceiveMarketing, sendLifecycleEmail } from '../_lib/lifecycle.js';
import { ACCESS_GRANT_SOURCES, ACCESS_STATUSES, ACCESS_TIERS, normalizeAccessProfile } from '../../src/utils/access.js';

// "Start from scratch" cutoff (epoch ms). Lifecycle emails only fire on activity
// at or after this instant, so historical/churned users who pre-date go-live are
// never blasted when the system is first switched on. Defense-in-depth: applied
// to every stage, including the consent-gated ones. Unset (0) = no floor, i.e.
// ALL historical users are eligible — set this in prod to the go-live date.
const ACTIVATION_AT = Number(process.env.LIFECYCLE_ACTIVATION_AT || 0);

async function getTrialingUsers() {
  return adminDb.collection('users')
    .where('accessStatus', '==', ACCESS_STATUSES.TRIALING)
    .get();
}

async function processTrialEndingSoon(now) {
  const in48h = now + (48 * 60 * 60 * 1000);
  const snap = await getTrialingUsers();

  let processed = 0;
  for (const doc of snap.docs) {
    const profile = normalizeAccessProfile(doc.data());
    if (typeof profile.trialEndsAt !== 'number' || profile.trialEndsAt < now || profile.trialEndsAt > in48h) continue;
    if (profile.lifecycleFlags?.trial_ending_soon || !profile.email || profile.trialEndsAt < ACTIVATION_AT) continue;
    await sendLifecycleEmail({
      uid: doc.id,
      email: profile.email,
      displayName: profile.displayName,
      kind: 'trial_ending_soon',
      params: {
        trialEndsAt: profile.trialEndsAt,
      },
    }).catch((err) => {
      console.warn('trial_ending_soon email failed:', err.message);
    });
    processed += 1;
  }
  return processed;
}

async function processExpiredTrials(now) {
  const snap = await getTrialingUsers();

  let processed = 0;
  for (const doc of snap.docs) {
    const profile = normalizeAccessProfile(doc.data());
    if (typeof profile.trialEndsAt !== 'number' || profile.trialEndsAt > now) continue;
    await doc.ref.set({
      accessTier: ACCESS_TIERS.FREE,
      grantSource: ACCESS_GRANT_SOURCES.FREE,
      accessStatus: ACCESS_STATUSES.FREE,
      accessPlan: 'free',
      lastTrialEndedAt: now,
    }, { merge: true });

    // Downgrade above is unconditional (keeps access correct); only the EMAIL is
    // floored, so old expired trials get cleaned up silently without a blast.
    if (!profile.lifecycleFlags?.trial_ended && profile.email && profile.trialEndsAt >= ACTIVATION_AT) {
      await sendLifecycleEmail({
        uid: doc.id,
        email: profile.email,
        displayName: profile.displayName,
        kind: 'trial_ended',
        params: {
          trialEndedAt: profile.trialEndsAt,
        },
      }).catch((err) => {
        console.warn('trial_ended email failed:', err.message);
      });
    }
    processed += 1;
  }
  return processed;
}

async function processWinback(now) {
  const threshold = now - (3 * 24 * 60 * 60 * 1000);
  const snap = await adminDb.collection('users')
    .where('lastTrialEndedAt', '<=', threshold)
    .get();

  let processed = 0;
  for (const doc of snap.docs) {
    const profile = normalizeAccessProfile(doc.data());
    if (!profile.email || profile.lifecycleFlags?.winback || !canReceiveMarketing(profile)) continue;
    if ((profile.lastTrialEndedAt || 0) < ACTIVATION_AT) continue;
    if (profile.accessStatus !== ACCESS_STATUSES.FREE) continue;
    await sendLifecycleEmail({
      uid: doc.id,
      email: profile.email,
      displayName: profile.displayName,
      kind: 'winback',
      params: {
        lastTrialEndedAt: profile.lastTrialEndedAt || '',
      },
    }).catch((err) => {
      console.warn('winback email failed:', err.message);
    });
    processed += 1;
  }
  return processed;
}

async function processCheckoutAbandonment(now) {
  const threshold = now - (60 * 60 * 1000);
  const snap = await adminDb.collection('users')
    .where('lastCheckoutStartedAt', '<=', threshold)
    .get();

  let processed = 0;
  for (const doc of snap.docs) {
    const profile = normalizeAccessProfile(doc.data());
    if (!profile.email || profile.lifecycleFlags?.checkout_abandoned || !canReceiveMarketing(profile)) continue;
    if ((profile.lastCheckoutStartedAt || 0) < ACTIVATION_AT) continue;
    if ((profile.lastCheckoutCompletedAt || 0) >= (profile.lastCheckoutStartedAt || 0)) continue;
    if (profile.accessStatus === ACCESS_STATUSES.ACTIVE) continue;
    await sendLifecycleEmail({
      uid: doc.id,
      email: profile.email,
      displayName: profile.displayName,
      kind: 'checkout_abandoned',
      params: {
        lastCheckoutLookupKey: profile.lastCheckoutLookupKey || '',
      },
    }).catch((err) => {
      console.warn('checkout_abandoned email failed:', err.message);
    });
    processed += 1;
  }
  return processed;
}

// Days of inactivity before we send a "come back and study" nudge.
const DORMANT_DAYS = Number(process.env.LIFECYCLE_DORMANT_DAYS || 14);

// Re-engagement for users who've gone quiet. Unlike the one-shot flags above,
// this is REPEATABLE: lifecycleFlags.re_engage stores the last-sent time, and we
// only re-send once per dormant episode — i.e. when the user has been active
// since our last nudge (lastActiveAt > lastSent). When they come back and go
// quiet again, they become eligible again.
async function processDormant(now) {
  const threshold = now - (DORMANT_DAYS * 24 * 60 * 60 * 1000);
  const snap = await adminDb.collection('users')
    .where('lastActiveAt', '<=', threshold)
    .get();

  let processed = 0;
  for (const doc of snap.docs) {
    const profile = normalizeAccessProfile(doc.data());
    if (!profile.email || !canReceiveMarketing(profile)) continue;
    if (typeof profile.lastActiveAt !== 'number' || profile.lastActiveAt < ACTIVATION_AT) continue;
    const lastSent = profile.lifecycleFlags?.re_engage;
    if (typeof lastSent === 'number' && lastSent >= profile.lastActiveAt) continue; // already nudged this episode
    await sendLifecycleEmail({
      uid: doc.id,
      email: profile.email,
      displayName: profile.displayName,
      kind: 're_engage',
      params: {
        lastActiveAt: profile.lastActiveAt,
        dormantDays: DORMANT_DAYS,
      },
    }).catch((err) => {
      console.warn('re_engage email failed:', err.message);
    });
    processed += 1;
  }
  return processed;
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { error: `Method ${req.method} not allowed` });
  }

  const authHeader = req.headers.authorization || '';
  // Fail closed: an unset secret used to skip the check entirely, letting any
  // unauthenticated GET/POST trigger full Firestore scans + real Brevo sends.
  const cronSecret = process.env.LIFECYCLE_CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return sendJson(res, 401, { error: 'Unauthorized' });
  }

  if (!ACTIVATION_AT) {
    console.warn('[lifecycle] LIFECYCLE_ACTIVATION_AT is unset — every historical user is eligible for lifecycle emails. Set it to the go-live epoch-ms to start from scratch without spamming churned users.');
  }

  try {
    const now = Date.now();
    const [trialEndingSoon, expiredTrials, winback, checkoutAbandoned, dormant] = await Promise.all([
      processTrialEndingSoon(now),
      processExpiredTrials(now),
      processWinback(now),
      processCheckoutAbandonment(now),
      processDormant(now),
    ]);

    sendJson(res, 200, {
      ok: true,
      processed: {
        trialEndingSoon,
        expiredTrials,
        winback,
        checkoutAbandoned,
        dormant,
      },
    });
  } catch (error) {
    console.error('/api/lifecycle/process failed:', error);
    sendJson(res, 500, { error: error.message || 'Lifecycle processing failed' });
  }
}
