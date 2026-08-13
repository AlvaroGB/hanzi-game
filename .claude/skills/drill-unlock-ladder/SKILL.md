---
name: drill-unlock-ladder
description: "How Hanzi Samurai's minimal UI decides WHEN each drill unlocks as the learner studies, and how to regenerate that ladder. Use this skill whenever adding, removing, re-ranking, or porting a drill in src/minimal/drills.js, changing a drill's unlockAt/status, tuning the unlock pacing, or working with the items-studied counter, drill-unlock notifications, or the All-drills picker's locked/unlocked states."
---

# Drill Unlock Ladder

Hanzi Samurai's minimal UI doesn't hand a beginner all ~20 drills at once. Each
drill unlocks at a milestone measured in **distinct studied words** — words with at
least one successful rep on any skill, the same figure as the "Studied" stat
(`getItemsStudied` in `src/minimal/data.js`, a strictly monotonic high-water mark).
Crossing a live drill's milestone unlocks it and fires a Today notification
(`src/minimal/notifications.js`). The set of milestones is the **unlock ladder**,
defined by each drill's `unlockAt` field in `src/minimal/drills.js`. Named
homework (Today's path, Your drills, All-drills, unlock toasts) uses
`focusAt` when set — so a skill can keep a baseline *mode* in Smart Mix
without handing a beginner the named drill on day 0.

This skill is the source of truth for **how those `unlockAt` values are chosen**,
so the ladder stays coherent as drills are added or ported.

## The three rules

1. **A baseline in every skill (`unlockAt: 0`).** Every one of the six skills
   (recall, reading, listening, production, phonetics, writing) must have at least
   one *live* drill at `unlockAt: 0`, so Smart Mix always has something to
   practise in each skill from the very first session. Today's baselines:
   recall→`recall`, reading→`read-context`, listening→`listening`,
   phonetics→`tone-match`, writing→`writing`, production→`say-it` (+ the
   flagship `sentence-bloom`, also 0). Never let a skill lose its last
   `unlockAt: 0` drill.

   **`focusAt` (named homework).** Optional. When set, the picker, Today's
   path featured slots, Home "Your drills", and unlock toasts wait until
   `itemsStudied >= focusAt`. Smart Mix and skill-radar still use `unlockAt`.
   Day-0 `focusAt` lifts: Stroke order 5, Say it aloud 8, Read in context 12,
   Sentence Bloom 20. Omit `focusAt` to keep both gates the same.

2. **Decelerating cadence (the opposite of exponential growth).** Rewards come
   thick-and-fast at first, then space out. Concretely the *k*-th of *N*
   non-baseline drills unlocks at ≈ `LAST_UNLOCK · (k/N)²`, so the gap between
   consecutive unlocks **grows** as you climb (e.g. 5 → 10 → … → 60). Cumulative
   drills-unlocked therefore rises like √(words studied): steep early, flat later.

3. **100% unlocked at `LAST_UNLOCK` (500 words), highest value first.** The very
   last drill unlocks at exactly **500** distinct studied words — ~one HSK-1's worth,
   reachable well before the learner exhausts the curriculum — so every drill is
   available by then. Order the non-baseline drills by **pedagogical value** (most
   foundational / broadly useful first), because the earliest, most frequent rewards
   should be the most worth having.

The **value order is encoded as the ascending `unlockAt` order** in `DRILLS`: the
drill with the smallest non-zero `unlockAt` is the most valuable / earliest. There
is no separate ranking list to keep in sync.

## Regenerating the ladder when drills change

Do **not** hand-tune `unlockAt` to arbitrary fixed numbers — that drifts off the
curve and breaks the "last at `LAST_UNLOCK` / decelerating" guarantees. Instead:

1. **Edit `DRILLS` in `src/minimal/drills.js`:**
   - Adding a drill → give it an **interim** `unlockAt` that places it where you
     want in the value order (e.g. `1` to make it the new most-valuable; or a value
     between two existing neighbours). Its `status` is usually `'soon'` until ported.
   - Baselines stay at `unlockAt: 0` (and obey rule 1).
   - Removing / re-ranking → just delete it or change its interim `unlockAt`.
2. **Normalise the curve:**
   ```
   node scripts/compute-drill-ladder.mjs          # preview the recomputed ladder
   node scripts/compute-drill-ladder.mjs --write    # rewrite drills.js in place
   ```
   The script re-spaces ALL non-baseline drills onto the quadratic curve, pins the
   last to `LAST_UNLOCK`, rounds to multiples of 5, keeps milestones strictly
   increasing, and **fails (exit 1)** if any invariant breaks (no baseline for a
   skill, last ≠ `LAST_UNLOCK`, cadence not decelerating). It leaves `unlockAt: 0`
   baselines untouched. (To re-tune the ceiling, change `LAST_UNLOCK` in the script
   and in `src/minimal/drills.js`, then re-run with `--write`.)
3. **Verify:** `npx vitest run src/minimal/drills.test.js src/minimal/notifications.test.js`
   then `npm run build`. The cadence + baseline + last-at-`LAST_UNLOCK` invariants
   are also asserted in `drills.test.js`.

Because the script keys off `id`, it only rewrites the numbers — labels, skills,
glyphs, and `status` are yours to set by hand.

## How a drill flows from "soon" to a real unlock

A `status: 'soon'` drill is listed (and shows "Soon" in the picker) but can't be
launched and never notifies. When you port it to a real Study card mode, flip it to
`status: 'live'`. From then on it obeys its `unlockAt`: a learner past that
milestone sees it unlock — and gets a Today notification — the moment it ships.
**Port in value order** (lowest `unlockAt` first) so the early, high-cadence
rewards become real first. As of the `tone-marks` drill the backlog is empty —
every drill in `DRILLS` is `status: 'live'`, so `'soon'` is currently a facility
for the next unported drill rather than a state anything is in.

## Files

- `src/minimal/drills.js` — the `DRILLS` registry + `unlockAt` / `focusAt`, and
  the unlock-state helpers (`drillState`, `isDrillUnlocked`, `drillFocusAt`,
  `isDrillFocusUnlocked`, `unlockedLiveDrills`, `nextLockedDrill`,
  `liveModesForSkill`, …). `LAST_UNLOCK = 1550`. `unlockedLiveDrills` and
  the picker count use **focus**. `liveModesForSkill` (mix) uses **unlock**.
- `scripts/compute-drill-ladder.mjs` — regenerates / validates the ladder.
- `src/minimal/data.js` — `getItemsStudied` (the counter the ladder rides on):
  a monotonic high-water mark over the distinct-studied-word count, derived from
  the SRS map (no per-grade bump); exposed as `snapshot.itemsStudied`.
- `src/minimal/notifications.js` — announce-once / pending / dismissed model that
  turns a crossed live milestone into a dismissible Today card.
- `src/minimal/DrillPicker.jsx` — renders each drill as unlocked / locked
  ("Unlocks at N words studied · have/need") / soon.
- `drills.test.js`, `notifications.test.js` — invariants + unlock behaviour.

## Related

Pacing here is deliberately decoupled from the SRS scheduler (see the `srs-tuning`
skill): the SRS decides *which cards are due*; the unlock ladder decides *which
drill types the learner has access to*. Both ride on study activity but answer
different questions.
