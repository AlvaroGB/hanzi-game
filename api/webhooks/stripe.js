/* eslint-env node */
import { getStripe, stripeConfigError } from '../_lib/stripe.js';
import { readRawBody, sendJson } from '../_lib/http.js';
import { adminDb } from '../_lib/firebaseAdmin.js';
import {
  ensureOrganizationForTeacher,
  getPlanFromLookupKey,
  syncSubscriptionToUser,
} from '../_lib/access.js';
import { syncBrevoProfile, sendLifecycleEmail } from '../_lib/lifecycle.js';
import { ACCESS_PLANS, ACCESS_STATUSES, normalizeAccessProfile } from '../../src/utils/access.js';

async function findUserByCustomerId(customerId) {
  const snap = await adminDb.collection('users')
    .where('billingCustomerId', '==', customerId)
    .limit(1)
    .get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return { id: doc.id, ref: doc.ref, profile: doc.data() };
}

// Stripe's Basil release (2025-03-31) — and thus our pinned 2026-02-25.clover —
// removed `current_period_end` from the top-level Subscription and moved it onto
// each subscription item (`items.data[].current_period_end`). Reading only the
// old top-level field silently yields null on clover, which nulls out
// subscriptionCurrentPeriodEnd and the cancel-at-period-end email param. Read the
// item first, fall back to the legacy top-level field so this survives across
// API versions. Returns epoch-ms, or null when neither shape has it.
function getSubscriptionCurrentPeriodEndMs(subscription) {
  const itemPeriodEnd = subscription?.items?.data?.[0]?.current_period_end;
  const periodEndSeconds = itemPeriodEnd ?? subscription?.current_period_end ?? null;
  return periodEndSeconds ? periodEndSeconds * 1000 : null;
}

function mapStripeStatus(status) {
  if (status === 'trialing') return ACCESS_STATUSES.TRIALING;
  if (status === 'active') return ACCESS_STATUSES.ACTIVE;
  // `past_due` = Stripe is still dunning/retrying — that window IS our grace
  // period, so keep paid access. `unpaid` = dunning exhausted, so treat it like
  // a cancellation and drop access (resolves to FREE via isEntitledAccessStatus).
  if (status === 'past_due') return ACCESS_STATUSES.PAST_DUE;
  if (status === 'unpaid' || status === 'canceled' || status === 'incomplete_expired') return ACCESS_STATUSES.CANCELED;
  return ACCESS_STATUSES.FREE;
}

