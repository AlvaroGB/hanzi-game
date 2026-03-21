// ============================================================
// SENTENCE FORGE — Tokenizer, exercise generators, sentence selector
// Transforms the 4,836 example sentences into interactive exercises
// that teach beginners to combine words into sentences.
// ============================================================
import { ALL_VOCAB, VOCAB_BY_ID, EXAMPLE_SENTENCES, MULTI_MEANING, HANZI_TO_IDS } from './vocabData.js';
import { getConfusablesForWord } from './confusables.js';
import PARTICLE_GRAMMAR from './particleGrammar.js';
import PREPOSITION_GRAMMAR from './prepositionGrammar.js';

// ── Core function words: always treated as "known" for composability ──
// These are so fundamental that sentence exercises can use them even if
// the player hasn't explicitly studied them yet.
const CORE_FUNCTION_WORDS = new Set([
  // Pronouns
  '我', '你', '他', '她', '它', '我们', '你们', '他们',
  // Basic verbs
  '是', '有', '在', '去', '来', '做', '说', '看', '吃', '喝', '想', '要', '会', '能', '可以',
  // Particles & markers
  '的', '了', '吗', '呢', '不', '没', '很', '也', '都', '吧', '过', '着', '得',
  // Determiners & question words
  '这', '那', '什么', '哪', '几', '多少', '谁',
  // Numbers
  '一', '二', '两', '三', '四', '五', '六', '七', '八', '九', '十', '百',
  // Time
  '今天', '明天', '昨天', '现在',
  // Common
  '人', '个',
]);

// ── Build a lookup: hanzi → vocab entry (first match) ──
const _hanziToVocab = new Map();
ALL_VOCAB.forEach(v => {
  if (!_hanziToVocab.has(v.hanzi)) _hanziToVocab.set(v.hanzi, v);
});

// ── Tokenizer: segment Chinese sentence into vocabulary-aligned tokens ──
// Uses dynamic programming to find the tokenization that:
// 1. Maximizes known-word coverage
// 2. Prefers longer vocabulary entries
// 3. Minimizes total token count
function tokenizeSentence(zhStr, knownHanzi) {
  // Strip punctuation
  const text = zhStr.replace(/[。？！，、；：""''（）…—\s]/g, '');
  if (!text) return [];

  const n = text.length;
  // dp[i] = { score, tokens, prev } = best tokenization for text[0..i-1]
  // score = sum of (token_length * multiplier) for each token
  const dp = new Array(n + 1).fill(null);
  dp[0] = { score: 0, tokens: [] };

  for (let i = 0; i < n; i++) {
    if (!dp[i]) continue;

    // Try all possible next tokens starting at position i
    for (let len = 1; len <= Math.min(4, n - i); len++) {
      const candidate = text.slice(i, i + len);
      const vocab = _hanziToVocab.get(candidate);
      const isVocab = !!vocab;
      const isKnown = knownHanzi ? knownHanzi.has(candidate) : isVocab;
      const isCore = CORE_FUNCTION_WORDS.has(candidate);

      // Score: prefer longer matches, known words, and vocab words
      let tokenScore = 0;
      if (isVocab) {
        tokenScore = len * 10; // vocab match base
        if (isKnown || isCore) tokenScore += len * 5; // known bonus
      } else if (len === 1) {
        tokenScore = 1; // single-char fallback (low score)
      } else {
        continue; // multi-char non-vocab: skip
      }

      const newScore = dp[i].score + tokenScore;
      const j = i + len;
      if (!dp[j] || newScore > dp[j].score) {
        const token = vocab
          ? { hanzi: vocab.hanzi, pinyin: vocab.pinyin, english: vocab.english, type: vocab.type, id: vocab.id }
          : { hanzi: candidate, pinyin: '?', english: '?', type: null, id: null };
        dp[j] = { score: newScore, tokens: [...dp[i].tokens, token] };
      }
    }
  }

  return dp[n] ? dp[n].tokens : [];
}

// ── Difficulty scorer (1-5) ──
function getSentenceDifficulty(tokens) {
  let d = 1;
  if (tokens.length >= 5) d += 1;
  if (tokens.length >= 7) d += 1;
  if (tokens.some(t => t.type === 'particle' && t.hanzi !== '的' && t.hanzi !== '了')) d += 1;
  if (tokens.some(t => t.type === 'preposition')) d += 1;
  return Math.min(5, d);
}

// ── Check if sentence is fully composable from known + core words ──
function isComposable(tokens, knownHanzi) {
  return tokens.every(t =>
    knownHanzi.has(t.hanzi) || CORE_FUNCTION_WORDS.has(t.hanzi)
  );
}

