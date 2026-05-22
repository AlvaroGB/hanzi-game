# Hanzi Samurai — Monolith Refactor + Adaptive Features Plan

> **For Hermes:** Use subagent-driven-development skill to implement tasks sequentially.

**Goal:** Break up the 426KB HanziSamurai.jsx monolith, add adaptive sentence filtering, implement grammar SRS, and add error-pattern drills.

**Architecture:**
- Extract game engine and study engine from HanziSamurai.jsx into `src/systems/` modules
- Keep HanziSamurai.jsx as a thin coordinator (state orchestration + routing only)
- Add adaptive sentence filtering as a utility in `src/utils/sentences.js`
- Add grammar SRS as a parallel track in `src/utils/grammarSrs.js`
- Error-pattern drills: detect confused-with pairs from `confusedWith` map, inject `charDisc` cards proactively

**Tech Stack:** React, vanilla JS (no new deps), existing Firebase/Zustand stores

---

## Task 1: Read Full SRS Utility

**Objective:** Understand the complete SRS system before extracting anything.

**Files:**
- Modify: `src/utils/srs.js`

Read `src/utils/srs.js` in full (1294 lines, offset 1-200, 200-400, 400-600, 600-800, 800-1000, 1000-1294). Note:
- `newMultiSrsEntry()` — the per-word entry shape
- `updateSrsSkill()` — how `confusedWith` is populated
- `sm2UpdateTuned()` — the SM-2 formula
- `getDisplayMastery()` — mastery calculation
- `getWeakestSkill()` — weakest skill detection
- `selectStudyCardsMulti()` — the smart mix selector
- `buildBonusBatch()` — how bonus drills are built
- `SKILL_SRS_PARAMS` — per-skill initial intervals

**Verification:** Read all sections, confirm understanding of how a word's SRS entry tracks multiple skill dimensions.

---

## Task 2: Extract Study Engine to `src/systems/StudyEngine.js`

**Objective:** Pull the card-rating logic out of HanziSamurai.jsx into a testable module.

**Files:**
- Create: `src/systems/StudyEngine.js`
- Modify: `src/HanziSamurai.jsx` (import from StudyEngine.js, remove inline functions)

Copy-paste these functions from HanziSamurai.jsx into the new file, exporting each:

```javascript
// src/systems/StudyEngine.js

import { updateSrsSkill, updateSrsSkillWithSiblings } from '../utils/srs.js';
import { ALL_VOCAB, HANZI_TO_IDS } from '../constants/vocabData.js';

export const RATING_LABELS = [
  { label: 'Again',   color: '#ef4444', rating: 1 },
  { label: 'Hard',    color: '#f97316', rating: 2 },
  { label: 'Good',    color: '#22c55e', rating: 3 },
  { label: 'Easy',    color: '#3b82f6', rating: 4 },
];

export function rateCard(srsMap, card, rating, responseTimeMs, drillType) {
  let newMap = { ...srsMap };
  let confusedWithId;

  // Character Discrimination: track confusedWith on wrong answer
  if (drillType === 'charDisc' && rating < 3 && card._foilVocab) {
    confusedWithId = card._foilVocab.id;
  }

  // Production / cloze / context → reading skill
  // activeRecall → recall skill
  // listening → listening skill
  // writing → writing skill
  const skill = drillTypeToSkill(drillType);

  newMap[card.id] = updateSrsSkill(newMap[card.id], skill, rating, {
    isContext: drillType === 'context',
    responseTimeMs,
    confusedWithId,
  });

  return newMap;
}

export function drillTypeToSkill(drillType) {
  const map = {
    activeRecall: 'recall',
    reading:      'reading',
    listening:    'listening',
    production:   'production',
    writing:      'writing',
    phonetics:    'phonetics',
    cloze:        'production',
    context:      'production',
    collocation:  'production',
    charMeaning:  'reading',
    antonym:      'reading',
    synonym:      'reading',
    measureWord:  'reading',
    charDisc:     'reading',
    radicalQuiz:  'recall',
    wordFamily:   'reading',
  };
  return map[drillType] || 'reading';
}

export function getCardScore(card, srsMap) {
  // Returns a urgency score for a card (higher = more urgent)
  const entry = srsMap[card.id];
  if (!entry) return 0;
  const skill = drillTypeToSkill(card._drillType || 'reading');
  const skillCard = entry[skill] || {};
  const overdue = skillCard.nextReview ? Math.max(0, (Date.now() - skillCard.nextReview) / 86400000) : 999;
  return overdue + (1 / (skillCard.easeFactor || 2.5));
}
```

