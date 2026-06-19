/* eslint-env node */
// Consolidated account endpoint. Vercel's Hobby plan caps a deployment at 12
// Serverless Functions, so bootstrap and delete-data share one dispatcher.
// vercel.json rewrites preserve the original public paths:
//   /api/account/bootstrap    -> /api/account?op=bootstrap
//   /api/account/delete-data    -> /api/account?op=delete-data
import { requireUser } from './_lib/auth.js';
import { buildBrevoAttributes, ensureUserProfileServer } from './_lib/access.js';
import { sendJson, assertMethod } from './_lib/http.js';
import { syncBrevoProfile, sendLifecycleEmail } from './_lib/lifecycle.js';
import { upsertBrevoContact } from './_lib/brevo.js';
import { ACCESS_STATUSES, MARKETING_CONSENT_STATUSES } from '../src/utils/access.js';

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

export default async function handler(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

  const op = (req.query?.op || 'bootstrap').toString();
  if (op === 'delete-data') return handleDeleteData(req, res);
  if (op === 'bootstrap') return handleBootstrap(req, res);
  return sendJson(res, 404, { error: 'Unknown account operation' });
}