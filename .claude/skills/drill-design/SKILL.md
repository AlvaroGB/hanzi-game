---
name: drill-design
description: "How to design a NEW drill (or refine an existing one) in Hanzi Samurai's minimal UI so it's consistent with the established style — data model, card grading patterns, renderability gating, headings, colour/typography conventions, and the full wiring checklist. Use this skill whenever adding, porting, redesigning, or polishing a Study drill (a card mode in src/minimal/Study.jsx + an entry in src/minimal/drills.js), reviewing a drill for consistency, or deciding how a new exercise should look and grade. For WHEN a drill unlocks (the unlockAt ladder), see the drill-unlock-ladder skill instead."
---

# Drill Design

This skill is the source of truth for **how a drill looks, behaves, and grades** so
every new drill feels like it belongs. It is the design counterpart to
`drill-unlock-ladder` (which owns *when* a drill unlocks). Keep both in sync.

A "drill" is one row in the `DRILLS` registry (`src/minimal/drills.js`) plus, for the
common case, one card component in the shared Study runner (`src/minimal/Study.jsx`).
A skill has **many** drills; a drill can train **many** skills. Read the header
comment of `drills.js` before touching it.

## The data model (one `DRILLS` entry)

```js
{ id: 'opposites', label: 'Opposites', blurb: 'Pick the word that means the reverse',
  skills: ['reading'], launch: 'study', mode: 'antonym', status: 'live', unlockAt: 20, glyph: '反' }
```

- **`id`** — stable kebab-case key (used by the ladder script, picker, focus-drill routing). Never reuse.
- **`label`** — short, plain noun phrase shown in the picker (≤2 words ideal). Match the existing register: "Opposites", "Cloze", "Measure words".
- **`blurb`** — one plain-spoken sentence, imperative, no jargon: "Fill the blank in a sentence." Reads like a human explaining it, not a spec.
- **`skills`** — array; **first entry is the primary skill** (`rateWord` / daily goal). Further entries are skills the drill genuinely trains: they surface the drill in those picker groups **and** get a soft SRS credit via `creditSecondarySkills` (same rating, no daily-goal double-count). The six skills: `recall, reading, listening, production, phonetics, writing`.
- **`launch`** — `'study'` (renders inside the shared card runner via `mode`) or a standalone surface like `'bloom'` (its own screen; `mode: null`).
- **`mode`** — the card-mode string the Study runner registers. Must be unique. For standalone drills it's `null`.
- **`status`** — `'live'` (launchable) or `'soon'` (listed but disabled; placeholder for a not-yet-ported drill, `mode` string reserved).
- **`unlockAt`** — owned by the **drill-unlock-ladder** skill / `scripts/compute-drill-ladder.mjs`. Set a rough interim value for ordering, then regenerate. Don't hand-pick final numbers.
- **`glyph`** — a single evocative hanzi capturing the drill (意 recall, 反 opposites, 填 cloze, 听 listening). Pick one that reads at a glance.

## Two grading models — pick one, follow it exactly

Every Study card uses one of two established interaction patterns. Do not invent a third.

### A. Reveal-then-rate (self-assessed)
The learner thinks, taps to reveal the answer, then rates their own recall on the 4-button
SRS scale. Used for open recall where there's no single tappable answer:
`recall, reading, listening, writing, production, char-meaning, cloze, radical-quiz, grammar`.

- Component signature `({ word, revealed })`. When `revealed` is true, render the answer block (usually the shared `<Reveal>`).
- The runner shows the four `RATINGS` (Again/Hard/Good/Easy → `var(--mn-danger/warn/success/tint)`) after reveal and calls `rateWord` on `skills[0]`, then `creditSecondarySkills` for any further `skills[]`.
- Do **not** add the mode to `SELF_GRADED_MODES`.

