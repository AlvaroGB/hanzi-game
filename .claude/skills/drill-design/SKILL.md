---
name: drill-design
description: "How to design a NEW drill (or refine an existing one) in Hanzi Samurai's minimal UI so it's consistent with the established style — data model, card grading patterns, renderability gating, headings, colour/typography conventions, and the full wiring checklist. Use this skill whenever adding, porting, redesigning, or polishing ANY drill — Study card modes and standalone surfaces (Tone Gym, Bloom, Notebook, etc.) alike. For WHEN a drill unlocks (the unlockAt ladder), see the drill-unlock-ladder skill instead."
---

# Drill Design

This skill is the source of truth for **how a drill looks, behaves, and grades** so
every new drill feels like it belongs. It is the design counterpart to
`drill-unlock-ladder` (which owns *when* a drill unlocks). Keep both in sync.

A "drill" is one row in the `DRILLS` registry (`src/minimal/drills.js`) plus either a
card in the shared Study runner (`src/minimal/Study.jsx`) **or** a standalone surface
(`ToneGym.jsx`, Bloom, Notebook, …). A skill has **many** drills; a drill can train
**many** skills. Read the header comment of `drills.js` before touching it.

## One design system for every drill (no special buckets)

**Treat all drills the same for non-drill-specific chrome.** Shared design changes
apply to every surface that is a drill — including standalone Tone Gym, Bloom,
Notebook, and future `launch:…` screens — not only Study cards.

- **Shared (must match):** option-button look, `optFeedbackClass` + `data-n` keyboard
  indices on MC options, feedback beat, `<DrillHeading>`, `<DrillIntroCurtain>`,
  desktop `<KbdBar>` / `<Kbd>` / `usePressedKeyFlash`, Continue / advance keys,
  `<SessionCrest>`, skill tint language, caption/typography classes.
- **Drill-specific (may differ):** what the prompt is (audio vs hanzi vs English),
  how options are built (syllable ids vs vocab words), adaptive difficulty, ledgers,
  whether it runs in Study or its own route.

**Do not** invent a separate visual bucket for Tone Gym (or any standalone). If you
add a keyboard-number chip, hover treatment, or footer strip to Study MC cards, port
the same pattern to Tone Gym’s options unless the interaction itself is different
(e.g. tile assembly has no single-row MC list). When in doubt: copy the shared
primitive, don’t hand-roll a near-lookalike.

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
- **`unlockAt`** — owned by the **drill-unlock-ladder** skill. When Smart Mix may use this mode.
- **`focusAt`** — optional. When the learner may open the named drill (path, Your drills, All-drills, unlock toast). Defaults to `unlockAt`. Use it so a sentence/production drill can stay in the mix without appearing as day-0 homework.
- **`glyph`** — a single evocative hanzi capturing the drill (意 recall, 反 opposites, 填 cloze, 听 listening). Pick one that reads at a glance.

## Card jobs (perceived variety)

Every card has a **job** (`src/minimal/cardJob.js`) — Meet / Meaning / Ear / Read / Say / Hand / Tones / Build / Grow. The runner paints the job chip in the session crest and pops it when Smart Mix switches sports. Smart Mix serves drills in mini-batches (`batchMix.js`, see srs-tuning), so a job usually holds for 3–5 cards and a quiet "Next N: drill · blurb" line marks each change. Two drills that share the Study shell must still feel like different jobs: different front, different payoff, not “hanzi → audio → English flip.”

- **Meet** (teach): sound → character → meaning. Not a graded flip.
- **Meaning** (recall): silent hanzi. Audio is a hint, never autoplay.
- **Ear** (word listening): hear, then **choose the English**. No flip-to-gloss.
- **Say**: English on the front.
- **Hand / Tones / Build / Grow**: already distinct interactions; keep them that way.

Do **not** route a new drill through the shared `<Reveal>` English block if a choice, trace, or produce is the honest climax.

## Two grading models — pick one, follow it exactly

Every Study card uses one of two established interaction patterns. Do not invent a third.

### A. Reveal-then-rate (self-assessed)
The learner thinks, taps to reveal the answer, then rates their own recall on the 4-button
SRS scale. Used for open recall where there's no single tappable answer:
`recall, reading, writing, production, char-meaning, cloze, radical-quiz, grammar`.
Word listening is model B (choose the meaning).

- Component signature `({ word, revealed })`. When `revealed` is true, render the answer block (usually the shared `<Reveal>`).
- The runner shows the four `RATINGS` (Again/Hard/Good/Easy → `var(--mn-danger/warn/tint/success)`) after reveal and calls `rateWord` on `skills[0]`, then `creditSecondarySkills` for any further `skills[]`. Good is blue (`--mn-tint`, learning) and Easy is green (`--mn-success`, trained) — same inventory language as Characters / Sounds, not “green = correct”.
- Do **not** add the mode to `SELF_GRADED_MODES`.

