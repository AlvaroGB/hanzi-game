---
name: srs-tuning
description: "How the Hanzi Samurai spaced repetition system works and how to tune its parameters. Use this skill whenever modifying SRS intervals, ease factors, skill parameters, session composition logic, or the Visions Smart Mix algorithm. Also use when debugging review scheduling issues, understanding why certain cards appear or don't appear, working with the six skill dimensions (recall, recognition, listening, production, phonetics, writing), or adjusting the balance between skill types in study sessions."
---

# SRS Parameter Tuning for Hanzi Samurai

## What this skill covers

Hanzi Samurai uses a multi-dimensional SM-2 spaced repetition system (`src/utils/srs.js`). Each vocabulary meaning is tracked across six independent skill dimensions, each with its own SM-2 card. This skill documents the algorithm, its parameters, and the rationale behind the current tuning.

## The six skill dimensions

Each meaning has six independently tracked skills:

| Skill | What it tests | Example exercise |
|-------|--------------|-----------------|
| **recall** | See English → produce Chinese | "What's 'to eat' in Chinese?" → 吃 |
| **recognition** | See Chinese → identify English meaning | See 吃 → select "to eat" |
| **listening** | Hear audio → identify the word | Hear pronunciation → select 吃 |
| **production** | Produce the word in context | Fill-in-the-blank, sentence completion |
| **phonetics** | Identify tones and pinyin | Tone pair drills, pinyin matching |
| **writing** | Write the character by hand | Stroke-order drawing with hanzi-writer |

These six skills reflect genuine cognitive distinctions. Recognizing a character when you see it is much easier than recalling it from memory, and both are different from hearing it spoken. The SRS tracks them independently because progress on one doesn't necessarily transfer to another.

## SM-2 algorithm (per-skill tuning)

The base algorithm is SM-2 with per-skill parameter tuning. The core update function is `sm2UpdateTuned()`:

### Quality scores
- **5**: Perfect, instant recall
- **4**: Correct with some hesitation
- **3**: Barely correct (hard recall) — interval resets to 1 day
- **2**: Wrong but close
- **1**: Wrong
- **0**: Complete blank

Scores below 3 reset the card (repetitions → 0, interval → 0).

### Per-skill parameters

```javascript
SKILL_PARAMS = {
  recall:      { initialIntervals: [1, 3], easeFloor: 1.3, easeBonus: 0 },
  recognition: { initialIntervals: [1, 6], easeFloor: 1.5, easeBonus: 0.15 },
  listening:   { initialIntervals: [1, 4], easeFloor: 1.3, easeBonus: 0.05 },
  production:  { initialIntervals: [1, 2], easeFloor: 1.2, easeBonus: -0.05 },
  phonetics:   { initialIntervals: [1, 3], easeFloor: 1.3, easeBonus: 0.05 },
  writing:     { initialIntervals: [1, 2], easeFloor: 1.2, easeBonus: -0.05 },
};
```

**What each parameter does:**

- `initialIntervals`: Days between the first and second successful review. Recognition gets `[1, 6]` because visual recognition decays slower than active recall — there's strong cognitive science backing this. Production and writing get `[1, 2]` because active output skills are fragile early on.

- `easeFloor`: Minimum ease factor the card can reach. Recognition has a higher floor (1.5) because even struggling cards shouldn't decay to very short intervals — the learner likely recognizes the character even if slowly. Production/writing have a lower floor (1.2) because these skills genuinely can be near-zero.

- `easeBonus`: Added to the ease factor update on each successful review. Recognition gets +0.15 (intervals grow faster because recognition is more stable). Production/writing get -0.05 (intervals grow slower, keeping practice more frequent).

### Speed adjustment

Response time modifies quality scores:

```javascript
thresholds = {
  recall:      { fast: 3000ms, slow: 12000ms },
  recognition: { fast: 2000ms, slow:  8000ms },
  listening:   { fast: 4000ms, slow: 15000ms },
  production:  { fast: 4000ms, slow: 15000ms },
};
```

A fast correct answer bumps quality by +0.5 (capped at 5). A slow correct answer drops it by -0.5 (floored at 3). This tracks fluency, not just accuracy — a learner who takes 12 seconds to recall a word shouldn't be treated the same as one who answers in 2.

## Multi-meaning sibling sharing

For words with multiple meanings (same hanzi, different IDs), some skill updates are shared:

