/* eslint-env node */
import { requireUser } from '../_lib/auth.js';
import { ensureUserProfileServer } from '../_lib/access.js';
import { getBaseUrl, sendJson, assertMethod, readJson } from '../_lib/http.js';
import { getStripe, stripeConfigError } from '../_lib/stripe.js';
import { adminDb } from '../_lib/firebaseAdmin.js';
import { ACCESS_PLANS, getCheckoutLookupKey } from '../../src/utils/access.js';

export default async function handler(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

  try {
    const missingSecret = stripeConfigError();
    if (missingSecret) {
      return sendJson(res, 503, { error: missingSecret });
    }

    const { userRecord, userProfile } = await requireUser(req);
    const body = await readJson(req);
    const plan = body.plan || ACCESS_PLANS.PRO_INDIVIDUAL;
    const interval = body.interval || 'monthly';

    if (![ACCESS_PLANS.PRO_INDIVIDUAL, ACCESS_PLANS.PRO_TEACHER].includes(plan)) {
      return sendJson(res, 400, { error: 'Unsupported plan for checkout' });
    }

    const lookupKey = getCheckoutLookupKey(plan, interval);
    const stripe = getStripe();
    const baseUrl = process.env.APP_BASE_URL || getBaseUrl(req);
    const { profile } = await ensureUserProfileServer({
      uid: userRecord.uid,
      email: userRecord.email || null,
      displayName: userRecord.displayName || null,
      preferredLanguage: userProfile?.preferredLanguage || body.preferredLanguage || 'en',
    });

    let customerId = profile.billingCustomerId || null;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: userRecord.email || undefined,
        name: userRecord.displayName || undefined,
        metadata: {
          firebaseUid: userRecord.uid,
        },
      });
      customerId = customer.id;
      await adminDb.collection('users').doc(userRecord.uid).set({
        billingCustomerId: customerId,
      }, { merge: true });
    }

    const prices = await stripe.prices.list({
      lookup_keys: [lookupKey],
      active: true,
      limit: 1,
    });
    const price = prices.data[0];
    if (!price) {
      return sendJson(res, 500, { error: `No active Stripe price found for ${lookupKey}` });
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [
        {
          price: price.id,
          quantity: 1,
        },
      ],
      success_url: `${baseUrl}/?billing=success`,
      cancel_url: `${baseUrl}/?billing=cancelled`,
      allow_promotion_codes: true,
      billing_address_collection: 'auto',
      customer_update: {
        address: 'auto',
        name: 'auto',
      },
      metadata: {
        firebaseUid: userRecord.uid,
        lookupKey,
      },
      subscription_data: {
        metadata: {
          firebaseUid: userRecord.uid,
          lookupKey,
        },
      },
    });

    await adminDb.collection('users').doc(userRecord.uid).set({
      lastCheckoutStartedAt: Date.now(),
      lastCheckoutLookupKey: lookupKey,
      lastCheckoutSessionId: session.id,
    }, { merge: true });

    sendJson(res, 200, { ok: true, url: session.url });
  } catch (error) {
    console.error('/api/billing/checkout failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Checkout failed' });
  }
}
