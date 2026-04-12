/* eslint-env node */
import { requireUser } from '../_lib/auth.js';
import { ensureUserProfileServer, buildBrevoAttributes } from '../_lib/access.js';
import { createDoubleOptInContact, upsertBrevoContact } from '../_lib/brevo.js';
import { getBaseUrl, sendJson, assertMethod, readJson } from '../_lib/http.js';
import {
  DEFAULT_POLICY_VERSION,
  MARKETING_CONSENT_STATUSES,
} from '../../src/utils/access.js';

function parseListIds(rawValue) {
  return String(rawValue || '')
    .split(',')
    .map((value) => Number(value.trim()))
    .filter(Boolean);
}

export default async function handler(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

  try {
    const { userRecord, userRef } = await requireUser(req);
    const body = await readJson(req);
    const preferredLanguage = body.preferredLanguage || 'en';
    const legalTextVersion = body.legalTextVersion || DEFAULT_POLICY_VERSION;
    const { profile } = await ensureUserProfileServer({
      uid: userRecord.uid,
      email: userRecord.email || null,
      displayName: userRecord.displayName || null,
      preferredLanguage,
    });

    const pendingConsent = {
      status: MARKETING_CONSENT_STATUSES.PENDING,
      source: body.source || 'settings',
      requestedAt: Date.now(),
      confirmedAt: null,
      legalTextVersion,
    };

    await userRef.set({
      marketingConsent: pendingConsent,
    }, { merge: true });

    const attributes = buildBrevoAttributes({
      ...profile,
      marketingConsent: pendingConsent,
    });

    await upsertBrevoContact({
      email: userRecord.email,
      attributes,
      listIds: parseListIds(process.env.BREVO_LIST_APP_USERS),
    }).catch((err) => {
      console.warn('Brevo contact upsert before DOI failed:', err.message);
    });

    const appBaseUrl = process.env.APP_BASE_URL || getBaseUrl(req);
    await createDoubleOptInContact({
      email: userRecord.email,
      attributes,
      includeListIds: parseListIds(process.env.BREVO_LIST_MARKETING_OPT_IN),
      templateId: Number(process.env.BREVO_TEMPLATE_DOUBLE_OPT_IN || 0),
      redirectionUrl: `${appBaseUrl}/api/marketing/confirm?uid=${encodeURIComponent(userRecord.uid)}`,
    });

    sendJson(res, 200, { ok: true, status: pendingConsent.status });
  } catch (error) {
    console.error('/api/marketing/subscribe failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Marketing subscribe failed' });
  }
}