- **recognition**: Shared across ALL siblings. If you recognize 打 as "to hit", you can also see the character 打 for "to play" — the visual recognition is the same.
- **listening**: Shared across siblings with identical pinyin. If you hear dǎ, all meanings of 打 benefit. But polyphonic characters (different pinyin) are NOT shared.
- **phonetics**: Same as listening — shared across homophones.
- **recall** and **production**: NEVER shared. Recalling "to hit" vs "to play (ball)" are genuinely different tasks.
- **writing**: Excluded from sibling sharing; has its own bonus-card mechanism.

## Session composition (Visions Smart Mix)

The study session algorithm balances skill types using caps:

```javascript
CORE_RECALL_CAP      = 20   // Active recall always included
CORE_RECOGNITION_CAP = 15   // Recognition always included
CORE_LISTENING_CAP   = 12   // Listening always included
BONUS_PRIMARY_CAP    = 8    // Top bonus batch
BONUS_SECONDARY_CAP  = 6    // Second bonus batch
MIN_BONUS_ELIGIBLE   = 3    // Minimum cards to form a bonus batch
```

Core batches (recall, recognition, listening) always appear. Bonus batches are selected based on which skill dimension has the most overdue cards across the learner's vocabulary. This ensures production, phonetics, and writing get practice time proportional to need.

### Mini-batches (`batchMix.js`)

Smart Mix and blended skill sessions run in batches of one drill (3–5 cards, default 4), never the
same drill twice in a row as a batch. The batch's drill is chosen first (from the drills SRS
assigned to the remaining cards, scored by capacity), then filled: cards already on that drill →
cards whose drill trains the same skill and can render it (re-skinned, same track graded) →
only to reach 3, cards whose word is due on that skill too. Only modes in a re-skin family
(`FLEX_MODES`, or the tone pair phonetics/tone-marks) move; writing, grammar, register, nemesis
look-alikes etc. stay as injected. Teach cards are lifted out and placed between batches; quick
checks are added after. The runner shows "Next N: drill · blurb" in the beat slot on a batch's
first card. Measured: ~8 drill switches per 20 cards before, ~5–5.5 after.

### New-word order (tale-led, `taleOrder.js`)

Brand-new words are sorted for every learner by: curated starter list (list order) → the
closest locked tale's missing words (highest `knownShare`, then fewest missing; in the order the
tale uses them) → the rest at random. A newcomer with HSK 1–3 selected stays on HSK 1
(`keepNewcomerOnHsk1`: under 15 items studied or any HSK 1 starter still unmet). Endless uses
the same rank. `taleOrder.sim.test.js` pins the unlock cadence (HSK 1: first full tale at ~51
words studied, was ~365).

### Weakest skill detection

`getWeakestSkill()` calculates an overdue/strength score for each dimension and returns the most urgent one. This drives which bonus batches appear and which card shows up first for a given word.

Note: writing is intentionally excluded from `getWeakestSkill()` because it has its own dedicated bonus-card mechanism in the Visions system. Including it caused rendering conflicts where core-batch cards would land in a "writing" batch without the proper `_drillType` flag.

## The "struggling" detection

A word is flagged as "struggling" when ANY skill track has:
- `easeFactor < 1.5` AND
- `repetitions > 2`

This identifies words that have been seen multiple times but keep failing — not just new/unseen words. Struggling words get special treatment (recovery cards, adjusted scheduling).

## Tuning guidelines

When adjusting SRS parameters, keep these principles in mind:

**1. Changes affect all learners retroactively.** Parameter changes apply to the next review calculation, so existing cards will suddenly have different intervals. Small changes are safer than large ones.

**2. Test with the SRS test suite.** There are tests in the project (Vitest) that verify SRS behavior. Run them after any parameter change.

**3. Recognition should always be the most "generous" skill.** It's the easiest cognitive task and should have the longest intervals and highest ease floor. If recognition intervals are shorter than recall intervals, something is misconfigured.

**4. Production and writing should always be the most "demanding."** These active output skills need more frequent practice. If their intervals grow as fast as recognition, learners will forget how to produce words.

**5. Don't adjust speed thresholds without data.** The current thresholds were set based on typical interaction times in the game UI. Changing them without observing actual learner behavior risks penalizing normal response times.

**6. Context and confusable tracking are additive, not core.** The `context` and `confusedWith` fields on each entry track additional learning dimensions but don't directly affect SM-2 scheduling. They're used for card selection and exercise variety.