// ── Generate a cloze (gap fill) exercise ──
function generateClozeExercise(sentence, tokens, sourceWordId, knownHanzi, numDistractors = 2, srsMap = null) {
  // Pick the blank: prefer non-core words the player has studied (most reviewable)
  // Avoid blanking single-char function words (too easy / too common)
  let blankIdx = -1;
  let bestScore = -1;

  tokens.forEach((t, i) => {
    let score = 0;
    if (t.id === sourceWordId) score += 10; // the word this sentence is an example of
    if (knownHanzi.has(t.hanzi) && !CORE_FUNCTION_WORDS.has(t.hanzi)) score += 5;
    if (t.hanzi.length >= 2) score += 3; // prefer multi-char words (more interesting)
    if (t.type === 'noun' || t.type === 'verb' || t.type === 'adjective') score += 2;
    if (CORE_FUNCTION_WORDS.has(t.hanzi) && t.hanzi.length === 1) score -= 5; // avoid blanking 的/了/etc
    if (score > bestScore) { bestScore = score; blankIdx = i; }
  });

  if (blankIdx === -1) blankIdx = 0;
  const answer = tokens[blankIdx];

  // Generate distractors: same type, similar HSK level, different word
  const distractors = [];
  const targetType = answer.type;
  const targetHsk = VOCAB_BY_ID[answer.id]?.hsk || 1;
  const used = new Set([answer.hanzi]);

  // Pass 0: confusedWith words (words the student actually mixes up)
  if (srsMap && answer.id && srsMap[answer.id]?.confusedWith) {
    const confused = Object.entries(srsMap[answer.id].confusedWith)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => VOCAB_BY_ID[id])
      .filter(Boolean);
    for (const v of confused) {
      if (distractors.length >= numDistractors) break;
      if (used.has(v.hanzi)) continue;
      distractors.push({ hanzi: v.hanzi, pinyin: v.pinyin, english: v.english, id: v.id });
      used.add(v.hanzi);
    }
  }

  // First pass: same type + known
  for (const v of ALL_VOCAB) {
    if (distractors.length >= numDistractors) break;
    if (used.has(v.hanzi)) continue;
    if (v.type !== targetType) continue;
    if (!knownHanzi.has(v.hanzi) && !CORE_FUNCTION_WORDS.has(v.hanzi)) continue;
    if (Math.abs((v.hsk || 1) - targetHsk) > 1) continue;
    distractors.push({ hanzi: v.hanzi, pinyin: v.pinyin, english: v.english, id: v.id });
    used.add(v.hanzi);
  }

  // Second pass: any known word if we need more
  if (distractors.length < numDistractors) {
    for (const v of ALL_VOCAB) {
      if (distractors.length >= numDistractors) break;
      if (used.has(v.hanzi)) continue;
      if (!knownHanzi.has(v.hanzi) && !CORE_FUNCTION_WORDS.has(v.hanzi)) continue;
      distractors.push({ hanzi: v.hanzi, pinyin: v.pinyin, english: v.english, id: v.id });
      used.add(v.hanzi);
    }
  }

  // Shuffle options
  const options = [
    { hanzi: answer.hanzi, pinyin: answer.pinyin, english: answer.english, id: answer.id, correct: true },
    ...distractors.map(d => ({ ...d, correct: false })),
  ];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }

  return {
    type: 'cloze',
    sentence,
    tokens,
    blankIndex: blankIdx,
    options,
    answer: answer.hanzi,
    sourceWord: sourceWordId,
    difficulty: getSentenceDifficulty(tokens),
  };
}

// ── Generate a word ordering exercise ──
function generateOrderingExercise(sentence, tokens, sourceWordId) {
  // Create shuffled indices (ensure it's actually shuffled)
  const indices = tokens.map((_, i) => i);
  let attempts = 0;
  do {
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    attempts++;
  } while (attempts < 10 && indices.every((v, i) => v === i));

  return {
    type: 'ordering',
    sentence,
    tokens,
    shuffledIndices: indices,
    sourceWord: sourceWordId,
    difficulty: getSentenceDifficulty(tokens),
  };
}

// ── Generate a listening (audio recognition) exercise ──
function generateListeningExercise(srsMap, knownHanzi) {
  const studied = ALL_VOCAB.filter(v => srsMap[v.id]?.lastSeen > 0);
  if (studied.length < 4) return null;

  const shuffled = [...studied].sort(() => Math.random() - 0.5);
  const target = shuffled[0];

  // Strip tones for homophone detection
  const stripTones = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[0-9\s]/g, '');
  const targetPy = stripTones(target.pinyin);
  const used = new Set([target.hanzi]);
  const distractors = [];

  // First pass: same type + similar HSK
  for (const v of shuffled) {
    if (distractors.length >= 3) break;
    if (used.has(v.hanzi)) continue;
    if (stripTones(v.pinyin) === targetPy) continue; // no homophones
    if (v.type === target.type && Math.abs((v.hsk || 1) - (target.hsk || 1)) <= 1) {
      distractors.push(v);
      used.add(v.hanzi);
    }
  }
  // Second pass: any studied word
  for (const v of shuffled) {
    if (distractors.length >= 3) break;
    if (used.has(v.hanzi)) continue;
    if (stripTones(v.pinyin) === targetPy) continue;
    distractors.push(v);
    used.add(v.hanzi);
  }
  if (distractors.length < 3) return null;

  // Shuffle options
  const options = [
    { hanzi: target.hanzi, pinyin: target.pinyin, english: target.english, id: target.id, correct: true },
    ...distractors.map(d => ({ hanzi: d.hanzi, pinyin: d.pinyin, english: d.english, id: d.id, correct: false })),
  ];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }

  return {
    type: 'listening',
    audioWord: target.hanzi,
    options,
    answer: target.hanzi,
    sourceWord: target.id,
    difficulty: target.hsk || 1,
  };
}

