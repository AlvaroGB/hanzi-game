// src/systems/VocabSelectors.js
// Adaptive sentence filtering — surfaces the simplest sentences first
// based on user level, HSK word coverage, and grammar complexity.

// ── Imports ──────────────────────────────────────────────────────────
// vocabData is loaded lazily to avoid circular deps at module init
let _vocabCache = null;
const _getVocab = () => {
  if (_vocabCache) return _vocabCache;
  // Dynamically import to keep this module tree-shakeable
  try {
    const { ALL_VOCAB } = require('../constants/vocabData.js');
    _vocabCache = ALL_VOCAB;
  } catch {
    _vocabCache = [];
  }
  return _vocabCache;
};

// ── Grammar complexity markers ──────────────────────────────────────
// Advanced patterns that bump a sentence to a higher complexity level
const ADVANCED_GRAMMAR_PATTERNS = [
  // Conjunction patterns (HSK 2+)
  { pattern: /虽然.*但是/, label: 'suiran_kbashi', hsk: 2 },
  { pattern: /虽然.*却/, label: 'suiran_que', hsk: 2 },
  { pattern: /因为.*所以/, label: 'yinwei_suoyi', hsk: 2 },
  { pattern: /不但.*而且/, label: 'budan_erqie', hsk: 2 },
  { pattern: /不但.*还/, label: 'budan_hai', hsk: 2 },
  { pattern: /如果.*就/, label: 'ruguo_jiu', hsk: 2 },
  { pattern: /要是.*就/, label: 'yaoshi_jiu', hsk: 2 },
  // Passive & special constructions (HSK 2-3)
  { pattern: /被.*[了着]/, label: 'bei_passive', hsk: 3 },
  { pattern: /让.*[做去]/, label: 'rang_causative', hsk: 3 },
  { pattern: /请.*[做去]/, label: 'qing_causative', hsk: 3 },
  // Aspect & modal compounds (HSK 3)
  { pattern: /[是否没未]/, label: 'modal_fou', hsk: 3 },
  { pattern: /[上下起]来/, label: 'direction_comp', hsk: 3 },
  // Relative clause / modifier patterns
  { pattern: /的.*[是人这那],/, label: 'relative_clause', hsk: 3 },
];

// ── HSK word coverage helpers ────────────────────────────────────────
// Build a set of vocab IDs from srsMap keys
export const buildStudiedVocabSet = (srsMap) => {
  if (!srsMap || typeof srsMap !== 'object') return new Set();
  return new Set(Object.keys(srsMap).filter(k => srsMap[k] && typeof srsMap[k] === 'object'));
};

// Get HSK level of a word by its hanzi string
// Tries exact match first, then any vocab entry with that hanzi
const _getWordHsk = (hanzi, vocab) => {
  for (const v of vocab) {
    if (v.hanzi === hanzi) return v.hsk || 1;
  }
  return null; // unknown word
};

// Extract unique "words" (2-char or 1-char tokens) from a Chinese sentence
// Simple segmentation: greedy 2-char then 1-char
const _segmentSentence = (zh) => {
  const chars = zh.replace(/[，。？！、；：""''（）【】\s]/g, '').split('');
  const tokens = [];
  let i = 0;
  while (i < chars.length) {
    if (i + 1 < chars.length) {
      tokens.push(chars[i] + chars[i + 1]);
      i += 2;
    } else {
      tokens.push(chars[i]);
      i += 1;
    }
  }
  return tokens;
};

// Count what fraction of tokens in a sentence are "known" (studied or HSK 1)
export const computeHskCoverage = (sentence, studiedVocabSet, vocab) => {
  if (!sentence || !sentence.zh) return { coverage: 0, totalTokens: 0, knownTokens: 0, allHsk1: false };
  const tokens = _segmentSentence(sentence.zh);
  let knownTokens = 0;
  let allHsk1 = true;

  for (const token of tokens) {
    // Find vocab entries for this token
    const matches = vocab.filter(v => v.hanzi === token);
    if (matches.length === 0) {
      // Unknown word — conservative: count as not known
      allHsk1 = false;
      continue;
    }
    // If ANY match is in the studied set, count as known
    const isStudied = matches.some(m => studiedVocabSet.has(m.id));
    if (isStudied) {
      knownTokens++;
    } else {
      // Word is in vocab but not yet studied
      allHsk1 = false;
    }
  }

  return {
    coverage: tokens.length > 0 ? knownTokens / tokens.length : 0,
    totalTokens: tokens.length,
    knownTokens,
    allHsk1,
  };
};

