/* eslint-env node */
import { requireUser } from '../_lib/auth.js';
import { sendJson, assertMethod } from '../_lib/http.js';
import { upsertBrevoContact } from '../_lib/brevo.js';
import { adminDb } from '../_lib/firebaseAdmin.js';
import { MARKETING_CONSENT_STATUSES } from '../../src/utils/access.js';

export default async function handler(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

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