// ── Tone manipulation helpers for tonePick exercises ──
const _TONE_ALTS = {
  'ā': 'áǎà', 'á': 'āǎà', 'ǎ': 'āáà', 'à': 'āáǎ',
  'ē': 'éěè', 'é': 'ēěè', 'ě': 'ēéè', 'è': 'ēéě',
  'ī': 'íǐì', 'í': 'īǐì', 'ǐ': 'īíì', 'ì': 'īíǐ',
  'ō': 'óǒò', 'ó': 'ōǒò', 'ǒ': 'ōóò', 'ò': 'ōóǒ',
  'ū': 'úǔù', 'ú': 'ūǔù', 'ǔ': 'ūúù', 'ù': 'ūúǔ',
  'ǖ': 'ǘǚǜ', 'ǘ': 'ǖǚǜ', 'ǚ': 'ǖǘǜ', 'ǜ': 'ǖǘǚ',
};

function _wrongTones(pinyin) {
  const chars = [...pinyin];
  const positions = [];
  chars.forEach((ch, i) => { if (_TONE_ALTS[ch]) positions.push(i); });
  if (positions.length === 0) return [];
  const pos = positions[Math.floor(Math.random() * positions.length)];
  const alts = _TONE_ALTS[chars[pos]];
  return [...alts].map(alt => {
    const newChars = [...chars];
    newChars[pos] = alt;
    return newChars.join('');
  });
}

// ── Generate a tone pick exercise ──
function generateTonePickExercise(sentence, tokens, sourceWordId) {
  let target = null;
  let bestScore = -1;
  tokens.forEach(t => {
    if (!t.pinyin || t.pinyin === '?') return;
    const hasTone = [...t.pinyin].some(ch => _TONE_ALTS[ch]);
    if (!hasTone) return;
    let score = 0;
    if (t.id === sourceWordId) score += 10;
    if (t.hanzi.length >= 2) score += 5;
    if (!CORE_FUNCTION_WORDS.has(t.hanzi)) score += 3;
    score += Math.random();
    if (score > bestScore) { bestScore = score; target = t; }
  });
  if (!target) return null;
  const wrongTones = _wrongTones(target.pinyin);
  if (wrongTones.length < 3) return null;
  const options = [
    { pinyin: target.pinyin, correct: true },
    ...wrongTones.slice(0, 3).map(p => ({ pinyin: p, correct: false })),
  ];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return {
    type: 'tonePick',
    sentence,
    tokens,
    targetWord: { hanzi: target.hanzi, pinyin: target.pinyin, english: target.english },
    options: options.map(o => o.pinyin),
    correctIdx: options.findIndex(o => o.correct),
    sourceWord: sourceWordId,
    difficulty: getSentenceDifficulty(tokens),
  };
}

// ── Generate a translation pick exercise ──
function generateTranslationPickExercise(sentence, tokens, sourceWordId, sentencePool) {
  const correctEn = sentence.en;
  const pool = sentencePool
    .filter(s => s.en !== correctEn)
    .map(s => ({ en: s.en, lenDiff: Math.abs(s.en.length - correctEn.length) }))
    .sort((a, b) => a.lenDiff - b.lenDiff);
  if (pool.length < 3) return null;
  const top = pool.slice(0, Math.min(12, pool.length));
  const shuffled = top.sort(() => Math.random() - 0.5);
  const distractors = shuffled.slice(0, 3).map(d => d.en);
  const options = [
    { en: correctEn, correct: true },
    ...distractors.map(en => ({ en, correct: false })),
  ];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return {
    type: 'translationPick',
    sentence,
    tokens,
    options: options.map(o => o.en),
    correctIdx: options.findIndex(o => o.correct),
    sourceWord: sourceWordId,
    difficulty: getSentenceDifficulty(tokens),
  };
}

