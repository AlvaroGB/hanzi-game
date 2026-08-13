---
name: deployment
description: "How to keep Hanzi Samurai Vercel + GitHub CI deploys green: Hobby 12-function budget, Vite/CSS parse failures, unit + e2e gate flakiness, branch push rules (dev/main), and the preflight checklist to run before/after every ship. Use whenever a deploy fails, CI is red, Vercel shows Error after Build Completed, tokens.css or build breaks, e2e nav tests fail, or before pushing to dev/main. Also use for /deploy, 'watch deployment', 'why did Vercel fail', or optimizing deploy reliability."
---

# Deployment reliability (Vercel + GitHub CI)

Production: **duomian.app** / **hanzi-game-eta.vercel.app**  
Legacy alias (do not treat as current): chinese.alvaroga.com.
Branches that auto-deploy: **`main`** (Production) and **`dev`** (Preview).  
CI workflow: `.github/workflows/ci.yml` — jobs `check` (lint soft, unit tests, build) then `e2e` (Playwright).

Deploys "sometimes fail" for a **small set of recurring causes**. Fix the cause; do not just re-push.

## Failure classes (diagnose in this order)

### 1. Vercel: build OK → **Error at "Deploying outputs"**

**Cause:** Hobby plan hard-caps **12 Serverless Functions**. Every non-underscore `api/**/*.js` counts as one. At 13+ the build finishes then deploy fails; the last good deploy stays live.

**Detect:**

```bash
node scripts/check-api-function-budget.mjs
# or
find api -name '*.js' | grep -vE '(^|/)_' | sort | wc -l   # must be ≤ 12
```

**Fix:** Do **not** add a bare new `api/foo.js`. Consolidate under `api/_…` + one dispatcher + `vercel.json` rewrites. Full patterns: **api-function-budget** skill.

Current budget target: **≤ 11** preferred (one free slot); **12** is at capacity (warn, don't add).

### 2. Vercel / CI: **Vite build fails** (CSS / syntax)

**Cause:** Unbalanced braces or invalid CSS in `src/**/*.css` (historically `src/minimal/tokens.css`). Vite fails during CSS parse; logs mention PostCSS / unexpected `}`.

**Detect:**

```bash
node scripts/check-css-braces.mjs
npm run build
```

**Fix:** Repair the CSS; re-run brace check + full build before push.

### 3. GitHub CI: **`check` fails** (unit tests)

**Cause:** Vitest regressions. Lint is **non-blocking** (`continue-on-error: true`) — ignore lint noise unless you are cleaning the backlog.

**Detect:**

```bash
npm test
```

**Fix:** Fix the failing unit tests; never skip to green without cause.

### 4. GitHub CI: **`e2e` fails** (Playwright)

**Cause (common):** UI renamed but e2e still looks for old labels.

| Product UI | Old e2e name | Notes |
|---|---|---|
| **Meanings** tab | Library | `TABS` in `MinimalApp.jsx` |
| **More** sheet | direct Tales/Progress tabs | Mobile bottom bar only |
| Today's path CTAs | "What's inside" Discover strip | Strip removed |

**Helpers:** `e2e/helpers.js` → `goTab()` aliases Library→Meanings and opens **More** for Tales / Progress / Tea House on mobile.

**Detect:**

```bash
# Match CI: build WITHOUT Firebase keys so guest onboarding is not blocked
VITE_FIREBASE_API_KEY= VITE_FIREBASE_AUTH_DOMAIN= VITE_FIREBASE_PROJECT_ID= \
  VITE_FIREBASE_STORAGE_BUCKET= VITE_FIREBASE_MESSAGING_SENDER_ID= \
  VITE_FIREBASE_APP_ID= VITE_SENTRY_DSN= npm run build
PLAYWRIGHT_SKIP_BUILD=1 npm run test:e2e
```

Never run e2e against a production-keyed local `dist` if you need guest flows — TitleScreen will block Today.

### 5. Vercel: **Canceled** or missing Production alias

**Cause:** Concurrent pushes / skipped production promotion. Preview Ready does not always mean Production aliases moved.

**Detect:**

```bash
npx vercel ls
npx vercel inspect https://duomian.app
# status must be Ready; aliases must include duomian.app
```

**Fix:** Push a real commit to `main` (empty force-redeploy only if history is already correct — prefer a no-op only when intentionally re-triggering).

## Preflight before every push to `dev` / `main`

Run in order (fail closed):

```bash
node scripts/check-api-function-budget.mjs
node scripts/check-css-braces.mjs
npm test
npm run build
```

Optional but recommended when you touched navigation, Home, Study chrome, or onboarding:

```bash
# guest e2e build (empty Firebase) — see §4
PLAYWRIGHT_SKIP_BUILD=1 npm run test:e2e   # after guest build above
```

## Ship checklist (after push)

1. **GitHub Actions** for the commit on `main` and `dev`:
   ```bash
   gh run list --branch main --limit 3
   gh run watch <run-id> --exit-status
   ```
   Both `check` and `e2e` must be **success**.

2. **Vercel** Production Ready + aliases:
   ```bash
   npx vercel ls
   npx vercel inspect https://duomian.app
   ```

3. **Smoke** live site (optional but good after API rewrites):
   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" https://duomian.app/
   # 200 expected
   ```

4. If CI or Vercel fails: **fix the root cause in this skill**, commit, push again. Blind re-runs rarely help.

## Branch rules

- Feature work → commit on **`dev`**, push `origin dev`.
- Promote: `git push origin dev:main` (or merge PR) when ready for production.
- User often asks for both: push **dev and main**, then watch deploys.
- Do **not** force-push `main` unless the user explicitly asks.

## npm scripts (wire if missing)

Preferred package.json entries (add if absent):

```json
"check:api-budget": "node scripts/check-api-function-budget.mjs",
"check:css": "node scripts/check-css-braces.mjs",
"preflight": "npm run check:api-budget && npm run check:css && npm test && npm run build"
```

CI already runs `npm test` + `npm run build`. Consider adding the two cheap checks to the `check` job so function-budget and CSS brace failures fail before the long e2e job.

## What NOT to do

- Do not add a 13th `api/*.js` "just for this feature".
- Do not treat lint errors as merge blockers (yet).
- Do not rewrite e2e to skip flaky tests permanently — fix selectors to match product labels.
- Do not assume Preview Ready ≡ production updated; always confirm `duomian.app` inspect.

## Related skills

- **api-function-budget** — consolidation patterns for the 12-function cap.
- **orchestration** — loop commits and multi-agent ship order (if /drive).