// ── Sentence complexity classifier ─────────────────────────────────
// Returns 1 (beginner), 2 (intermediate), 3 (advanced)
// Uses HSK word coverage + grammar complexity, not just char count.
//
// Level 1: ≤7 unique chars AND (HSK coverage ≥70% OR all tokens are HSK 1)
// Level 2: ≤12 unique chars AND (HSK coverage ≥50% OR all tokens are HSK 1)
// Level 3: anything with HSK coverage <50% or >12 unique chars
//
// studiedVocabSet: Set of vocab IDs the user has studied (from srsMap keys)
// If not provided, falls back to unique-char-count only (backward compat).
export const classifySentenceComplexity = (sentence, studiedVocabSet = null) => {
  if (!sentence || !sentence.zh) return 3;

  const uniqueChars = new Set(sentence.zh.replace(/\s/g, '')).size;

  // Backward compat: if no studiedVocabSet, use char-count only
  if (!studiedVocabSet) {
    if (uniqueChars <= 7) return 1;
    if (uniqueChars <= 12) return 2;
    return 3;
  }

  const vocab = _getVocab();
  const { coverage, allHsk1 } = computeHskCoverage(sentence, studiedVocabSet, vocab);

  // Grammar complexity bump
  let grammarBump = 0;
  for (const marker of ADVANCED_GRAMMAR_PATTERNS) {
    if (marker.pattern.test(sentence.zh)) {
      grammarBump = Math.max(grammarBump, marker.hsk - 1); // 0, 1, or 2
      break; // only count the most advanced pattern
    }
  }

  // All-HSK-1 sentences are safe at any level
  if (allHsk1 && uniqueChars <= 7) return Math.min(3, 1 + grammarBump);
  if (allHsk1 && uniqueChars <= 12) return Math.min(3, 2 + grammarBump);

  // Level 1: ≤7 unique chars AND ≥70% coverage
  if (uniqueChars <= 7 && coverage >= 0.7) return Math.min(3, 1 + grammarBump);

  // Level 2: ≤12 unique chars AND ≥50% coverage
  if (uniqueChars <= 12 && coverage >= 0.5) return Math.min(3, 2 + grammarBump);

  return 3;
};

// ── Filter sentences to appropriate complexity ───────────────────────
// sentences: array of {zh, py, en}
// userLevel: 1-3 (HSK level being studied)
// minCount: don't filter below this many sentences (default 2)
// studiedVocabSet: optional Set of vocab IDs the user has studied
export const filterSentencesByLevel = (sentences, userLevel = 1, minCount = 2, studiedVocabSet = null) => {
  if (!sentences || sentences.length === 0) return [];
  if (sentences.length < minCount) return sentences;

  // Sort: simplest first — prefer studied-vocab sentences, then by length
  const withScore = sentences.map(s => ({
    s,
    level: classifySentenceComplexity(s, studiedVocabSet),
    // Secondary sort key: prefer shorter sentences at same level
    secondary: s.zh ? s.zh.length : 9999,
  }));

  withScore.sort((a, b) => {
    if (a.level !== b.level) return a.level - b.level;
    return a.secondary - b.secondary;
  });

  // Try userLevel first
  const atLevel = withScore.filter(x => x.level <= userLevel).map(x => x.s);
  if (atLevel.length >= minCount) return atLevel;

  // One level up is acceptable
  const oneUp = withScore.filter(x => x.level <= userLevel + 1).map(x => x.s);
  if (oneUp.length >= minCount) return oneUp;

  // Fallback: return simplest 60% of sentences
  const cutoff = Math.max(minCount, Math.ceil(sentences.length * 0.6));
  return withScore.slice(0, cutoff).map(x => x.s);
};

// ── Pick the best sentence for a study card ──────────────────────────
// Prefers: contains targetHanzi → simplest first → shortest
// studiedVocabSet: optional Set of vocab IDs the user has studied
export const pickBestSentence = (sentences, targetHanzi, studiedVocabSet = null) => {
  if (!sentences || sentences.length === 0) return null;
  const withTarget = sentences.filter(s => s.zh && s.zh.includes(targetHanzi));
  if (withTarget.length === 0) return sentences[0]; // fallback: any sentence
  return filterSentencesByLevel(withTarget, 1, 1, studiedVocabSet)[0] || withTarget[0];
};

// ── User level from studied word count ────────────────────────────────
// Approximation: studied word count maps to HSK level.
// 0-150 words → level 1
// 150-400 words → level 2
// 400+ words → level 3
export const inferUserLevel = (studiedWordCount) => {
  if (studiedWordCount < 150) return 1;
  if (studiedWordCount < 400) return 2;
  return 3;
};