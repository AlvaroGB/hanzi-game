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

## Firestore quota (free Spark plan: 50k reads / 20k writes / 20k deletes per day)
Hit on 1 Jan 2027 (429 RESOURCE_EXHAUSTED). "Read only what's necessary" — every reader (app, Mac mirror, routines, scripts) is incremental and change-based:
- **Never** re-read all shards (128 srs + 16 characters + 32 meanings) on a schedule, focus, reload or save, and never write a shard that didn't change. Reads = manifest `saves/<uid>` (1) + only shards whose `shardRevs[<collection>_<id>]` rose above your cached rev. A full shard read is allowed only for a device with no cache, a `progressEpoch` change, or a rev-unaware (old client) writer (rate-limited to once per 6h). Protocol + code: `src/utils/cloudSaveShards.js` (fields), `cloudIncrementalRead.js`, `cloudPushMerge.js`; persistent cache `cloudCacheStore.js`.
- Saves are debounced/coalesced and back off on errors (`cloudPushScheduler.js`; quota errors wait ≥10 min). Never add a per-card/per-focus Firestore call, polling, or `onSnapshot` on `saves/*`. No `update()`/`set()` of unchanged values (no-op writes still bill).
- Every writer of a shard must bump `rev` on the shard and `shardRevs` on the manifest (server restore does); manifest `shardRevs`/`revStamp` are transport metadata — never copy them into learner state.
- Diagnostics/routines/scripts: read the manifest first, use `.limit()`, never `collectionGroup`/`listDocuments`/whole-collection `get()`, no unbounded RunQuery loops. New firebase-admin scripts need owner review (guard below).
- e2e/CI/unit tests never touch the real project: Playwright builds with blank `VITE_FIREBASE_*` (or fake keys + aborted non-local traffic); vitest blanks them too.
- Guards (run in CI via `npm test`): `src/utils/cloudSync.readBudget.test.js` (read/write budgets for cold load, reload, save, session, old-client write), `src/utils/cloudPushScheduler.test.js`, `src/firestoreQuota.guard.test.js`. Raising a budget needs owner sign-off.

## Branches & PRs
- Branch off `main` (`fix/...`, `feat/...`), open a PR to `main`. Sam reviews and merges.
- No direct pushes to `main`; Vercel deploys production from `main`. Agents never merge.
- PR body in plain English: problem, change, any human/console gate, how to verify.
- Every UI change must finish with phone-size (390px, dark theme) before/after screenshots attached in the report or PR description; never report a visual change with text only.
- Scope: HSK 1–3 only. Keep diffs minimal.

## Product decisions

