/* eslint-env node */
import { adminDb } from '../_lib/firebaseAdmin.js';
import { sendJson } from '../_lib/http.js';
import { canReceiveMarketing, sendLifecycleEmail } from '../_lib/lifecycle.js';
import { ACCESS_GRANT_SOURCES, ACCESS_STATUSES, ACCESS_TIERS, normalizeAccessProfile } from '../../src/utils/access.js';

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
    if (profile.lifecycleFlags?.trial_ending_soon || !profile.email) continue;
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

    if (!profile.lifecycleFlags?.trial_ended && profile.email) {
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

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { error: `Method ${req.method} not allowed` });
  }

  const authHeader = req.headers.authorization || '';
  const cronSecret = process.env.LIFECYCLE_CRON_SECRET;
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return sendJson(res, 401, { error: 'Unauthorized' });
  }

  try {
    const now = Date.now();
    const [trialEndingSoon, expiredTrials, winback, checkoutAbandoned] = await Promise.all([
      processTrialEndingSoon(now),
      processExpiredTrials(now),
      processWinback(now),
      processCheckoutAbandonment(now),
    ]);

    sendJson(res, 200, {
      ok: true,
      processed: {
        trialEndingSoon,
        expiredTrials,
        winback,
        checkoutAbandoned,
      },
    });
  } catch (error) {
    console.error('/api/lifecycle/process failed:', error);
    sendJson(res, 500, { error: error.message || 'Lifecycle processing failed' });
  }
}
