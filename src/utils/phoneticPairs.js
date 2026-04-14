// ============================================================
// PHONETIC PAIRS — tone discrimination + sound confusion data
// ============================================================

const stripTones = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Extract tone number from a pinyin syllable (0 = neutral)
function getToneNum(syl) {
  const nfd = syl.normalize('NFD');
  if (nfd.includes('\u0304')) return 1; // macron ā
  if (nfd.includes('\u0301')) return 2; // acute á
  if (nfd.includes('\u030C')) return 3; // caron ǎ
  if (nfd.includes('\u0300')) return 4; // grave à
  return 0; // neutral / toneless
}

// Split a multi-syllable pinyin string into syllables
function splitPinyin(py) {
  return py.trim().split(/\s+/).filter(Boolean);
}

// Convert a 3rd-tone syllable to 2nd tone (for sandhi display)
function tone3to2(syl) {
  const nfd = syl.normalize('NFD');
  // Replace caron (\u030C) with acute (\u0301)
  const converted = nfd.replace(/\u030C/g, '\u0301');
  return converted.normalize('NFC');
}

// Apply 3rd+3rd sandhi to a pinyin string:
// Any 3rd tone followed immediately by another 3rd tone → becomes 2nd tone
function applySandhiToString(py) {
  const syls = splitPinyin(py);
  const result = [];
  for (let i = 0; i < syls.length; i++) {
    const cur = syls[i];
    const next = syls[i + 1];
    if (getToneNum(cur) === 3 && next && getToneNum(next) === 3) {
      result.push(tone3to2(cur));
    } else {
      result.push(cur);
    }
  }
  return result.join(' ');
}

// Remove tone mark from a syllable and add tone number suffix
function sylWithNum(syl) {
  const n = getToneNum(syl);
  const stripped = stripTones(syl);
  return n ? `${stripped}${n}` : stripped;
}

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
 * Scans HSK vocab to find word pairs that exemplify each curated confusion.
 * Returns array of { typeLabel, tip, wordA, wordB }.
 *
 * Requires SINGLE-SYLLABLE words so the target sound isn't buried in
 * unrelated syllables. For initial-consonant pairs (g/k, b/p, zh/z…)
 * we also try to find a MINIMAL PAIR — words with the same rime so the
 * only audible difference is the initial consonant.
 */
export function getSoundConfusionPairs(vocabById) {
  const allVocab = Object.values(vocabById);

  // Only single-syllable vocab (one pinyin syllable = one character words).
  // This keeps the confusion sound isolated instead of buried in a longer word.
  const singleSyl = allVocab.filter(v => v.pinyin && splitPinyin(v.pinyin).length === 1);

  // Extract the rime of a stripped single-syllable pinyin given its initial pattern.
  // e.g. stripTones('gǎn')='gan', pattern='g' → rime='an'
  const extractRime = (stripped, pat) =>
    stripped.startsWith(pat) ? stripped.slice(pat.length) : stripped;

  const results = [];

  for (const conf of CONFUSION_PAIRS) {
    const poolA = singleSyl.filter(v => matchesPinyinPattern(stripTones(v.pinyin), conf.a));
    const poolB = singleSyl.filter(v => matchesPinyinPattern(stripTones(v.pinyin), conf.b));

    if (poolA.length === 0 || poolB.length === 0) continue;

    let bestA = null, bestB = null;

    // Helper: extract the stem (everything before a given suffix) from a stripped syllable.
    // Used for finals: 'shan' - 'an' → 'sh' (the initial consonant / onset).
    const extractStem = (stripped, suffix) =>
      stripped.endsWith(suffix) ? stripped.slice(0, -suffix.length) : stripped;

    if (INITIAL_PATTERNS.has(conf.a)) {
      // Initial-consonant pair: minimal pair = same RIME (same vowel+ending, different onset).
      const rimeToB = new Map();
      for (const vB of poolB) {
        const rime = extractRime(stripTones(vB.pinyin), conf.b);
        if (!rimeToB.has(rime)) rimeToB.set(rime, []);
        rimeToB.get(rime).push(vB);
      }
      const shuffledA = [...poolA].sort(() => Math.random() - 0.5);
      for (const vA of shuffledA) {
        const rime = extractRime(stripTones(vA.pinyin), conf.a);
        const bCands = rimeToB.get(rime);
        if (bCands?.length) {
          bestA = vA;
          bestB = bCands[Math.floor(Math.random() * bCands.length)];
          break;
        }
      }
    } else {
      // Final pair (e.g. an/ang, en/eng, in/ing): minimal pair = same STEM (same onset,
      // different nasal ending). E.g. 'shan'→stem='sh', 'shang'→stem='sh' → match.
      const stemToB = new Map();
      for (const vB of poolB) {
        const stem = extractStem(stripTones(vB.pinyin), conf.b);
        if (!stemToB.has(stem)) stemToB.set(stem, []);
        stemToB.get(stem).push(vB);
      }
      const shuffledA = [...poolA].sort(() => Math.random() - 0.5);
      for (const vA of shuffledA) {
        const stem = extractStem(stripTones(vA.pinyin), conf.a);
        const bCands = stemToB.get(stem);
        if (bCands?.length) {
          bestA = vA;
          bestB = bCands[Math.floor(Math.random() * bCands.length)];
          break;
        }
      }
    }

    // Fall back to a random single-syllable pair if no minimal pair was found
    if (!bestA) {
      bestA = [...poolA].sort(() => Math.random() - 0.5)[0];
      bestB = [...poolB].sort(() => Math.random() - 0.5)[0];
    }

    results.push({
      typeLabel: `${conf.a} vs ${conf.b}`,
      tip: conf.tip,
      wordA: { id: bestA.id, hanzi: bestA.hanzi, pinyin: bestA.pinyin, english: bestA.english, spanish: bestA.spanish, hsk: bestA.hsk },
      wordB: { id: bestB.id, hanzi: bestB.hanzi, pinyin: bestB.pinyin, english: bestB.english, spanish: bestB.spanish, hsk: bestB.hsk },
    });
  }

  return results;
}

