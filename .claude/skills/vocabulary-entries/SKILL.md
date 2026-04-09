---
name: vocabulary-entries
description: "How to create and maintain vocabulary meaning entries in Hanzi Samurai's hsk-vocabulary.json. Use this skill whenever adding new words or meanings, splitting a word into multiple meaning entries, assigning HSK levels, choosing word types and transitivity, or debugging issues with vocabulary data. Also use when discussing the meaning-based ID system, multi-meaning words, the synonym detection system, or how vocabulary data flows into the SRS, Sentence Forge, and audio generation pipeline."
---

# Vocabulary Entries (Meanings) for Hanzi Samurai

## What this skill covers

The game's vocabulary lives in `src/hsk-vocabulary.json` — a JSON array of meaning entries. The fundamental design principle is that **each entry represents one meaning, not one word**. A word like 打 has three separate entries (打_hit, 打_play, 打_make) because recognizing each meaning is a distinct learning task tracked independently by the SRS.

## Entry schema

```json
{
  "id": "打_hit",
  "hanzi": "打",
  "pinyin": "dǎ",
  "hsk": 1,
  "english": "to hit",
  "type": "verb",
  "topics": ["movement"],
  "transitivity": "vt"
}
```

### Required fields

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Unique identifier. Format: `{hanzi}` for single-meaning words, `{hanzi}_{meaning-tag}` for polysemous words |
| `hanzi` | string | The Chinese characters |
| `pinyin` | string | Pinyin with tone marks, no spaces for compound words (`qǐchuáng` not `qǐ chuáng`) |
| `hsk` | number | HSK level (1, 2, or 3). Determines when the word becomes available to learners |
| `english` | string | English translation (see Translation Craft skill for quality rules) |
| `type` | string | Grammatical type (see word types below) |
| `topics` | array | Semantic topic tags (strings). Can be empty `[]` but must be present |

### Optional fields

| Field | Type | Description |
|-------|------|-------------|
| `transitivity` | string | For verbs only: `"vt"` (transitive), `"vi"` (intransitive), or `"vt/vi"` (both) |

## The ID system

The ID is the most critical field because it's the key used across the entire system — SRS tracking, save/load, example sentences, audio manifest, Sentence Forge.

### Single-meaning words
When a hanzi has only one meaning in the game, the ID is just the hanzi itself:
```json
{ "id": "中学生", "hanzi": "中学生", "english": "middle school student" }
```

### Multi-meaning words
When a hanzi has multiple meanings, each gets a unique ID with a `_{meaning-tag}` suffix:
```json
{ "id": "打_hit",  "hanzi": "打", "english": "to hit" }
{ "id": "打_play", "hanzi": "打", "english": "to play (ball)" }
{ "id": "打_make", "hanzi": "打", "english": "to make (a phone call)" }
```

The meaning-tag should be a short, lowercase English word that identifies the meaning. It doesn't need to be the full translation — just enough to make the ID readable and unique.

### When to split vs. keep as one entry

Split into multiple entries when:
- The meanings are genuinely different uses a learner must know separately
- You'd explain them as "different words" to a student (even if they share the same characters)
- The meanings belong to different word types (e.g., noun vs. verb)

Keep as one entry when:
- The meanings are closely related and one translation covers them (e.g., 大 = "big" covers most uses)
- Splitting would create entries so similar they confuse learners

## Word types

The `type` field uses these values:

| Type | Description | Examples |
|------|-------------|----------|
| `noun` | Common nouns | 学生, 老师, 水 |
| `verb` | Action verbs | 吃, 跑, 学习 |
| `adj` | Adjectives (stative verbs in Chinese) | 大, 好, 漂亮 |
| `adv` | Adverbs | 很, 也, 常常 |
| `prep` | Prepositions | 在, 从, 对 |
| `conj` | Conjunctions | 和, 但是, 因为 |
| `pron` | Pronouns | 我, 你, 这 |
| `num` | Numbers and counting words | 一, 百, 第 |
| `mw` | Measure words (classifiers) | 个, 本, 件 |
| `particle` | Grammatical particles | 的, 了, 吗 |
| `interjection` | Exclamations | 喂, 啊 |
| `phrase` | Set phrases | 没关系, 对不起 |

## Pinyin formatting

For vocabulary entries (NOT sentences), pinyin follows these rules:

- Tone marks on vowels: `māi`, `mǎi`, `lǜ`
- No spaces between syllables in a compound word: `zhōngxuéshēng`, `qǐchuáng`
- Neutral tone written without mark: `de`, `le`, `ma`
- Tone sandhi is NOT written — use dictionary tones (write `nǐhǎo` not `níhǎo`)

This differs from example sentences, where pinyin uses spaces between word boundaries. The vocabulary pinyin represents the word as a single unit.

## How vocabulary data flows through the system

Understanding the downstream consumers helps avoid breaking changes:

1. **SRS system** (`src/utils/srs.js`) — Uses the `id` field as the key for tracking all six skill dimensions (recall, recognition, listening, production, phonetics, writing). Changing an ID breaks existing learner progress.

2. **Sentence Forge** (`src/constants/sentenceForge.js`) — Tokenizes example sentences against the vocabulary list. Words not in vocabulary can't be tokenized and may break exercises.

3. **Audio generation** (`scripts/generate-audio.mjs`) — Reads `hanzi` field to generate TTS. New words need audio generated.

4. **Synonym detection** (`src/constants/vocabData.js`) — Automatically detects short/long form synonym pairs by comparing English translations. Changing translations can affect synonym relationships.

5. **Multi-meaning sibling tracking** — The `HANZI_TO_IDS` map groups entries by hanzi. The SRS shares recognition/listening scores across siblings but keeps recall/production scores independent per meaning.

## Adding new vocabulary

Step-by-step:

1. **Decide on the ID(s)**: Check if the hanzi already has entries. If so, use the `{hanzi}_{meaning}` format for the new entry AND rename the existing entry if it was previously just `{hanzi}`.

2. **Write the entry**: Fill in all required fields. Consult the Translation Craft skill for English quality.

3. **Add example sentences**: At least 2 per meaning in `src/example-sentences.json`. Use the hanzi as the key. For multi-meaning words, the sentence key matches the hanzi (not the ID), so make sure each sentence clearly demonstrates the specific meaning.

4. **Generate audio**: Run `scripts/generate-audio.mjs --incremental --words-only`

5. **Verify**: Check that the word appears in the game at the correct HSK level and that exercises work.

## Common pitfalls

- **Changing IDs breaks saves**: The SRS stores progress keyed by ID. If you change an ID, all learner progress for that word is lost. The save system has migration code (`src/utils/saveLoad.js`) but it's better to get IDs right the first time.

- **Duplicate IDs**: The system will silently break if two entries share an ID. The `VOCAB_BY_ID` map will only keep the last one.

- **Pinyin errors**: Wrong tone marks are worse than no tone marks — they teach incorrect pronunciation. Double-check every character's tone.

- **Missing topics**: The `topics` array can be empty but must exist. Missing it entirely causes errors in topic-based filtering.
