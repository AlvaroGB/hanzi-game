---
name: example-sentences
description: "How to create high-quality Chinese example sentences for Hanzi Samurai vocabulary. Use this skill whenever adding example sentences to example-sentences.json, creating new vocabulary that needs sentences, reviewing sentence quality, or working with the Sentence Forge system. Also use when discussing sentence difficulty levels, pinyin formatting, or how sentences integrate with interactive exercises."
---

# Example Sentences for Hanzi Samurai

## What this skill covers

The game has 5,192 example sentences across 2,458 vocabulary meanings, stored in `src/example-sentences.json`. These sentences serve two purposes: they appear in vocabulary review cards, and they feed into the Sentence Forge system which generates interactive exercises (fill-in-the-blank, word ordering, etc.).

## Data structure

Each vocabulary meaning maps to an array of sentence objects:

```json
{
  "半年": [
    {
      "zh": "半年过去了。",
      "py": "Bàn nián guòqù le.",
      "en": "Half a year has passed."
    },
    {
      "zh": "我学中文学了半年了。",
      "py": "Wǒ xué Zhōngwén xué le bàn nián le.",
      "en": "I've been studying Chinese for half a year."
    }
  ]
}
```

The key is the hanzi string matching the vocabulary entry. Each sentence has three fields — all three are required and must be consistent with each other.

## How to write good example sentences

### The target learner

Hanzi Samurai covers HSK 1–3 (beginner to lower-intermediate). Sentences should use vocabulary and grammar appropriate to the word's HSK level. An HSK 1 word should have sentences a beginner can understand; an HSK 3 word can use more complex structures.

### Sentence design principles

**1. The target word must be essential, not decorative.**
The sentence should demonstrate a real use case for the word. The learner should come away understanding when and how to use it.

- Good: `我七点起床。` (起床 is the main action)
- Bad: `他说起床很重要。` (起床 is buried in reported speech — the sentence is really about 说)

**2. Keep sentences short and natural.**
Aim for 4–10 characters. Longer sentences are acceptable for HSK 3 words but should still feel like something a real person would say. Avoid textbook-sounding constructions that no native speaker would actually use.

- Good: `你每天几点起床？`
- Bad: `请问你通常每天早上几点钟起床呢？` (unnaturally formal and verbose)

**3. Use only vocabulary the learner is likely to know.**
For HSK 1 words, stick to HSK 1 vocabulary and core function words (我, 你, 是, 有, 在, 的, 了, etc.). For HSK 2–3 words, you can use vocabulary from lower levels. The Sentence Forge tokenizer treats common function words as "always known" — see `CORE_FUNCTION_WORDS` in `src/constants/sentenceForge.js`.

**4. Each word should have at least 2 sentences.**
This gives the learner different contexts and lets the Sentence Forge vary exercises. Ideally, the two sentences use the word in slightly different patterns (e.g., statement vs. question, or with different complements).

**5. Vary sentence types.**
Mix declarative statements, questions, and commands/suggestions where natural. This exposes learners to different grammatical patterns.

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

## Adding new sentences

1. Open `src/example-sentences.json`
2. Find the vocabulary key (hanzi string) or add a new one
3. Add sentence objects with `zh`, `py`, and `en` fields
4. Verify:
   - The target word appears in the `zh` field
   - Pinyin matches the Chinese exactly (tone marks, word boundaries)
   - English translation is natural (see the Translation Craft skill for details)
   - Vocabulary used is appropriate for the word's HSK level
   - At least 2 sentences per word
