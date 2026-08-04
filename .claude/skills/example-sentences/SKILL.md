---
name: example-sentences
description: "How to create high-quality Chinese example sentences for Hanzi Samurai vocabulary. Use this skill whenever adding example sentences to example-sentences.json, creating new vocabulary that needs sentences, reviewing sentence quality, or working with the Sentence Forge system. Also use when discussing sentence difficulty levels, pinyin formatting, or how sentences integrate with interactive exercises."
---

# Example Sentences for Hanzi Samurai

## What this skill covers

Example sentences live in `src/example-sentences.json` and serve three purposes: they appear in vocabulary review cards (Study drills draw from the pool with variety — see the `drill-design` skill's "Picking an example sentence" section), they're browsable in the Library meaning card's example cycler, and they feed the Sentence Forge system (fill-in-the-blank, word ordering, etc.).

**Target pool size: 5 sentences per meaning.** This isn't a minimum floor to clear once — it's the standing target for every meaning, existing or new. A 2026-07 expansion brought HSK1 to 5/meaning; HSK2 and HSK3 are being brought up to the same bar the same way. If you encounter a meaning below 5, that's the normal state mid-expansion, not a bug — see "Topping up an existing meaning" below for how to add the rest without redoing what's already there.

## Data structure

Each vocabulary **meaning** maps to an array of sentence objects. The key is the vocabulary entry's `id` from `src/hsk-vocabulary.json` — for single-meaning words that's just the hanzi (`"半年"`), but multi-meaning words use `"<hanzi>_<sense>"` (e.g. `"会_meet"`, `"会_can"`, `"会_will"` are three separate keys, three separate sentence pools). Always key by `id`, never assume the hanzi alone is unique.

```json
{
  "半年": [
    {
      "zh": "半年过去了。",
      "py": "Bàn nián guòqù le.",
      "en": "Half a year has passed.",
      "spanish": "Ha pasado medio año."
    },
    {
      "zh": "我学中文学了半年了。",
      "py": "Wǒ xué Zhōngwén xué le bàn nián le.",
      "en": "I've been studying Chinese for half a year.",
      "spanish": "Llevo medio año estudiando chino."
    }
  ]
}
```

Each sentence has four fields — `zh`, `py`, `en`, `spanish` — all required and all consistent with each other (see Translation Craft for the Spanish/English quality bar).

## How to write good example sentences

### The target learner

Hanzi Samurai covers HSK 1–3 (beginner to lower-intermediate). Sentences should use vocabulary and grammar appropriate to the word's HSK level. An HSK 1 word should have sentences a beginner can understand; an HSK 3 word can use more complex structures.

### Sentence design principles

**1. The target word must be essential, not decorative.**
The sentence should demonstrate a real use case for the word. The learner should come away understanding when and how to use it.

- Good: `我七点起床。` (起床 is the main action)
- Bad: `他说起床很重要。` (起床 is buried in reported speech — the sentence is really about 说)

**2. Keep sentences short and natural, scaled to level.**
Rough length bands: HSK1 ≈ 4–12 characters, HSK2 ≈ 4–14, HSK3 can run a little longer but should still feel like something a real person would say. Avoid textbook-sounding constructions that no native speaker would actually use.

- Good: `你每天几点起床？`
- Bad: `请问你通常每天早上几点钟起床呢？` (unnaturally formal and verbose)

**3. Use only vocabulary the learner is likely to know, and mind PROGRESSION within a level, not just the level ceiling.**
For HSK1 words: stick to HSK1 vocabulary and core function words (我, 你, 是, 有, 在, 的, 了, 吗, 呢, etc.) — don't reach for HSK2/3 grammar or vocabulary. For HSK2 words: HSK1+HSK2 vocabulary, and a bit more grammatical range is fine (complements, 了/过/着 aspect, 比 comparisons, simple 把/被 if natural) — but don't reach into HSK3. For HSK3 words: HSK1–3 vocabulary. The Sentence Forge tokenizer treats common function words as "always known" — see `CORE_FUNCTION_WORDS` in `src/constants/sentenceForge.js`. A small number of one-level-up words are unavoidable sometimes (a very common HSK2 word inside an HSK1 sentence) — keep this rare, not the default.

**4. Five sentences per meaning, genuinely varied and distinct — not just non-identical.**
Mix sentence shapes across the set: statement, yes/no question, wh-question, command/suggestion, A-not-A. Vary the surrounding vocabulary and situation too — five sentences that are all "我在 X 学习" with the noun swapped is not real variety. Each sentence should also be distinguishable from the OTHERS in the same meaning's pool (existing + new together), not just internally consistent on its own. This is what lets Study drills rotate through a pool without the learner just re-reading the same shape five times (see `drill-design`'s sentence-variety rotation, which relies on the pool actually being varied to be worth rotating through).

**5. Translation match is required, with one narrow exception.**
The way the target word is used in the sentence must match its `english`/`spanish` gloss in `hsk-vocabulary.json` — except when the gloss is itself a grammar reference that can't appear as ordinary sentence usage (a measure-word entry glossed "measure word for X", a particle glossed "(past tense)" or "(plural marker)"). For those, demonstrate the word's grammatical FUNCTION instead of trying to use the gloss text literally. If a gloss looks flatly wrong for how the word is actually used (this surfaces occasionally — mismatched English/Spanish glosses, a noun-typed entry that only works as a verb, a gloss that doesn't match the word's real register) — still write to the existing English gloss for consistency with the flashcard, but flag the mismatch in your report rather than silently inventing a different sense. That's a vocabulary-data fix, not a sentence-writing one.