// ── Generate a meaning-in-context exercise (multi-meaning word disambiguation) ──
function generateMeaningInContextExercise(sentence, tokens, sourceWordId) {
  let target = null;
  let siblings = [];
  for (const t of tokens) {
    if (!t.id || !MULTI_MEANING.has(t.hanzi)) continue;
    const allIds = HANZI_TO_IDS[t.hanzi];
    const sibs = allIds.filter(id => id !== t.id).map(id => VOCAB_BY_ID[id]).filter(Boolean);
    if (sibs.length > 0) { target = t; siblings = sibs; break; }
  }
  if (!target) return null;
  const correctMeaning = target.english;
  const used = new Set([correctMeaning.toLowerCase()]);
  const distractors = [];
  for (const sib of siblings) {
    if (distractors.length >= 3) break;
    if (used.has(sib.english.toLowerCase())) continue;
    distractors.push(sib.english);
    used.add(sib.english.toLowerCase());
  }
  if (distractors.length < 3) {
    const shuffledVocab = [...ALL_VOCAB].sort(() => Math.random() - 0.5);
    for (const v of shuffledVocab) {
      if (distractors.length >= 3) break;
      if (used.has(v.english.toLowerCase())) continue;
      if (v.type === target.type) { distractors.push(v.english); used.add(v.english.toLowerCase()); }
    }
  }
  if (distractors.length < 3) {
    const shuffledVocab = [...ALL_VOCAB].sort(() => Math.random() - 0.5);
    for (const v of shuffledVocab) {
      if (distractors.length >= 3) break;
      if (used.has(v.english.toLowerCase())) continue;
      distractors.push(v.english); used.add(v.english.toLowerCase());
    }
  }
  if (distractors.length < 3) return null;
  const options = [
    { en: correctMeaning, correct: true },
    ...distractors.slice(0, 3).map(en => ({ en, correct: false })),
  ];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return {
    type: 'meaningInContext',
    sentence,
    tokens,
    targetWord: { hanzi: target.hanzi, pinyin: target.pinyin, english: target.english, id: target.id },
    options: options.map(o => o.en),
    correctIdx: options.findIndex(o => o.correct),
    sourceWord: sourceWordId,
    difficulty: getSentenceDifficulty(tokens),
  };
}

// ── Generate a progressive extension exercise ──
// Player builds a sentence step-by-step: start with core (subject+verb+object),
// then insert extensions (time, place, manner, particles) one at a time.
function generateExtensionExercise(sentence, tokens, sourceWordId) {
  if (tokens.length < 3) return null;

  // Extension-classifiable token types
  const TIME_WORDS = new Set(['今天', '明天', '昨天', '现在', '以前', '以后', '每天', '每年', '刚才', '马上', '已经', '常常', '经常', '总是', '一直', '平时', '有时候', '最近']);
  const MANNER_ADVERBS = new Set(['很', '也', '都', '真', '非常', '特别', '比较', '最', '更', '太', '还', '又', '再', '才', '就', '只', '一起']);
  const LOCATION_PREPS = new Set(['在', '从', '到', '往', '向', '对', '跟', '和', '给', '离', '把', '被']);

  // Step 1: pre-classify known extension tokens FIRST, before core detection
  const roles = new Array(tokens.length).fill(null);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    // Sentence-final particles
    if (t.type === 'particle' && (t.hanzi === '吗' || t.hanzi === '呢' || t.hanzi === '吧' || t.hanzi === '啊')) { roles[i] = 'final_particle'; continue; }
    // Verb-attached particles
    if (t.type === 'particle' && (t.hanzi === '了' || t.hanzi === '过' || t.hanzi === '着')) { roles[i] = 'verb_particle'; continue; }
    // Structural
    if (t.hanzi === '的' || t.hanzi === '得') { roles[i] = 'core'; continue; }
    // Negation markers → extension
    if (t.hanzi === '不' || t.hanzi === '没' || t.hanzi === '没有') { roles[i] = 'negation'; continue; }
    // Time words → extension
    if (TIME_WORDS.has(t.hanzi) || t.type === 'time') { roles[i] = 'time'; continue; }
    // Manner adverbs → extension
    if (MANNER_ADVERBS.has(t.hanzi)) { roles[i] = 'manner'; continue; }
    // Adverbs → extension
    if (t.type === 'adverb') { roles[i] = 'manner'; continue; }
    // Prepositions → extension
    if (t.type === 'preposition' || LOCATION_PREPS.has(t.hanzi)) { roles[i] = 'location'; continue; }
  }

  // Step 2: among the remaining un-classified tokens, identify core (subject + verb/adj + object)
  let foundSubject = false, foundPredicate = false, foundObject = false;
  for (let i = 0; i < tokens.length; i++) {
    if (roles[i]) continue; // already extension or structural
    const t = tokens[i];
    if (!foundSubject && (t.type === 'pronoun' || t.type === 'noun')) {
      roles[i] = 'core'; foundSubject = true; continue;
    }
    if (!foundPredicate && (t.type === 'verb' || t.type === 'adjective')) {
      roles[i] = 'core'; foundPredicate = true; continue;
    }
    if (foundPredicate && !foundObject && (t.type === 'noun' || t.type === 'measure')) {
      roles[i] = 'core'; foundObject = true; continue;
    }
  }

  // If no predicate found, try any remaining verb
  if (!foundPredicate) {
    for (let i = 0; i < tokens.length; i++) {
      if (!roles[i] && (tokens[i].type === 'verb' || tokens[i].type === 'adjective')) {
        roles[i] = 'core'; foundPredicate = true; break;
      }
    }
  }
  if (!foundPredicate) return null;

  // Step 3: everything else un-classified becomes 'extra' extension
  for (let i = 0; i < tokens.length; i++) {
    if (!roles[i]) roles[i] = 'extra';
  }

  // Collect core and extension indices
  const coreIndices = [];
  const extensionIndices = [];
  for (let i = 0; i < tokens.length; i++) {
    if (roles[i] === 'core') coreIndices.push(i);
    else extensionIndices.push(i);
  }

  // Need at least 1 core + 1 extension, and at least 2 total core tokens for a meaningful base
  if (coreIndices.length < 1 || extensionIndices.length < 1) return null;
  // Cap at 3 extension steps (keep it manageable)
  if (extensionIndices.length > 3) return null;

  // Build steps: each extension token must be inserted into the growing sentence.
  // The "growing sentence" starts as coreIndices, then each step inserts one token.
  // correctPosition = where in the growing array this token belongs.
  const LABEL_MAP = {
    time: 'WHEN', location: 'WHERE', manner: 'HOW',
    verb_particle: 'ASPECT', final_particle: 'TONE',
    negation: 'NEGATE', extra: 'ADD',
  };

  // Sort extensions by their role priority (mirrors Chinese grammar order)
  const ROLE_ORDER = { negation: 0, time: 1, location: 2, manner: 3, extra: 4, verb_particle: 5, final_particle: 6 };
  const sortedExtensions = [...extensionIndices].sort((a, b) =>
    (ROLE_ORDER[roles[a]] ?? 5) - (ROLE_ORDER[roles[b]] ?? 5)
  );

  // Simulate the growing sentence to compute correct insertion positions
  const steps = [];
  const growing = [...coreIndices]; // indices into original tokens array
  for (const extIdx of sortedExtensions) {
    // Find where extIdx belongs in the original token order within the growing array
    let insertPos = growing.length; // default: end
    for (let g = 0; g < growing.length; g++) {
      if (growing[g] > extIdx) { insertPos = g; break; }
    }
    const t = tokens[extIdx];
    steps.push({
      tokenIndex: extIdx,
      label: LABEL_MAP[roles[extIdx]] || 'ADD',
      hint: `${t.hanzi} — ${t.english}`,
      correctPosition: insertPos,
    });
    growing.splice(insertPos, 0, extIdx);
  }

  return {
    type: 'extension',
    sentence,
    tokens,
    coreIndices,
    steps,
    sourceWord: sourceWordId,
    difficulty: getSentenceDifficulty(tokens),
  };
}

