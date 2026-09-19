// Persistent confused-pair memory for Smart Mix (look-alikes / which-word / match-twins).
// Guest: localStorage. Signed-in: same key rides `sideProgress.errorPairs` (see
// progressSideStores.js). PAIR_MIN_COUNT misses before a pair is "learned".

export const ERROR_PAIRS_KEY = 'hanzi_samurai_error_pairs';
export const PAIR_MIN_COUNT = 2;

let memoryPairs = null;

function emptyMap() {
  return {};
}

function readPairs() {
  if (memoryPairs) return { ...memoryPairs };
  try {
    const raw = localStorage.getItem(ERROR_PAIRS_KEY);
    if (!raw) {
      memoryPairs = emptyMap();
      return {};
    }
    const parsed = JSON.parse(raw);
    const clean = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : emptyMap();
    const out = {};
    for (const [k, v] of Object.entries(clean)) {
      const n = Number(v);
      if (k && Number.isFinite(n) && n > 0) out[k] = n;
    }
    memoryPairs = { ...out };
    return { ...out };
  } catch {
    return emptyMap();
  }
}

function writePairs(map) {
  memoryPairs = { ...map };
  try {
    localStorage.setItem(ERROR_PAIRS_KEY, JSON.stringify(memoryPairs));
  } catch { /* quota / private mode — memory still holds it */ }
}

/** Canonical "idA|idB" key, sorted so A↔B is one pair. */
export function pairKey(wordIdA, wordIdB) {
  return [String(wordIdA), String(wordIdB)].sort().join('|');
}

export const loadErrorPairs = () => readPairs();

export const saveErrorPairs = (map) => {
  const clean = {};
  if (map && typeof map === 'object') {
    for (const [k, v] of Object.entries(map)) {
      const n = Number(v);
      if (k && Number.isFinite(n) && n > 0) clean[k] = n;
    }
  }
  writePairs(clean);
};

export const recordErrorPair = (wordIdA, wordIdB) => {
  if (!wordIdA || !wordIdB || wordIdA === wordIdB) return;
  const map = readPairs();
  const key = pairKey(wordIdA, wordIdB);
  map[key] = (map[key] || 0) + 1;
  writePairs(map);
};

/**
 * Learned pairs from ErrorPatternEngine, optionally unioned with srsMap.confusedWith
 * for pairs that predate dual-write. Engine counts win when both exist (no double-count).
 */
export const collectLearnedPairs = (srsMap = null) => {
  const counts = readPairs();
  if (srsMap && typeof srsMap === 'object') {
    const fromSrs = {};
    for (const [id, entry] of Object.entries(srsMap)) {
      if (!entry?.confusedWith || typeof entry.confusedWith !== 'object') continue;
      for (const [otherId, n] of Object.entries(entry.confusedWith)) {
        const c = Number(n) || 0;
        if (!otherId || otherId === id || c <= 0) continue;
        const key = pairKey(id, otherId);
        fromSrs[key] = (fromSrs[key] || 0) + c;
      }
    }
    for (const [key, n] of Object.entries(fromSrs)) {
      if (counts[key] == null) counts[key] = n;
    }
  }
  return Object.entries(counts)
    .filter(([, count]) => count >= PAIR_MIN_COUNT)
    .map(([key, count]) => {
      const [wordIdA, wordIdB] = key.split('|');
      return { wordIdA, wordIdB, count };
    })
    .sort((a, b) => b.count - a.count || a.wordIdA.localeCompare(b.wordIdA));
};

export const getLearnedPairs = () => collectLearnedPairs(null);

export const hasLearnedPair = (wordId) => {
  const pairs = getLearnedPairs();
  return pairs.some((p) => p.wordIdA === wordId || p.wordIdB === wordId);
};

/** Partner ids for `wordId`, highest evidence first. */
export const nemesisPartnerIds = (wordId, srsMap = null) => {
  if (!wordId) return [];
  const out = [];
  for (const p of collectLearnedPairs(srsMap)) {
    if (p.wordIdA === wordId) out.push(p.wordIdB);
    else if (p.wordIdB === wordId) out.push(p.wordIdA);
  }
  return out;
};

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

export const errorPairBoost = (wordId, baseScore) => {
  const pairs = getLearnedPairs();
  const hasPair = pairs.some((p) => p.wordIdA === wordId || p.wordIdB === wordId);
  return hasPair ? baseScore + 5 : baseScore;
};

export const clearErrorPairs = () => {
  memoryPairs = emptyMap();
  try { localStorage.removeItem(ERROR_PAIRS_KEY); } catch { /* */ }
};

/** Drop the in-memory mirror so the next read reloads localStorage (cloud hydrate). */
export function invalidateErrorPairsCache() {
  memoryPairs = null;
}

export function _resetErrorPairsForTests() {
  memoryPairs = null;
  try { localStorage.removeItem(ERROR_PAIRS_KEY); } catch { /* */ }
}
