/* eslint-env node */
// Consolidated account endpoint. Vercel's Hobby plan caps a deployment at 12
// Serverless Functions, so bootstrap, delete-data and clear-progress share one
// dispatcher. vercel.json rewrites preserve the original public paths:
//   /api/account/bootstrap        -> /api/account?op=bootstrap
//   /api/account/delete-data      -> /api/account?op=delete-data
//   /api/account/clear-progress   -> /api/account?op=clear-progress
import { requireUser } from './_lib/auth.js';
import { adminDb } from './_lib/firebaseAdmin.js';
import { buildBrevoAttributes, ensureUserProfileServer } from './_lib/access.js';
import { sendJson, assertMethod } from './_lib/http.js';
import { syncBrevoProfile, sendLifecycleEmail } from './_lib/lifecycle.js';
import { upsertBrevoContact } from './_lib/brevo.js';
import { ACCESS_STATUSES, MARKETING_CONSENT_STATUSES } from '../src/utils/access.js';
// Dependency-free version constant (saveLoad.js itself pulls in the CLIENT
// Firebase SDK + vocab data, which must never load inside a serverless fn).
import { SAVE_VERSION } from '../src/utils/saveVersion.js';

function parseListIds(rawValue) {
  return String(rawValue || '')
    .split(',')
    .map((value) => Number(value.trim()))
    .filter(Boolean);
}

async function handleBootstrap(req, res) {
  try {
    const { userRecord } = await requireUser(req);
    const preferredLanguage = req.body?.preferredLanguage || 'en';
    const { profile, created, ref } = await ensureUserProfileServer({
      uid: userRecord.uid,
      email: userRecord.email || null,
      displayName: userRecord.displayName || null,
      preferredLanguage,
    });

    const listIds = parseListIds(process.env.BREVO_LIST_APP_USERS);
    if (profile.email) {
      await syncBrevoProfile({
        email: profile.email,
        profile,
        listIds,
        attributes: buildBrevoAttributes(profile),
      }).catch((err) => {
        console.warn('Brevo bootstrap sync failed:', err.message);
      });
    }

    if ((created || !profile.lifecycleFlags?.trial_welcome) && profile.email && profile.accessStatus === ACCESS_STATUSES.TRIALING) {
      await sendLifecycleEmail({
        uid: userRecord.uid,
        email: profile.email,
        displayName: profile.displayName,
        kind: 'trial_welcome',
        params: {
          firstName: profile.displayName?.split(' ')[0] || '',
          language: preferredLanguage,
          marketingStatus: profile.marketingConsent?.status || MARKETING_CONSENT_STATUSES.UNKNOWN,
          trialEndsAt: profile.trialEndsAt || '',
        },
      }).catch((err) => {
        console.warn('Trial welcome email failed:', err.message);
      });
    }

    await ref.set({ lastActiveAt: Date.now() }, { merge: true });
    sendJson(res, 200, { ok: true, profile });
  } catch (error) {
    console.error('/api/account/bootstrap failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Bootstrap failed' });
  }
}

async function handleDeleteData(req, res) {
  try {
    const { userRecord, userRef, userProfile } = await requireUser(req);

    if (userProfile?.email || userRecord.email) {
      await upsertBrevoContact({
        email: userProfile?.email || userRecord.email,
        emailBlacklisted: true,
      }).catch((err) => {
        console.warn('Brevo suppression during account delete failed:', err.message);
      });
    }

    await userRef.set({
      marketingConsent: {
        ...(userProfile?.marketingConsent || {}),
        status: MARKETING_CONSENT_STATUSES.UNSUBSCRIBED,
      },
    }, { merge: true });

    sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error('/api/account/delete-data failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Delete sync failed' });
  }
}

// ── Clear all progress (account-wide) ────────────────────────────────────────
// The global "clear all progress" primitive. Wiping only localStorage + deleting
// saves/{uid} (the old flow) was resurrectable: another device still holding the
// pre-wipe blob re-uploaded it on its next sync, and because saveGame always
// stamps a fresh timestamp, the stale blob won every "newer wins" merge. The fix
// is a server-owned monotonic counter:
//
//   1. users/{uid}.progressEpoch += 1 (server-only field; clients can't forge it)
//   2. saves/{uid} is REPLACED with a tombstone — an empty save carrying
//      `_tombstone: true` + the new epoch — rather than deleted, so the doc
//      itself keeps out-fencing stale writes (Firestore rules reject any client
//      write whose progressEpoch is below the stored one).
//
// Clients stamp every save blob with the epoch it was written under and discard
// any blob stamped below the account's current epoch (see
// src/utils/progressEpoch.js). Devices learn of the clear through their
// users/{uid} profile listener and wipe their own local keys.
//
// Deliberately untouched: entitlements/billing, class memberships, the auth
// account, and Brevo — this clears LEARNING PROGRESS, not the account.
function tombstonePayload(progressEpoch, clearedAt) {
  return {
    _tombstone: true,
    progressEpoch,
    clearedAt,
    version: SAVE_VERSION,
    srsMap: {},
    stats: { gamesPlayed: 0, timePlayed: 0 },
    grammarMap: {},
    hskLevels: null,
    timestamp: clearedAt,
  };
}

async function handleClearProgress(req, res) {
  try {
    const { userRecord, userRef } = await requireUser(req);
    const saveRef = adminDb.collection('saves').doc(userRecord.uid);
    const clearedAt = Date.now();
    // Transaction: read the CURRENT epoch inside it so two devices clearing at
    // once still produce two distinct, strictly-increasing epochs.
    const nextEpoch = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      const current = Number(snap.data()?.progressEpoch) || 0;
      const next = current + 1;
      tx.set(userRef, { progressEpoch: next, progressClearedAt: clearedAt }, { merge: true });
      tx.set(saveRef, tombstonePayload(next, clearedAt)); // full replace, not merge
      return next;
    });
    sendJson(res, 200, { ok: true, progressEpoch: nextEpoch, clearedAt });
  } catch (error) {
    console.error('/api/account/clear-progress failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Clear progress failed' });
  }
}

export default async function handler(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

  const op = (req.query?.op || 'bootstrap').toString();
  if (op === 'delete-data') return handleDeleteData(req, res);
  if (op === 'clear-progress') return handleClearProgress(req, res);
  if (op === 'bootstrap') return handleBootstrap(req, res);
  return sendJson(res, 404, { error: 'Unknown account operation' });
}