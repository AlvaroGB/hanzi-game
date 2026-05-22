// src/systems/VocabSelectors.js
// Adaptive sentence filtering — surfaces the simplest sentences first
// based on user level, sorted by character count (proxy for complexity).

// ── Sentence complexity classifier ───────────────────────────────────
// Returns 1 (beginner, ≤8 unique chars), 2 (intermediate, ≤12), 3 (advanced)
// Uses unique character count as a no-lookup approximation of complexity.
// For production use, a sentence that contains ONLY studied words is always
// safe for any level (it's just vocabulary, not grammar complexity).

export const classifySentenceComplexity = (sentence) => {
  if (!sentence || !sentence.zh) return 3;
  const uniqueChars = new Set(sentence.zh.replace(/\s/g, '')).size;
  if (uniqueChars <= 7) return 1;
  if (uniqueChars <= 12) return 2;
  return 3;
};

// ── Filter sentences to appropriate complexity ───────────────────────
// sentences: array of {zh, py, en}
// userLevel: 1-3 (HSK level being studied)
// minCount: don't filter below this many sentences (default 2)
export const filterSentencesByLevel = (sentences, userLevel = 1, minCount = 2) => {
  if (!sentences || sentences.length === 0) return [];
  if (sentences.length < minCount) return sentences;

  // Sort: shortest sentences first (simplest)
  const sorted = [...sentences].sort((a, b) => a.zh.length - b.zh.length);

  // Try userLevel first
  const atLevel = sorted.filter(s => classifySentenceComplexity(s) <= userLevel);
  if (atLevel.length >= minCount) return atLevel;

  // One level up is acceptable
  const oneUp = sorted.filter(s => classifySentenceComplexity(s) <= userLevel + 1);
  if (oneUp.length >= minCount) return oneUp;

  // Fallback: return simplest 60% of sentences
  const cutoff = Math.max(minCount, Math.ceil(sorted.length * 0.6));
  return sorted.slice(0, cutoff);
};

// ── Pick the best sentence for a study card ──────────────────────────
// Prefers: contains targetHanzi → simplest first → shortest
export const pickBestSentence = (sentences, targetHanzi) => {
  if (!sentences || sentences.length === 0) return null;
  const withTarget = sentences.filter(s => s.zh && s.zh.includes(targetHanzi));
  if (withTarget.length === 0) return sentences[0]; // fallback: any sentence
  return filterSentencesByLevel(withTarget)[0] || withTarget[0];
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