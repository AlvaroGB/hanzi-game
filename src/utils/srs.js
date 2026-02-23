// ============================================================
// SM-2 SPACED REPETITION
// ============================================================
import { ELEMENTS } from '../constants/gameConfig.js';

export const newSrsCard = () => ({
  interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0,
});

export const sm2Update = (card, quality) => {
  const c = { ...card };
  c.lastSeen = Date.now();
  if (quality < 3) {
    c.repetitions = 0; c.interval = 0; c.nextReview = Date.now();
  } else {
    if (c.repetitions === 0) c.interval = 1;
    else if (c.repetitions === 1) c.interval = 3;
    else c.interval = Math.round(c.interval * c.easeFactor);
    c.repetitions++;
    c.easeFactor = Math.max(1.3, c.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
    c.nextReview = Date.now() + c.interval * 86400000;
  }
  return c;
};

// HSK level gating: unlock vocabulary progressively by stage
// HSK1 (497 words / 7 scrolls ≈ 71 stages) → HSK2 (748 words ≈ 107 more) → HSK3 (949 words ≈ 136 more)
export const getMaxHsk = (stageNum) => stageNum <= 72 ? 1 : stageNum <= 182 ? 2 : 3;

// Resolve effective HSK filter: custom override or auto-progression
// hskLevels: null = auto, [true,true,false] = HSK1+2 only, etc.
export const getEnabledHskLevels = (stageNum, hskLevels) => {
  if (hskLevels && Array.isArray(hskLevels)) {
    // Custom override — return set of enabled levels (1-indexed)
    const enabled = new Set();
    for (let i = 0; i < 3; i++) if (hskLevels[i]) enabled.add(i + 1);
    // Safety: if nothing enabled, fall back to auto
    if (enabled.size === 0) return new Set([1, 2, 3].filter(l => l <= getMaxHsk(stageNum)));
    return enabled;
  }
  // Auto: all levels up to current progression
  const maxHsk = getMaxHsk(stageNum);
  return new Set([1, 2, 3].filter(l => l <= maxHsk));
};

// Select vocabulary for SCROLLS - ALWAYS new/unseen terms for learning
// Scrolls are strictly for discovering NEW words. Review is handled by skills/shields only.
// If current HSK level is exhausted, unlock the next level early to keep feeding new content.
// Diversity filter: no two scroll words should share first character, pinyin root, or core meaning.
// hskLevels: null = auto-progression, [bool,bool,bool] = custom HSK level toggle
export const selectStageHanzi = (allVocab, srsMap, stageNum, count = 5, hskLevels = null) => {
  const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);
  const enabled = getEnabledHskLevels(stageNum, hskLevels);

  // Get unseen words from enabled HSK levels
  let unseen = allVocab
    .filter(v => enabled.has(v.hsk) && (!srsMap[v.id] || srsMap[v.id].lastSeen === 0));

  // If not enough unseen in enabled levels, expand to all levels (auto-unlock)
  if (unseen.length < count) {
    unseen = allVocab
      .filter(v => (!srsMap[v.id] || srsMap[v.id].lastSeen === 0));
  }

  // Prioritize lower HSK levels first, then shuffle within each level for variety
  const byLevel = new Map();
  for (const w of unseen) {
    if (!byLevel.has(w.hsk)) byLevel.set(w.hsk, []);
    byLevel.get(w.hsk).push(w);
  }
  const pool = [];
  for (const lvl of [1, 2, 3]) {
    if (byLevel.has(lvl)) pool.push(...shuffle(byLevel.get(lvl)));
  }

  // Diversity-aware selection: reject words too similar to already-picked scrolls
  const stripTones = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[0-9]/g, '').trim();
  const pRoot = s => { const p = stripTones(s); return p.length >= 2 ? p.slice(0, 2) : p; };
  const mKey = s => {
    const words = s.toLowerCase().replace(/[()]/g, '').split(/[\s,;/]+/);
    const skip = new Set(['a', 'an', 'the', 'to', 'be', 'of', 'in', 'on', 'at', 'for', 'not']);
    return words.find(w => w.length > 0 && !skip.has(w)) || words[0] || '';
  };

  const picked = [];
  const usedChar = new Set();
  const usedPinyin = new Set();
  const usedPinyinRoot = new Set();
  const usedMeaning = new Set();

  for (const v of pool) {
    if (picked.length >= count) break;
    const fc = v.hanzi[0];
    const pf = stripTones(v.pinyin);
    const pr = pRoot(v.pinyin);
    const mk = mKey(v.english);
    if (usedChar.has(fc) || usedPinyin.has(pf) || usedPinyinRoot.has(pr) || usedMeaning.has(mk)) continue;
    picked.push(v);
    usedChar.add(fc);
    usedPinyin.add(pf);
    usedPinyinRoot.add(pr);
    usedMeaning.add(mk);
  }

  // Relaxed fallback: drop pinyin-root check if we still need more words
  if (picked.length < count) {
    for (const v of pool) {
      if (picked.length >= count) break;
      if (picked.some(p => p.id === v.id)) continue;
      const fc = v.hanzi[0];
      const pf = stripTones(v.pinyin);
      const mk = mKey(v.english);
      if (usedChar.has(fc) || usedPinyin.has(pf) || usedMeaning.has(mk)) continue;
      picked.push(v);
      usedChar.add(fc);
      usedPinyin.add(pf);
      usedMeaning.add(mk);
    }
  }

  // Last resort: fill with anything unique
  if (picked.length < count) {
    for (const v of pool) {
      if (picked.length >= count) break;
      if (!picked.some(p => p.id === v.id)) picked.push(v);
    }
  }

  return shuffle(picked);
};

