# Bug-hunt loop — iteration 1 report (2026-07-07)

Four parallel read-only sweeps: qa gates + recent-diff review, drills/SRS, minimal-UI
shell state, api/backend. Gates: **tests 293 PASS, build PASS**; repo-wide eslint has
423 pre-existing errors (tests/config/utils only — lint is not usable as a clean gate).
Recent commits (onboarding, palette, stats dashboard) and the tokens.css tweak: clean.

Fix routing respects surface locks: `api/*`, `saveLoad.js`, `firebase.js` are owned by
`prod-readiness`; `Home.jsx` by `today-dashboard`. Nothing here was edited.

## High confidence

1. **Canceled/past_due subscribers keep Pro AI access** — `src/utils/access.js`
   (`getResolvedAccessTier`) + `api/webhooks/stripe.js:23-29`. Webhook writes
   `accessTier: individual/teacher` alongside `accessStatus: canceled/past_due`;
   resolver only downgrades when status === FREE, so `hasPaidAccess()` stays true and
   `api/_ai/entitlement.js:80` keeps letting canceled users spend on chat/expand/tts.
   → backend-engineer (surface owned by `prod-readiness`).

2. **`dailyUsage` Firestore rule broken both directions** — `firestore.rules:47-49`.
   Read rule references `request.resource` (null on reads) → every client read denied;
   `onDailyUsage` (`src/firebase.js:373-382`) fails silently. Write rule checks only the
   payload `uid`, not the docId/existing owner → any signed-in user can overwrite
   arbitrary `dailyUsage/<id>` docs. → backend-engineer.

3. **Heatmap double-counts every correct card** — `src/minimal/data.js:110-112` +
   `src/utils/streak.js:154-160`. `rateWord` calls `incrementDailyWordCount(1)` (which
   already calls `recordStudyActivity(1)`) then calls `recordStudyActivity(1)` again →
   +2 activity per card; heatmap thresholds (5/10) read ~2× real volume. No test.
   → drill-designer.

4. **"Clear all progress" leaves the drill-unlock high-water key** —
   `src/utils/progressReset.js:29` lists retired `hanzi_items_studied` but not the live
   `hanzi_words_studied` (`src/minimal/data.js:36`, unscoped per-account). Fresh account
   on the same device inherits the previous user's studied-count → all drills unlocked.
   Test pins only the old key. → drill-designer.

5. **ASR auto-grade timeout double-grades** — `src/minimal/ProductionCard.jsx:76`.
   `setTimeout(() => onAutoGrade?.('good'), 800)` never stored/cleared (cleanup clears
   only `fakeTimerRef`); manual rate within the window → `rateWord` runs twice (SM-2
   advances two reps, interval ×3) and `setIdx` twice (next card silently skipped).
   → drill-designer.

6. **Palette actions ignore an active session** — `src/minimal/MinimalApp.jsx:478-489`,
   `548-558`. ⌘K "Start study session" mid-Bloom sets `studying=true` without
   `exitBloom` (Bloom streak/rank bookkeeping skipped; exiting Study resumes a restarted
   Bloom); same action mid-Study resets `sessionStartWordsRef`, so
   `commitStreakIfActive` can skip `updateStreak` for already-rated cards.
   → frontend-engineer.

## Medium confidence

7. **Sign-in fast path skips `mergeSaves`** — `MinimalApp.jsx:196-201` checks only
   `cloud.srsMap`; cloud `hskLevels`/`stats` discarded, local (or nothing) wins and is
   pushed up, clobbering cloud level selection. Related: `cloudSettled`
   (`MinimalApp.jsx:110`) is written but never read — onboarding decision doesn't wait
   for the merge, so a signed-in user with evicted localStorage sees onboarding over a
   real account.

8. **`mergeSaves` drops fields** — `src/utils/saveLoad.js:647-663` rebuilds from a fixed
   list omitting `hskGoalHistory` and `firstSmartTrainingCompleted` → history wiped on
   sign-in merge.

9. **Lifecycle cron endpoint open when `LIFECYCLE_CRON_SECRET` unset** —
   `api/lifecycle/process.js:180-184` (`if (cronSecret && ...)`). Unauthenticated GET/POST
   triggers unbounded Firestore scans + real Brevo sends. Verify prod env.

10. **New subscribers never get `purchase_confirmed` email** —
    `api/webhooks/stripe.js:91-114`: `findUserByCustomerId` runs before
    `billingCustomerId` is linked (written by the separate checkout event) →
    `previousProfile.email` empty → Brevo sync + confirmation skipped. Entitlement
    itself unaffected.

11. **StudyEngine `rateCard` double-updates SRS** — `src/systems/StudyEngine.js:79,91` +
    `src/utils/srs.js:228`. Currently dead code (nothing imports it) but it's the
    exported engine API — latent trap.

12. **Single-word study on a not-yet-introduced word** (e.g. tale-seen) —
    `Study.jsx:339-351, 2861-2870`: `isIntro` frozen from mount-time set → 3-4 identical
    ungraded teach cards, nothing grades.

13. **Next card's answer flashes on advance** — `Study.jsx:2852`: `revealed` reset in a
    post-paint effect keyed on `idx` → first frame of the next card renders revealed.

14. **Bloom TTS after exit** — `SentenceBloom.jsx:157-187`: no AbortController/unmount
    guard; exiting mid-generation plays TTS over Home seconds later.

15. **Palette stale keyboard highlight** — `CommandPalette.jsx:87`: hover resets only on
    `flatItems.length` change; same-length result sets keep the old index → Enter opens
    an unhighlighted item.

16. **⌘K live during onboarding** — `MinimalApp.jsx:478-489` + `596-614`: palette state
    set while not rendered → appears pre-opened on first Home render.

17. **Library window-level arrow keys under modals** — `Library.jsx:258-281`: stays
    active while palette/Settings/DrillPicker are open (double-handling keystrokes).

18. **Unauthenticated `events`/`errors` creates with unbounded object fields** —
    `firestore.rules:57-69` (storage/quota abuse vector).

19. **Heatmap tooltip clips off-card for ≤2-week grids** — `Stats.jsx:128` edge-clamp.

## Notes (not bugs)

- Vercel function count: **11 of 12** — one slot left.
- Palette commit message claims an exit animation that doesn't exist (message-only).
- `touchDailyStreak` UTC math is wrong but dead code (minimal UI uses streak.js).
- TTS voice allow-list not bypassable; per-instance rate limiter is documented best-effort.
- CommandPalette/Onboarding/Stats/MinimalApp shell have **zero test coverage** — the 293
  green tests don't touch any of the UI findings above.

## Next iteration

Adversarially verify the top findings (esp. #1, #3, #4, #5 — cheap to confirm with a
targeted test or trace), then sweep domains not yet covered: audio pipeline, Tea
House/LLM client layer, content data integrity (vocabulary/sentences JSON), PWA/offline.
