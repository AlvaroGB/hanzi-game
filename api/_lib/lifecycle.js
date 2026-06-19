/* eslint-env node */
import { adminDb } from './firebaseAdmin.js';
import { sendTransactionalTemplate, upsertBrevoContact } from './brevo.js';
import { buildBrevoAttributes } from './access.js';
import {
  ACCESS_STATUSES,
  MARKETING_CONSENT_STATUSES,
  normalizeAccessProfile,
} from '../../src/utils/access.js';

const TEMPLATE_ENV_KEYS = {
  trial_welcome: 'BREVO_TEMPLATE_TRIAL_WELCOME',
  trial_ending_soon: 'BREVO_TEMPLATE_TRIAL_ENDING_SOON',
  trial_ended: 'BREVO_TEMPLATE_TRIAL_ENDED',
  purchase_confirmed: 'BREVO_TEMPLATE_PURCHASE_CONFIRMED',
  subscription_canceled: 'BREVO_TEMPLATE_SUBSCRIPTION_CANCELED',
  payment_failed: 'BREVO_TEMPLATE_PAYMENT_FAILED',
  checkout_abandoned: 'BREVO_TEMPLATE_CHECKOUT_ABANDONED',
  winback: 'BREVO_TEMPLATE_WINBACK',
  re_engage: 'BREVO_TEMPLATE_RE_ENGAGE',
};

function templateIdFor(kind) {
  const envKey = TEMPLATE_ENV_KEYS[kind];
  return envKey ? Number(process.env[envKey] || 0) : 0;
}

export async function syncBrevoProfile({ email, profile, listIds = [] }) {
  if (!email) return null;
  return upsertBrevoContact({
    email,
    listIds,
    attributes: buildBrevoAttributes(profile),
    emailBlacklisted: profile?.marketingConsent?.status === MARKETING_CONSENT_STATUSES.UNSUBSCRIBED,
  });
}

export async function markLifecycleFlag(uid, key) {
  await adminDb.collection('users').doc(uid).set({
    lifecycleFlags: {
      [key]: Date.now(),
    },
  }, { merge: true });
}

export async function sendLifecycleEmail({
  uid,
  email,
  displayName,
  kind,
  params = {},
  tags = [],
}) {
  const templateId = templateIdFor(kind);
  if (!templateId) {
    // Silent no-op was the #1 way lifecycle emails "stopped working": a missing
    // BREVO_TEMPLATE_* env var means this email never sends, with no trace. Make
    // it visible so a misconfigured prod is greppable in the runtime logs.
    console.warn(`[lifecycle] skipping "${kind}" email: no template id (set ${TEMPLATE_ENV_KEYS[kind] || 'the BREVO_TEMPLATE_* env var'})`);
    return null;
  }
  if (!email) return null;
  const result = await sendTransactionalTemplate({
    to: { email, name: displayName || undefined },
    templateId,
    params,
    tags: [kind, ...tags],
  });
  await markLifecycleFlag(uid, kind);
  return result;
}

export function canReceiveMarketing(profile) {
  return normalizeAccessProfile(profile).marketingConsent.status === MARKETING_CONSENT_STATUSES.SUBSCRIBED;
}

export function hasTrialExpired(profile, now = Date.now()) {
  const normalized = normalizeAccessProfile(profile);
  return normalized.accessStatus === ACCESS_STATUSES.TRIALING
    && typeof normalized.trialEndsAt === 'number'
    && normalized.trialEndsAt <= now;
}
