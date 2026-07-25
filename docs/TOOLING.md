# Tooling for Hanzi Samurai

What we installed (and deliberately skipped) for this product. Stack today:
**Vite + React 19 + Firebase + Vercel serverless + Stripe**, not Next/Prisma/Clerk.

## Installed — high leverage

### Project MCP servers (`.grok/config.toml`, project scope)

| MCP | Why for Hanzi |
|---|---|
| **playwright** (`@playwright/mcp`) | Agent can drive the real app: onboarding, paywall, study cards |
| **chrome-devtools** | Console/network/perf when debugging live preview |
| **firebase** (`firebase-tools mcp`) | Auth rules, Firestore, deploy alignment with existing backend |
| **context7** | Up-to-date docs for Vite/React/Firebase/Playwright while coding |

User-global MCPs you already had (Obsidian) are unchanged.

### Grok plugins

| Plugin | Why |
|---|---|
| **playwright** | Browser automation workflows for the agent |
| **firebase** | Firebase-oriented agent skills |
| **frontend-design** | UI polish passes (minimal UI is the product) |
| **security-guidance** | Paywall/auth/AI spend surfaces |
| **context7** | Docs lookup skill pack |
| **pr-review-toolkit** | Stronger PR review when shipping on `dev`/`main` |

### In-repo packages

| Package | Use |
|---|---|
| `@playwright/test` | CI + local E2E (`npm run test:e2e`) |
| `@sentry/react` | Crash reporting when `VITE_SENTRY_DSN` is set |

Scripts:

```bash
npm test          # Vitest unit suite
npm run test:e2e  # Playwright smoke (builds + preview)
npm run test:e2e:ui
```

CI: unit/lint/build job + **e2e** job (Chromium).

## Deliberately **not** installed

| Recommendation | Why skip for Hanzi |
|---|---|
| Clerk / Supabase Auth | Already on **Firebase Auth** |
| Prisma / Neon / MongoDB | Already on **Firestore** |
| Next.js skill packs | App is **Vite SPA**, not Next |
| Cypress | Playwright is enough; avoid two E2E stacks |
| Docker | Vercel serverless; no container runtime needed day-to-day |
| Linear / Composio / Tavily | Process/integration tools — add when you actually use those products |
| Matt Pocock / “superpowers” / caveman skill dumps | Generic; Hanzi already has domain skills under `.claude/skills/` |
| Cloudflare | Hosting is **Vercel**; dual CDN only if you move assets later |

## Sentry go-live (you)

1. Create a Sentry **browser** project.
2. Set `VITE_SENTRY_DSN=…` in Vercel Production (and Preview if desired).
3. Redeploy. Without DSN, Sentry is a no-op.

## Playwright MCP vs Playwright Test

- **MCP** = agent explores the running app interactively.
- **Test** = suite under `e2e/` (onboarding, Today/nav, study grind, Library/Tales, paywall/legal, responsive).

```bash
# Guest-mode build (no Firebase → no hard sign-in gate). CI does this via playwright.config env.
VITE_FIREBASE_API_KEY= VITE_FIREBASE_PROJECT_ID= … npm run build
PLAYWRIGHT_SKIP_BUILD=1 npm run test:e2e
```

**Important:** Production embeds Firebase and **requires Google sign-in** (`TitleScreen`). Guest E2E only works when `firebaseConfigured` is false (empty `VITE_FIREBASE_*` at build time). That is intentional in `MinimalApp.jsx`.

## Next tooling only if needed

- **Sentry MCP** (authenticated) once you debug prod crashes from chat.
- **Vercel CLI** already fine via shell; no MCP required.
- **GitHub** already connected as an MCP in your session tools.
