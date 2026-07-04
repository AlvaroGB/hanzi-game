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
| `src/minimal/MinimalApp.jsx` | `ui-next-level` (gliding indicators, landed 2026-07-04) | ✅ released |
| `src/minimal/Home.jsx` | `ui-next-level` (ring sweep + streak flame, landed 2026-07-04) | ✅ released |
| `src/minimal/data.js` | `word-lifecycle` | ✅ released |
| `src/utils/srs.js` | `word-lifecycle` | ✅ released |
| `src/utils/saveLoad.js` | `word-lifecycle` (everCorrect merge) | ✅ released |
| `src/minimal/Stats.jsx` | `ui-next-level` (dashboard pass, landed 2026-07-04) | ✅ released |
| `src/minimal/Library.jsx` | `word-lifecycle` (filters) | ✅ released |
| `src/minimal/TeaHouse.jsx` | `tales-teahouse` | ✅ released |
| `src/minimal/Tales.jsx` | `ui-next-level` (sealed-scroll cards, landed 2026-07-04) | ✅ released |
| `src/constants/confusables*` | `confusables` | ✅ released |

---

## Active / in-flight loops

### `ui-next-level` — elevate the minimal UI's design quality
- **status:** active · **owner:** frontend-engineer
- **owned-surfaces:** released (re-claim per iteration)
- **gate:** test + build + preview (visual, light+dark, mobile+desktop)
- **next-action:** iteration 13 (FINAL queued) — roadmap #15 (Onboarding first 10 seconds: animated ink-stroke brand moment; claims `Onboarding.jsx`). Then wind-down recap. #10 (display font) + #16 (sound layer) HELD for user decision; follow-up ideas parked: roving tabindex on heatmap, aria-activedescendant on palette. **Landed 2026-07-04:** #1 52cfbbf8 · #2 34e1f163 · #3 5eb33c24 · #4 8064b848 · #5 db502f75 · #6 f4b46c1e (score^0.7 easing — user may veto) · #7 d2b49123 · #8 fa1fdf22 · #9 15de7f59 · #11+#13 32ea21b2 · #12 07b2f7db · #14 411ce8e9. Side-chip: --mn-skill-recognition (task_9779f8a3).
- **last-verified:** 2026-07-04 · **blocked-by:** —
- ref: user /loop 2026-07-04 "take the UI to the next level"; predecessor loops `[[minimal-ui-refine-loop]]`, `[[mobile-refine-loop]]` (bug/polish passes, wound down)

### `prod-readiness` — ship minimal UI to prod
- **status:** active · **owner:** backend-engineer (+ tech-lead for sequencing)
- **owned-surfaces:** `saveLoad.js`, `firebase.js`, `firestore.rules`, `api/*`
- **gate:** test+build+deploy; respects 12-fn cap
- **next-action:** Stripe checkout wiring (workstream D); E (compliance) + F (CI) pending
- **last-verified:** 2026-06-18 · **blocked-by:** —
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