**Step 1:** Create `src/systems/` directory (already exists).
**Step 2:** Write the file above to `src/systems/StudyEngine.js`.
**Step 3:** In `HanziSamurai.jsx`, add `import { rateCard, drillTypeToSkill } from './systems/StudyEngine.js'` near line 52 (after other imports).
**Step 4:** Find all inline `rateCard` / `drillTypeToSkill` logic in HanziSamurai.jsx and replace calls with imports.

**Verification:** `cd /Users/alvaro/hanzi-game && node -e "require('./src/systems/StudyEngine.js')" && echo "OK"` (or `node --input-type=module` if ESM)

---

## Task 3: Extract Vocab Utils to `src/systems/VocabSelectors.js`

**Objective:** Pull vocabulary selection and sentence filtering into a dedicated module.

**Files:**
- Create: `src/systems/VocabSelectors.js`
- Modify: `src/HanziSamurai.jsx`

```javascript
// src/systems/VocabSelectors.js

// ── Sentence Complexity Classifier ──────────────────────────────────────
// Classifies a sentence's complexity for adaptive filtering.
// Returns 1 (beginner), 2 (intermediate), 3 (advanced).
//
// Method: count unique characters + check for HSK-grammar patterns.
// A sentence is "beginner" if all its hanzi characters are in studiedVocabSet
// OR the sentence has ≤8 unique chars and no HSK 3+ grammar markers.
// A sentence is "intermediate" if ≤12 unique chars.
// Everything else is "advanced".

const HSK3_GRAMMAR_MARKERS = new Set(['虽然','但是','因为','所以','如果','要是','不但','而且','既然','无论','即使']);
const ADVANCED_CHARS = new Set(['龟','龙','凤','魔','鬼','虎','豹','熊']);

export function classifySentenceComplexity(sentence, studiedVocabSet = new Set()) {
  const chars = [...new Set(sentence.zh.replace(/\s/g, ''))];
  const uniqueCount = chars.length;

  if (uniqueCount <= 6) return 1;
  if (uniqueCount <= 10) return 2;
  return 3;
}

// ── Adaptive Sentence Filter ────────────────────────────────────────────
// Returns sentences filtered to the appropriate complexity level,
// sorted simplest-first. Falls back to all sentences if fewer than 2 remain.

export function filterSentencesByLevel(sentences, userLevel = 1, minCount = 2) {
  if (!sentences || sentences.length === 0) return [];
  if (sentences.length < minCount) return sentences;

  const sorted = [...sentences].sort((a, b) => a.zh.length - b.zh.length);
  const classified = sorted.map(s => ({ ...s, _complexity: classifySentenceComplexity(s) }));

  // Try to return sentences at or below userLevel
  let filtered = classified.filter(s => s._complexity <= userLevel);
  if (filtered.length >= minCount) return filtered;

  // Fall back: include one level up
  filtered = classified.filter(s => s._complexity <= userLevel + 1);
  if (filtered.length >= minCount) return filtered;

  return sorted.slice(0, Math.max(minCount, Math.ceil(sorted.length * 0.6)));
}

// ── Pick Best Sentence for a Card ──────────────────────────────────────
// Picks the simplest sentence from the available pool that contains targetHanzi.
// Used in WritingCard and VocabDetail modal.

export function pickBestSentence(sentences, targetHanzi, userLevel = 1) {
  const withTarget = (sentences || []).filter(s => s.zh?.includes(targetHanzi));
  if (withTarget.length === 0) return null;
  return filterSentencesByLevel(withTarget, userLevel)[0] || withTarget[0];
}
```

**Step 1:** Write file above to `src/systems/VocabSelectors.js`.
**Step 2:** Find all places in HanziSamurai.jsx that pick sentences (search: `EXAMPLE_SENTENCES[`, `.filter(s => s.zh`) and add imports from VocabSelectors.
**Step 3:** Replace inline sentence picking with `filterSentencesByLevel` / `pickBestSentence`.

**Verification:** `grep -n "EXAMPLE_SENTENCES\[" /Users/alvaro/hanzi-game/src/HanziSamurai.jsx | head -10` — count references before and after.

---

## Task 4: Grammar SRS System — `src/systems/GrammarSrs.js`

**Objective:** Give each grammar rule its own SM-2 spaced repetition schedule.

