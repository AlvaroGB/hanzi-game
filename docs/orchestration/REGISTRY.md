# Loop registry — single source of truth

This file is the **live state** of every ongoing `/loop` and the **surface-ownership
locks** between them. The *rules* live in the `orchestration` skill
(`.claude/skills/orchestration/SKILL.md`); this file is the *state*. The `/drive`
command reads and updates it every iteration.

**Do not track loop state anywhere else.** `MEMORY.md` holds one pointer here.

Status vocabulary: `active` · `blocked(reason)` · `paused` · `idle` · `done`.
Row format: `id · status · owner-agent · owned-surfaces · gate · next-action · last-verified · blocked-by`.

_Last reconciled against the tree: 2026-06-24 — **clean.** Phase-0 stabilization landed: app-code pile in commits f917552f→90e8c182, orchestration infra in a8ca687f. No uncommitted files._

---

## Surface-ownership locks

At most one **primary owner** per hotspot at a time. Every other loop is read-only on
it until the owner lands and releases. Claim here before editing.

All locks **released** — every owning loop's edits landed in the 2026-06-24
stabilization commits. Surfaces are free to claim again.

| Surface | Last owner (loop) | Released? |
|---|---|---|
| `src/minimal/Study.jsx` | `ui-next-level` (ink hairline, landed 2026-07-04) | ✅ released |
| `src/minimal/MinimalApp.jsx` | `bug-hunt` fix #6/#15/#16 (palette session teardown, landed 2026-07-07) | ✅ released |
| `src/minimal/Home.jsx` | `today-dashboard` (claimed 2026-07-07) | 🔒 claimed |
| `src/minimal/data.js` | `word-lifecycle` | ✅ released |
| `src/utils/srs.js` | `word-lifecycle` | ✅ released |
| `src/utils/saveLoad.js` | `word-lifecycle` (everCorrect merge) | ✅ released |
| `src/minimal/Stats.jsx` | `ui-next-level` (dashboard pass, landed 2026-07-04) | ✅ released |
| `src/minimal/Library.jsx` | `library-nav` (grouped sections, landed 2026-07-15) | ✅ released |
| `src/minimal/Study.jsx` | `hsk-mock-exam` (extraction landed 122d16ef) | ✅ released |
| `api/ai.js` + `api/_ai/*` | `micro-coach` (landed ad235bd9) | ✅ released |
| `src/minimal/TeaHouse.jsx` | `tales-teahouse` | ✅ released |
| `src/minimal/Tales.jsx` | `ui-next-level` (sealed-scroll cards, landed 2026-07-04) | ✅ released |
| `src/constants/confusables*` | `confusables` | ✅ released |

---

## Active / in-flight loops

### `smart-distractors` — pedagogically confusable MC foils (LLM Tier A, build-time)
- **status:** done (landed 2026-07-15) · **owner:** llm-engineer + drill-designer
- **owned-surfaces:** released (srs.js, Study.jsx; drills.js never needed edits)
- **gate:** ✅ validate-distractors.mjs clean + 726 tests + build (qa PASS ×2: initial FAIL on same-hanzi PickCharacterCard foils, fixed with usedHanzi guard, re-gate PASS with 0 glyph collisions)
- **next-action:** — (shipped as 2b9655c6 wiring + 733f5732 full bank: 2,580 entries / 13,904 foils, $2.16 one-time, 88 low-coverage words fall back to random path)
- **last-verified:** 2026-07-15 · **blocked-by:** —
- ref: `docs/LLM_LEVERAGE_IDEAS.md` A1; user approval 2026-07-14 (/loop "implement top prio new features")

### `hsk-mock-exam` — timed HSK 1–3 mock test with pass verdict
- **status:** done (landed 2026-07-15) · **owner:** tech-lead + frontend-engineer + drill-designer + content-curator
- **owned-surfaces:** released
- **gate:** ✅ 780 tests + build + qa PASS ×2 (phase 1 + phase 2) + live HSK1 end-to-end + jsdom HSK3 书写 drive
- **next-action:** — (shipped as 122d16ef extraction, 07d9ae7c engine, ebf39977 persistence, ed783dbd screen; HSK1 free / HSK2-3 Pro, seen-filter OFF — owner-vetoable defaults). Later ideas: Stats surfacing of exam history, full-length toggle, Home card once today-dashboard releases
- **last-verified:** 2026-07-15 · **blocked-by:** —
- ref: 2026-07-14 brainstorm #2

