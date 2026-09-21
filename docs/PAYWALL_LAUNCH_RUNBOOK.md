# Paywall launch runbook

How to take the consumer paywall from **dormant** (today: everything free, no
prompts) to **live** (free tier + 7-day trial + paid Pro). The code is built and
shipped behind flags — this is the config + go-live checklist.

## Two payment modes

| Mode | When | How Pro is paid | How Pro unlocks |
|---|---|---|---|
| **Soft launch (current UI)** | Before autónomo/VAT | Ko-fi membership | Admin gift grant by email (≤24h) |
| **Hard launch** | After legal setup | Stripe Checkout | Webhook → Firestore entitlement |

Company seats (employee lists, no teacher product): use Admin → **Bulk grant** with duration (e.g. 12 months). First 1–3 companies may be free pilots.

## Model (what we're shipping)

- **Free forever** (no card, works as guest or signed-in): HSK 1, core drills, HSK 1 tales.
- **7-day free trial** (no card): the whole app — HSK 2/3, Tea House, Sentence Bloom, all tales.
  Starts automatically on first sign-in (`buildInitialAccessProfile` → `trialing`, `trialEndsAt = +7d`).
- **After trial**: Pro features lock; the free-forever set stays usable.
- **Pricing**: $12.99/mo, $99/yr (~36% off). Copy lives in `src/minimal/plan.js` (`PRO_PRICES`). Live Stripe prices already use lookup keys `pro_individual_monthly` ($12.99) and `pro_individual_yearly` ($99).
  Soft launch: Ko-fi membership amount should match. Hard launch: Stripe prices + VAT (see open decisions).

## How the pieces fit

| Concern | Where | Flag |
|---|---|---|
| Show the paywall UI | `src/minimal/plan.js` `paywallEnabled()` | `VITE_PAYWALL=1` (build-time) |
| Server-side AI spend gate | `api/_ai/entitlement.js` | `AI_REQUIRE_PRO=1` + `REQUIRE_AUTH=1` |
| Entitlement source of truth | Firestore `users/{uid}` (Stripe webhook writes it) | — |
| Self-grant protection | `firestore.rules` (entitlement fields server-only) | always on once deployed |
| Checkout / portal | `api/billing/*` | Stripe vars |
| Subscription sync | `api/webhooks/stripe.js` | `STRIPE_WEBHOOK_SECRET` |

All three flags are independent and dormant by default, so you can stage this.

## Checklist

### 1. Stripe products & prices
1. Create a **Product** "Hanzi Samurai Pro".
2. Add two recurring **Prices** and set each one's **lookup key** (this is how the
   code finds them — `getCheckoutLookupKey`):
   - `pro_individual_monthly` — $12.99/month
   - `pro_individual_yearly` — $99/year
3. On each price's subscription settings, set **Free trial = 7 days** *(or rely on
   the Firestore trial only — see note).* 
4. (Teacher tier, later) `pro_teacher_monthly`, `pro_teacher_yearly`.

> **Trial note.** Today the 7-day trial is a *Firestore timestamp* set at signup —
> no Stripe object, no card. Users who reach checkout are converting to a paid
> sub. You do **not** need Stripe `trial_period_days` for the no-card trial to
> work; only add it if you want Stripe-managed trials at checkout too.

### 2. Stripe webhook
- Add endpoint: `https://<your-domain>/api/webhooks/stripe`
- Events: `checkout.session.completed`, `customer.subscription.created`,
  `customer.subscription.updated`, `customer.subscription.deleted`,
  `invoice.payment_failed`
- Copy the signing secret → `STRIPE_WEBHOOK_SECRET`.

### 3. Vercel env vars (Production)
```
STRIPE_SECRET_KEY=sk_live_…
STRIPE_WEBHOOK_SECRET=whsec_…
FIREBASE_ADMIN_PROJECT_ID=…
FIREBASE_ADMIN_CLIENT_EMAIL=…
FIREBASE_ADMIN_PRIVATE_KEY=…            # literal \n escapes
FIREBASE_API_KEY=…                      # = VITE_FIREBASE_API_KEY (token verify)
REQUIRE_AUTH=1
AI_REQUIRE_PRO=1
VITE_PAYWALL=1                          # build-time — redeploy after setting
APP_BASE_URL=https://<your-domain>
```
Optional cap overrides: `AI_DAILY_CHAT_CAP`, `AI_DAILY_EXPAND_CAP`, `AI_DAILY_TTS_CAP`.

### 4. Deploy Firestore rules  ⚠️ REQUIRED
`firestore.rules` now blocks the client from writing entitlement/billing fields
(otherwise any user could self-grant Pro from the console and bypass the paywall
*and* the server AI gate). Deploy it:
```
firebase deploy --only firestore:rules
```
Test in the Firebase console **Rules Playground**: as an authenticated user,
an `update` to `users/{uid}` that changes `accessStatus` should be **denied**;
changing `displayName` should be **allowed**.

### 5. (Optional) Firestore TTL
Set a TTL policy on the `aiUsage` subcollection (`users/{uid}/aiUsage/{day}`) so
the daily counters self-clean. Not required — docs are tiny.

## Staged rollout (recommended)

1. **Test mode first.** Use `sk_test_…` + a test price, `VITE_PAYWALL=1` on a
   preview deploy. Run a full trial → checkout → webhook → Pro unlock loop with a
   Stripe test card (`4242…`). Confirm the Settings card shows trial countdown,
   then "Manage subscription" after paying.
2. **Verify the gate.** With `AI_REQUIRE_PRO=1`, a signed-out / free user POSTing
   `/api/chat` must get `402`. A trial/Pro user must succeed.
3. **Go live.** Swap to live Stripe keys, deploy rules, set the three flags.

## Smoke test after go-live
- [ ] New Google sign-in → "Free trial · 7 days left" in Settings; Tea House opens.
- [ ] Tales HSK 2/3 show "Unlock with Pro" and tapping opens the paywall (not the reader).
- [ ] Guest hitting Tea House → paywall with "Start your 7-day free trial".
- [ ] Checkout completes → webhook lands → UI flips to Pro within seconds (no reload).
- [ ] `users/{uid}` write of `accessStatus` from the browser console is rejected.
- [ ] Direct `POST /api/chat` while not entitled → 402.

## Open decisions (lock before launch)
- **EU VAT**: €-pricing must be VAT-inclusive and remitted. Choose **Stripe Tax**
  (you remit) or a **Merchant of Record** (Paddle/Lemon Squeezy, ~5%, offloads
  all VAT). This changes the checkout integration — decide first.
- **Region/currency**: USD is the default; add EUR prices + Stripe adaptive
  pricing if charging EU in euros. `PRO_PRICES` copy is USD today.
- **Existing users**: accounts created before launch normalize to *free* (no
  fresh trial). If you want to grant them a trial, do it server-side.

## Known follow-ups (not blockers)
- Library filters, Settings, Tales, and Mock Exam already show HSK 2/3 as Pro
  and open the paywall. Study still omits those levels from the free pool.
- `DISPLAY_PRICES` in `src/utils/access.js` matches $12.99 / $99 for individual
  Pro. Teacher and business rows are still euro prices in the legacy modal.
