# Duōmiàn — agent guide (package `duomian`, live https://duomian.app, trainer at `/app`)

## Stack
- React 19 + Vite 7 + Tailwind 4, Zustand, Firebase 12 (Auth + Firestore), PWA (vite-plugin-pwa, SW scope `/app/`).
- Vercel hosting (`vercel.json` rewrites, `api/*` serverless; 12-function cap — see `npm run check:api-budget`).
- Firebase project `hanzi-samurai`; config comes from `VITE_FIREBASE_*` env vars (`src/firebase.js`).

## Where things live
- Product UI = MinimalApp, `src/minimal/` only. Boot/auth flow: `src/minimal/MinimalApp.jsx`.
- `src/HanziSamurai.jsx` and the `?ui=legacy` shell are DEPRECATED — never edit them.
- Auth + cloud save helpers: `src/firebase.js`. Server: `api/`.

## Learner data is sacred (hard rules)
- Never wipe, reset, seed or overwrite learner progress. Merge, never replace.
- Never sign into the owner's Google account; never drive a signed-in production session.
- Never call clear-progress / delete-data / `deleteCloudSave` / `clearAllProgress` on prod.
- Playwright/QA only against localhost in isolated contexts.
- Sacred files (additive changes only, no save/merge semantic changes without owner sign-off):
  `src/utils/{saveLoad,progressEpoch,progressGuard,progressReset,saveSnapshots,clearProgressFlow}.js`,
  `src/firebase.js` save/merge code, `api/account.js`, `api/_lib/saveBackups.js`, `firestore.rules`.
- Never upload an empty/collapsed `srsMap` over richer cloud data (`saveToCloud` replaces the whole doc).
- Keep the safety nets: progress-epoch fence, `progressGuard.js` shrink guard, Firestore anti-shrink rule,
  server pre-clear backups, IndexedDB snapshots.

## Branches & PRs
- Branch off `main` (`fix/...`, `feat/...`), open a PR to `main`. Sam reviews and merges.
- No direct pushes to `main`; Vercel deploys production from `main`. Agents never merge.
- PR body in plain English: problem, change, any human/console gate, how to verify.
- Scope: HSK 1–3 only. Keep diffs minimal.

## Product decisions

- Smart Mix presents cards in same-drill blocks; never interleave drill types card by card (cognitively expensive). Guarded by `Smart Mix Endless keeps drills in same-drill blocks > does not switch drill more often than block boundaries allow` in `src/minimal/Study.endless-batches.test.js`.
- Never fall back to another language for glosses/hints; show nothing if missing (use `glossForLang`; guard: `src/minimal/glossLanguage.guard.test.jsx`).
- Every drill renders example sentences through the shared `<SampleSentence>` (`src/minimal/SampleSentence.jsx`; translation in the learner's language only); guard: `src/minimal/sampleSentence.guard.test.jsx`.
- No 'sounds differ' comparison hints after answers — Álvaro removed them 1 Jan 2027; guard: `src/minimal/noSoundsDifferHint.guard.test.jsx`.
- Session Complete stays decluttered on mobile: no skill-counter row, meanings grid collapsed by default, a heading above the colored milestone cards; guard: `src/minimal/SessionResults.declutter.guard.test.jsx`.
- List-style answer options are compact rows: number badge + text left-aligned via the shared `.mn-opt-row` (`optRowClass`); the correct check / red cross still replace the badge. Guards: `src/minimal/optionRows.guard.test.js` and `option rows` assertions in `e2e/drill-header.spec.js`.
- Numbers & time keypad fills the card width on phones (≥85% of card content at 360/390px); guard: `numbers & time keypad @ …` in `e2e/drill-header.spec.js`.
- Drills ramp difficulty; new learners start at the easiest tier (Numbers & time: `src/minimal/numberTimeProgress.js`, guard `numberTimeProgress.test.jsx`).

## Commands (mirror `.github/workflows/ci.yml`, Node 20)
- `npm ci`
- `npm run check:api-budget && npm run check:css`
- `npm test` (Vitest, `src` + `api`)
- `npm run build && npm run check:ear-chunks`
- `npm run lint` (non-blocking in CI; large existing backlog — don't add new errors)
- `npm run test:e2e` (Playwright, localhost only)