- **No large media in Vercel deployments** (Hobby plan has 10 GB Deployment Storage; a 353 MB `dist/` per deploy filled it). `public/audio` and `public/tales` stay in git, but Vercel builds (`VERCEL` set) and `STRIP_DEPLOY_MEDIA=1` delete `dist/audio` + `dist/tales`; the app loads them from the pinned media host (jsDelivr over the public GitHub repo, raw.githubusercontent.com fallback) via `src/utils/mediaHost.js`. All runtime media URLs must go through its helpers (`mediaUrl`, `mediaFetch`, `createMediaAudio`). When clips/images change, push a commit containing them and update `MEDIA_SHA` in `src/utils/mediaHost.js` (then `node scripts/check-deploy-size.mjs --write-hash`). Never re-add `public/audio` or `public/tales` to the deployment output. Guard: `npm run check:deploy-size` (run after `STRIP_DEPLOY_MEDIA=1 npm run build`; CI does) fails on an over-budget `dist/`, media present in a stripped `dist/`, or a stale `MEDIA_SHA`; unit tests in `src/utils/mediaHost.test.js`.
- Smart Mix presents cards in same-drill blocks; never interleave drill types card by card (cognitively expensive). Guarded by `Smart Mix Endless keeps drills in same-drill blocks > does not switch drill more often than block boundaries allow` in `src/minimal/Study.endless-batches.test.js`.
- Never fall back to another language for glosses/hints; show nothing if missing (use `glossForLang`; guard: `src/minimal/glossLanguage.guard.test.jsx`).
- Every drill renders example sentences through the shared `<SampleSentence>` (`src/minimal/SampleSentence.jsx`; translation in the learner's language only); guard: `src/minimal/sampleSentence.guard.test.jsx`.
- No 'sounds differ' comparison hints after answers — Álvaro removed them 1 Jan 2027; guard: `src/minimal/noSoundsDifferHint.guard.test.jsx`.
- Session Complete stays decluttered on mobile: no skill-counter row, meanings grid collapsed by default, a heading above the colored milestone cards; guard: `src/minimal/SessionResults.declutter.guard.test.jsx`.
- List-style answer options are compact rows: number badge + text left-aligned via the shared `.mn-opt-row` (`optRowClass`); the correct check / red cross still replace the badge. Rows (including Which word, before and after answering) fill ≥88% of the drill card width (also guarded in `e2e/docked-actions.spec.js`). Guards: `src/minimal/optionRows.guard.test.js` and `option rows` assertions in `e2e/drill-header.spec.js`.
- Phones: the rating bar (heading question + Missed/Tough/Got it/Easy) and every drill's Continue/Check are pinned to the viewport bottom (safe-area inset) through the shared `RatingBar.jsx` (`RatingBar`, `Docked`); no drill renders its own rating buttons. Guards: `src/minimal/ratingBar.guard.test.jsx` and `e2e/docked-actions.spec.js` (same bottom position at 360/390, incl. Writing).
- The phone dock never moves, animates or fades: it has a constant height (`min-height` in tokens.css, tallest content = rating bar), a flat opaque background (never a gradient), and nothing inside it uses `RevealBlock`'s animated height (`flat`). Its box is identical before and after answering and no card text sits under it. Guard: `e2e/dock-stable.spec.js` (Sentence builder, Recall, In context, Sentence shadow, Writing, teach card at 390/412 with touch emulation; samples the dock through the answer animation). The older `docked-actions.spec.js` missed the bounce: it measured once, after 700ms, never compared with the unanswered state.
- Phone layout changes (dock, card transitions, toasts) must be verified with touch emulation (isMobile + hasTouch, 412px) and per-animation-frame rect sampling through the card change (answer → Got it/Continue → next card), not static screenshots or a single measurement after settling. The phone dock `.mn-stage-foot` is portalled to the stage root on phones: it must never sit inside CardSwap's keyed inner node, whose leave/enter transform becomes the containing block for `position:fixed` and lifted the dock onto the card (it jumped up and covered the card, which looked clipped). Toasts sit above the dock, never on it. Guard: `e2e/dock-transition.spec.js` (every catalogue drill, plus the cloud-sync toast on Speed reading).
- The "No audio for this sentence" banner (`NoAudioBanner.jsx`) never covers the pinned dock (it re-measures `.mn-stage-foot` and sits above it) or the Session Complete actions (`SessionResults` dismisses it on mount); guards: `e2e/no-audio-banner.spec.js`, `dismisses a leftover no-audio banner` in `SessionResults.declutter.guard.test.jsx`.
- No redundant replay buttons next to a drill's main speaker (Sentence shadow's "Play original again" was removed; Writing's stroke "Replay" is not audio and stays); guarded in `ratingBar.guard.test.jsx` and `e2e/docked-actions.spec.js`.
- Tales filter chips (level, length, topic) share one compact height ≤36px and never wrap; guard: `e2e/tales-filters.spec.js`.
- The shared `<SampleSentence>` box fills the drill card's content width in every drill (Say it out loud, Sentence shadow, Sentence listening, Reading, …); guard: `e2e/sample-sentence-width.spec.js`.
- Tales defaults to compact list rows (≤96px, ≥5 visible at 390×844; thumbnail + hanzi title + learner-language translation + meta); a list/cards toggle lives on the level filter row and is remembered; the topic dropdown and toggle must be visible without scrolling at 360/390px. Guards: `e2e/tales-filters.spec.js`, `src/minimal/Tales.view.test.jsx`.
- Numbers & time feedback shows the correct answer ONCE: correct → the big green answer + hanzi only; wrong → the typed answer in red plus the right one in green. Guard: `src/minimal/numberTimeAnswer.guard.test.jsx`.
- The Study session top bar sits at `safe-area-inset-top` + ≤ ~8px: the safe-area inset is applied once (`.mn-session-crest`), never also on the phone session `.mn-scroll`. Guard: `e2e/session-top-bar.spec.js` (390/412px, inset 0 and a CDP-mocked 48px inset).
- 2×2 hanzi option grids (Pick character, Word family) fill the card's content width on phones via the shared `.mn-hanzi-grid` (two equal columns, 12px gap, tiles ≥76px tall); guard: `e2e/hanzi-grid-width.spec.js` (≥85% of card content at 390px).
- Numbers & time keypad fills the card width on phones (≥85% of card content at 360/390px); guard: `numbers & time keypad @ …` in `e2e/drill-header.spec.js`.
- Today's path must never offer a step whose drill would refuse to start. Steps are gated by the same `canStartStudyDrill` the launcher uses, and unstartable steps are swapped for a startable drill (`ensureStartablePath`); guard: `src/minimal/todayPath.startable.test.js`.
- Numbers & time audio is always voiced from the HANZI text (`item.chineseText` → whole clip `public/audio/tts/<hanzi>.mp3`, else gapless composer pieces in `public/audio/numbers/`), never Arabic digits. Clips are xAI voice Xia (`scripts/generate-number-phrases-audio.mjs`, which never overwrites). TTS is non-deterministic, so a clip with a mispronounced/garbled syllable, a >250 ms hole or a rising question-like end is re-rolled: `--only 八十三 --takes 8 --suffix 。 --candidates /tmp/c`, pick the take that both ASR models (Paraformer + SenseVoice) hear correctly with flat tone-1 contours and no hole, copy it over, keep it small. Playback has no fade/HTTP-cache trap (SW doesn't intercept audio; Vercel revalidates by ETag). Guard: `src/minimal/numberTimeAudio.guard.test.js`.
- Drills ramp difficulty; new learners start at the easiest tier (Numbers & time: `src/minimal/numberTimeProgress.js`, guard `numberTimeProgress.test.jsx`).

## Commands (mirror `.github/workflows/ci.yml`, Node 20)
- `npm ci`
- `npm run check:api-budget && npm run check:css`
- `npm test` (Vitest, `src` + `api`)
- `npm run build && npm run check:ear-chunks`
- `npm run lint` (non-blocking in CI; large existing backlog — don't add new errors)
- `npm run test:e2e` (Playwright, localhost only)