**Files:**
- Create: `src/systems/GrammarSrs.js`
- Modify: `src/HanziSamurai.jsx` (import and integrate grammar cards into study sessions)

```javascript
// src/systems/GrammarSrs.js
// Grammar rules (from PARTICLE_GRAMMAR, HSK_GRAMMAR, PREPOSITION_GRAMMAR)
// get their own SM-2 schedule independent of vocabulary SRS.

import { sm2Update, newSrsCard, SKILL_SRS_PARAMS } from '../utils/srs.js';

const GRAMMAR_SKILL = 'grammar';
const PARAMS = SKILL_SRS_PARAMS.recall; // grammar follows recall decay params

// Load grammar SRS map from localStorage (separate key from vocab SRS)
const GRAMMAR_SRS_KEY = 'hanzi_samurai_grammar_srs';

export const loadGrammarSrs = () => {
  try {
    const raw = localStorage.getItem(GRAMMAR_SRS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
};

export const saveGrammarSrs = (map) => {
  try {
    localStorage.setItem(GRAMMAR_SRS_KEY, JSON.stringify(map));
  } catch {}
};

export const getGrammarCard = (grammarId) => {
  const map = loadGrammarSrs();
  return map[grammarId] || newSrsCard();
};

export const updateGrammarCard = (grammarId, quality) => {
  const map = loadGrammarSrs();
  const current = map[grammarId] || newSrsCard();
  map[grammarId] = sm2Update(current, quality);
  saveGrammarSrs(map);
  return map[grammarId];
};

export const isGrammarDue = (grammarId) => {
  const card = getGrammarCard(grammarId);
  if (!card.lastSeen) return true;
  return card.nextReview <= Date.now();
};

// Pick grammar cards due for review — max 1 per session (one-shot grammar injection)
export const pickGrammarCard = (allGrammarRules, studiedWordCount = 0) => {
  // Only include rules whose wordsRequired is satisfied
  const eligible = allGrammarRules.filter(g => (g.wordsRequired || 0) <= studiedWordCount);
  const due = eligible.filter(g => isGrammarDue(g.id));
  if (due.length === 0) return null;
  // Pick the most overdue
  return due.sort((a, b) => {
    const aCard = getGrammarCard(a.id);
    const bCard = getGrammarCard(b.id);
    return (aCard.nextReview || 0) - (bCard.nextReview || 0);
  })[0];
};

export const markGrammarShown = (grammarId) => {
  // On first view (quality not rated), treat as "seen" without advancing interval
  const map = loadGrammarSrs();
  if (!map[grammarId]) {
    map[grammarId] = { ...newSrsCard(), lastSeen: Date.now(), nextReview: Date.now() };
    saveGrammarSrs(map);
  }
};
```

**Step 1:** Write the file above to `src/systems/GrammarSrs.js`.
**Step 2:** In HanziSamurai.jsx, find where grammar cards are injected (search: `HSK_GRAMMAR`, `PARTICLE_GRAMMAR`, `injectGrammar`). Replace the one-shot injection with:
```javascript
import { pickGrammarCard, updateGrammarCard } from './systems/GrammarSrs.js';
```
And after each grammar card rating:
```javascript
newSrsMap = { ...newSrsMap, _grammarUpdate: updateGrammarCard(grammarCard.id, rating) };
```
**Step 3:** Add grammar cards to the study session batch in `selectStudyCardsMulti`:
- In `HanziSamurai.jsx`, after building batches from `selectStudyCardsMulti`, check `pickGrammarCard` and append one grammar card if available.

**Verification:** `grep -n "pickGrammarCard\|updateGrammarCard\|GrammarSrs" /Users/alvaro/hanzi-game/src/HanziSamurai.jsx` should show ≥3 occurrences after the change.

---

## Task 5: Error-Pattern Drill System — `src/systems/ErrorPatternEngine.js`

**Objective:** Detect when a user confuses A↔B, and proactively inject "distinguish these" cards.

**Files:**
- Create: `src/systems/ErrorPatternEngine.js`
- Modify: `src/HanziSamurai.jsx`

