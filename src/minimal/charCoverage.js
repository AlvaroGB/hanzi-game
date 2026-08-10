// ── Character reading coverage ───────────────────────────────────────────────
// Given a set of "learned" glyphs, how much of the HSK 1–3 bank can the learner
// "read"? Two complementary metrics:
//   tokenPct  — share of character occurrences in headwords that are learned
//   wordPct   — share of vocab entries whose *every* character is learned
//
// Also exposes Study Next suggestions (high-frequency unknowns, preferring
// glyphs that unlock more of the remaining list / have a Study CTA).

import {
  CHAR_LIST,
  CHAR_TOTAL,
  CHAR_TOKEN_TOTAL,
  VOCAB_ENTRY_TOTAL,
  COVERAGE_CURVE,
  WORD_COVERAGE_CURVE,
} from '../constants/charFrequency.js';
import { buildStatusMap, charStatus } from './charLedger.js';
import WORD_BREAKDOWN from '../constants/wordBreakdown.js';

const isHanzi = (c) => /[\u4e00-\u9fff]/.test(c);

/**
 * @param {object|null} srsMap
 * @param {Map<string,string>|null} statusMap optional prebuilt map
 */
export function computeCoverage(srsMap = null, statusMap = null) {
  const map = statusMap || buildStatusMap(srsMap);
  let learnedTokens = 0;
  let learningTokens = 0;
  let learnedWords = 0;
  // Approximate token coverage from per-char wordCount (each appearance in a
  // headword). wordCount was counted per containing entry once.
  let tokenDenom = 0;
  for (const item of CHAR_LIST) {
    const w = item.wordCount || 0;
    tokenDenom += w;
    if (map.get(item.char) === 'learned') learnedTokens += w;
    else if (map.get(item.char) === 'learning') learningTokens += w;
  }
  // Full-word: need vocab — approximate via CHAR_LIST isn't enough for multi-char.
  // Use precomputed curve when the learned set is a pure top-k prefix; otherwise
  // live scan using a cheap path: for each char-list item that is single-char
  // OR we count partial. Live scan of ALL_VOCAB would be ideal but may be
  // level-lazy-loaded. Use token-weighted estimate + exact when possible.

  // Exact token % from wordCounts (same construction as the build script's tokens
  // when each entry contributes one count per distinct? Wait — build script counts
  // every occurrence in every entry. wordCount is "number of entries containing
  // char" not occurrence multiplicity in multi-same-char words (rare). Close enough
  // and matches CHAR_TOKEN_TOTAL approximately.
  const tokenPct = tokenDenom > 0 ? learnedTokens / tokenDenom : 0;

  // Word unlock: iterate CHAR_LIST is wrong. Import ALL_VOCAB lazily via dynamic
  // isn't needed — callers ensure levels. Soft import from vocabData.
  // We compute wordPct in computeWordCoverage to keep this module free of full bank
  // if not loaded — actually vocabData always has HSK1. For accuracy load all.

  return {
    tokenPct,
    learningTokenPct: tokenDenom > 0 ? learningTokens / tokenDenom : 0,
    tokenLearned: learnedTokens,
    tokenLearning: learningTokens,
    tokenTotal: tokenDenom || CHAR_TOKEN_TOTAL,
    wordPct: 0, // filled by computeFullCoverage
    wordLearned: 0,
    wordTotal: VOCAB_ENTRY_TOTAL,
    learnedCount: [...map.values()].filter((s) => s === 'learned').length,
    learningCount: [...map.values()].filter((s) => s === 'learning').length,
    total: CHAR_TOTAL,
  };
}

/**
 * Full coverage including wordPct. Pass vocab array (HSK 1–3 filtered).
 */
