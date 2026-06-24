---
description: Advance the project by one fully-managed loop iteration (orchestrator entry point)
---

# /drive — one managed iteration

You are the **orchestrator**. Run exactly one coordinated iteration of the project's
loop layer, then stop and report. This same recipe is what scheduled (cron) agents
run unattended, so keep it deterministic and gate-respecting.

**Before anything: load the rules.** Invoke the `orchestration` skill and read
`docs/orchestration/REGISTRY.md`. Everything below assumes both are loaded.

Optional argument `$ARGUMENTS`:
- empty → pick the highest-value advanceable loop automatically.
- a loop id (e.g. `confusables`) → advance that specific loop.
- `audit` → skip loop-advancing and run the self-improvement cycle (Section 4 of the skill).
- `mode:scheduled` → enforce the unattended safety allow/deny list (Section 5).

## Recipe

1. **Load state.** orchestration skill + registry. Run `git status --short` to ground
   the registry against the real tree.

2. **Pick the move.**
   - If an arg names a loop, use it. Else apply the **pick-next rule**: highest-value
     `active` loop whose `owned-surfaces` are all free and whose `blocked-by` is empty.
   - If none qualify (all blocked/idle), run **`audit`** instead — do not force a
     blocked loop.

3. **Check ownership.** Confirm every surface the step will edit is owned by this loop
   in the registry's lock table. If a needed surface is owned by another loop, **stop
   that edit**: either advance the owner first, work behind a flag/sibling file, or
   record `blocked-by: <owner>` and pick a different move.

4. **Dispatch to the roster** (`.claude/agents/README.md`). Multi-domain or risky →
   **tech-lead** plans first. Otherwise the owning specialist implements. Run
   independent specialists in parallel (one message, multiple Agent calls).

5. **Gate with qa-reviewer.** Tests + lint + build, plus `npm run audit:translations`
   when content changed. Do not proceed past a red gate — fix or revert.

6. **Commit — only if all commit gates pass** (skill Section 3): qa green · one logical
   change · tree shippable · on `dev`. Use `type(scope): summary` + the `Co-Authored-By`
   trailer. If `mode:scheduled`, additionally honor the safety allow/deny list — anything
   on the deny list becomes a `blocked` row + a `spawn_task` chip instead of an edit.

7. **Update state.** Edit the loop's registry row (`status`, `next-action`,
   `last-verified`), update the lock table (release finished surfaces), and — if running
   scheduled — append `docs/orchestration/reports/YYYY-MM-DD-<job>.md`.

8. **Report.** One tight summary: which loop advanced, what landed (commit hash or
   "prepared, not committed"), gate result, registry deltas, and the single best next move.

## Guardrails (never cross unprompted)

- HSK 1–3 only · `dev`/`main` only · respect the 12-serverless-function cap.
- Never edit a surface this loop doesn't own.
- Stop at the first red gate; report rather than paper over it.