**Comes back in N days (`comeback.js`, read-only).** Each rating button shows the real next
interval for that grade under its label ("Got it · 3 days") — the tap advances at once, so the
consequence must show before the choice. The caption is `aria-hidden` (exposed as
`aria-description`) so the button's accessible name stays the grade. Self-graded MC cards get one
line above Continue once the pick is graded: `useGradedAdvance` reports the pick through
`ComebackContext`, `ContinueButton` renders it (pass `grade` explicitly when a card grades itself
without the hook, e.g. the writing quiz). Numbers come from `previewComebackDays`, which runs the
same `sm2UpdateTuned` + `SKILL_SRS_PARAMS` as `rateWord` without writing.

### B. Self-grading multiple choice
The learner taps an option; the card shows right/wrong colour and the revealed answer, then waits
for an explicit **Continue** (or Enter/Space on desktop) — it does **not** auto-advance on a timer.
Used when there's a checkable answer: `phonetics, antonym, synonym, measure-word, context,
collocation, word-family, char-disc, char-pick, radical-spot, component-build, listen-choice,
listening, dictation`.

- Component signature `({ word, onDone })`. Call `onDone(correct: boolean)`; the runner maps `correct ? 'good' : 'again'`.
- Build options in a `useMemo(() => …, [word.id])` so they're stable per word; return `null` when the word can't host the drill and fall back: `if (!built) return <RecallCard word={word} revealed />;`.
- Randomise option order; keep `Math.random()` **out of render** — do the coin-flip in the `useMemo` builder or a lazy `useState(() => …)` initializer (purity rule).
- **Use the shared `useGradedAdvance(onDone)` hook** — it returns `{ picked, choose, advance }`. On a pick call `choose(id, correct)` (ignores repeats, records the result); render the result colours off `picked`; then show `<ContinueButton onClick={advance} />` once `picked != null`. The hook wires Enter/Space → advance on desktop via `useAdvanceOnKey`. Do **not** reintroduce a `setTimeout(onDone, …)` auto-advance — slower readers need to see the revealed answer (see the `drill-self-paced-advance` rationale). A tile-assembly drill (component-build, dictation, sentence-builder, lookalike-match, assemble-word) is the same idea without the hook: hold a `result` state, `useAdvanceOnKey(result != null, () => onDone(result))`, and render `<ContinueButton>` when solved. Assembly is **tap-to-slot** (never the HTML5 Drag-and-Drop API — hostile to touch). Tap a rack tile then a slot (or slot first, then a tile); tap a filled slot to pop it back while unsolved; grade all-or-nothing when the last slot fills. **`lookalike-match`, `sentence-builder`, and `assemble-word` also support pointer drag** (grab a rack tile, ghost follows pointer, drop on an empty slot) as an additive path — keep tap working; use `setPointerCapture` + a ~8px move threshold + click-suppress after drag (see either card). Add the mode to `TILE_MODES` so the desktop hint bar advertises 1–9 place / Backspace undo, and fill `useTileKeys()` after the early return.
**Fixed-rack variant** (`tone-marks`): the "rack" can be a CONSTANT option set repeated under
every slot rather than a shuffled row of one-use tiles — each of the word's characters carries its
own copy of the four `TONE_ARROW` contour buttons. Same rules otherwise: tap to assign, tap the
same option again to take it back while unsolved, `useTileKeys` maps 1–N to the next unanswered
slot, and the card grades all-or-nothing when the last slot fills. Use this shape whenever the
answer is *one choice per unit of the word* rather than a permutation of shared tiles.
- Add the mode to `SELF_GRADED_MODES` in `Study.jsx`.

**Writing (`writing`) is A on desktop, B on touch.** The front never prints the glyph (or the
"Appears in" words): meaning + the traced syllable's pinyin only. Desktop/mouse: picture the
strokes → Show answer → stroke animation → self-rate. Coarse pointer: the hanzi-writer quiz on a
blank canvas IS the prompt; `gradeWritingQuiz` (`writingQuiz.js`) maps 0 mistakes → good, 1–3 →
hard, a hint ("Show me", or hanzi-writer's own hint after 3 misses on one stroke) or 4+ → again,
then Continue. The runner treats that card as card-owned advance (`writingQuiz` in Study.jsx); if
the stroke data fails to load (CDN) the card calls `onQuizUnavailable` and that card falls back to
reveal-then-rate with the plain glyph on reveal.

**Quick check (`meet-check`)** is an internal model-B mode with no `DRILLS` row (like
`bloom-taste`): `withMeetChecks` (`meetCheck.js`) slots a 3-option meaning check after every 2–3
words TAUGHT in a session, on the earliest word of that chunk. A correct pick is a normal `good`
recall rep; a miss writes no SRS lapse (`gradeWritesSrs`) — the word stays met-but-ungraded and
leads next session. It owns its advance via an explicit `mode === MEET_CHECK_MODE` check in the
runner, not `SELF_GRADED_MODES` (that set is registry-only).

**Next-word chain (`word-chain`)** is still model B, stretched across one card.
A word appears, the line shifts right, and three continuations fade in. Only one
fits. A correct tap locks that word and the camera moves again until the
sentence is finished. A miss holds on Continue, then keeps the real word so the
sentence still completes. Grade once, at the end (`onDone(no misses)`). The
chains are a curated bank (`wordChainBank.js`), not a runtime grammar guess.
`focusAt: 0` opens it in All drills immediately; a high `unlockAt` keeps it out
of early Smart Mix. A focused launch plays each chain once.

The shared **option button** look (copy it, don't restyle) — **every** MC drill including
standalone Tone Gym: `padding:'14px 16px'`, `borderRadius:14`,
`background:'var(--mn-surface-2)'`, `border:'2px solid transparent'` → on result, border becomes
`var(--mn-success)`/`var(--mn-danger)` and bg `color-mix(in oklab, var(--mn-success|danger) 14%, var(--mn-surface-2))`,
with `transition:'border-color 200ms ease, background 200ms ease'`.

Also apply the shared **feedback beat**: `className={optFeedbackClass(showCorrect, showWrong)}` on each
option button (spring pop + check badge on the correct tile, desaturating sink on the wrong pick —
keyframes live in `tokens.css` under `.mn-opt*`). The badge lands correctly only if the booleans keep
the shared shape: `showCorrect = picked != null && opt.correct` (correct tile reveals on ANY pick) and
`showWrong = picked === i && !opt.correct`. `useGradedAdvance` already fires the ~12ms `hapticTap()`
on grade — don't add per-drill haptics; if a haptics setting is ever added, gate it inside `hapticTap`.

**Keyboard number ↔ option (mandatory on desktop MC):** set `data-n={i + 1}` on each
`.mn-opt` button (1-based index matching keys `1`…`N`). tokens.css paints the chip via
`.mn-app.is-desktop .mn-opt[data-n]::before` — mobile stays clean. Wire `1`–`9` keydown to
`options[i]`. **Do not** bake `1 ·` into the label text; **do not** skip `data-n` on
standalone drills because they have their own file.

**Audio keys match on-screen speakers (mandatory):** desktop Q/W (word / slow word) and
E/R (sentence / slow sentence) are gated by `wordOnScreen` / `sentenceOnScreen` in
`Study.jsx` — same helpers drive the KbdBar chips and the key handler. If a card shows a
play or Slow control on the **front** (listen-sentence, sentence-shadow, number-time,
phonetics, …), that subject must be in the matching **ALWAYS** set so chips/keys work
before reveal. Putting an audio-prompt drill in ON_REVEAL leaves replay dead while the
learner is still listening — unjustified misalignment. Register playback via
`useCardAudio`; do not invent per-drill shortcut captions.

**Feedback that teaches (mandatory, `FeedbackLines.jsx`):** one calm line under the answer.
A wrong pick on an English-gloss MCQ (Word listening, In context, Quick check) renders
`<PickedMeaningNote word={pickedFoil.word}>` ("You picked 同学 tóngxué = classmate") — build foils
with `fillMeaningDistractors(word, { withWords: true })` so each option carries its vocab entry
(this also feeds `confusedWithId`). Every tone / sound discrimination answer (Tone match, Which
word), right or wrong, renders `<ContrastLine a b playA playB>` — `soundContrast` names the
difference (tones / first sound / vowel sound) and both readings replay; a reading with no honest
audio (an unbaked tone foil) is plain text.

**Real word vs sound only (syllable options, `toneGymWords.js`):** When options are bare
syllables (Tone gym tone/sound rounds), every tile must say whether it is a word. A syllable
with no app-bank (HSK 0–3) word gets a calm dashed **"sound only"** tag (`t('sound only')` →
"solo sonido"), shown from the start since it can't spoil a listening question; the intro
curtain says once that some syllables are just sounds. Real-word tiles show their own
hanzi + short gloss **inside the tile** after the pick (learner-known meaning first). The
lookup is a generated static map (`src/constants/toneGymWords.json`, via
`scripts/generate-tone-gym-words.mjs` — re-run after vocab edits; a test fails if it drifts),
never a runtime guess and never an invented meaning.

**Reveal mapping (mandatory):** a revealed answer/meaning is rendered ON the option it belongs
to, never as a detached line under the list. The heard/correct tile carries a small
"You heard" label and the wrong pick "Your pick" (colour + text, not colour alone). For
pattern options (tone pairs), only the heard tile carries the word; foils are patterns.

**Option / foil translations (mandatory when meaning is shown):** After grade (or on
reveal), every option that shows a character or word should show an English gloss when
we display meaning — **including non-HSK look-alike foils and components**. Do not leave
a bare hanzi with only pinyin when the correct option has a translation. Resolve via
`charEnglish` / `getConfusablesForWord` in `confusables.js` (vocab → frequency map →
radical meaning → curated confusable glosses), not by silently dropping `english`.

### Multi-candidate acceptance (more than one right answer)

Some drills have genuinely more than one correct answer — Chinese word order is flexible in
places, so *both* 他每天下午在图书馆学习。and 每天下午他在图书馆学习。are right. `sentence-builder` is
the first drill to grade this way, and any future drill with the same shape must follow the same
three rules (see `gradeSentenceBuilder` / `altOrdersFor` / `sentenceBuilderSample` in `Study.jsx`):

1. **Acceptance is a lookup against reviewed data, never a runtime heuristic.** Alternates live in
   offline-generated, human-reviewed static data (`src/constants/sentenceAltOrders.json`, keyed by
   the exact `zh` string, valued as tile arrays). The app only ever looks them up. A live "is this
   reordering also grammatical?" rule is not acceptable: it would sometimes credit a genuinely
   ungrammatical answer (fronting the duration complement in 我们放假三天。, splitting the single NP
   subject 这个星期), and a wrong "Correct!" teaches bad grammar. Runtime stays a dumb, auditable
   lookup. Key by content (`zh`), not by index — index keys **fail open** (reorder the array and
   one sentence inherits another's alternates); content keys **fail closed** (edit the text and the
   entry orphans, grading silently reverts to strict).
2. **Guard the data at the point of use — fail closed.** Before trusting a stored candidate, verify
   it's an exact multiset-permutation of the options this render actually produced, and discard any
   that isn't. That keeps drift between the generator's tokenization and `segmentSentence` (or a bad
   data entry) from grading the learner against choices they never had.
3. **Tint against the CLOSEST candidate, and say which one matched.** The per-position
   "wrong" mask is computed against whichever accepted candidate has the fewest mismatches, so a
   near-miss on a valid alternate flags two tiles rather than five. The canonical answer wins ties,
   so a drill with no alternates behaves exactly as before. The grader returns
   `matched: 'canonical' | 'alternate' | null` and the card branches on it: an alternate match reads
   **"That order is also correct"**, then still shows the canonical form under a **"More natural:"**
   label — the pinyin, translation and audio are bound to the canonical string and cannot be
   re-rendered in the learner's order, so the debrief must keep teaching it.

Keep the extra accepted-orders argument **optional with an empty-array default** so existing
call sites and tests keep the strict behaviour untouched.

## Renderability gating (every drill is conditional)

Most words can't host most drills (no antonym, no measure word, no curated radical…). Each drill
needs a small **pure gate helper** at the top of `Study.jsx` that returns the data it needs or
`null`/`[]` when the word can't host it (e.g. `antonymsFor`, `clozeSample`, `measureWordKeys`,
`buildWordParts`). Then:

1. Add a branch to **`canRenderStudyMode(w, mode, studiedSet)`** (and thus the runner's
   `canRenderMode`) so the pool never serves a word the card can't render.
2. In the card, defensively fall back (`if (!built) return <RecallCard … />`) — pool filtering should prevent it, but cards must never crash on a bad word.

A drill that can render for almost every content word (recall, listening) returns `true` for those
modes. **Production / L1→Chinese modes do NOT** — they also require `canPromptFromEnglish(w)`
(see below).

## L1 → Chinese drills (native tongue → produce Chinese)

Some drills start from English and ask for Chinese. Today:

| Mode | Prompt | Response |
|---|---|---|
| `production` | English | Speak Chinese |
| `recall-produce` | “Say *X* in Chinese” | Self-check hanzi |
| `char-pick` | English | Tap the right hanzi (no pinyin cue) |
| `assemble-word` | English | Build multi-char word from character tiles |

**Optional typed pinyin** (`TypedPinyin.jsx` + pure `typedPinyin.js`): `recall-produce` offers a
box on the front; `production` shows the same box only when speech recognition is unavailable.
Self-grading stays the default. A typed answer grades the card: exact → good, right syllables with
a tone off → hard (the verdict shows which tone), else → again; the runner hands that card's footer
to Continue (`typedAt`). Accepts marks, numbers, `v`/`u:` for ü, any spacing/case.

They are listed in `L1_PRODUCE_STUDY_MODES` and share one gate: **`canPromptFromEnglish(word)`**
in `Study.jsx`. `canRenderStudyMode` rejects any of those modes when the gate fails.

### Why the gate exists

Many HSK entries have English that is a **meta-description**, not a speakable cue:

- `本` → “measure word for books”
- `吗` → “question particle”
- `子` → “noun suffix”
- `了` → “(past tense)”
- `第` → “(ordinal prefix)”

“Say **measure word for books** in Chinese” is broken. Those glosses are fine for Library /
hanzi→meaning **recall**; they must not feed L1→Chinese prompts.

### Gate rules (`canPromptFromEnglish`)

Return **false** when any of:

1. Missing / blank `english`
2. `type` is `measure word` or `particle`
3. Gloss is a pure parenthetical note: `/^\([^)]+\)$/` (e.g. `(past tense)`)
4. Gloss matches meta patterns: measure word, MW:, particle, suffix, prefix, classifier,
   aspect marker, ordinal/plural/adverbial marker, etc. (see `L1_META_GLOSS_RE`)

Return **true** for ordinary content glosses, including short disambiguation parentheticals
(`to play (ball)`).

### Where meta words go instead

| Kind | Prefer |
|---|---|
| Measure words | `measure-word` (noun → classifier) |
| Particles / 了过着 | `grammar` when curated; else hanzi→meaning `recall` |
| Suffixes / prefixes | `recall` / `char-meaning` (recognition) |

Do **not** invent a fake English “translation” just to force them into L1 produce.
Do **not** add a parallel `producePrompt` field unless product later demands it — the gate is enough.

### Adding a new L1→Chinese drill

1. Add its `mode` to **`L1_PRODUCE_STUDY_MODES`** (Study.jsx) so the shared gate applies.
2. Prefer boosting it in Smart Mix via `L1_PRODUCE_MODES` in `modeMix.js` (not `SPECIALTY_MODES`).
3. Gate audio that would speak the answer (`AUDIO_ALWAYS_GATED_MODES` or reveal-gated).
4. Never show pinyin on the **front** of a meaning→hanzi card (pinyin after grade is fine).
5. Add cases to `canPromptFromEnglish.test.js` if you introduce a new failure shape.
6. Document the mode in the table above.

When designing the prompt copy: “Say *friend* in Chinese” / “Build the Chinese for this meaning”
— never “Say *question particle* in Chinese.” If the only honest gloss is meta, the word
must fail `canPromptFromEnglish` and use another drill.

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
- **Resolve the pick in a named, exported helper — never inline it in the card.** `clozeSample`,
  `wordExampleSentence`, `readingSample`, `listenSentenceSample`, `sentenceShadowSample`,
  `speedReadingSample`, `sentenceBuilderSample` are all pure `(word, studiedIds) → sample`
  functions that the gate, the card and the runner call *identically*. A pick buried inside a
  card's `useMemo` has no callable answer to "which sentence did that card show?", which is
  precisely how the Final trial ended up replaying a line from card 4. If you add a
  sentence-bearing mode, export its resolver and add it to **`sessionShownSentenceZh`**
  (Study.jsx) — that walks the finished pool, calls each mode's resolver, and hands the resulting
  `Set<zh>` to `buildSentenceDiscovery(pool, studiedIds, { excludeZh })` so the Smart Mix finale
  never re-serves a sentence the session already showed. Modes that display no sentence
  contribute nothing and need no entry.

## The shared shell around your card (don't re-invent it)

Your card component only ever renders `cardBody`. Everything around it — the surface,
the reserved height, the action footer, the shortcut bar — belongs to the runner and is
already handled. Two things to know so you don't fight it:

- **The desktop card panel (`.mn-drill-slot`, tokens.css).** On desktop the card is a
  **fixed-size panel, top-anchored** — both the slot and `.mn-card-lg` inside it carry the
  same reserved, viewport-derived height (`--mn-drill-slot-h`, capped ~380px so short fronts
  aren't a cavern), and your `cardBody` flows from the panel's top down. Two things stay
  nailed in place as a result: the action footer (it starts at the slot's bottom edge) *and*
  the card's own top edge plus the hanzi right under it. A reveal fills more of the same
  panel; a shorter word fills less. Measured: 0px of hanzi movement front→revealed and
  word→word across recall, phonetics and intro cards.
  The card is **not** centred in the reserve — that was the previous design and it traded a
  stable footer for a headline that moved ~114px on a single recall reveal. If you're tempted
  to re-centre something, don't; anchor it.
  **Practical consequence: keep a card's revealed height within the reserve.** A card that
  blows past it still renders and still holds its hanzi still (it grows downward from the
  fixed top), but it pushes the footer — the thing the frame exists to prevent. Check your
  card against the reserve before shipping rather than assuming the panel covers you.
  A little empty space under a short front is OK (dialog padding); do not "fill" it with
  decoration, and do not set heights on your card: the reserve is shell-level.
  **HanziHero** owns size classes from grapheme count and reserves speaking-wash padding so
  autoplay never flickers the glyph size. Pass optional extras via `className`; don't hand-roll
  `mn-hanzi-hero-N`.
  Mobile's slot carries no reserved height (`min-height: auto`) and its card still shrink-wraps;
  the footer sits under the card with a *capped* gap (not a full-stage cavern).
- **Desktop pointer + keyboard affordances are shell-level.** `.mn-cta` (CTA), `.mn-cta-tonal
  .mn-rate-btn` (the SRS rating grid) and `.mn-opt` (option tiles) all get a hover lift behind
  `@media (hover: hover) and (pointer: fine)`, and the shortcut hints render as one quiet strip
  (`<KbdBar>` → `.mn-kbd-bar`). Press physics come from `.mn-cta:active` / `.mn-opt*` keyframes.
  **Never write `transform` into an option or rating button's inline style** — an inline transform
  outranks every stylesheet rule and permanently kills the hover/press treatment for that element.

## Shared shell elements (mandatory — every drill surface)

These primitives are **not optional** for Study cards *or* standalone drills (Tone Gym,
Bloom, Notebook, Sentence Discovery finales, etc.). Non-drill-specific design changes
apply to **all** of them — do not treat Tone Gym as a separate visual family. Inventing a
one-off caption or baking key digits into button labels is a regression.

| Element | Where | Rule |
|---|---|---|
| `<DrillIntroCurtain>` | Focused drill start | Shiny onboard screen (title = drill label, sub = blurb, glyph, skill tint). **Confirm** dismiss (Tap/Space) — not optional for picker / Today / standalone launches. Smart Mix skips it. |
| `<SessionCrest>` | Session top | Close · ink ticks · "n of total". Mandatory shared chrome — do not hand-roll a chevron + bar + `3 / 12`. |
| `<DrillHeading label note color />` | Card top | Every drill opens with this. |
| `<KbdBar>` + `<Kbd active>` | Desktop, under actions | Only way to show shortcuts. Import from `src/minimal/keyboard/`. |
| `usePressedKeyFlash()` | Desktop key handler | Flash the matching chip on keydown (~140 ms). |
| `useAdvanceOnKey` / `useGradedAdvance` | Self-graded MC | Enter/Space advance after grade — don't invent timers. |
| `.mn-cta` / `.mn-opt` + `optFeedbackClass` | Actions / options | Shared look + feedback beat. |

**Drill intro curtain:** When a drill is launched *separately* (`focusDrill`, skill focus, weak/refresh, single word, or standalone Tone Gym / Bloom / Notebook), Study (or the standalone surface) shows `<DrillIntroCurtain dismiss="confirm">` so the learner sees **what** they’re training before the first card. Copy comes from the `DRILLS` entry (`label` / `blurb` / `glyph` / `drillSkillColor`). Tint via `--mn-curtain-tint`. Sentence Discovery’s Final trial reuses the same visual language and is also **confirm-only** (tap / Space / click — no auto-hold timer). Never invent a one-off splash for a new drill.

**Keyboard hint strip placement:** `<KbdBar>` sits **under** the drill card / action footer (Study runner shell, Final trial stage), never inside `.mn-card-lg` content.

**Keyboard hint strip — do / don't:**
- **Do** render `<KbdBar>` with `<Kbd active={pressedKey === 'space'}>Space</Kbd> reveal` chips.
- **Do** keep CTA labels plain ("Show meaning", "Missed", "Got it") — keys live in the strip only.
- **Don't** write loose caption text like `Space reveal · Q replay`.
- **Don't** prefix buttons with `1 ·` / `2 ·`.
- Standalone surfaces outside the Study runner still use the same `Kbd` / `KbdBar` / flash hook.

## Heading, colour, typography conventions

- **Every card opens with `<DrillHeading label note color />`** — the coloured drill name plus one short, concrete, plain-spoken instruction line. "Trace the character stroke by stroke", never "Reproduce the glyph's stroke sequence."
- **Colour by skill.** Use the primary skill's tint everywhere the card is themed: `var(--mn-skill-recall | reading | listening | phonetics | writing | production)`. Reading-family variants (opposites, cloze, in-context, word-family, look-alikes, grammar) all use `--mn-skill-reading`. Tinted fills are always `color-mix(in oklab, <tint> 12–14%, transparent | var(--mn-surface-2))` — never a hard-coded hex.
- **Typography classes** (from the minimal design system): `mn-hanzi` / `mn-hanzi-hero` for Chinese, `mn-mono` for pinyin, `mn-title-2/3`, `mn-body`, `mn-caption`, `mn-eyebrow`, `mn-pill`, `mn-cta`. Reuse them; don't introduce ad-hoc font sizing where a class exists. (Honour the readability standard: ≥12px, decorative serif only ≥16px. On `.mn-stage` / `.mn-discover-shell`, captions render at 13px for arm’s-length reading.)
- **Audio is tappable.** Hanzi and pinyin call `speak(word.hanzi)` on tap; use the shared `<SpeakerGlyph>`. Listening/phonetics auto-play once on mount (guarded by a `playedRef`).
- **Scope: HSK 1–3 only.** Vocab is pre-filtered to `hsk 1..3`; don't design a drill that assumes higher levels.

## Wiring checklist (adding a `launch:'study'` drill)

This is the exhaustive recipe for a new Study card. Follow it in order; skip nothing
that applies. The **drill-designer** owns logic/gates/registry; **frontend-engineer**
pairs on card visuals/tokens.

### A. Design decisions (before code)

1. **Grading model** — A (reveal-then-rate) or B (self-graded MC / tiles). No third model.
2. **Primary skill** — `skills[0]` must match what `modeToSkill(mode)` will return.
3. **Secondary skills** — only if the drill *genuinely* trains them (soft credit).
4. **Direction** — Chinese→meaning, audio→X, or **L1→Chinese**? If L1→Chinese, you
   must use `canPromptFromEnglish` (add mode to `L1_PRODUCE_STUDY_MODES`).
5. **Render gate** — which words can host it? Write the pure helper that returns data or null.
6. **Unlock place** — interim `unlockAt` in value order (see **drill-unlock-ladder**).
   Hand-tune strictly increasing milestones; do **not** run
   `scripts/compute-drill-ladder.mjs --write` (obsolete quadratic — see `drills.js` header).
7. **Label / blurb / glyph** — plain noun phrase; imperative blurb; one hanzi glyph.

### B. `src/minimal/Study.jsx`

1. Add the **gate helper** (pure, returns data or null). Export it if tests need it.
2. Branch **`canRenderStudyMode(w, mode, studiedSet)`** (picker + pool share this).
3. If L1→Chinese: add `mode` to **`L1_PRODUCE_STUDY_MODES`** (gate runs automatically).
4. Write the **card** (in Study.jsx or `drillCards.jsx` for reusable MC/tiles).
5. Register in the **render switch** (`mode === 'x' ? cardBody = <XCard … />`).
6. **`MODE_LABEL`** — `{ eyebrow, tint }` with the primary skill CSS var.
7. **`modeToSkill(mode)`** — must equal registry `skills[0]`.
8. If self-grading: **`SELF_GRADED_MODES`**. If tile assembly: **`TILE_MODES`**.
9. Audio spoiler: **`AUDIO_REVEAL_GATED_MODES`** or **`AUDIO_ALWAYS_GATED_MODES`** as needed.
10. Hint presence: **`WORD_*` / `SENTENCE_*` / `slowSubject`** sets if R/E/S apply.
11. Protect Smart Mix injects (writing / phonetics / grammar) from overwriting this mode
    when the L1/produce card should stick (see existing `recall-produce` guards).

### C. `src/minimal/drills.js`

12. Add the **`DRILLS`** entry (`id`, `label`, `blurb`, `skills`, `launch:'study'`,
    `mode`, `status:'live'`, `unlockAt`, `glyph`). Unique `id` + `mode`.
13. Keep non-zero `unlockAt` values **strictly increasing** across the registry.
14. Update **`LAST_UNLOCK`** only if this drill is the new ceiling.

### D. Smart Mix / picker (as needed)

15. `modeMix.js` — specialty vs L1-boost (`L1_PRODUCE_MODES`) vs baseline.
16. `drillContentReady.js` — usually automatic via `canRenderStudyMode`.
17. Optional `requiresReady` + `readyHint` for data prerequisites (number-time pattern).

### E. Tests & verify

18. `drills.test.js` — ladder / `modeToSkill` / self-graded invariants stay green.
19. Unit tests for the **gate helper** and any grading pure functions.
20. If L1→Chinese: extend **`canPromptFromEnglish.test.js`**.
21. Hint/audio regressions: `Study.hint-presence.test.jsx`, `Study.audio-gate.test.jsx`.
22. `npx vitest run src/minimal/drills.test.js` (+ your new tests).
23. Manual: focused launch from All drills → intro curtain → card grades → advances.

### F. Skills sync

24. Update **this file** if you added a convention, mode class, or grading pattern.
25. Unlock pacing notes → **drill-unlock-ladder**. Gloss rules → **translation-craft**.

A standalone (`launch:'bloom'` / Tone Gym / Notebook) drill skips most of B: own screen,
Home/palette route, `mode:null`, usually `unlockAt:0`, still gets a `DRILLS` row + intro
curtain. **It does not skip shared chrome** (option `data-n`, `optFeedbackClass`, heading,
KbdBar patterns, feedback beat) — only Study runner wiring.

## Refining an existing drill

When polishing, preserve: the grading model (don't flip A↔B without updating `SELF_GRADED_MODES` + `modeToSkill`), the option-button look, the heading pattern, and the gate. Distractor quality is the usual lever — prefer same word-type and same character-length foils, and exclude anything that's *also* a correct answer or that leaks the answer by shared characters (see `SynonymCard` for the canonical overlap-hiding logic).

### Distractor rule: what the OPTIONS render decides the filter

The shared smart-distractor bank (`semanticDistractors.json` via `bankDistractors`
in `src/utils/srs.js`) is **infrastructure shared across drill types**, so a foil
that's right for one drill is wrong for another. The dividing line is *what the
option buttons actually display*:

| Options render as… | Wants component-overlap foils? | Drills |
|---|---|---|
| **English glosses** (meaning comprehension) | **No** | `context` (InContextCard), bonus-batch `context`, mock-exam `pick-meaning` |
| **Bare hanzi** (writing / recognition) | **Yes — deliberately** | `char-pick` (PickCharacterCard), mock-exam `cloze` / `pick-character` |

"Component overlap" = one word's hanzi is a proper substring of the other's
(什么 and 干 are both inside 干什么; 听 inside 听到; 来 inside 来到). Use the shared
predicate **`isComponentOverlap(a, b)`** (exported from `srs.js`).

- For a **meaning** drill, such a foil isn't meaningfully wrong: the component's
  gloss is by construction a piece of the compound's own meaning. The reported bug
  was 干什么 "do what" offered against 什么 "what" and 干 "to do (colloquial)" —
  three ways of saying the same thing. Opt in with `bankDistractors(..., {
  excludeComponentsOf: word.hanzi })` **and** apply `isComponentOverlap` to the
  card's own random/same-type fallback pool, or the fallback re-introduces the foil.
- For a **writing** drill, that overlap is the point — it forces the learner to read
  the whole written word instead of recognising one character. Never filter it there.

**Never change `bankDistractors`' default (unparameterised) behaviour** to add a
meaning-side filter: the writing callers depend on the unfiltered draw. Both flags
(`excludeComponentsOf` in `srs.js`, `meaningFoils` in `mockExam.js`'s `wordFoils`)
are opt-in for exactly that reason. Filtering never starves a card — shortfalls fall
through to the existing fallback fill, which is guarded by the same predicate.
Contract tests: `src/utils/bankDistractors.test.js`,
`src/minimal/InContextCard.component-foils.test.jsx`.

### Meaning options must be clearly distinguishable (`meaningFoils.js`)

Every MC whose options render as English glosses runs **every pair on the card**
(answer + foils, foils among themselves) through the one shared rule in
`src/minimal/meaningFoils.js` — `isAmbiguousMeaningFoil(a, b)` / `clashesWithAny(shown, candidate)`.
Two glosses clash when they:

1. share a near-synonym family (`NEAR_SYNONYM_GROUPS`: glad/happy, already/long since,
   a bit/a little; phrase members like `long ago` match a run of words);
2. are word-subsets of each other (eat / eat a meal); or
3. are short (≤ `SHORT_GLOSS_MAX_CONTENT` content words) and share a content word
   (long time / long ago, older brother / older sister, go out / go back). Parenthetical
   qualifiers, light verbs (get/make/take), pronouns, question words and meta frames
   ("measure word for …") don't count as content.
   **Opposites are exempt:** when the words two glosses differ by are opposites (east / west
   side, older / younger sister, gold / silver medal, last / next time) they are clear, good
   discrimination and pass. `areOppositeWords` = the differing gloss words of `ANTONYM_MAP`
   pairs plus `EXPLICIT_OPPOSITES` (directions/sides, comparatives/ranks, before/after).
   Families and the subset rule are never exempted.

Call sites: `fillMeaningDistractors` (Word listening, In context), mock-exam
`wordFoils(..., { meaningFoils: true })` (on the displayed primary gloss),
`PlacementCheck` `foilsFor`. Pick-the-character uses the same families via
`isNearSynonymGloss`. Profiles are cached per gloss string, so keep the rule a cheap
lookup — never a per-card scan of the vocabulary. Contrast drills (look-alikes,
confusables, collocation, register) are exempt. Tests: `meaningFoils.test.js`.

### Measure words lean specific (`measureWordPick.js`)

About 60% of countable nouns are 个-only, so a uniform draw makes 个 the answer most of the time.
The drill (and mock exam) therefore asks the **first specific classifier** when a noun also takes
个 (老师 → 位), and keeps 个 and every other accepted key out of the options, so exactly one option is correct.
Foils come from the answer's neighbour family (张/条/块…, 本/篇/封…), with 个 as a foil only sometimes.
Focused sessions use `selectMeasureWordSession`: specific nouns in SRS order, with 个-answer nouns capped at about 20%
that fill only when specific nouns run out. Smart Mix and skill blends keep measure-word as a candidate for a
个 noun with `MW_GE_MIX_KEEP_P`. Endless runs thin 个 candidates. Tests: `measureWordPick.test.js`.

## Keep this skill updated

This skill must track the real conventions as the drills evolve — that's its whole point.
**Whenever you add a new drill, change a grading pattern, introduce a new shared card primitive,
or establish a new visual convention, update this file in the same change.** Concretely:
- New interaction model beyond A/B → document it here, don't let it become undocumented drift.
- New shared helper/component (a new `Reveal`-like primitive, a new option style) → name it here.
- Changed lists (`SELF_GRADED_MODES`, `modeToSkill`, `MODE_LABEL`) → this skill references their *roles*, not exhaustive contents, but fix anything that's now wrong.
- If a convention here is contradicted by what the code actually does, the **code wins** — correct the skill.

## Files

- `src/minimal/Study.jsx` — gate helpers (`canPromptFromEnglish`, `canRenderStudyMode`, …),
  card components / imports, render switch, `MODE_LABEL`, `modeToSkill`,
  `SELF_GRADED_MODES`, `L1_PRODUCE_STUDY_MODES`, `RATINGS`, shared `Reveal`/`SpeakerGlyph`.
- `src/minimal/drillCards.jsx` — reusable self-graded MC / tile cards (`optFeedbackClass`, `data-n`).
- `src/minimal/ToneGym.jsx` — standalone phonetics drill; same MC option chrome as Study.
- `src/minimal/drills.js` — the `DRILLS` registry and unlock-state helpers.
- `src/minimal/modeMix.js` — Smart Mix weights (incl. `L1_PRODUCE_MODES`).
- `src/minimal/SessionCrest.jsx` — shared session toolbar (close, ticks, count).
- `src/minimal/DrillHeading.jsx` — the mandatory card-opening heading.
- `src/minimal/keyboard/Kbd.jsx` — keycap chip (`active` press flash).
- `src/minimal/keyboard/KbdBar.jsx` — desktop shortcut strip (`.mn-kbd-bar`).
- `src/minimal/keyboard/usePressedKeyFlash.js` — ~140 ms press-id for lighting chips.
- `src/minimal/DrillIntroCurtain.jsx` — shared shiny start / finale curtain.
- `src/minimal/drills.test.js` / `canPromptFromEnglish.test.js` — invariants to keep green.

## Related

- **drill-unlock-ladder** — *when* each drill unlocks (the `unlockAt` curve). This skill owns *how* a drill is built; that one owns *when* it appears.
- **srs-tuning** — how a grade feeds the spaced-repetition scheduler (the skill `modeToSkill` rates into).
- **translation-craft** — how vocabulary `english` glosses are written; L1→Chinese drills
  depend on speakable cues (meta glosses are gated, not forced into fake translations).