// ── Transformation drill helpers ──
// Detect V得C (verb-degree complement) pattern: verb immediately followed by 得
const _hasDeComplement = (tokens) => tokens.some((t, i) =>
  t.hanzi === '得' && i > 0 && (tokens[i - 1].type === 'verb' || tokens[i - 1].type === 'modal verb')
);
// Check if a token is any kind of verb (including modal verbs like 愿意, 会, 能)
const _isAnyVerb = (t) => t.type === 'verb' || t.type === 'modal verb';

// ── Transformation drill rules ──
const TRANSFORM_RULES = [
  {
    id: 'negate_bu', label: 'Make it negative', emoji: '🚫',
    canApply(tokens) {
      // Need a verb/modal verb, no existing negation
      // Skip V得C structures — negation requires restructuring (说得不对, not 不说得对)
      return tokens.some(_isAnyVerb) &&
        !tokens.some(t => t.hanzi === '不' || t.hanzi === '没' || t.hanzi === '没有') &&
        !tokens.some(t => t.hanzi === '了') && // 不 doesn't negate 了 sentences
        !_hasDeComplement(tokens);
    },
    apply(tokens) {
      const result = [];
      let inserted = false;
      // Insert 不 before the first modal verb if present, else before first regular verb
      const hasModal = tokens.some(t => t.type === 'modal verb');
      for (const t of tokens) {
        if (!inserted && (hasModal ? t.type === 'modal verb' : t.type === 'verb')) {
          result.push({ hanzi: '不', pinyin: 'bù', english: 'not', type: 'adverb', id: '不' });
          inserted = true;
        }
        result.push(t);
      }
      return { newTokens: result, explanation: '不 goes directly before the verb to negate it' };
    }
  },
  {
    id: 'question_ma', label: 'Make it a question', emoji: '❓',
    canApply(tokens) {
      // No existing question markers
      return !tokens.some(t => t.hanzi === '吗' || t.hanzi === '呢' || t.hanzi === '什么' || t.hanzi === '谁' || t.hanzi === '哪');
    },
    apply(tokens) {
      const result = [...tokens];
      result.push({ hanzi: '吗', pinyin: 'ma', english: '(question)', type: 'particle', id: '吗' });
      return { newTokens: result, explanation: '吗 goes at the end of a statement to turn it into a yes/no question' };
    }
  },
  {
    id: 'add_le', label: 'Mark as completed', emoji: '✅',
    canApply(tokens) {
      return tokens.some(t => t.type === 'verb') &&
        !tokens.some(t => t.hanzi === '了') &&
        !tokens.some(t => t.hanzi === '没' || t.hanzi === '没有') &&
        !tokens.some(t => t.hanzi === '着'); // progressive 着 contradicts completion 了
    },
    apply(tokens) {
      // V得C pattern: 了 goes at the end, not between verb and 得
      if (_hasDeComplement(tokens)) {
        const result = [...tokens];
        result.push({ hanzi: '了', pinyin: 'le', english: '(completed)', type: 'particle', id: '了' });
        return { newTokens: result, explanation: '了 goes at the end when a verb has a 得 complement' };
      }
      // Normal case: 了 after the main verb (skip modal verbs — 愿意了 is wrong, 帮忙了 is right)
      const result = [];
      let inserted = false;
      for (const t of tokens) {
        result.push(t);
        if (!inserted && t.type === 'verb') {
          result.push({ hanzi: '了', pinyin: 'le', english: '(completed)', type: 'particle', id: '了' });
          inserted = true;
        }
      }
      return { newTokens: result, explanation: '了 after a verb marks the action as completed' };
    }
  },
  {
    id: 'negate_mei', label: 'Negate the past action', emoji: '🚫',
    canApply(tokens) {
      // Must have 了 to negate with 没 (没 negates past actions)
      // Skip V得C — 没 + V得C requires restructuring
      return tokens.some(t => t.hanzi === '了') && tokens.some(t => t.type === 'verb') &&
        !tokens.some(t => t.hanzi === '没' || t.hanzi === '没有' || t.hanzi === '不') &&
        !_hasDeComplement(tokens);
    },
    apply(tokens) {
      const result = [];
      let inserted = false;
      // Insert 没 before modal verb if present, else before main verb
      const hasModal = tokens.some(t => t.type === 'modal verb');
      for (const t of tokens) {
        if (t.hanzi === '了') continue; // remove 了
        if (!inserted && (hasModal ? t.type === 'modal verb' : t.type === 'verb')) {
          result.push({ hanzi: '没', pinyin: 'méi', english: 'not (past)', type: 'adverb', id: '没' });
          inserted = true;
        }
        result.push(t);
      }
      return { newTokens: result, explanation: '没 before the verb negates past actions — 了 is removed' };
    }
  },
];