### `micro-coach` — one-line LLM coaching on a missed card (B1, cached Tier B)
- **status:** done (landed 2026-07-15 as ad235bd9) · **owner:** llm-engineer
- **owned-surfaces:** released
- **gate:** ✅ 785 tests + build + firestore.rules dry-run compile + qa PASS (entitlement/guard/cache-poisoning review)
- **next-action:** — (op=coach in api/ai.js, coaching/ Firestore cache keyed on (targetId,mode,wrongId), guest-gated fail-silent client, wired into LookAlikes/Antonym/Synonym/PickCharacter post-miss slot; exam mode excluded). Auth-loop in the local dev shell (pre-existing, unrelated to this session) blocked live verification of the signed-in path — static+guard review only
- **last-verified:** 2026-07-15 · **blocked-by:** —
- ref: `docs/LLM_LEVERAGE_IDEAS.md` B1; user approval 2026-07-14

### `library-nav` — Library UI navigation overhaul
- **status:** done (landed 2026-07-15 as 954df54e) · **owner:** frontend-engineer
- **owned-surfaces:** released
- **gate:** ✅ 726 tests + build + lint + qa diff review PASS + orchestrator in-browser pass (sticky headers, collapse, chip counts, mobile pinned controls, 0 console errors)
- **next-action:** — (grouped collapsible sections w/ sticky headers + counts, live chip counts, pinned mobile controls, keyboard nav on visibleRows, HSK sort retired)
- **last-verified:** 2026-07-15 · **blocked-by:** —
- ref: user feedback 2026-07-14 "UI of Library is quite poor to navigate"

