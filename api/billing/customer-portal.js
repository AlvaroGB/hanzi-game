/* eslint-env node */
import { requireUser } from '../_lib/auth.js';
import { getBaseUrl, sendJson, assertMethod } from '../_lib/http.js';
import { getStripe, stripeConfigError } from '../_lib/stripe.js';

export default async function handler(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

  try {
    const missingSecret = stripeConfigError();
    if (missingSecret) {
      return sendJson(res, 503, { error: missingSecret });
    }

    const { userProfile } = await requireUser(req);
    if (!userProfile?.billingCustomerId) {
      return sendJson(res, 400, { error: 'No Stripe customer found for this account' });
    }

    const stripe = getStripe();
    const baseUrl = process.env.APP_BASE_URL || getBaseUrl(req);
    const session = await stripe.billingPortal.sessions.create({
      customer: userProfile.billingCustomerId,
      return_url: `${baseUrl}/?billing=portal`,
    });

    sendJson(res, 200, { ok: true, url: session.url });
  } catch (error) {
    console.error('/api/billing/customer-portal failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Portal failed' });
  }
}