// ── Generate a transformation drill exercise ──
function generateTransformExercise(sentence, tokens, sourceWordId) {
  if (tokens.length < 2) return null;

  // Filter applicable rules
  const applicable = TRANSFORM_RULES.filter(r => r.canApply(tokens));
  if (applicable.length === 0) return null;

  const rule = applicable[Math.floor(Math.random() * applicable.length)];
  const { newTokens, explanation } = rule.apply(tokens);

  // Create shuffled indices for the target tokens
  const indices = newTokens.map((_, i) => i);
  let attempts = 0;
  do {
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    attempts++;
  } while (attempts < 10 && indices.every((v, i) => v === i));

  return {
    type: 'transform',
    sentence,
    tokens,
    rule: { id: rule.id, label: rule.label, emoji: rule.emoji },
    targetTokens: newTokens,
    shuffledTargetIndices: indices,
    explanation,
    sourceWord: sourceWordId,
    difficulty: getSentenceDifficulty(tokens),
  };
}

// ── Get grammar hint for a sentence (for wrong-answer feedback) ──
function getGrammarHint(tokens) {
  for (const t of tokens) {
    if (t.type === 'particle' && PARTICLE_GRAMMAR[t.hanzi]) {
      const pg = PARTICLE_GRAMMAR[t.hanzi];
      return { word: t.hanzi, pattern: pg.pattern, tip: pg.tip };
    }
    if (t.type === 'preposition' && PREPOSITION_GRAMMAR[t.hanzi]) {
      const pg = PREPOSITION_GRAMMAR[t.hanzi];
      return { word: t.hanzi, pattern: pg.pattern, tip: pg.tip };
    }
  }
  // Generic SVO hint
  return { word: null, pattern: 'Subject + Verb + Object', tip: 'Chinese follows Subject-Verb-Object order, like English. But time and place come BEFORE the verb.' };
}

