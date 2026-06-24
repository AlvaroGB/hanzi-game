---
name: orchestration
description: >-
  How Hanzi Samurai's parallel /loop work is coordinated and how the project
  improves itself unattended. Use this skill whenever running the /drive master
  command, starting/pausing/sequencing a /loop, deciding which loop to advance
  next, resolving surface-ownership conflicts between loops, committing loop
  work, or authoring/auditing the scheduled (cron) self-improvement jobs. The
  orchestrator and every scheduled agent load this before touching a loop.
---

# Orchestration & self-improvement

This is the **loop layer** that sits on top of the **team layer**
(`.claude/agents/README.md` — who does the work) and the **domain skills**
(how each domain's work is done). It answers three questions the team layer
doesn't: **which** work advances next, **who owns** a contended file right now,
and **when** work is safe to commit — including unattended.

Two consumers load this skill:

- **The orchestrator** (main session), usually via the `/drive` command, advancing
  one loop per iteration.
- **Scheduled agents** (cron) running the same `/drive` recipe in a restricted mode
  while the user is away.

The single source of truth for live state is the **registry**:
`docs/orchestration/REGISTRY.md`. This skill is the *rules*; the registry is the
*state*. Never track loop state anywhere else (not in `MEMORY.md`, not in code
comments) — those drift. `MEMORY.md` keeps exactly one pointer to the registry.

---

## 1. The loop lifecycle

Every unit of ongoing work is a **loop** with one registry row. Status vocabulary:

| Status | Meaning |
|---|---|
| `active` | Advancing now; has a concrete `next-action`. |
| `blocked(reason)` | Cannot advance until something clears — a user decision, or `blocked-by: <loop>` landing first. |
| `paused` | Intentionally on hold; resumable, not blocked by anything external. |
| `idle` | No queued next-action; awaiting a new idea or signal. |
| `done` | Goal met and landed. Collapses to the registry's short "Done log". |

A loop row carries: `id · status · owner-agent · owned-surfaces · gate · next-action · last-verified · blocked-by`.
See the registry header for the exact column format.

**Pick-next rule (used by `/drive` every iteration):** advance the highest-value
`active` loop whose owned surfaces are all free and whose `blocked-by` is empty.
If none qualify, run a **health audit** instead (Section 4) rather than forcing a
blocked loop.

---

## 2. Surface-ownership map

These files are touched by many loops and are where collisions happen. **At any
time each surface has at most one *primary* owner loop**; every other loop is
read-only on it until the owner lands and releases it. A loop must hold the claim
in the registry's `owned-surfaces` column *before* editing the surface.

Contended hotspots (seed list — keep current in the registry, not here):

- `src/minimal/Study.jsx` — drill card logic; confusables foils, UI polish, lifecycle all want it.
- `src/minimal/Home.jsx` — Today screen; daily-rank, weak-words, Tales card, notifications.
- `src/minimal/data.js` — word state; lifecycle states, unlock counter, production credit.
- `src/utils/srs.js` — scheduling; lifecycle, unlock ladder, Smart Mix.
- `src/utils/saveLoad.js` — the save blob; Tea House memory, lifecycle, sync.

**Conflict resolution:** if loop B needs an edit inside loop A's owned surface,
either (a) A lands first and releases, or (b) B works behind a flag / in a
sibling file until A releases. Encode the dependency as `blocked-by: A` on B.
Never edit a surface you don't own — that's the entire cause of the 54-file
entanglement this layer exists to prevent.

---

## 3. Commit-checkpoint gates

A loop iteration may only commit when **all** hold:

1. **qa-reviewer green** — the qa-reviewer agent passed (tests + lint + build, and
   `npm run audit:translations` when content changed). No commit on a red gate.
2. **One logical change per commit** — a single loop's coherent step, not a grab-bag.
   Don't sweep unrelated dirty files into the commit.
3. **Tree left shippable** — after the commit, `dev` builds and runs. Never commit a
   half-applied surface.
4. **Branch discipline** — work on `dev`, merge `dev → main`. No feature branches
   (see `[[git-workflow-dev-main]]`).

Commit message convention: `type(scope): summary` matching the existing history
(`feat(today):`, `fix(library):`, …). End the body with the standard
`Co-Authored-By` trailer.

After committing: update the loop's registry row (`last-verified`, `next-action`)
and release any owned surfaces the step finished with.

---

## 4. The self-improvement cycle

When no loop is cleanly advanceable — or on every scheduled run — execute this
cycle instead of forcing work:

**audit → prioritize → dispatch → verify → report**

- **audit** — run the gates on `dev` (`npm test`, lint, `npm run build`,
  `npm run audit:translations`); scan the tree (`git status`); scan the backlog docs
  (`docs/LLM_LEVERAGE_IDEAS.md`, `PROD_READINESS_ROADMAP.md`, `IMPROVEMENT_PLAN.md`)
  and the registry.
- **prioritize** — read the **signal** (below) and pick the single highest-leverage
  unblocked move.
- **dispatch** — route to the existing roster per `.claude/agents/README.md`
  (multi-domain → tech-lead first; otherwise the owning specialist).
- **verify** — qa-reviewer gate.
- **report** — update the registry; for scheduled runs, append a dated file to
  `docs/orchestration/reports/`.

**The signal (what "better" means — no telemetry required):**

- Quality gates green (test / lint / build / translation audit).
- Uncommitted-file count trending **down** (tree stays shippable).
- Backlog items closed; QA findings resolved.
- Test coverage present on newly-changed code.

Move any of these the right way and the iteration was a net improvement.

---

## 5. Scheduled (unattended) jobs

Each scheduled job is a cron cloud agent whose body is `/drive` in a named mode.
Authored via the `schedule` skill / `CronCreate` — not hand-edited files. Start
with the first two; add the rest only once they're trusted.

| Job | Cadence | Does | Mode |
|---|---|---|---|
| `nightly-health` | daily | Gates on `dev`; auto-fix *trivial* breakage (lint, obvious test drift); file non-trivial failures as `blocked` rows + task chips. | read-mostly |
| `nightly-groom` | daily | Reconcile registry vs. tree + backlog; refresh stale rows; propose next-best unblocked loop. | planning-only, no code edits |
| `weekly-audit` | weekly | Deep review of recent `dev` history + test-gap hunt on changed files; file findings. | review-only |
| `batch-content` | on-demand / weekly | Run build-time Tier-A generators (smart MC distractors, mnemonics) + validators; commit only if validation passes. | generate-and-validate |

Every scheduled run writes `docs/orchestration/reports/YYYY-MM-DD-<job>.md`.

### Safety allow/deny list (binds every unattended run)

> **Posture: PREPARE + REPORT ONLY** (operator choice, 2026-06-24). Scheduled agents
> **never run `git commit` unattended.** They do the work, leave it staged/described,
> and report; the operator reviews and commits. To switch to unattended auto-commit
> later, move the "commit validated work" line from the deny list to the allow list —
> that single edit is the whole switch.

Scheduled agents **MAY**:

- Run gates; auto-fix trivial breakage (lint, mechanical test drift) — left uncommitted.
- Generate-and-validate build-time content — left uncommitted.
- Stage + describe logically-grouped changes on `dev` and summarize them in the report.

Scheduled agents **MUST NOT** without an explicit operator nod — instead file a
`blocked` row + a task chip:

- **Commit any code unattended** (prepare + report only; the operator commits).
- Touch auth / paywall / billing.
- Change schemas or Firestore rules.
- Add an `api/*` function (the 12-function Vercel cap — see `[[teahouse-deploy-gap]]`
  and the `api-function-budget` skill).
- Merge `dev → main`.
- Add HSK 4+ content (scope is HSK 1–3 — see `[[hanzi-game-scope]]`).

---

## 6. Memory cadence

- Every `/drive` iteration updates the advanced loop's registry row.
- `MEMORY.md` holds one pointer to the registry, never per-loop state.
- A loop reaching `done` moves to the registry's Done log and its standalone memory
  file (if any) is retired to a one-line entry.

## Related

- Routing & roster: `.claude/agents/README.md`
- State: `docs/orchestration/REGISTRY.md`
- Entry point: the `/drive` command (`.claude/commands/drive.md`)
- Domain rules: the 10 skills under `.claude/skills/`
- Guardrails: `[[hanzi-game-scope]]`, `[[git-workflow-dev-main]]`, `api-function-budget` skill
