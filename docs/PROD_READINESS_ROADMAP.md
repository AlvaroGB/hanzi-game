# Hanzi Samurai — Production-Readiness Roadmap

Tracking the `/loop` to ship the minimal UI (`src/minimal/`) to production.

**Decisions (locked in 2026-06-18):**
- **Market:** Schools/teachers **and** consumer → must port the teacher/classroom product into minimal, fix Firestore class isolation, add minors-data compliance.
- **Sell scope:** Production-hardening **+ build monetization** (free/paid gate).
- **Ship gate:** Flip prod default to minimal **after** closing the parity blockers/important gaps.

The minimal UI currently only loads via `?ui=minimal` ([src/App.jsx](../src/App.jsx)). Flipping the default is the final step.

---

## Workstreams & status

Legend: ⬜ todo · 🟦 in progress · ✅ done

### A. Auth / onboarding polish  *(✅ done — iteration 1, 2026-06-18)*
- ✅ A1. Brand name ("Hanzi Samurai / 汉字侠") on onboarding Welcome
- ✅ A2. Wire Terms & Privacy links (Settings "About" section + acceptance line at both sign-in surfaces)
- ✅ A3. Sign-in discoverability — optional "Save your progress" sync step (step 4) in onboarding
- ✅ A4. Sign-in loading/disabled state + spinner + friendly Firebase-error mapping (`friendlyAuthError`) + auth-resolved gate
- ✅ A5. Robust re-onboarding gate — explicit `hanzi_onboarded` flag + treats existing progress/levels as onboarded
- ✅ A6. Onboarding a11y — `aria-pressed` on levels, `role=progressbar`/step label, `aria-live` on auth error
- ✅ A7. Hide Account card when Firebase unconfigured (export `firebaseConfigured`)
- ⬜ A8. Cloud-merge: per-card union instead of whole-blob replace (data-loss risk) — bigger, separate iteration
- ⬜ A9. Surface `cloud-save-error` as a non-blocking toast

Verified live in preview: brand name renders, `aria-valuenow` steps 1→4, level `aria-pressed` toggles, sync step + Terms link present, clean HMR, no console errors.

### B. API abuse hardening  *(✅ done — iteration 2, 2026-06-18; was the #1 sell-blocker)*
Shared guard `api/_guard.js` now wraps all THREE paid endpoints (`chat`, `expand`, `tts` — note `expand` is new since the review). Verified with an 8-case Node test (origin, rate limit, auth, password).
- ✅ B1. Firebase ID-token verification — via Google Identity Toolkit REST (no firebase-admin dependency); opt-in with `REQUIRE_AUTH=1` + `FIREBASE_API_KEY`. Clients (`TeaHouse`, `SentenceBloom`, classic `HanziSamurai`) now attach `Authorization: Bearer <idToken>` via new `authHeaders()` in firebase.js.
- ✅ B2. Rate limiting — per-instance sliding window (20/min chat+expand, 40/min tts), keyed by uid→IP. **Note:** best-effort on serverless; for hard cross-instance limits, set up Upstash and swap the store (clean seam left in `_guard.js`).
- ✅ B3. Origin allow-list — derives the app's own host automatically + `ALLOWED_ORIGINS` env; rejects no-origin/foreign callers with 403.
- ✅ B4. Reframed: a client-embedded password is security-theater for a public web bundle, so I did NOT wire `x-game-password` into clients. The password gate is kept as optional defense-in-depth (`GAME_PASSWORD`); origin + auth are the real controls.
- ⬜ B5. **USER ACTION:** rotate leaked DeepSeek key (`.env:9`) + xAI key. *(Cannot be done from code.)*
- ⬜ B6. (optional) Upstash/Vercel-KV shared rate-limit store for hard guarantees across instances.

New env vars documented in `.env.example`: `ALLOWED_ORIGINS`, `REQUIRE_AUTH`, `FIREBASE_API_KEY`, `GAME_PASSWORD`.

### C. Feature parity (prod default already flipped to minimal — these are now live-app gaps)
- ⬜ C1. Port teacher/classroom (TeacherDashboard, StudentPortal, JoinClass, analytics) into minimal + role switch *(deferred: monetization-first per user)*
- ✅ C2. Fixed `classes` Firestore rule → owner-scoped read/write (closed the any-user-can-delete-every-class hole); also fixed `classMemberships` field mismatch (`studentId`→`userId`) + owner roster read. **USER ACTION: `firebase deploy --only firestore:rules` to apply to the live project.**
- ⬜ C3. Port Grammar SRS dimension (GrammarSrs.js orphaned) + grammar browser tab
- ⬜ C4. Restore dropped drill types (charDisc, radicalQuiz, wordFamily, collocation, context, antonym/synonym, cloze)
- ⬜ C5. Wire adaptive systems (StudyEngine, SessionVariability, ErrorPatternEngine) into minimal Study pool
- ⬜ C6. Enrich Library (type/topic/sort filters; synonyms/antonyms/radicals/breakdown in detail)
- ⬜ C7. (decide) XP/levels gamification — restore or intentionally drop

### D. Monetization
**Decision (2026-06-18): monetization FIRST, consumer subscription** (Stripe; free tier + Pro unlock of Tea House, Sentence Bloom, HSK 2–3). School per-seat licensing deferred until after the consumer paywall ships.
- ✅ D1. Model decided (above). Free/paid split: FREE = HSK 1 + core Study/Library/Tales/Progress; PRO = Tea House, Sentence Bloom, HSK 2 & 3.
- 🟦 D2. Free/paid gate + checkout + entitlement — **slice 1 done** (iter 3): `plan.js` (entitlement model, dormant by default), `Paywall.jsx`, `checkout.js` client, gates wired on Tea House + Bloom (nav-level) + Settings "Plan" section. Verified in preview both directions. **Slice 2 (next): Stripe serverless `api/checkout.js` + `api/entitlement.js`** (REST, no `stripe` dep, guarded), HSK 2/3 lock badges in onboarding/Settings, refreshEntitlement on sign-in/return.
- ✅ D3. Upgrade surface — Settings "Plan" section + full-screen Paywall on locked features (live only when paywall enabled).
- ⬜ D4. **USER ACTION (slice 2):** create Stripe product/prices, set `STRIPE_SECRET_KEY` + price IDs in Vercel, set `VITE_PAYWALL=1` to go live.

**Paywall is DORMANT by default** (`VITE_PAYWALL`/`localStorage hanzi_paywall`), so the live app stays fully free until real payments exist — no current user gets locked out before they can pay.

### E. Compliance / legal
- ⬜ E1. Dedupe `privacy-policy.html` vs `privacy.html`
- ⬜ E2. Add minors/COPPA/FERPA section + disclose third-party LLM/TTS (DeepSeek, xAI) data sharing
- ⬜ E3. Data-deletion path surfaced in UI (deleteUserData exists in firebase.js)

### F. Infra / quality
- ⬜ F1. CI workflow (lint + test + build gate) — none today
- ⬜ F2. Crash reporting (Sentry) + optional analytics
- ⬜ F3. robots.txt / sitemap / prerendered landing page
- ⬜ F4. Reconcile `UNLICENSED` in package.json vs LICENSE file

---

## Evidence index
Full review findings captured in the loop session 2026-06-18. Key files:
`src/App.jsx`, `src/minimal/MinimalApp.jsx`, `src/minimal/Onboarding.jsx`, `src/minimal/Settings.jsx`,
`src/firebase.js`, `src/utils/saveLoad.js`, `api/chat.js`, `api/tts.js`, `firestore.rules`.