// ── Generate a hanzi pick exercise (visual discrimination) ──
function generateHanziPickExercise(sourceWordId) {
  const vocab = VOCAB_BY_ID[sourceWordId];
  if (!vocab) return null;
  const confusableInfo = getConfusablesForWord(vocab.hanzi);
  if (confusableInfo.length === 0) return null;

  const isSingleChar = vocab.hanzi.length === 1;

  if (isSingleChar) {
    // Single char: distractors are the confusable chars directly
    const pool = confusableInfo[0].confusables.slice();
    // Shuffle and pick up to 3
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const distractors = pool.slice(0, 3);
    if (distractors.length === 0) return null;
    const options = [...distractors.map(h => ({ hanzi: h })), { hanzi: vocab.hanzi }];
    // Shuffle options
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    return {
      type: 'hanziPick',
      targetWord: { hanzi: vocab.hanzi, pinyin: vocab.pinyin, english: vocab.english, id: vocab.id },
      options,
      correctIdx: options.findIndex(o => o.hanzi === vocab.hanzi),
      sourceWord: sourceWordId,
      difficulty: vocab.hsk || 1,
    };
  } else {
    // Multi-char: swap one character to create distractor words
    // Pick a character that has confusables
    const eligible = confusableInfo.filter(c => c.confusables.length > 0);
    if (eligible.length === 0) return null;
    const target = eligible[Math.floor(Math.random() * eligible.length)];
    const charIdx = vocab.hanzi.indexOf(target.char);
    const pool = target.confusables.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const distractors = pool.slice(0, 3).map(confChar => {
      const chars = [...vocab.hanzi];
      chars[charIdx] = confChar;
      return { hanzi: chars.join('') };
    });
    if (distractors.length === 0) return null;
    const options = [...distractors, { hanzi: vocab.hanzi }];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    return {
      type: 'hanziPick',
      targetWord: { hanzi: vocab.hanzi, pinyin: vocab.pinyin, english: vocab.english, id: vocab.id },
      options,
      correctIdx: options.findIndex(o => o.hanzi === vocab.hanzi),
      sourceWord: sourceWordId,
      difficulty: vocab.hsk || 1,
    };
  }
}

// ── Spice profiles (1-5): control difficulty, length, and exercise types ──
const SPICE_PROFILES = {
  1: { maxDifficulty: 1, maxLen: 8,  minLen: 2, maxTokens: 5, distractors: 2, label: 'Mild',
       types: ['cloze', 'tonePick', 'listening'] },
  2: { maxDifficulty: 2, maxLen: 10, minLen: 2, maxTokens: 6, distractors: 2, label: 'Warm',
       types: ['cloze', 'tonePick', 'listening', 'ordering', 'translationPick', 'transform', 'hanziPick'] },
  3: { maxDifficulty: 3, maxLen: 12, minLen: 2, maxTokens: 8, distractors: 3, label: 'Medium',
       types: ['cloze', 'tonePick', 'listening', 'ordering', 'translationPick', 'meaningInContext', 'extension', 'transform', 'hanziPick'] },
  4: { maxDifficulty: 4, maxLen: 16, minLen: 3, maxTokens: 9, distractors: 3, label: 'Hot',
       types: ['cloze', 'tonePick', 'listening', 'ordering', 'translationPick', 'meaningInContext', 'extension', 'transform', 'hanziPick'] },
  5: { maxDifficulty: 5, maxLen: 20, minLen: 4, maxTokens: 10, distractors: 4, label: 'Inferno',
       types: ['cloze', 'tonePick', 'listening', 'ordering', 'translationPick', 'meaningInContext', 'extension', 'transform', 'hanziPick'] },
};

// Minimum studied words needed for each exercise type to become available
const TYPE_THRESHOLDS = {
  cloze: 0, tonePick: 0, listening: 15, ordering: 30, translationPick: 20, meaningInContext: 30,
  extension: 40, transform: 25, hanziPick: 15,
};