// Select 4 skills for the stage - ONLY from ALREADY STUDIED vocabulary (review)
// (Scrolls are for learning NEW words, skills are for REVIEWING known words)
// IMPORTANT: Never select words with identical pinyin (homophones) to avoid confusion
// Element vocab entries for the very first stage (pinyin of each element)
export const ELEMENT_VOCAB = [
  { hanzi: '火', pinyin: 'huǒ', english: 'fire', hsk: 1 },
  { hanzi: '冰', pinyin: 'bīng', english: 'ice', hsk: 1 },
  { hanzi: '雷', pinyin: 'léi', english: 'lightning', hsk: 1 },
  { hanzi: '石', pinyin: 'shí', english: 'stone', hsk: 1 },
];

export const selectStageSkills = (allVocab, srsMap, stageNum, hskLevels = null) => {
  const enabled = getEnabledHskLevels(stageNum, hskLevels);
  const available = allVocab.filter(v => enabled.has(v.hsk));
  // Review pool: ANY previously studied word regardless of HSK level toggle
  const studied = allVocab.filter(v => srsMap[v.id]?.lastSeen > 0);
  const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);

  // Stage 1 ALWAYS uses element names as skills — no shields to break,
  // and we want to teach the player how the four elements differ.
  if (stageNum === 1) {
    return ELEMENT_VOCAB.map((v, i) => ({
      element: ELEMENTS[i],
      vocab: v,
      key: String(i + 1),
      cooldown: 0,
    }));
  }

  // Prioritize words that are due for review (SRS-aware) and recently learned.
  // This makes skills complementary to scroll learning — reinforcing fresh vocabulary.
  const now = Date.now();
  const scored = studied.map(v => {
    const srs = srsMap[v.id];
    const interval = (srs.interval || 1) * 86400000; // days → ms
    const elapsed = now - (srs.lastSeen || 0);
    // Higher score = more urgently needs review
    // Due/overdue words score highest, recently-learned (low interval) score next
    const dueScore = elapsed >= interval ? 2 : elapsed / interval;
    const freshnessBonus = srs.interval <= 3 ? 0.5 : 0; // boost freshly learned words
    return { v, score: dueScore + freshnessBonus + Math.random() * 0.3 };
  });
  scored.sort((a, b) => b.score - a.score);
  let pool = scored.map(s => s.v);

  // If not enough studied words yet, pad with basic HSK1 words for beginners
  if (pool.length < 4) {
    const basics = available.slice(0, 30).filter(v => !pool.some(p => p.id === v.id));
    pool = [...pool, ...shuffle(basics)];
  }

  // --- Diversity-aware skill selection ---
  // Goal: pick 4 words that are distinct enough to be memorable, not confusable.
  // Reject candidates that are too similar to already-selected words:
  //  1. Same first character (哪里/哪些/哪儿 all start with 哪)
  //  2. Same pinyin root (first 2 toneless chars: na/na/na)
  //  3. Same core English meaning (where/where, which/which)
  //  4. Exact same pinyin (homophones)

  const stripTones = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[0-9]/g, '').trim();
  const pinyinRoot = s => { const p = stripTones(s); return p.length >= 2 ? p.slice(0, 2) : p; };
  // Extract core English meaning: first word, stripped of articles/prepositions
  const meaningKey = s => {
    const words = s.toLowerCase().replace(/[()]/g, '').split(/[\s,;/]+/);
    const skip = new Set(['a', 'an', 'the', 'to', 'be', 'of', 'in', 'on', 'at', 'for', 'not']);
    return words.find(w => w.length > 0 && !skip.has(w)) || words[0] || '';
  };

  // Synonym groups: prevent confusable English meanings as skills (critical for reverse stages)
  const SYNONYM_GROUPS = [
    ['big', 'large', 'huge', 'great'], ['small', 'little', 'tiny'],
    ['happy', 'glad', 'joyful', 'pleased'], ['sad', 'unhappy', 'upset'],
    ['fast', 'quick', 'rapid'], ['slow', 'sluggish'],
    ['pretty', 'beautiful', 'lovely', 'gorgeous', 'handsome', 'good-looking'],
    ['like', 'love', 'enjoy', 'fond'], ['hate', 'dislike'],
    ['want', 'wish', 'desire', 'hope'], ['need', 'require'],
    ['go', 'leave', 'depart'], ['come', 'arrive', 'reach'],
    ['look', 'see', 'watch', 'view'], ['listen', 'hear'],
    ['say', 'speak', 'talk', 'tell', 'chat'], ['ask', 'question', 'inquire'],
    ['eat', 'dine'], ['drink', 'sip'],
    ['buy', 'purchase'], ['sell', 'sale'],
    ['correct', 'right'], ['wrong', 'incorrect', 'mistake'],
    ['many', 'much', 'lot'], ['few', 'less', 'little'],
    ['good', 'nice', 'fine', 'well'], ['bad', 'poor'],
    ['new', 'fresh'], ['old', 'ancient', 'former'],
    ['long', 'lengthy'], ['short', 'brief'],
    ['hot', 'warm'], ['cold', 'cool', 'chilly'],
  ];
  const synonymLookup = new Map();
  SYNONYM_GROUPS.forEach(group => {
    const key = group[0];
    group.forEach(w => synonymLookup.set(w, key));
  });
  const meaningGroup = s => {
    const mk = meaningKey(s);
    return synonymLookup.get(mk) || mk;
  };

  const selected = [];
  const usedFirstChar = new Set();
  const usedPinyinFull = new Set();
  const usedPinyinRoot = new Set();
  const usedMeaning = new Set();

  for (const v of pool) {
    if (selected.length >= 4) break;

    const fc = v.hanzi[0];
    const pFull = stripTones(v.pinyin);
    const pRoot = pinyinRoot(v.pinyin);
    const mk = meaningGroup(v.english);

    // Reject if too similar to any already-selected word
    if (usedFirstChar.has(fc)) continue;
    if (usedPinyinFull.has(pFull)) continue;
    if (usedPinyinRoot.has(pRoot)) continue;
    if (usedMeaning.has(mk)) continue;

    selected.push(v);
    usedFirstChar.add(fc);
    usedPinyinFull.add(pFull);
    usedPinyinRoot.add(pRoot);
    usedMeaning.add(mk);
  }

  // Relaxed fallback: if strict rules couldn't find 4, relax pinyin-root check
  if (selected.length < 4) {
    for (const v of pool) {
      if (selected.length >= 4) break;
      if (selected.some(s => s.id === v.id)) continue;
      const fc = v.hanzi[0];
      const pFull = stripTones(v.pinyin);
      if (usedFirstChar.has(fc)) continue;
      if (usedPinyinFull.has(pFull)) continue;
      selected.push(v);
      usedFirstChar.add(fc);
      usedPinyinFull.add(pFull);
    }
  }

  // Last resort: just fill remaining slots with anything unique
  if (selected.length < 4) {
    for (const v of pool) {
      if (selected.length >= 4) break;
      if (!selected.some(s => s.id === v.id)) selected.push(v);
    }
  }

  return selected.slice(0, 4).map((v, i) => ({
    element: ELEMENTS[i],
    vocab: v,
    key: String(i + 1),
    cooldown: 0,
  }));
};