### `ui-next-level` — elevate the minimal UI's design quality
- **status:** idle (all 14 queued roadmap items landed 2026-07-04; awaiting user direction on the two held items) · **owner:** frontend-engineer
- **owned-surfaces:** all released
- **gate:** test + build + preview (visual, light+dark, mobile+desktop)
- **next-action:** — (held for user: #10 hanzi display face, #16 sound/haptics layer w/ audio-engineer. Parked follow-ups: heatmap roving tabindex, palette aria-activedescendant, optional veto of radar score^0.7 easing.) Full ledger in `docs/UI_NEXT_LEVEL.md` status header; 13 iterations, every one qa-reviewer PASS, 293 tests green throughout.
- **last-verified:** 2026-07-04 · **blocked-by:** user direction
- ref: `docs/UI_NEXT_LEVEL.md`
- **last-verified:** 2026-07-04 · **blocked-by:** —
- ref: user /loop 2026-07-04 "take the UI to the next level"; predecessor loops `[[minimal-ui-refine-loop]]`, `[[mobile-refine-loop]]` (bug/polish passes, wound down)

### `today-dashboard` — refine the Today dashboard + value-adding additions
- **status:** active · **owner:** frontend-engineer (+ tech-lead for additions ideation)
- **owned-surfaces:** `src/minimal/Home.jsx`
- **gate:** test + build + preview (light+dark, mobile+desktop)
- **next-action:** iteration 2 — build top additions unless user re-ranks: (a) "N due tomorrow" forecast line (drill-designer forecast selector + frontend display), then (b) "Next up" hanzi preview row on Smart Mix hero. Full ranked list (7 proposals) delivered 2026-07-07; #3/#4 routed to `daily-rank`, #7 to `llm-leverage`/`confusables` P3. Iteration 1 landed as 1d288c71 (Smart Mix top-align + Mark-all-read hardening, qa PASS). DEFERRED ~17:10: concurrent session has large uncommitted in-flight edits (srs.js +345, tokens.css, and a notif-rail hunk on Home.jsx — note Home.jsx is locked by this loop; hunk looks benign but flagging the lock bypass). Resume forecast build when the tree settles.
- **last-verified:** 2026-07-07 (293 tests, build clean) · **blocked-by:** concurrent in-flight tree edits (srs.js/Home.jsx/tokens.css)
- ref: user /loop 2026-07-07 "refine the today dashboard and come up with potential additions that add value to the user"

### `bug-hunt` — find bugs in the app (recurring sweep)
- **status:** active · **owner:** qa-reviewer (+ domain specialists for verification)
- **owned-surfaces:** none (read-only; findings reported, fixes routed to owning loops/specialists)
- **gate:** n/a (reports only; any fix it spawns goes through the normal qa gate)
- **next-action:** iteration 2 — adversarially verify top findings (entitlement leak, heatmap double-count, reset key, ASR double-grade), then sweep uncovered domains (audio, Tea House/LLM client, content JSON, PWA). Iteration 1 done: 19 findings (6 high-confidence) in `docs/orchestration/reports/2026-07-07-bug-hunt-iter1.md`; gates green (293 tests, build); task chips filed for the 6 high-confidence bugs. Fixes route to owners: #1/#2 backend (`prod-readiness` surfaces; #1 landed 50e0e5d6), #3/#4/#5 drill-designer, #6 frontend (✅ landed 14635218 with #15/#16, qa PASS).
- **last-verified:** 2026-07-07 · **blocked-by:** —
- ref: user /loop 2026-07-07 "find bugs in the app" · report: `docs/orchestration/reports/2026-07-07-bug-hunt-iter1.md`

### `prod-readiness` — ship minimal UI to prod
- **status:** active · **owner:** backend-engineer (+ tech-lead for sequencing)
- **owned-surfaces:** `saveLoad.js`, `firebase.js`, `firestore.rules`, `api/*`
- **gate:** test+build+deploy; respects 12-fn cap
- **next-action:** Stripe checkout wiring (workstream D); E (compliance) + F (CI) pending
- **last-verified:** 2026-07-07 (bug-hunt #1 entitlement-leak fix landed on dev as 50e0e5d6: canceled/unpaid subs no longer resolve to paid; past_due = grace; qa SHIP, 307 tests + build green) · **blocked-by:** —
- ref: `docs/PROD_READINESS_ROADMAP.md`, `[[prod-readiness-loop]]`, `[[paywall-prod-readiness]]`

### `word-lifecycle` — Discovered→Studied→Mastered→To-refresh funnel
- **status:** done (landed 2026-06-24) · **owner:** drill-designer + frontend-engineer
- **owned-surfaces:** released
- **gate:** ✅ test 293 passing + build clean (qa-reviewer SHIP)
- **next-action:** — (shipped as commits c285a828 + eb6c1891; "To refresh" naming kept; count↔action mismatch fixed via refreshOnly mode)
- **last-verified:** 2026-06-24 · **blocked-by:** —
- ref: `[[word-lifecycle-states]]`

### `confusables` — look-alike leverage (Mixed-up filter + foils + tips)
- **status:** active (P1+P2 LANDED, P3 on hold for user nod) · **owner:** content-curator + drill-designer
- **owned-surfaces:** released
- **gate:** ✅ test 293 + build (qa SHIP)
- **next-action:** await user nod on P3 only — Yun coaching cites a tip (touches api/_ai/chat.js) / personal remediation session / Stats confusion-hotspots panel / moment-of-error overlay. All P1+P2 shipped (commits f917552f + eb6c1891).
- **last-verified:** 2026-06-24 · **blocked-by:** user direction on P3
- ref: `[[confusables-leverage-loop]]`

### `daily-rank` — daily-goal → 科举 scholar-rank ladder
- **status:** active · **owner:** frontend-engineer + drill-designer
- **owned-surfaces:** none currently claimed (`Home.jsx`/`Stats.jsx` free)
- **gate:** test (293 passing) + build + preview
- **next-action:** (1 ✅ done — Settings ladder explainer, commit 1f9662ec). Remaining: (2) momentary rank-up toast when crossing a rank mid-session — note `RankUpCelebration.jsx` already exists + is wired at `MinimalApp.jsx:669`, so first verify what's missing vs. a lightweight toast; (3) persist best-ever rank / 状元-day count — touches `saveLoad.js` save blob, treat as a small schema add.
- **last-verified:** 2026-06-24 · **blocked-by:** —
- ref: `[[daily-rank-tiers]]`

### `tales-teahouse` — expand Tales + Tea House Yun
- **status:** paused (Yun overhaul done; Tales expansion ongoing) · **owner:** llm-engineer + content-curator
- **owned-surfaces:** `Tales.jsx`, `TeaHouse.jsx`, `utils/tales.js`, `stories.json`
- **gate:** test + `validate-tale.mjs` + preview
- **next-action:** continue tales corpus growth (size/topic filters live)
- **last-verified:** ~2026-06-20 · **blocked-by:** —
- ref: `[[tales-teahouse-work]]`, `[[tales-as-seen-feature]]`

### `sentence-level-fit` — example-sentence complexity audit
- **status:** active (batch mode, no surface contention) · **owner:** content-curator
- **owned-surfaces:** `example-sentences.json` (isolated)
- **gate:** `npm run audit:translations` + level-fit script
- **next-action:** continue worst-first fixes from `/tmp/sentence_offenders.json`
- **last-verified:** ~2026-06-22 · **blocked-by:** —
- ref: `[[sentence-level-fit-loop]]`, `docs/SENTENCE_LEVEL_FIT_TODO.md`

### `readability` — all text ≥12px, readable families
- **status:** active (sweeps done; tail polish) · **owner:** frontend-engineer
- **owned-surfaces:** `tokens.css` + cross-cutting className edits (low-conflict)
- **gate:** preview (visual)
- **next-action:** spot-fix any remaining <12px on new surfaces
- **last-verified:** ~2026-06-22 · **blocked-by:** —
- ref: `[[readability-standard]]`

### `llm-leverage` — cost-conscious LLM feature design
- **status:** idle (design only; awaiting user approval to build A1 at scale) · **owner:** llm-engineer
- **owned-surfaces:** none (design docs)
- **gate:** —
- **next-action:** user nod to run full smart-distractor (A1) generation, or build B1 micro-coach
- **last-verified:** ~2026-06-19 · **blocked-by:** user approval + cost gate
- ref: `[[llm-leverage-ideas]]`, `docs/LLM_LEVERAGE_IDEAS.md`

---

## Done log (collapsed)

| Loop | Landed | Ref |
|---|---|---|
| translation-example-consistency | committed (9fea2339, 0d47549f, 85880d7b) — HSK0–3, 0 violations | `[[translation-example-consistency]]` |
| readability legacy + minimal sweep | 12px baseline everywhere | `[[readability-standard]]` |
| keyboard drills | all drills keyboard-navigable | `[[keyboard-drills-loop]]` |
| drill-unlock-ladder | all 21 drills live, 0→1000 curve | `[[drill-feedback-loop]]` |
| teacher port | committed 3cbc168d — admin-only + student join | `[[teacher-port-loop]]` |
| today-screen harmonization | committed ec5652c2 | `[[today-screen-loop]]` |
| Tea House Yun overhaul | done (15 iterations) | `[[tales-teahouse-work]]` |
| word-lifecycle funnel | committed 2026-06-24 (c285a828 srs core + eb6c1891 UI) — monotonic Discovered/Studied/Mastered/To-refresh; refreshOnly session | `[[word-lifecycle-states]]` |
| confusables P1+P2 | committed 2026-06-24 (f917552f data/tips + eb6c1891 UI) — Mixed-up filter, foils, tips, disclosure, post-miss tip | `[[confusables-leverage-loop]]` |
| admin audio-flagging | committed 2026-06-24 (2fa9f9db) — owner-only re-record flags | — |

---

## Phase-0 stabilization queue — ✅ LANDED 2026-06-24

The whole app-code pile committed in 5 grouped commits (tests 293 green, build
clean, qa-reviewer SHIP). Shared files (Study.jsx, data.js, Library.jsx) couldn't
be hunk-split in a non-interactive shell, so the unavoidably-shared UI landed as
one honest integration commit rather than per-loop slivers.

1. ~~confusables P1+P2~~ → **f917552f** (data/tips/generator) + UI in eb6c1891.
2. ~~admin audio-flag + firestore rules~~ → **2fa9f9db**.
3. ~~lifecycle srs/persistence core~~ → **c285a828** (srs.js, saveLoad.js + tests).
4. ~~minimal-UI integration~~ → **eb6c1891** (data.js, Stats/Home/Library/Study/
   Tales/TeaHouse/MinimalApp/WritingCard + WordMeta/HskPill/DrillHeading/WordTypePill,
   tokens.css, new tests). Lifecycle UI + confusables surfaces + refreshOnly + the
   entangled readability/writing/session-freeze work.
5. ~~gitignore stray inner dir~~ → **90e8c182**.

**Still uncommitted: only the orchestration infra itself** — `docs/orchestration/`,
`.claude/skills/orchestration/`, `.claude/commands/`, and the `.claude/agents/README.md`
edit. Isolated, no app code. Land whenever (was queue item 1; deferred because the
user-approved scope was the feature pile, and this infra appeared mid-session).
