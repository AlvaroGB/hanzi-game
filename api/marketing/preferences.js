/* eslint-env node */
import { requireUser } from '../_lib/auth.js';
import { ensureUserProfileServer, buildBrevoAttributes } from '../_lib/access.js';
import { sendJson, assertMethod, readJson } from '../_lib/http.js';
import { upsertBrevoContact } from '../_lib/brevo.js';
import {
  DEFAULT_POLICY_VERSION,
  MARKETING_CONSENT_STATUSES,
} from '../../src/utils/access.js';

export default async function handler(req, res) {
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

    const nextStatus = body.status === MARKETING_CONSENT_STATUSES.UNSUBSCRIBED
      ? MARKETING_CONSENT_STATUSES.UNSUBSCRIBED
      : MARKETING_CONSENT_STATUSES.PENDING;
    const consent = {
      status: nextStatus,
      source: body.source || 'settings',
      requestedAt: Date.now(),
      confirmedAt: nextStatus === MARKETING_CONSENT_STATUSES.UNSUBSCRIBED ? profile.marketingConsent?.confirmedAt || null : null,
      legalTextVersion: body.legalTextVersion || profile.marketingConsent?.legalTextVersion || DEFAULT_POLICY_VERSION,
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
        emailBlacklisted: nextStatus === MARKETING_CONSENT_STATUSES.UNSUBSCRIBED,
      }).catch((err) => {
        console.warn('Brevo preference sync failed:', err.message);
      });
    }

    sendJson(res, 200, { ok: true, status: nextStatus });
  } catch (error) {
    console.error('/api/marketing/preferences failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Preference update failed' });
  }
}