**6. Tone: imaginative, not textbook — but still usable.**
Sentences may be original and a little playful; avoid rote "我是学生"-style filler that every textbook already has a hundred of. But don't overdo it either — a learner should be able to picture actually saying or hearing the sentence in real life. Balance originality against usefulness; when in doubt, err toward something a person would plausibly say.

**7. Keep the target word contiguous.**
Avoid separable-verb splits or potential-complement forms that break the target word into non-adjacent pieces (e.g. 请…假 instead of 请假, or a V-得/不-complement that interrupts a compound). The Sentence Forge tokenizer needs the target word to appear as one unbroken span in `zh` to build exercises from it — a correct but split usage silently loses the sentence from Forge eligibility.

### Pinyin formatting rules

Pinyin must follow standard rules with tone marks over vowels (not tone numbers):

- Use tone marks: `Wǒ xué Zhōngwén.` not `Wo3 xue2 Zhongwen.`
- Capitalize sentence beginnings and proper nouns: `Zhōngwén`, `Běijīng`
- Space between syllables following standard word boundaries: `bàn nián` not `bànnián` (in sentences, words are separated by spaces)
- Include punctuation: periods, question marks, commas matching the Chinese
- Neutral tone (轻声) is written without a tone mark: `de`, `le`, `ma`, `ne`, `ba`

Note: In the vocabulary JSON (`hsk-vocabulary.json`), pinyin for single words is written without spaces (`qǐchuáng`), but in example sentences, pinyin uses spaces between syllable groups following natural word boundaries.

### Common mistakes to avoid

- **Translationese**: Don't write a sentence in English and translate it. Think about what a Chinese speaker would naturally say.
- **Overloading**: Don't try to demonstrate multiple new words in one sentence. Each sentence should clearly showcase its target word.
- **Missing particles**: Chinese relies heavily on 了, 的, 吗, etc. Missing them makes sentences ungrammatical. Double-check particle usage.
- **Wrong measure words**: If a sentence includes a number + noun, make sure the measure word is correct (个 as the default is usually safe for HSK 1).

## How the Sentence Forge uses these sentences

The Sentence Forge (`src/constants/sentenceForge.js`) transforms sentences into exercises:

1. **Tokenization**: Each sentence is segmented into vocabulary-aligned tokens using dynamic programming. The tokenizer maximizes coverage of known vocabulary words and prefers longer matches.

2. **Exercise types**: Based on the tokenization, the Forge generates fill-in-the-blank, word ordering, and translation exercises that adapt to the learner's current vocabulary.

3. **Composability check**: A sentence is only eligible for exercises if the learner knows enough of its words. This is why sticking to level-appropriate vocabulary matters — a sentence full of unknown words can never become an exercise.

## Topping up an existing meaning to 5 sentences

Most "add sentences" work now is bringing an existing meaning up to the 5-sentence target, not writing from zero:

1. Read the meaning's current array in `src/example-sentences.json` (by `id`) — it may have 0, 2, or 4 sentences already.
2. `sentencesNeeded = 5 - existing.length` (0 if already ≥5 — leave it alone).
3. Write exactly that many NEW sentences, following the rules above. Use the existing sentences as a reference for what NOT to repeat (same shape, same surrounding vocabulary) — don't just check your new ones against each other.
4. **Preserve the existing sentences as-is; append the new ones after them.** Don't rewrite or reorder what's already there, even if you'd phrase it differently — a stray discrepancy between the existing pair and your new trio (see point 5 above, translation-match) is a signal to flag, not to silently "fix" by changing old data.
5. Verify before considering the meaning done: target hanzi appears contiguously in every `zh`; pinyin has tone marks and correct word-boundary spacing; no duplicate `zh` within the meaning's full 5-sentence set; every sentence's `en`/`spanish` actually matches how the word is used, not just a generic gloss restatement.

## Generating at scale (a whole HSK level at once)

When the task is "bring HSK*N* up to 5 sentences per meaning" — hundreds of meanings — the established pattern (used for HSK1, repeated for HSK2/HSK3) is:

1. **Split into parallel batches** of ~100–150 meanings each (one content-curator agent per batch), so no single pass has to hold hundreds of meanings' worth of context and quality doesn't degrade from fatigue.
2. **Each batch gets a manifest**: an array of `{ id, hanzi, pinyin, english, spanish, type, topics, transitivity, existingSentences, sentencesNeeded }` — everything needed to write and self-check that slice without re-deriving it from the source files.
3. **Each batch writes to its OWN scratch output file** (`{ id: [newSentence, ...] }`, new sentences only) — never edit `src/example-sentences.json` directly from a parallel batch. Multiple agents editing the same shared JSON file concurrently risk clobbering each other's writes; the safe pattern is scratch-out-then-merge.
4. **One final merge step** (a small Node script, not another agent) reads all batch outputs, appends each meaning's new sentences after its existing ones, and writes the single merged file. This is also where to catch structural problems: every manifest id covered exactly once, per-meaning count now reads 5, no batch introduced a duplicate `zh` against that meaning's existing sentences.
5. **Validate after merging**: `npm run index:sentence-vocab` (rebuilds the comprehensible-input coverage index new sentences need to be picked up by) and `npm run audit:translations` (gloss-vs-example consistency; expect this to hold steady or improve, not regress, since more sentences per meaning means more chances one matches the gloss).
6. **Run the test suite** (`npm test`) — existing tests should already be pool-length-agnostic (see `Study.sentence-variety.test.jsx`), so this is a regression check, not something you should need to update per batch.
