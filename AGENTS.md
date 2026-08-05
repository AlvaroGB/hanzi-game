# Branch workflow

- ALL fixes and features go to `dev` first
- `main` only receives changes via: `git checkout main && git merge dev && git push`
- Never commit directly to main
- Never commit directly to main from a worktree — always target dev
- institutional features live in dev only, gated by user role — do not create separate branches for features
- To deploy a fix to production: merge dev → main, Vercel auto-deploys

# Active UI shell

- **Product UI = MinimalApp (`src/minimal/`) only.** New work goes there.
- `HanziSamurai.jsx` / legacy `?ui=legacy` shell is deprecated — do not add features or drills to it.

# Learner data is sacred — HARD RULES (no exceptions, no "just this once")

A real account's entire study history was destroyed once by an agent driving a
signed-in production session. These rules are absolute:

- **NEVER sign into the owner's Google account.** Not to reproduce a bug, not to
  "check what the user sees", not to verify a fix. If a task appears to need it,
  stop and ask the owner to do it themselves.
- **NEVER drive a browser against `chinese.alvaroga.com` or any production
  `*.vercel.app` with a real signed-in session for anything destructive.**
  Read-only, signed-out smoke checks are the only acceptable production browsing.
- **NEVER call clear-progress, `deleteCloudSave`, `clearAllProgress`,
  `deleteUserData`, or `/api/account/{clear-progress,delete-data}` against
  production data** — not via the UI, not via `fetch` from a console, not via a
  script, not "with a test account that happens to be signed in".
- **Playwright / QA automation runs on `localhost` / `127.0.0.1` only**, in an
  isolated browser context (its own profile, its own storage). Any harness whose
  base URL is not local must hard-fail rather than proceed.
- **Progress-persistence files are sacred.** `src/utils/saveLoad.js`,
  `progressEpoch.js`, `progressGuard.js`, `progressReset.js`, `saveSnapshots.js`,
  `clearProgressFlow.js`, `src/firebase.js`, `api/account.js`,
  `api/_lib/saveBackups.js` and `firestore.rules`. When touching them: prefer
  ADDITIVE merges over replacement, and **never ship code that can upload an
  empty/collapsed `srsMap` over richer cloud data.** `saveToCloud` is a whole-doc
  replace, so a single blank write is a total loss.
- The safety net that already exists — keep it intact: the progress-epoch fence,
  the client shrink guard (`progressGuard.js`), the Firestore anti-shrink rule,
  the server pre-clear backup (`saveBackups/{uid}_{epoch}`), and the local
  IndexedDB snapshots. Removing or weakening any of them needs the owner's
  explicit sign-off.
