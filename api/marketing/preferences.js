/* eslint-env node */
import { requireUser } from '../_lib/auth.js';
import { ensureUserProfileServer, buildBrevoAttributes } from '../_lib/access.js';
import { sendJson, assertMethod, readJson, getBaseUrl } from '../_lib/http.js';
import { createDoubleOptInContact, upsertBrevoContact } from '../_lib/brevo.js';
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
    const consent = {
      status: nextStatus,
      source: body.source || 'settings',
      requestedAt: Date.now(),
      confirmedAt: isUnsubscribe ? profile.marketingConsent?.confirmedAt || null : null,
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
          redirectionUrl: `${appBaseUrl}/api/marketing/confirm?uid=${encodeURIComponent(userRecord.uid)}`,
        });
      }
    }

    sendJson(res, 200, { ok: true, status: nextStatus });
  } catch (error) {
    console.error('/api/marketing/preferences failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Preference update failed' });
  }
}
