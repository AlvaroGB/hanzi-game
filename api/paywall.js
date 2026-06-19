// Consolidated minimal paywall entrypoint (Stripe Checkout + entitlement check).
//
// Vercel's Hobby plan caps a deployment at 12 Serverless Functions. The
// schools/monetization backend already uses most of them, so checkout and
// entitlement share one dispatcher — logic lives in api/_paywall/* (underscore
// dir, not counted as functions). vercel.json rewrites keep the public paths:
//   /api/checkout     -> /api/paywall?op=checkout
//   /api/entitlement  -> /api/paywall?op=entitlement
import { handleCheckout } from './_paywall/checkout.js';
import { handleEntitlement } from './_paywall/entitlement.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const op = (req.query?.op || 'checkout').toString();
  if (op === 'entitlement') return handleEntitlement(req, res);
  if (op === 'checkout') return handleCheckout(req, res);
  return res.status(404).json({ error: 'Unknown paywall operation' });
}