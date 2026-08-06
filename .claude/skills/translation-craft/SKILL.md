---
name: translation-craft
description: "How to write natural, learner-appropriate English translations for Chinese vocabulary and sentences in Hanzi Samurai. Use this skill whenever creating or reviewing English translations in hsk-vocabulary.json or example-sentences.json, deciding how to handle polysemous words, or dealing with idiomatic expressions that resist literal translation. Also use when discussing translation quality criteria or how translations interact with the game's exercise system."
---

# Translation Craft for Hanzi Samurai

## What this skill covers

Every vocabulary meaning and every example sentence needs an English translation. These translations aren't just labels — they're the primary way beginners understand what Chinese words mean. A bad translation can teach the wrong meaning or confuse learners about how a word is actually used.

## The meaning-first principle

Hanzi Samurai tracks **meanings**, not just words. The same hanzi can have multiple entries with different English translations, each tracked independently in the SRS system:

```json
{ "id": "打_hit",  "hanzi": "打", "english": "to hit" },
{ "id": "打_play", "hanzi": "打", "english": "to play (ball)" },
{ "id": "打_make", "hanzi": "打", "english": "to make (a phone call)" }
```

This is a core design decision: learners study each meaning separately because recognizing 打 as "to hit" is a different piece of knowledge from knowing 打 can mean "to make a phone call." The ID format is `{hanzi}_{meaning-tag}` and the translation must clearly identify which meaning is being tested.

## Translation quality rules

### For vocabulary entries (`hsk-vocabulary.json`)

**1. Be concise but unambiguous.**
The translation should be the shortest phrase that uniquely identifies this meaning. Learners see these on flashcards and in quick-fire exercises — they need to read them in under a second.

- Good: `to hit`
- Bad: `to strike or beat with force`

**2. Use "to" prefix for verbs.**
This is a convention throughout the codebase. All verb translations start with "to" so learners can immediately identify the word type.

- `to eat`, `to run`, `to think`
- Not: `eat`, `eating`, `eats`

**3. Use parenthetical context for polysemous words.**
When the same hanzi has multiple meanings, add just enough context in parentheses to disambiguate:

- `to play (ball)` — tells the learner this 打 is for sports
- `to make (a phone call)` — tells the learner this 打 is for calls
- `to open (a door)` vs `to open (a business)`

Keep parentheticals short. They're disambiguation hints, not definitions.

**4. Don't over-translate.**
Chinese words often have broader semantic ranges than their English equivalents. Pick the most common, most useful translation — not the most "complete" one.

- Good: `big` (for 大)
- Bad: `big; large; great; major; significant` (this teaches nothing)

If a word genuinely has multiple common meanings that learners should know separately, split it into separate entries with different IDs (like the 打 example above). Each entry should have one clear translation.

**5. Exactly ONE translation per entry — never a list.**
A vocabulary `english` value must be a single translation. Do **not** pack alternatives separated by `;`, `/`, or "X; Y". The learner sees this on a flashcard and must produce or recognize one answer; a list teaches nothing and breaks the synonym/grading logic.

- Good: `to remember`
- Bad: `to remember; memorize`
- Bad: `body; health`
- Bad: `really; true`

A short parenthetical for **disambiguation** is fine (`to play (ball)`, `other (things)`) — that's context, not a second translation. The test: removing the parenthetical still leaves one valid gloss.

If two candidate translations are different enough that you feel the urge to list both, that's the signal to **split into a separate meaning entry** with its own ID (e.g. `半天` = "half a day" vs a figurative `半天_while` = "a long while"), not to join them with a semicolon. When choosing the single gloss, prefer the one the item's example sentences actually use, so the flashcard and the examples reinforce each other.

**When to split vs. keep one gloss — the "is it obvious?" test.**
Split ONLY when the two meanings are *obviously* different to a learner looking at the flashcard:
- ✅ Split: `半天` "half a day" vs `半天_while` "a long while"; `尽管` "even though" vs `尽管_freely` "go ahead and"; `肯定` (adv) "definitely" vs `肯定_affirm` (verb) "to affirm".
- ❌ Don't split: subtle grammatical nuances of one connective/word — `而` (and / but), `与` (and / with), `自` (from / oneself). Two near-identical cards read as a **duplicated item** and feel broken to the user. Pick the single dominant gloss instead.

