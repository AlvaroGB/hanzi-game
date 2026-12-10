// Measure-word drill: which classifier to ask, which foils to show, and which
// nouns to serve.
//
// About 69% of HSK 1–3 nouns list 个 first, so a drill that asked keys[0] on a
// random noun had 个 as the answer most of the time and taught almost nothing.
// The rules here:
// 1. ASK THE SPECIFIC ONE. A noun that takes a specific classifier AND 个
//    (老师: 个 / 位) asks for the specific one. 个 is never among its options, so
//    exactly one option is correct (we exclude rather than accept-with-a-note:
//    a tile that is "also right" can't be coloured honestly either way).
// 2. FOILS ARE NEIGHBOURS. A specific answer is tested against classifiers from
//    the same family (张 / 条 / 块 for shapes, 本 / 篇 / 封 for texts…), with 个
//    as a foil only sometimes.
// 3. FEW 个 CARDS. Sessions and mixes keep 个-answer nouns to about a fifth of
//    measure-word cards: an occasional "it's just 个" check, not the default.
//
// Pure: every random choice takes an injectable `rng`.
import { MW_DEFS } from '../constants/measureWords.js';

export const GE = 'ge';

/** Max share of a focused measure-word session whose answer is 个. */
export const MW_GE_SESSION_SHARE = 0.2;

/**
 * Smart Mix / skill blends: probability that a 个-answer noun keeps
 * measure-word among its candidate modes. Specific nouns always keep it.
 * About 60% of countable nouns are 个-only, so 0.15 lands near 20% of
 * measure-word cards (see measureWordPick.test.js).
 */
export const MW_GE_MIX_KEEP_P = 0.15;

/** Probability that 个 appears as a foil when the answer is specific. */
export const MW_GE_FOIL_P = 0.3;

// Classifier families a learner actually mixes up. A key may sit in several.
const MW_NEIGHBOUR_GROUPS = [
  ['tiao', 'zhang', 'zhi1', 'kuai', 'pian4', 'ke4', 'li', 'ba', 'mian'], // shapes
  ['zhi3', 'tiao', 'tou', 'pi'], // animals
  ['ben', 'pian', 'feng', 'fen4', 'bu4', 'shou', 'fu', 'duan'], // texts / works
  ['jian4', 'tiao', 'shuang', 'tao', 'ding', 'ba'], // clothing / belongings
  ['liang', 'tai', 'jia4', 'bu4'], // vehicles / machines
  ['bei', 'ping', 'wan', 'dai', 'he', 'pan'], // containers / portions
  ['wei', 'kou', 'ming'], // people
  ['jia', 'suo', 'suo2', 'zuo', 'jian1', 'ceng', 'shan'], // places / buildings
  ['ke', 'duo', 'pian4'], // plants
  ['chang', 'ci', 'dun', 'jie', 'men2', 'duan'], // events / lessons / time
];

const NEIGHBOURS = new Map();
for (const group of MW_NEIGHBOUR_GROUPS) {
  for (const k of group) {
    if (!MW_DEFS[k]) continue;
    const set = NEIGHBOURS.get(k) || new Set();
    for (const other of group) if (other !== k && MW_DEFS[other]) set.add(other);
    NEIGHBOURS.set(k, set);
  }
}

/** The classifier the drill asks for: the first specific key, else 个. */
export function measureWordAnswerKey(keys) {
  if (!Array.isArray(keys) || !keys.length) return null;
  return keys.find((k) => k !== GE && MW_DEFS[k]) || (keys.includes(GE) ? GE : keys[0]);
}

/** True when the drill's answer for these keys is 个. */
export function isGeAnswer(keys) {
  return measureWordAnswerKey(keys) === GE;
}

function shuffleInPlace(arr, rng) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