// ── Main sentence selector: pick exercises for the player ──
// recentWords: array of vocab entries from just-completed stage review (or null for standalone)
// count: how many exercises to generate
// spice: 1-5 difficulty level (default 3)
function selectSentenceExercises(srsMap, recentWords, count, spice = 3) {
  const profile = SPICE_PROFILES[Math.max(1, Math.min(5, spice))] || SPICE_PROFILES[3];
  const studied = new Set(
    Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0)
  );
  const studiedCount = studied.size;

  // Build known-hanzi set (studied vocab hanzi + core function words)
  const knownHanzi = new Set(CORE_FUNCTION_WORDS);
  studied.forEach(id => {
    const v = VOCAB_BY_ID[id];
    if (v) knownHanzi.add(v.hanzi);
  });

  // Recent word IDs for priority
  const recentIds = new Set(recentWords ? recentWords.map(w => w.id) : []);

  // Gather composable sentences
  const candidates = [];
  for (const [wordId, sentences] of Object.entries(EXAMPLE_SENTENCES)) {
    // The source word must be studied or core
    if (!studied.has(wordId) && !CORE_FUNCTION_WORDS.has(wordId)) continue;

    for (const sent of sentences) {
      const zh = sent.zh.replace(/[。？！，、；：""''（）…—]/g, '');
      if (zh.length > profile.maxLen) continue;
      if (zh.length < profile.minLen) continue;

      const tokens = tokenizeSentence(zh, knownHanzi);
      if (tokens.length < 2 || tokens.length > profile.maxTokens) continue;
      if (!isComposable(tokens, knownHanzi)) continue;

      // Check for unresolved tokens (pinyin='?' means unknown char)
      if (tokens.some(t => t.pinyin === '?')) continue;

      const difficulty = getSentenceDifficulty(tokens);
      if (difficulty > profile.maxDifficulty) continue;

      const recencyBonus = recentIds.has(wordId) ? 10 : 0;
      // Higher spice favors harder sentences
      const difficultyBias = spice >= 4 ? difficulty * 1.5 : (5 - difficulty);
      // Production weakness bonus: prioritise words where production skill is most overdue/unseen
      let productionBonus = 0;
      if (srsMap) {
        const entry = srsMap[wordId];
        if (entry && typeof entry.recall === 'object') {
          const prodCard = entry.production || { lastSeen: 0, nextReview: 0 };
          if (prodCard.lastSeen === 0) {
            productionBonus = 5; // never tested in production mode
          } else {
            const overdueDays = (Date.now() - (prodCard.nextReview || 0)) / 86400000;
            if (overdueDays > 0) productionBonus = Math.min(5, overdueDays * 2);
          }
        }
      }
      const score = recencyBonus + difficultyBias + productionBonus + (Math.random() * 2);

      candidates.push({ sentence: sent, tokens, sourceWord: wordId, difficulty, score });
    }
  }

  // Sort by score descending
  candidates.sort((a, b) => b.score - a.score);

  // Pick diverse exercises (no duplicate source words)
  const picked = [];
  const usedWords = new Set();
  for (const c of candidates) {
    if (picked.length >= count) break;
    if (usedWords.has(c.sourceWord)) continue;
    usedWords.add(c.sourceWord);
    picked.push(c);
  }

  // Determine eligible exercise types from spice profile + studied count thresholds
  const typePool = profile.types.filter(t => studiedCount >= TYPE_THRESHOLDS[t]);
  if (typePool.length === 0) typePool.push('cloze');

  // Assign pack types: groups of 4 same-type exercises, no back-to-back repeat
  const PACK_SIZE = 4;
  const packTypes = [];
  let lastType = null;
  for (let i = 0; i < picked.length; i++) {
    if (i % PACK_SIZE === 0) {
      const choices = typePool.length > 1 ? typePool.filter(t => t !== lastType) : typePool;
      lastType = choices[Math.floor(Math.random() * choices.length)];
    }
    packTypes.push(lastType);
  }

  // Build sentence pool for translationPick distractors
  const sentencePool = candidates.map(c => c.sentence);

  return picked.map((c, idx) => {
    const type = packTypes[idx];
    if (type === 'listening') {
      const ex = generateListeningExercise(srsMap, knownHanzi);
      if (ex) return ex;
    }
    if (type === 'tonePick') {
      const ex = generateTonePickExercise(c.sentence, c.tokens, c.sourceWord);
      if (ex) return ex;
    }
    if (type === 'translationPick') {
      const ex = generateTranslationPickExercise(c.sentence, c.tokens, c.sourceWord, sentencePool);
      if (ex) return ex;
    }
    if (type === 'meaningInContext') {
      const ex = generateMeaningInContextExercise(c.sentence, c.tokens, c.sourceWord);
      if (ex) return ex;
    }
    if (type === 'extension' && c.tokens.length >= 4) {
      const ex = generateExtensionExercise(c.sentence, c.tokens, c.sourceWord);
      if (ex) return ex;
    }
    if (type === 'transform') {
      const ex = generateTransformExercise(c.sentence, c.tokens, c.sourceWord);
      if (ex) return ex;
    }
    if (type === 'hanziPick') {
      const ex = generateHanziPickExercise(c.sourceWord);
      if (ex) return ex;
    }
    if (type === 'ordering' && c.tokens.length > 3) {
      return generateOrderingExercise(c.sentence, c.tokens, c.sourceWord);
    }
    // Fallback to cloze
    return generateClozeExercise(c.sentence, c.tokens, c.sourceWord, knownHanzi, profile.distractors, srsMap);
  });
}

// ── How many exercises to show based on studied word count ──
function getExerciseCount(studiedCount) {
  if (studiedCount < 15) return 0;
  if (studiedCount < 30) return 1;
  if (studiedCount < 80) return 2;
  return 3;
}

export {
  CORE_FUNCTION_WORDS,
  SPICE_PROFILES,
  tokenizeSentence,
  getSentenceDifficulty,
  isComposable,
  generateClozeExercise,
  generateOrderingExercise,
  generateListeningExercise,
  generateTonePickExercise,
  generateTranslationPickExercise,
  generateMeaningInContextExercise,
  generateExtensionExercise,
  generateTransformExercise,
  getGrammarHint,
  selectSentenceExercises,
  getExerciseCount,
};