When you DO split:
1. Give each entry a gloss that stands on its own — a learner must see *why* they're two different cards.
2. **Each sense needs its own example sentences** keyed by its ID. Critical: sentence lookup is `sentences[word.id] || sentences[word.hanzi]`, so an entry with no examples of its own silently falls back to the *other* sense's examples (this is how `毛` "fur" ended up showing money examples). After splitting, make sure the original bare-ID entry's examples still match its now-narrower sense, and add fresh examples for the new tagged entry.
3. The original bare-ID entry keeps its ID (and the learner's SRS progress); the new sense gets the `{hanzi}_{tag}` ID.

**6. Use natural English, not dictionary English.**
The translation should be something you'd actually say in conversation.

- Good: `middle school student` (for 中学生)
- Bad: `secondary/middle school pupil or student`

### For example sentences (`example-sentences.json`)

Sentence translations follow different rules from vocabulary translations because they need to read like natural English while still being close enough to the Chinese that a learner can map between them.

**1. Translate the meaning, not the structure.**
Chinese and English have very different grammar. Don't force English into Chinese word order.

- Chinese: `我学中文学了半年了。` (lit: "I study Chinese study-LE half year LE")
- Good: `I've been studying Chinese for half a year.`
- Bad: `I study Chinese studied half a year already.`

**2. Keep it close enough to trace back.**
The translation should be loose enough to sound natural but tight enough that a learner can identify which part of the English corresponds to which part of the Chinese. Avoid adding information that isn't in the Chinese or omitting words that are.

- Chinese: `你每天几点起床？`
- Good: `What time do you get up every day?`
- Bad: `What's your typical morning routine?` (too free — can't trace 起床 back)
- Bad: `You every day what time get up?` (too literal)

**3. Match the register.**
If the Chinese is casual, the English should be casual. If it's formal, keep it formal. Respect exclamation marks, question marks, and the overall tone.

**4. Handle 了, 过, 着 with appropriate English tense/aspect.**
These particles carry important grammatical meaning:
- 了 (completed action or change of state) → past tense or present perfect
- 过 (experiential, "have ever") → present perfect with "ever" or "before"
- 着 (ongoing state) → present continuous or state description

## The synonym problem

The vocabulary system includes a synonym detection mechanism (see `SYNONYM_MAP` in `vocabData.js`) that identifies short/long form pairs with the same meaning (e.g., 奶 and 牛奶 both meaning "milk"). When translations match, the system knows these are synonyms and handles them accordingly in exercises.

This means: if two words are genuinely synonyms, their translations should be identical or nearly identical. If you change one, check whether the other needs updating too.

## Meta glosses vs L1 → Chinese drills

Some entries *cannot* have a natural English “say this” cue — measure words, particles,
suffixes, aspect markers. Their `english` field is often a **description**
(`measure word for books`, `question particle`, `(past tense)`). That is correct for
Library and for hanzi→meaning **recall**.

L1→Chinese study modes (`production`, `recall-produce`, `char-pick`, `assemble-word`)
call **`canPromptFromEnglish`** (`Study.jsx`) and **skip** those words. Do not invent
fake conversational translations just to force them into those drills — route them to
grammar / measure-word / recognition instead. See **drill-design** → “L1 → Chinese drills”.

When writing a new gloss, ask: “Could a learner honestly answer *Say &lt;english&gt; in
Chinese*?” If no, keep the descriptive gloss and rely on the gate.

## Review checklist

When reviewing translations, check:

- [ ] Is the translation immediately understandable on a flashcard?
- [ ] Is it exactly ONE translation (no `;` / `/` lists)? If you wanted two, split into a separate meaning entry instead.
- [ ] For verbs: does it start with "to"?
- [ ] For multi-meaning words: is the meaning-tag in the ID consistent with the translation?
- [ ] For sentences: can a learner trace each part of the English back to the Chinese?
- [ ] Does the English sound natural (not translationese)?
- [ ] Is the register appropriate (casual/formal matching the Chinese)?
- [ ] If this is a function word (measure word / particle / suffix): is the gloss honestly descriptive, knowing L1→Chinese drills will gate it?
