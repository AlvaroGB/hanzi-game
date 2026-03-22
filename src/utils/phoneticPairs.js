// ============================================================
// PHONETIC PAIRS — tone discrimination + sound confusion data
// ============================================================

const stripTones = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Initial consonant patterns (not finals)
const INITIAL_PATTERNS = new Set([
  'zh', 'ch', 'sh', 'b', 'p', 'd', 't', 'g', 'k', 'j', 'q', 'r', 'n', 'l',
  'z', 'c', 's', 'm', 'f', 'h', 'x', 'y', 'w',
]);

// Check if a stripped pinyin matches the given pattern (initial or final)
function matchesPinyinPattern(stripped, pattern) {
  if (INITIAL_PATTERNS.has(pattern)) {
    if (!stripped.startsWith(pattern)) return false;
    // Single consonant: don't match two-consonant initials (z≠zh, c≠ch, s≠sh)
    if (pattern.length === 1 && stripped[pattern.length] === 'h') return false;
    return true;
  }
  // It's a final — match at the end of the syllable
  return stripped.endsWith(pattern);
}

// Curated confusion map
const CONFUSION_PAIRS = [
  // Initials — aspirated vs unaspirated
  { a: 'b', b: 'p', tip: 'b has no puff of air; p does. Hold your hand in front of your mouth — 跑 pǎo should feel like a small burst.' },
  { a: 'd', b: 't', tip: 'd has no puff of air; t does. Think "d = dull", "t = turbo".' },
  { a: 'g', b: 'k', tip: 'g has no puff of air; k does. Same puff test as b/p.' },
  { a: 'j', b: 'q', tip: 'j has no puff of air; q does. Both use the same tongue position — only the puff differs.' },
  // Initials — retroflex vs flat
  { a: 'zh', b: 'z', tip: 'zh: curl your tongue tip back toward the roof. z: keep tongue flat behind your teeth.' },
  { a: 'ch', b: 'c', tip: 'ch: tongue curled back + puff of air. c: tongue flat + puff of air.' },
  { a: 'sh', b: 's', tip: 'sh: tongue curled back, like English "sh" but further back. s: tongue flat, like English "s".' },
  { a: 'r', b: 'l', tip: 'r starts like "zh" with a curled tongue, then buzzes. l touches the ridge behind your teeth and releases.' },
  { a: 'n', b: 'l', tip: 'n blocks air through the nose; l lets air flow around the sides of the tongue.' },
  // Finals — nasal endings
  { a: 'an', b: 'ang', tip: 'an ends at the teeth (tongue touches top teeth). ang ends in the throat — mouth stays open.' },
  { a: 'en', b: 'eng', tip: 'en closes at the teeth. eng resonates further back in the throat.' },
  { a: 'in', b: 'ing', tip: 'in closes at the teeth. ing ends with the back of the tongue raised toward the throat.' },
  // Finals — vowel confusions
  { a: 'ie', b: 'ei', tip: 'ie: starts with "ee" then opens to "eh" (like "yeah"). ei: starts open then closes to "ee" (like "hey").' },
  { a: 'uo', b: 'ou', tip: 'uo: starts with a round "w" shape then opens. ou: starts open then rounds (like English "oh").' },
  { a: 'an', b: 'en', tip: 'an: bright "ah" vowel. en: neutral "uh" vowel, mouth barely open.' },
];

/**
 * Format C — tone discrimination pairs
 * Groups all HSK vocab by stripped pinyin (tone-blind).
 * Returns groups where ≥2 words share the same base syllable.
 * Uses all vocab (no srsMap filter) per spec.
 */
export function getTonePairs(vocabById) {
  const allVocab = Object.values(vocabById);
  const groups = {};
  for (const v of allVocab) {
    const base = stripTones(v.pinyin);
    if (!base) continue;
    if (!groups[base]) groups[base] = [];
    groups[base].push({ id: v.id, hanzi: v.hanzi, pinyin: v.pinyin, english: v.english, hsk: v.hsk });
  }
  return Object.entries(groups)
    .map(([base, words]) => {
      // Deduplicate by hanzi — polyphonic chars (e.g. 好 hǎo / 好 hào) must not
      // appear as both options since the user cannot distinguish them visually.
      const seenHanzi = new Set();
      const uniqueHanzi = words.filter(w => {
        if (seenHanzi.has(w.hanzi)) return false;
        seenHanzi.add(w.hanzi);
        return true;
      });
      // Deduplicate by full pinyin (including tone) — homophones cannot be
      // distinguished by ear and must never form a pair.
      const seenPinyin = new Set();
      const unique = uniqueHanzi.filter(w => {
        if (seenPinyin.has(w.pinyin)) return false;
        seenPinyin.add(w.pinyin);
        return true;
      });
      return { base, words: unique };
    })
    .filter(({ words }) => words.length >= 2);
}

/**
 * Format D — sound confusion pairs
 * Scans all HSK vocab to find word pairs that exemplify each curated confusion.
 * Returns array of { typeLabel, tip, wordA, wordB }.
 * Uses all vocab (no srsMap filter) per spec.
 */
export function getSoundConfusionPairs(vocabById) {
  const allVocab = Object.values(vocabById);
  const results = [];

  for (const conf of CONFUSION_PAIRS) {
    const poolA = allVocab.filter(v => matchesPinyinPattern(stripTones(v.pinyin), conf.a));
    const poolB = allVocab.filter(v => matchesPinyinPattern(stripTones(v.pinyin), conf.b));

    if (poolA.length === 0 || poolB.length === 0) continue;

    // Shuffle to get variety across sessions
    const shuffledA = [...poolA].sort(() => Math.random() - 0.5);
    const shuffledB = [...poolB].sort(() => Math.random() - 0.5);
    const vA = shuffledA[0];
    const vB = shuffledB[0];

    results.push({
      typeLabel: `${conf.a} vs ${conf.b}`,
      tip: conf.tip,
      wordA: { id: vA.id, hanzi: vA.hanzi, pinyin: vA.pinyin, english: vA.english, hsk: vA.hsk },
      wordB: { id: vB.id, hanzi: vB.hanzi, pinyin: vB.pinyin, english: vB.english, hsk: vB.hsk },
    });
  }

  return results;
}
