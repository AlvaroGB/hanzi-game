// src/systems/ErrorPatternEngine.js
// Tracks persistent error pairs across sessions.
// When a user confuses word A with word B (charDisc wrong answer),
// this is recorded. These pairs are then boosted in the charDisc drill pool.

import { getSkillCard } from '../utils/srs.js';

const ERROR_PAIRS_KEY = 'hanzi_samurai_error_pairs';
const PAIR_MIN_COUNT = 2; // minimum confusion events before it's a "learned" pair

// ── Load / save ────────────────────────────────────────────────────────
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

// ── Record a confusion event ───────────────────────────────────────────
export const recordErrorPair = (wordIdA, wordIdB) => {
  if (!wordIdA || !wordIdB || wordIdA === wordIdB) return;
  const map = loadErrorPairs();
  // Canonical key (sorted to avoid duplicates)
  const key = [wordIdA, wordIdB].sort().join('|');
  map[key] = (map[key] || 0) + 1;
  saveErrorPairs(map);
};

// ── Get pairs with enough evidence to be "learned" ───────────────────
export const getLearnedPairs = () => {
  const map = loadErrorPairs();
  return Object.entries(map)
    .filter(([, count]) => count >= PAIR_MIN_COUNT)
    .map(([key, count]) => {
      const [a, b] = key.split('|');
      return { wordIdA: a, wordIdB: b, count };
    });
};

// ── Check if a word has a learned confusable pair ─────────────────────
export const hasLearnedPair = (wordId) => {
  const pairs = getLearnedPairs();
  return pairs.some(p => p.wordIdA === wordId || p.wordIdB === wordId);
};

// ── Get all error-pair word IDs for a set of studied words ────────────
// Returns a Set of word IDs that appear in learned error pairs.
// Used to boost charDisc candidates.
export const getErrorPairWordIds = (studiedWordIds) => {
  const pairs = getLearnedPairs();
  const idSet = new Set(studiedWordIds);
  const result = new Set();
  for (const p of pairs) {
    if (idSet.has(p.wordIdA)) result.add(p.wordIdA);
    if (idSet.has(p.wordIdB)) result.add(p.wordIdB);
  }
  return result;
};

// ── Boost score for charDisc candidates with learned error pairs ────────
// Call this when building the charDisc pool in buildBonusBatch.
// Returns an adjusted score (higher = more urgent).
export const errorPairBoost = (wordId, baseScore) => {
  const pairs = getLearnedPairs();
  const hasPair = pairs.some(p => p.wordIdA === wordId || p.wordIdB === wordId);
  return hasPair ? baseScore + 5 : baseScore;
};

// ── Clear error pair data (for testing / user reset) ───────────────────
export const clearErrorPairs = () => {
  try { localStorage.removeItem(ERROR_PAIRS_KEY); } catch {}
};