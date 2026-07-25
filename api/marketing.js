/* eslint-env node */
// Consolidated marketing endpoint. Vercel's Hobby plan caps a deployment at 12
// Serverless Functions, so the two original handlers — marketing/confirm (the
// double-opt-in link target, GET) and marketing/preferences (consent updates,
// POST) — share one function, dispatched by HTTP method. vercel.json rewrites
// preserve the original public paths so confirmation links already sent in
// emails keep working:
//   /api/marketing/confirm     -> /api/marketing   (GET)
//   /api/marketing/preferences -> /api/marketing   (POST)
import crypto from 'crypto';
import { adminDb } from './_lib/firebaseAdmin.js';
import { requireUser } from './_lib/auth.js';
import { ensureUserProfileServer, buildBrevoAttributes } from './_lib/access.js';
import { sendJson, assertMethod, readJson, getBaseUrl } from './_lib/http.js';
import { createDoubleOptInContact, upsertBrevoContact } from './_lib/brevo.js';
import {
  DEFAULT_POLICY_VERSION,
  MARKETING_CONSENT_STATUSES,
  normalizeAccessProfile,
} from '../src/utils/access.js';

export default async function handler(req, res) {
  if (req.method === 'GET') return handleConfirm(req, res);
  if (req.method === 'POST') return handlePreferences(req, res);
  res.statusCode = 405;
  res.end('Method not allowed');
}

// One-time secret for the confirmation link. Stored on marketingConsent when the
// learner opts in; the GET handler requires an exact match so a guessed/leaked
// uid alone cannot force SUBSCRIBED (and email-client prefetch of a bare uid
// link also can't auto-confirm).
function newConfirmToken() {
  return crypto.randomBytes(24).toString('hex');
}

// ── Double opt-in confirmation (link target from the opt-in email) ───────────
async function handleConfirm(req, res) {
  const uid = req.query?.uid;
  const token = req.query?.token;
  if (!uid) {
    res.statusCode = 400;
    res.end('Missing uid');
    return;
  }
  if (!token || typeof token !== 'string') {
    res.statusCode = 400;
    res.end('Missing confirmation token');
    return;
  }

  try {
    const userRef = adminDb.collection('users').doc(uid);
    const snap = await userRef.get();
    if (!snap.exists) {
      res.statusCode = 404;
      res.end('User not found');
      return;
    }

    const profile = normalizeAccessProfile(snap.data());
    const expected = profile.marketingConsent?.confirmToken;
    // Timing-safe compare when both are same-length hex; otherwise reject.
    const tokenOk = typeof expected === 'string'
      && expected.length === token.length
      && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
    if (!tokenOk) {
      res.statusCode = 403;
      res.end('Invalid or expired confirmation link');
      return;
    }

    const consent = {
      ...profile.marketingConsent,
      status: MARKETING_CONSENT_STATUSES.SUBSCRIBED,
      confirmedAt: Date.now(),
      confirmToken: null, // one-time — burn after use
    };

    await userRef.set({
      marketingConsent: consent,
    }, { merge: true });

    if (profile.email) {
      await upsertBrevoContact({
        email: profile.email,
        attributes: buildBrevoAttributes({
          ...profile,
          marketingConsent: consent,
        }),
        emailBlacklisted: false,
      }).catch((err) => {
        console.warn('Brevo confirmation sync failed:', err.message);
      });
    }

    const redirectTo = `${process.env.APP_BASE_URL || '/'}?marketing=confirmed`;
    res.statusCode = 302;
    res.setHeader('Location', redirectTo);
    res.end();
  } catch (error) {
    console.error('/api/marketing/confirm failed:', error);
    res.statusCode = 500;
    res.end('Confirmation failed');
  }
}

// ── Preference updates (subscribe / unsubscribe) ─────────────────────────────
function parseListIds(rawValue) {
  return String(rawValue || '')
    .split(',')
    .map((value) => Number(value.trim()))
    .filter(Boolean);
}

async function handlePreferences(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

  try {
    const { userRecord, userRef } = await requireUser(req);
    const body = await readJson(req);
    const preferredLanguage = body.preferredLanguage || 'en';
    const { profile } = await ensureUserProfileServer({
      uid: userRecord.uid,
      email: userRecord.email || null,
      displayName: userRecord.displayName || null,
      preferredLanguage,
    });

    const isUnsubscribe = body.status === MARKETING_CONSENT_STATUSES.UNSUBSCRIBED;
    const nextStatus = isUnsubscribe
      ? MARKETING_CONSENT_STATUSES.UNSUBSCRIBED
      : MARKETING_CONSENT_STATUSES.PENDING;
    // Fresh one-time token for the double-opt-in link (burned on confirm).
    const confirmToken = isUnsubscribe ? null : newConfirmToken();
    const consent = {
      status: nextStatus,
      source: body.source || 'settings',
      requestedAt: Date.now(),
      confirmedAt: isUnsubscribe ? profile.marketingConsent?.confirmedAt || null : null,
      legalTextVersion: body.legalTextVersion || profile.marketingConsent?.legalTextVersion || DEFAULT_POLICY_VERSION,
      confirmToken,
    };

    await userRef.set({
      marketingConsent: consent,
    }, { merge: true });

    if (userRecord.email) {
      await upsertBrevoContact({
        email: userRecord.email,
        attributes: buildBrevoAttributes({
          ...profile,
          marketingConsent: consent,
        }),
        listIds: isUnsubscribe ? undefined : parseListIds(process.env.BREVO_LIST_APP_USERS),
        emailBlacklisted: isUnsubscribe,
      }).catch((err) => {
        console.warn('Brevo preference sync failed:', err.message);
      });

      if (!isUnsubscribe) {
        const appBaseUrl = process.env.APP_BASE_URL || getBaseUrl(req);
        await createDoubleOptInContact({
          email: userRecord.email,
          attributes: buildBrevoAttributes({
            ...profile,
            marketingConsent: consent,
          }),
          includeListIds: parseListIds(process.env.BREVO_LIST_MARKETING_OPT_IN),
          templateId: Number(process.env.BREVO_TEMPLATE_DOUBLE_OPT_IN || 0),
          redirectionUrl: `${appBaseUrl}/api/marketing/confirm?uid=${encodeURIComponent(userRecord.uid)}&token=${encodeURIComponent(confirmToken)}`,
        });
      }
    }

    sendJson(res, 200, { ok: true, status: nextStatus });
  } catch (error) {
    console.error('/api/marketing/preferences failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Preference update failed' });
  }
}