/**
 * Format E — Tone Sandhi pairs (3rd + 3rd → 2nd + 3rd)
 * Finds multi-syllable vocab words where two consecutive syllables are both
 * 3rd tone, so natural-speech sandhi applies.
 *
 * Returns array of:
 *   { type: 'sandhiPair', hanzi, english, pinyin (id), writtenPinyin, spokenPinyin,
 *     rule, optionA (written), optionB (spoken), correctOption: 'B' }
 */
export function getSandhiPairs(vocabById) {
  const allVocab = Object.values(vocabById);
  const results = [];

  for (const v of allVocab) {
    if (!v.pinyin || v.pinyin.trim() === '') continue;
    const syls = splitPinyin(v.pinyin);
    if (syls.length < 2) continue;

    // Check for any consecutive 3rd+3rd pair
    let hasSandhi = false;
    for (let i = 0; i < syls.length - 1; i++) {
      if (getToneNum(syls[i]) === 3 && getToneNum(syls[i + 1]) === 3) {
        hasSandhi = true;
        break;
      }
    }
    if (!hasSandhi) continue;

    const spokenPinyin = applySandhiToString(v.pinyin);
    if (spokenPinyin === v.pinyin) continue; // no change (shouldn't happen)

    results.push({
      type: 'sandhiPair',
      id: v.id,
      hanzi: v.hanzi,
      english: v.english,
      spanish: v.spanish,
      writtenPinyin: v.pinyin,
      spokenPinyin,
      rule: 'When two 3rd tones come together, the first one usually changes to 2nd tone in real speech. The second syllable stays 3rd tone.',
      // Options shown to learner: A = written (wrong), B = spoken (correct)
      optionA: v.pinyin,
      optionB: spokenPinyin,
      correctOption: 'B',
    });
  }

  // Shuffle and cap at a reasonable pool size
  return results.sort(() => Math.random() - 0.5).slice(0, 20);
}

/**
 * Format F — 一/不 tone sandhi rules
 * 一 (yī) rule: before 4th tone → yí (2nd); before 1st/2nd/3rd → yì (4th).
 * 不 (bù) rule: before 4th tone → bú (2nd); all others stay bù (4th).
 *
 * Returns array of:
 *   { type: 'sandhiRule', ruleChar: '一'|'不', contextWord, contextPinyin,
 *     combinedHanzi, writtenPinyin, spokenPinyin, rule, contextEnglish,
 *     optionA (written), optionB (spoken), correctOption: 'B' }
 */
export function getSandhiRules(vocabById) {
  const allVocab = Object.values(vocabById);
  const results = [];

  const YI_WRITTEN = 'yī'; // dictionary form

  for (const v of allVocab) {
    if (!v.pinyin) continue;
    const syls = splitPinyin(v.pinyin);
    if (syls.length < 1) continue;
    const firstTone = getToneNum(syls[0]);

    // ── 一 rule ───────────────────────────────────────────────────────────
    {
      const yiSpoken = firstTone === 4 ? 'yí' : 'yì'; // 2nd before 4th, else 4th
      if (firstTone >= 1 && firstTone <= 4) {
        const writtenPy = `${YI_WRITTEN} ${v.pinyin}`;
        const spokenPy = `${yiSpoken} ${v.pinyin}`;
        const toneDescription = firstTone === 4
          ? '一 changes from yī to yí before a 4th-tone syllable. It rises to make the transition smoother in real speech.'
          : '一 changes from yī to yì before a 1st, 2nd, or 3rd-tone syllable. It becomes a sharp 4th tone in real speech.';
        results.push({
          type: 'sandhiRule',
          ruleChar: '一',
          id: v.id,
          contextWord: v.hanzi,
          contextPinyin: v.pinyin,
          contextEnglish: v.english,
          contextSpanish: v.spanish,
          combinedHanzi: `一${v.hanzi}`,
          writtenPinyin: writtenPy,
          spokenPinyin: spokenPy,
          rule: toneDescription,
          optionA: writtenPy,
          optionB: spokenPy,
          correctOption: 'B',
        });
      }
    }

    // ── 不 rule ───────────────────────────────────────────────────────────
    if (firstTone === 4) {
      const buSpoken = 'bú'; // 2nd before 4th tone
      const writtenPy = `bù ${v.pinyin}`;
      const spokenPy = `${buSpoken} ${v.pinyin}`;
      results.push({
        type: 'sandhiRule',
        ruleChar: '不',
        id: v.id,
        contextWord: v.hanzi,
        contextPinyin: v.pinyin,
        contextEnglish: v.english,
        contextSpanish: v.spanish,
        combinedHanzi: `不${v.hanzi}`,
        writtenPinyin: writtenPy,
        spokenPinyin: spokenPy,
        rule: '不 changes from bù to bú before a 4th-tone syllable. It rises to make the transition smoother in real speech.',
        optionA: writtenPy,
        optionB: spokenPy,
        correctOption: 'B',
      });
    }
  }

  // Shuffle, keep a balanced mix of 一 and 不, cap at 20 total
  const yi = results.filter(r => r.ruleChar === '一').sort(() => Math.random() - 0.5).slice(0, 10);
  const bu = results.filter(r => r.ruleChar === '不').sort(() => Math.random() - 0.5).slice(0, 10);
  return [...yi, ...bu].sort(() => Math.random() - 0.5);
}