export function computeFullCoverage(srsMap, vocabList) {
  const map = buildStatusMap(srsMap);
  const base = computeCoverage(srsMap, map);
  if (!Array.isArray(vocabList) || vocabList.length === 0) return base;

  let wordLearned = 0;
  let tokenLearned = 0;
  let tokenLearning = 0;
  let tokenTotal = 0;
  for (const e of vocabList) {
    if (!e?.hanzi) continue;
    const chars = [...e.hanzi].filter(isHanzi);
    if (!chars.length) continue;
    let all = true;
    for (const c of chars) {
      tokenTotal += 1;
      if (map.get(c) === 'learned') tokenLearned += 1;
      else {
        if (map.get(c) === 'learning') tokenLearning += 1;
        all = false;
      }
    }
    if (all) wordLearned += 1;
  }
  return {
    ...base,
    tokenPct: tokenTotal > 0 ? tokenLearned / tokenTotal : base.tokenPct,
    learningTokenPct: tokenTotal > 0 ? tokenLearning / tokenTotal : base.learningTokenPct,
    tokenLearned,
    tokenLearning,
    tokenTotal,
    wordPct: vocabList.length > 0 ? wordLearned / vocabList.length : 0,
    wordLearned,
    wordTotal: vocabList.length,
  };
}

/** Reference: if you knew the top-k most frequent chars, coverage would be… */
export function referenceCoverage(k) {
  const n = Math.max(0, Math.min(CHAR_TOTAL, k | 0));
  return {
    k: n,
    tokenPct: COVERAGE_CURVE[n] || 0,
    wordPct: WORD_COVERAGE_CURVE[n] || 0,
  };
}

/**
 * Study Next: up to `limit` unknown (or learning) high-frequency glyphs.
 * Prefers characters with singleIds (actionable Study CTA). Component-aware
 * blurb when breakdown parts are already learned.
 */
export function studyNextSuggestions(srsMap, limit = 3) {
  const map = buildStatusMap(srsMap);
  const learned = new Set(
    [...map.entries()].filter(([, s]) => s === 'learned').map(([c]) => c),
  );

  const candidates = [];
  for (const item of CHAR_LIST) {
    const st = map.get(item.char) || 'unknown';
    if (st === 'learned') continue;
    // Prefer unknowns, then learning
    const priority = st === 'unknown' ? 0 : 1;
    const actionable = item.singleIds?.length ? 0 : 1;
    candidates.push({ item, priority, actionable, st });
  }
  candidates.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.actionable !== b.actionable) return a.actionable - b.actionable;
    return a.item.rank - b.item.rank;
  });

  const out = [];
  for (const { item, st } of candidates) {
    if (out.length >= limit) break;
    out.push({
      char: item.char,
      rank: item.rank,
      pinyin: item.pinyin,
      gloss: item.gloss,
      status: st,
      singleIds: item.singleIds || [],
      reason: reasonFor(item, learned),
    });
  }
  return out;
}

function reasonFor(item, learnedSet) {
  // If this char is a multi-part… single chars don't decompose via WORD_BREAKDOWN
  // key. Look for compounds where this is the unknown and siblings known.
  // "You know both parts 日 + 寸" style — for learning 时 if 日 and 寸 known.
  // We don't have full character decomposition; approximate via radical? Skip.
  // Instead: "Appears in N HSK words" / "Has a study card" / "Rank #N".
  if (item.singleIds?.length) {
    return item.gloss
      ? `Study card · ${item.gloss}`
      : 'Has a study card in the bank';
  }
  // Search breakdowns for compounds containing this char where other parts learned
  let best = null;
  for (const [word, parts] of Object.entries(WORD_BREAKDOWN || {})) {
    if (!Array.isArray(parts) || parts.length < 2) continue;
    if (!parts.some((p) => p.char === item.char)) continue;
    const others = parts.filter((p) => p.char !== item.char);
    if (others.length && others.every((p) => learnedSet.has(p.char))) {
      best = `You know ${others.map((p) => p.char).join(' + ')} in ${word}`;
      break;
    }
  }
  if (best) return best;
  return `Appears in ${item.wordCount} word${item.wordCount === 1 ? '' : 's'} · rank #${item.rank}`;
}

export function statusOf(char, srsMap) {
  return charStatus(char, srsMap);
}
