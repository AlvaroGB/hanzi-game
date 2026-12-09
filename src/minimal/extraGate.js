// Unlearned Extra (HSK 0) words are held back by how much of each HSK level
// the learner has actually learned. Already-learned Extra words stay in the
// pool, so their reviews are unchanged. This never writes learner data.

const SKILL_KEYS = ['recall', 'reading', 'listening', 'production', 'writing', 'phonetics'];

/** Introduced in study, or answered on any skill. A bare "seen" flag is not learned. */
export function isExtraLearned(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.introduced === true) return true;
  return SKILL_KEYS.some((key) => (Number(entry[key]?.repetitions) || 0) > 0);
}

function learnedShare(level, srsMap, words) {
  let learned = 0;
  let total = 0;
  for (const word of words) {
    if (word?.hsk !== level) continue;
    total += 1;
    if (isExtraLearned(srsMap?.[word.id])) learned += 1;
  }
  return total ? learned / total : 1;
}

/**
 * Chance, per session, of keeping at most one unlearned Extra word.
 * HSK1 under 80% → 0.02, else HSK2 under 80% → 0.10, else HSK3 under 80% → 0.30,
 * else no gate.
 */
export function extraKeepRate(srsMap, words) {
  try {
    if (learnedShare(1, srsMap, words) < 0.8) return 0.02;
    if (learnedShare(2, srsMap, words) < 0.8) return 0.1;
    if (learnedShare(3, srsMap, words) < 0.8) return 0.3;
    return 1;
  } catch {
    return 0.02;
  }
}

/**
 * Drop unlearned Extra words from a session pool. When the rate is below 1,
 * at most one of them stays, and only with that probability.
 * `random` returns values in [0, 1). Called twice when a word is kept
 * (the coin flip, then the index).
 */
export function applyExtraGate(pool, srsMap, words, random = Math.random) {
  const rate = extraKeepRate(srsMap, words);
  if (rate >= 1) return pool;
  const unlearned = pool.filter((word) => word?.hsk === 0 && !isExtraLearned(srsMap?.[word.id]));
  if (!unlearned.length) return pool;
  const keep = random() < rate ? unlearned[Math.floor(random() * unlearned.length)] : null;
  return pool.filter((word) => !(word?.hsk === 0 && !isExtraLearned(srsMap?.[word.id])) || word === keep);
}