export default async function handler(req, res) {
  const missingSecret = stripeConfigError();
  if (missingSecret) {
    return sendJson(res, 503, { error: missingSecret });
  }
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return sendJson(res, 503, { error: 'Missing STRIPE_WEBHOOK_SECRET' });
  }

  try {
    const stripe = getStripe();
    const signature = req.headers['stripe-signature'];
    const rawBody = await readRawBody(req);
    const event = stripe.webhooks.constructEvent(rawBody, signature, secret);

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      const uid = session.metadata?.firebaseUid;
      if (uid) {
        await adminDb.collection('users').doc(uid).set({
          billingCustomerId: session.customer || null,
          lastCheckoutCompletedAt: Date.now(),
          lastCheckoutSessionId: session.id,
        }, { merge: true });
      }
    }

    if (event.type === 'customer.subscription.created' || event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object;
      const lookupKey = subscription.items?.data?.[0]?.price?.lookup_key || subscription.metadata?.lookupKey;
      const mappedPlan = getPlanFromLookupKey(lookupKey) || { accessPlan: ACCESS_PLANS.FREE };
      const userFromCustomer = await findUserByCustomerId(subscription.customer);
      const uid = subscription.metadata?.firebaseUid || userFromCustomer?.id;

      if (!uid) {
        console.warn('Stripe webhook received subscription without firebase uid', subscription.id);
        return sendJson(res, 200, { received: true });
      }

      // Prefer the customer-index hit; fall back to a direct users/{uid} read when
      // uid came from subscription metadata but billingCustomerId isn't linked yet
      // (checkout.session.completed race). Without the email from that profile,
      // purchase_confirmed / Brevo / cancel emails would be skipped forever —
      // later subscription.updated events see ACTIVE→ACTIVE and never re-send.
      let previousProfile = normalizeAccessProfile(userFromCustomer?.profile || {});
      if (!userFromCustomer && uid) {
        try {
          const snap = await adminDb.collection('users').doc(uid).get();
          if (snap.exists) previousProfile = normalizeAccessProfile(snap.data());
        } catch (err) {
          console.warn('Stripe webhook: users/{uid} profile read failed:', err.message);
        }
      }
      const nextStatus = mapStripeStatus(subscription.status);
      const updates = await syncSubscriptionToUser({
        uid,
        customerId: subscription.customer,
        subscriptionId: subscription.id,
        accessPlan: mappedPlan.accessPlan,
        accessStatus: nextStatus,
        trialEndsAt: subscription.trial_end ? subscription.trial_end * 1000 : null,
        currentPeriodEnd: getSubscriptionCurrentPeriodEndMs(subscription),
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
      });

      const mergedProfile = { ...previousProfile, ...updates };

      if ((mappedPlan.accessPlan === ACCESS_PLANS.PRO_TEACHER || mappedPlan.accessPlan === ACCESS_PLANS.BUSINESS)
        && (nextStatus === ACCESS_STATUSES.ACTIVE || nextStatus === ACCESS_STATUSES.TRIALING)) {
        await ensureOrganizationForTeacher({
          ownerUid: uid,
          profile: mergedProfile,
          name: `${previousProfile.displayName || 'Teacher'} Studio`,
        });
      }

      if (previousProfile.email) {
        await syncBrevoProfile({
          email: previousProfile.email,
          profile: mergedProfile,
        }).catch((err) => {
          console.warn('Brevo sync after Stripe webhook failed:', err.message);
        });
      }

      if (previousProfile.email && nextStatus === ACCESS_STATUSES.ACTIVE && previousProfile.accessStatus !== ACCESS_STATUSES.ACTIVE) {
        await sendLifecycleEmail({
          uid,
          email: previousProfile.email,
          displayName: previousProfile.displayName,
          kind: 'purchase_confirmed',
          params: {
            accessPlan: mappedPlan.accessPlan,
            subscriptionId: subscription.id,
          },
          tags: [mappedPlan.accessPlan],
        }).catch((err) => {
          console.warn('purchase_confirmed email failed:', err.message);
        });
      }

      if (previousProfile.email && subscription.cancel_at_period_end && !previousProfile.subscriptionCancelAtPeriodEnd) {
        await sendLifecycleEmail({
          uid,
          email: previousProfile.email,
          displayName: previousProfile.displayName,
          kind: 'subscription_canceled',
          params: {
            accessPlan: mappedPlan.accessPlan,
            currentPeriodEnd: getSubscriptionCurrentPeriodEndMs(subscription) || '',
          },
        }).catch((err) => {
          console.warn('subscription_canceled email failed:', err.message);
        });
      }
    }

    if (event.type === 'invoice.payment_failed') {
      const invoice = event.data.object;
      const userFromCustomer = await findUserByCustomerId(invoice.customer);
      if (userFromCustomer?.profile?.email) {
        await adminDb.collection('users').doc(userFromCustomer.id).set({
          accessStatus: ACCESS_STATUSES.PAST_DUE,
        }, { merge: true });
        await sendLifecycleEmail({
          uid: userFromCustomer.id,
          email: userFromCustomer.profile.email,
          displayName: userFromCustomer.profile.displayName,
          kind: 'payment_failed',
          params: {
            hostedInvoiceUrl: invoice.hosted_invoice_url || '',
          },
        }).catch((err) => {
          console.warn('payment_failed email failed:', err.message);
        });
      }
    }

    sendJson(res, 200, { received: true });
  } catch (error) {
    console.error('/api/webhooks/stripe failed:', error);
    sendJson(res, 400, { error: error.message || 'Webhook failed' });
  }
}