### B. Self-grading multiple choice
The learner taps an option; the card shows right/wrong colour and the revealed answer, then waits
for an explicit **Continue** (or Enter/Space on desktop) — it does **not** auto-advance on a timer.
Used when there's a checkable answer: `phonetics, antonym, synonym, measure-word, context,
collocation, word-family, char-disc, char-pick, radical-spot, component-build, listen-choice,
dictation`.

- Component signature `({ word, onDone })`. Call `onDone(correct: boolean)`; the runner maps `correct ? 'good' : 'again'`.
- Build options in a `useMemo(() => …, [word.id])` so they're stable per word; return `null` when the word can't host the drill and fall back: `if (!built) return <RecallCard word={word} revealed />;`.
- Randomise option order; keep `Math.random()` **out of render** — do the coin-flip in the `useMemo` builder or a lazy `useState(() => …)` initializer (purity rule).
- **Use the shared `useGradedAdvance(onDone)` hook** — it returns `{ picked, choose, advance }`. On a pick call `choose(id, correct)` (ignores repeats, records the result); render the result colours off `picked`; then show `<ContinueButton onClick={advance} />` once `picked != null`. The hook wires Enter/Space → advance on desktop via `useAdvanceOnKey`. Do **not** reintroduce a `setTimeout(onDone, …)` auto-advance — slower readers need to see the revealed answer (see the `drill-self-paced-advance` rationale). A tile-assembly drill (component-build, dictation, sentence-builder, lookalike-match) is the same idea without the hook: hold a `result` state, `useAdvanceOnKey(result != null, () => onDone(result))`, and render `<ContinueButton>` when solved. Assembly is **tap-to-slot**, never HTML5 drag: tap a rack tile then tap a slot (or tap a slot first, then a tile), tap a filled slot to pop it back while unsolved, and grade all-or-nothing the moment the last slot fills. Add the mode to `TILE_MODES` so the desktop hint bar advertises 1–9 place / Backspace undo, and fill `useTileKeys()` after the early return.
- Add the mode to `SELF_GRADED_MODES` in `Study.jsx`.

The shared **option button** look (copy it, don't restyle): `padding:'14px 16px'`, `borderRadius:14`,
`background:'var(--mn-surface-2)'`, `border:'2px solid transparent'` → on result, border becomes
`var(--mn-success)`/`var(--mn-danger)` and bg `color-mix(in oklab, var(--mn-success|danger) 14%, var(--mn-surface-2))`,
with `transition:'border-color 200ms ease, background 200ms ease'`.

Also apply the shared **feedback beat**: `className={optFeedbackClass(showCorrect, showWrong)}` on each
option button (spring pop + check badge on the correct tile, desaturating sink on the wrong pick —
keyframes live in `tokens.css` under `.mn-opt*`). The badge lands correctly only if the booleans keep
the shared shape: `showCorrect = picked != null && opt.correct` (correct tile reveals on ANY pick) and
`showWrong = picked === i && !opt.correct`. `useGradedAdvance` already fires the ~12ms `hapticTap()`
on grade — don't add per-drill haptics; if a haptics setting is ever added, gate it inside `hapticTap`.

## Renderability gating (every drill is conditional)

Most words can't host most drills (no antonym, no measure word, no curated radical…). Each drill
needs a small **pure gate helper** at the top of `Study.jsx` that returns the data it needs or
`null`/`[]` when the word can't host it (e.g. `antonymsFor`, `clozeSample`, `measureWordKeys`,
`buildWordParts`). Then:

1. Add a branch to `canRenderMode(w, mode, sample)` so the pool never serves a word the card can't render.
2. In the card, defensively fall back (`if (!built) return <RecallCard … />`) — pool filtering should prevent it, but cards must never crash on a bad word.

A drill that can render for **every** word (recall/listening/production) just returns `true` in `canRenderMode`.

## Picking an example sentence (never index `[0]`)

A word has **several** example sentences (the pool per meaning is growing 2 → 5), and a drill that
always shows the same one teaches the learner to recall the example instead of reading it. So:

- **Never read `sentences[word.id][0]` in a drill.** Go through the pickers in `src/utils/srs.js`:
  - `pickComprehensibleSentence(entries, opts)` — one sentence.
  - `orderComprehensibleSentences(entries, opts)` — the whole pool, best-first, for a drill with an
    extra post-pick constraint (cloze blanking, tile segmentation): **walk the list and take the
    first that passes**, so the rotation never costs the drill a word it could otherwise render.
  - `wordExampleSentence(word)` (Study.jsx) — the shortcut for a card that merely *shows* an example
    beside its headword (recall, recall-produce, listening, intro).
- **Options that matter:** `studiedIds` turns on the Krashen i+1 preference; `preferContains` makes
  "sentence contains the target hanzi" a **hard** tier the rotation never crosses; `variety` is a
  purpose tag (`'reading'`, `'cloze'`, …) that decorrelates two drills on the same word.
- **How variety works:** the pickers keep the pedagogical ordering intact and rotate only the
  *leading group* of comparable candidates (same hard tier, i+1 within `CI_TIE_TOLERANCE`). A less
  comprehensible sentence is never promoted for variety's sake.
- **Stability is a hard requirement.** The pick is seeded by a session salt re-rolled once per
  session in `pickPool` (`rerollSentenceVariety`), **not** by `Math.random()` at the pick site —
  because the renderability gate, the card, and the runner's `cardExampleSentence` (which feeds the
  E-key audio) each ask separately for the same word and **must** get the same sentence. Never
  introduce a per-render random here: a card must not speak a sentence it isn't showing, and the
  text must not change on re-render. If your gate helper and your card both call the same pure
  helper, you get this for free.
- Deliberate exception: pure **existence probes** (`!!sample` in `canRenderMode`) stay pinned to a
  fixed sentence, since only their truthiness is ever read. The admin audio-audit control (`AdminAudioFlag`)
  is different — it DOES display and play the sentence it's given, so it's fed the card's actual
  resolved sample (`cardSample` in the runner), not array index 0 — a flag has to name the recording
  the admin actually just heard. It only diverges from the on-screen sentence for reading/listen-sentence
  mode, where the card's studiedIds-aware pick isn't available at the runner's scope.

## The shared shell around your card (don't re-invent it)

Your card component only ever renders `cardBody`. Everything around it — the surface,
the reserved height, the action footer, the shortcut bar — belongs to the runner and is
already handled. Two things to know so you don't fight it:

- **The desktop card panel (`.mn-drill-slot`, tokens.css).** On desktop the card is a
  **fixed-size panel, top-anchored** — both the slot and `.mn-card-lg` inside it carry the
  same reserved, viewport-derived height (`--mn-drill-slot-h`, ~576px at 1440×900), and your
  `cardBody` flows from the panel's top down. Two things stay nailed in place as a result:
  the action footer (it starts at the slot's bottom edge) *and* the card's own top edge plus
  the hanzi right under it. A reveal fills more of the same panel; a shorter word fills less.
  Measured: 0px of hanzi movement front→revealed and word→word across recall, phonetics and
  intro cards.
  The card is **not** centred in the reserve — that was the previous design and it traded a
  stable footer for a headline that moved ~114px on a single recall reveal. If you're tempted
  to re-centre something, don't; anchor it.
  **Practical consequence: keep a card's revealed height within the reserve.** A card that
  blows past it still renders and still holds its hanzi still (it grows downward from the
  fixed top), but it pushes the footer — the thing the frame exists to prevent. This isn't
  hypothetical: as of this writing, stroke order (front state alone), next-characters
  (revealed 689px), opposites, number-&-time, **and the intro/teach card** (revealed
  613–689px depending on how much breakdown the word carries) all exceed the reserve. At the
  689px end the page actually overflows the fold by ~80px at 1440×900. Check your card
  against the reserve before shipping rather than assuming the panel covers you.
  Because the panel is now taller than most front states, **empty space at the bottom of the
  card is expected and intentional** — it reads as a dialog's padding. Do not "fill" it with
  decoration, and do not set heights on your card: the reserve is shell-level.
  Mobile's slot carries no reserved height (`min-height: auto`) and its card still shrink-wraps;
  its footer docks to the thumb zone as before.
- **Desktop pointer + keyboard affordances are shell-level.** `.mn-cta` (CTA), `.mn-cta-tonal
  .mn-rate-btn` (the SRS rating grid) and `.mn-opt` (option tiles) all get a hover lift behind
  `@media (hover: hover) and (pointer: fine)`, and the shortcut hints render as one quiet strip
  (`.mn-kbd-bar`). Press physics come from `.mn-cta:active` / `.mn-opt*` keyframes. **Never write
  `transform` into an option or rating button's inline style** — an inline transform outranks
  every stylesheet rule and permanently kills the hover/press treatment for that element.

## Heading, colour, typography conventions

- **Every card opens with `<DrillHeading label note color />`** — the coloured drill name plus one short, concrete, plain-spoken instruction line. "Trace the character stroke by stroke", never "Reproduce the glyph's stroke sequence."
- **Colour by skill.** Use the primary skill's tint everywhere the card is themed: `var(--mn-skill-recall | reading | listening | phonetics | writing | production)`. Reading-family variants (opposites, cloze, in-context, word-family, look-alikes, grammar) all use `--mn-skill-reading`. Tinted fills are always `color-mix(in oklab, <tint> 12–14%, transparent | var(--mn-surface-2))` — never a hard-coded hex.
- **Typography classes** (from the minimal design system): `mn-hanzi` / `mn-hanzi-hero` for Chinese, `mn-mono` for pinyin, `mn-title-2/3`, `mn-body`, `mn-caption`, `mn-eyebrow`, `mn-pill`, `mn-cta`. Reuse them; don't introduce ad-hoc font sizing where a class exists. (Honour the readability standard: ≥12px, decorative serif only ≥16px.)
- **Audio is tappable.** Hanzi and pinyin call `speak(word.hanzi)` on tap; use the shared `<SpeakerGlyph>`. Listening/phonetics auto-play once on mount (guarded by a `playedRef`).
- **Scope: HSK 1–3 only.** Vocab is pre-filtered to `hsk 1..3`; don't design a drill that assumes higher levels.

## Wiring checklist (adding a `launch:'study'` drill)

In `src/minimal/Study.jsx`:
1. Add the **gate helper** (pure, returns data or null).
2. Add a branch to **`canRenderMode`**.
3. Write the **card component** in model A or B above.
4. Register it in the **render switch** (`mode === 'x' ? cardBody = <XCard … />`).
5. Add a **`MODE_LABEL`** entry (eyebrow + tint).
6. Add the mode to **`modeToSkill`** — the single source of truth for which SRS skill it rates (must match the registry's primary skill).
7. If self-grading, add the mode to **`SELF_GRADED_MODES`**.

In `src/minimal/drills.js`:
8. Add the **`DRILLS`** entry (interim `unlockAt`).

Then:
9. **Regenerate the unlock ladder** — `node scripts/compute-drill-ladder.mjs --write` (see drill-unlock-ladder skill).
10. **Verify**: `npx vitest run src/minimal/drills.test.js` then `npm run build`, and exercise the new card in the preview (it should render, grade, and advance).

A standalone (`launch:'bloom'`-style) drill skips 1–7: build its own screen, route it from Home/the command palette, keep `mode:null`, and usually `unlockAt:0`.

## Refining an existing drill

When polishing, preserve: the grading model (don't flip A↔B without updating `SELF_GRADED_MODES` + `modeToSkill`), the option-button look, the heading pattern, and the gate. Distractor quality is the usual lever — prefer same word-type and same character-length foils, and exclude anything that's *also* a correct answer or that leaks the answer by shared characters (see `SynonymCard` for the canonical overlap-hiding logic).

## Keep this skill updated

This skill must track the real conventions as the drills evolve — that's its whole point.
**Whenever you add a new drill, change a grading pattern, introduce a new shared card primitive,
or establish a new visual convention, update this file in the same change.** Concretely:
- New interaction model beyond A/B → document it here, don't let it become undocumented drift.
- New shared helper/component (a new `Reveal`-like primitive, a new option style) → name it here.
- Changed lists (`SELF_GRADED_MODES`, `modeToSkill`, `MODE_LABEL`) → this skill references their *roles*, not exhaustive contents, but fix anything that's now wrong.
- If a convention here is contradicted by what the code actually does, the **code wins** — correct the skill.

## Files

- `src/minimal/Study.jsx` — gate helpers, card components, `canRenderMode`, render switch, `MODE_LABEL`, `modeToSkill`, `SELF_GRADED_MODES`, `RATINGS`, shared `Reveal`/`SpeakerGlyph`.
- `src/minimal/drills.js` — the `DRILLS` registry and unlock-state helpers.
- `src/minimal/DrillHeading.jsx` — the mandatory card-opening heading.
- `scripts/compute-drill-ladder.mjs` — regenerates `unlockAt` after a registry change.
- `src/minimal/drills.test.js` — invariants worth keeping green.

## Related

- **drill-unlock-ladder** — *when* each drill unlocks (the `unlockAt` curve). This skill owns *how* a drill is built; that one owns *when* it appears.
- **srs-tuning** — how a grade feeds the spaced-repetition scheduler (the skill `modeToSkill` rates into).