/**
 * Options for one measure-word card: the answer plus `foilCount` foils, shuffled.
 * Exactly one option is correct — every key the noun accepts (and any key that
 * renders as the same hanzi, e.g. 所 suo / suo2) is kept out of the foils.
 * `alsoOk` lists classifiers that are not the drilled answer but are still
 * acceptable (NOUN_MW_ALSO_OK, e.g. 位 for 学生): they never appear as foils,
 * since marking them wrong would be untrue.
 * Returns [{ key, def, correct }] or null.
 */
export function buildMeasureWordOptions(keys, { rng = Math.random, foilCount = 3, alsoOk = [] } = {}) {
  const answer = measureWordAnswerKey(keys);
  if (!answer || !MW_DEFS[answer]) return null;
  const acceptedHz = new Set(keys.map((k) => MW_DEFS[k]?.hz).filter(Boolean));
  const usedHz = new Set(acceptedHz);
  for (const k of alsoOk || []) if (MW_DEFS[k]?.hz) usedHz.add(MW_DEFS[k].hz);
  const foils = [];
  const take = (k) => {
    const hz = MW_DEFS[k]?.hz;
    if (!hz || usedHz.has(hz) || foils.length >= foilCount) return;
    usedHz.add(hz);
    foils.push(k);
  };
  if (answer !== GE) {
    // 个 is a foil only sometimes, so it doesn't become a giveaway "never 个".
    if (!acceptedHz.has(MW_DEFS[GE].hz) && rng() < MW_GE_FOIL_P) take(GE);
    for (const k of shuffleInPlace([...(NEIGHBOURS.get(answer) || [])], rng)) take(k);
  }
  const rest = Object.keys(MW_DEFS).filter((k) => k !== GE);
  for (const k of shuffleInPlace(rest, rng)) take(k);
  if (foils.length < foilCount) return null;
  return shuffleInPlace(
    [answer, ...foils].map((k) => ({ key: k, def: MW_DEFS[k], correct: k === answer })),
    rng,
  );
}

/**
 * Smart Mix / skill-blend gate: may this word be served as a measure-word card
 * in this draw? Specific-classifier nouns: always. 个-answer nouns: with
 * probability MW_GE_MIX_KEEP_P.
 */
export function measureWordMixAllowed(keys, rng = Math.random) {
  if (!isGeAnswer(keys)) return true;
  return rng() < MW_GE_MIX_KEEP_P;
}

/**
 * Pick `count` words for a focused measure-word session from `ranked` — the
 * caller's priority order (due-first, freshness-demoted). Specific-classifier
 * nouns are taken in that order; 个-answer nouns get at most
 * floor(count * geShare) slots (at least 1 once count >= 4), and fill any
 * remaining slots only when the specific nouns run out. Order within each
 * class is preserved; the caller shuffles the result.
 */
export function selectMeasureWordSession(ranked, count, keysOf, { geShare = MW_GE_SESSION_SHARE } = {}) {
  const specific = [];
  const ge = [];
  for (const w of ranked || []) (isGeAnswer(keysOf(w)) ? ge : specific).push(w);
  const geCap = count >= 4 ? Math.max(1, Math.floor(count * geShare)) : 0;
  const geTake = Math.min(ge.length, geCap, count);
  const specTake = Math.min(specific.length, count - geTake);
  const out = [...specific.slice(0, specTake), ...ge.slice(0, geTake)];
  // Not enough specific nouns: 个 fills the rest rather than leaving a short session.
  if (out.length < count) out.push(...ge.slice(geTake, geTake + (count - out.length)));
  return out;
}

/**
 * Endless measure-word top-ups: thin the 个-answer candidates so the live
 * schedule leans specific. Keeps everything when there are too few specific
 * nouns to run a session on.
 */
export function thinGeCandidates(words, keysOf, rng = Math.random, { minSpecific = 4 } = {}) {
  const specific = words.filter((w) => !isGeAnswer(keysOf(w)));
  if (specific.length < minSpecific) return words;
  return words.filter((w) => !isGeAnswer(keysOf(w)) || rng() < MW_GE_SESSION_SHARE);
}
