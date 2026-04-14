/* eslint-env node */
import { adminDb } from '../_lib/firebaseAdmin.js';
import { upsertBrevoContact } from '../_lib/brevo.js';
import { buildBrevoAttributes } from '../_lib/access.js';
import { MARKETING_CONSENT_STATUSES, normalizeAccessProfile } from '../../src/utils/access.js';

export default async function handler(req, res) {
  const uid = req.query?.uid;
  if (!uid) {
    res.statusCode = 400;
    res.end('Missing uid');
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
    const consent = {
      ...profile.marketingConsent,
      status: MARKETING_CONSENT_STATUSES.SUBSCRIBED,
      confirmedAt: Date.now(),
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
