---
name: word-breakdowns
description: "How to create character-by-character breakdowns for multi-character Chinese vocabulary in Hanzi Samurai. Use this skill whenever working with the WORD_BREAKDOWN map, the generate-breakdowns.mjs script, or adding component meanings for new vocabulary. Also use when discussing character decomposition, meaning overrides for common components, or how breakdowns help learners understand word formation."
---

# Word Breakdowns for Hanzi Samurai

## What this skill covers

Multi-character Chinese words are often composed of characters whose individual meanings combine into the compound meaning. For example, 电脑 (computer) = 电 (electric) + 脑 (brain). These breakdowns help learners understand word formation patterns and remember vocabulary through meaningful associations rather than rote memorization.

The game generates a `WORD_BREAKDOWN` map that provides per-character meanings for each multi-character word.

## How the generation script works

The script is at `scripts/generate-breakdowns.mjs`:

```bash
node scripts/generate-breakdowns.mjs > /tmp/breakdowns.js
```

It works in three steps:

### Step 1: Build a character→meaning map from single-character HSK entries

Every single-character word in `hsk-vocabulary.json` contributes its English translation. The first concise meaning is extracted (split on `;` or `,`, take the first part, strip "to " prefix).

### Step 2: Apply meaning overrides

This is the crucial part. Many characters have HSK definitions that are too specific or too literal for compound breakdowns. The script maintains 100+ curated overrides:

```javascript
const OVERRIDES = {
  '生': 'life',      // HSK says "to be born" — too narrow for 学生, 先生, 生活
  '得': 'get',       // HSK says "to obtain" — simpler for 觉得, 记得
  '上': 'on',        // HSK says "above" — better for 上班, 上课
  '快': 'fast',      // HSK says "quick" — simpler root
  '好': 'good',      // Direct and simple
  ...
};
```

The override meanings are deliberately simple and abstract — they should work as a component meaning in as many compounds as possible. When a character appears in 20 different words, its breakdown meaning needs to be generic enough to make sense in all of them.

### Step 3: Generate breakdowns for all multi-character words

For each multi-char word, the script produces an array of `{char, meaning}` pairs. Characters without a known meaning (not in HSK and not in the supplement) get `'?'` as their meaning.

## Quality criteria for character meanings

When adding overrides or supplementary meanings, follow these principles:

**1. Prefer the most abstract, root meaning.**
Characters in Chinese evolved from concrete to abstract meanings. Use the meaning that explains the most compounds:
- 开 → `open` (works for 开心 "open heart = happy", 开始 "open start = begin", 开车 "open car = drive")
- Not: `to turn on` (only works for electronics)

**2. Keep it to one word, two maximum.**
Breakdown meanings are displayed as small labels under each character. They must be extremely concise:
- Good: `life`, `study`, `fast`, `feel`
- Bad: `to be born or to give birth to`, `the act of studying`

**3. The breakdown should create an "aha!" moment.**
The best breakdowns are the ones where the learner sees the components and thinks "Oh, that makes sense!":
- 电脑 = ⚡electric + 🧠brain → computer (obvious and memorable)
- 火车 = 🔥fire + 🚗vehicle → train (a vehicle powered by fire — historical!)
- 图书馆 = 📊picture + 📖book + 🏠building → library

**4. Accept that some breakdowns won't be illuminating.**
Not every character combination has a transparent etymology. Phonetic loans, highly abstract compounds, and words where character meanings have drifted — these are fine to include but don't force a poetic interpretation.

## The supplement dictionary

Beyond single-character HSK entries, the script includes a supplement for common components that don't appear as standalone HSK words:

```javascript
const SUPPLEMENT = {
  '机': 'machine',   // not a standalone HSK word but appears in 手机, 飞机, 机场
  '馆': 'building',  // appears in 图书馆, 博物馆
  '员': 'member',    // appears in 服务员, 运动员
  ...
};
```

When adding new vocabulary with characters not covered by HSK entries or existing supplements, add them to the supplement.

## Adding or updating breakdowns

1. If adding a new multi-character word, first check if all its characters have meanings in the system (HSK entries, overrides, or supplement).

2. For characters missing meanings, add them to the supplement dictionary in `generate-breakdowns.mjs`.

3. If an existing override produces a confusing breakdown for a specific word, consider whether the override needs adjusting (careful — it affects ALL words using that character) or whether the breakdown for that specific word should be manually curated.

4. Run the script and review the output. Look especially for `'?'` meanings, which indicate missing character data.

## How breakdowns display in the game

Breakdowns appear in vocabulary review and study modes. Each character is shown with its component meaning underneath, creating a visual decomposition of the word. This reinforces the pattern recognition that helps learners decode unfamiliar compounds independently — the ultimate goal is for a learner to encounter a new word and intuit its meaning from its components.