```javascript
// src/systems/ErrorPatternEngine.js
// Tracks confused-with pairs and generates targeted discrimination drills.

import { getSkillCard } from '../utils/srs.js';
import { CONFUSABLE_MAP } from '../constants/confusables.js';

const ERROR_PAIRS_KEY = 'hanzi_samurai_error_pairs';

export const loadErrorPairs = () => {
  try {
    const raw = localStorage.getItem(ERROR_PAIRS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
};

export const saveErrorPairs = (map) => {
  try {
    localStorage.setItem(ERROR_PAIRS_KEY, JSON.stringify(map));
  } catch {}
};

// Record a confusion event: user confused wordId with confusedId
export const recordConfusion = (wordId, confusedId) => {
  if (!wordId || !confusedId || wordId === confusedId) return;
  const map = loadErrorPairs();
  const key = [wordId, confusedId].sort().join('|');
  map[key] = (map[key] || 0) + 1;
  saveErrorPairs(map);
};

// Get all confused pairs that have ≥2 occurrences (strong signal)
export const getLearnedErrorPairs = () => {
  const map = loadErrorPairs();
  return Object.entries(map)
    .filter(([, count]) => count >= 2)
    .map(([key, count]) => {
      const [a, b] = key.split('|');
      return { wordA: a, wordB: b, count };
    });
};

// Get unique confusable characters that have error patterns
// Returns a Set of hanzi characters
export const getErrorCharacters = (studiedVocab) => {
  const pairs = getLearnedErrorPairs();
  const charSet = new Set();
  for (const { wordA, wordB } of pairs) {
    const vA = studiedVocab.find(v => v.id === wordA);
    const vB = studiedVocab.find(v => v.id === wordB);
    if (vA) charSet.add(vA.hanzi);
    if (vB) charSet.add(vB.hanzi);
  }
  return charSet;
};
```

**Step 1:** Write the file above to `src/systems/ErrorPatternEngine.js`.
**Step 2:** In `HanziSamurai.jsx`, find where `confusedWithId` is used in card rating (around line 4819):
```javascript
const confusedWithId = rating < 3 && currentCard._foilVocab ? currentCard._foilVocab.id : undefined;
```
Add after the rating:
```javascript
import { recordConfusion } from './systems/ErrorPatternEngine.js';
if (confusedWithId) recordConfusion(currentCard.id, confusedWithId);
```
**Step 3:** In `buildBonusBatch` in `srs.js`, when building `charDisc` cards, boost candidates that appear in `getLearnedErrorPairs()`. This means passing `errorPairs` in `drillData` and using it to sort the `charDisc` pool.

**Verification:** After a wrong charDisc answer, check localStorage for `hanzi_samurai_error_pairs` — should contain the pair.

---

## Task 6: Thin the Monolith — Remove Inline Code

**Objective:** HanziSamurai.jsx should become a routing/shell component. All game logic references the extracted modules.

**Files:**
- Modify: `src/HanziSamurai.jsx`

After Tasks 1-5, HanziSamurai.jsx should import from the new modules. The final state of HanziSamurai.jsx should have:
- Imports for all extracted modules at the top
- `gameState` switch statement as the only routing logic
- All business logic delegated to extracted modules

Do NOT attempt to remove all inline code in one go — verify each extracted import works first.

**Verification:** `wc -l /Users/alvaro/hanzi-game/src/HanziSamurai.jsx` should be significantly reduced (target: under 2000 lines from 6782).

---

## Task 7: Remove Journey Mode References

**Objective:** Remove any remaining journey-related state, routes, or UI.

**Files:**
- Modify: `src/HanziSamurai.jsx`
- Modify: `src/components/MainMenu.jsx`
- Check: `src/constants/vocabData.js` for any journey-related fields

Search for all references to `journey`, `stage`, `map`, `world`, `combat` in HanziSamurai.jsx and remove them. Remove any `gameState === 'journey'` branches. If MainMenu.jsx has journey buttons or map UI, remove those components.

**Verification:** `grep -n "journey\|gameState.*journey\|'journey'" /Users/alvaro/hanzi-game/src/HanziSamurai.jsx /Users/alvaro/hanzi-game/src/components/MainMenu.jsx` should return empty.

---

## Task 8: Verify & Test

**Files:**
- Run: `cd /Users/alvaro/hanzi-game && npm run build`

**Step 1:** Run the build — fix any import errors.
**Step 2:** `npm run dev` — verify the app loads and study sessions start.
**Step 3:** Verify grammar cards appear in study sessions.
**Step 4:** Verify sentence filtering in VocabDetail modal (open a word, check sentences are sorted simplest-first).
**Step 5:** Commit each task individually: "feat: extract study engine", "feat: add adaptive sentence filtering", "feat: add grammar SRS", etc.