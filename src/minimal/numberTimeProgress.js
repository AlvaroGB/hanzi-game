// ── Numbers & time: learner progress → difficulty tier ───────────────────────
// Numbers & time grades the shared `listening` SRS skill, so the save has no
// per-drill history to derive a tier from. We keep a tiny ADDITIVE side store
// instead (own localStorage key, account-scoped like streak/dailyWords, synced
// via sideProgress and merged with a per-key MAX — see progressSideStores.js):
//
//   { n0..n3: answers heard at tier t, c0..c3: of which correct, p0..p2: 1 once tier t is passed }
//
// Rules (guarded by numberTimeProgress.test.js):
//  • No stored data → tier 0 (the easiest). A new learner always starts there.
//  • The tier only RISES, and only when a CORRECT answer completes the pass
//    criterion (≥ PASS_MIN_CORRECT correct and ≥ PASS_MIN_ACCURACY at that tier).
//    A pass flag is sticky, so later misses never demote.
//  • Writes read the CURRENT stored value first and only ever raise numbers /
//    set flags — never replace, never reset, never write over data we can't parse.
//  • Tiers with nothing to ask (tier 2 before 百 is studied) are skipped, so a
//    learner is never stuck behind a word they haven't met.
// The SRS save (srsMap/stats) is not touched here.
import { getScopedStorageKey } from '../utils/saveLoad.js';
import { NUMBER_TIME_TIER_MAX, numberTimeTierAvailable } from '../utils/numberDictation.js';

export const NUMBER_TIME_PROGRESS_KEY = 'hanzi_numtime_progress';
export const PASS_MIN_CORRECT = 5;
export const PASS_MIN_ACCURACY = 0.8;

const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Stored map, or null when absent / unreadable. */
function readRaw() {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(NUMBER_TIME_PROGRESS_KEY));
    if (raw == null || raw === '') return { map: {}, ok: true };
    const parsed = JSON.parse(raw);
    return isObj(parsed) ? { map: parsed, ok: true } : { map: {}, ok: false };
  } catch {
    return { map: {}, ok: false };
  }
}

export function readNumberTimeProgress() {
  return readRaw().map;
}

/** Pure: the tier a stored progress map puts the learner on (0 for nothing). */
export function numberTimeTier(progress, has = () => true) {
  const p = isObj(progress) ? progress : {};
  let tier = 0;
  while (tier < NUMBER_TIME_TIER_MAX) {
    if (!numberTimeTierAvailable(tier, has) || num(p[`p${tier}`]) > 0) { tier += 1; continue; }
    break;
  }
  return tier;
}

/** Current tier for this learner (reads storage now). `studiedIds` = studied-word Set. */
export function currentNumberTimeTier(studiedIds) {
  const has = (id) => !!(studiedIds && studiedIds.has(id));
  return numberTimeTier(readNumberTimeProgress(), has);
}

/**
 * Pure: fold one answer into a progress map. Only ever raises counters / sets
 * flags; a wrong answer can never advance the tier.
 */
export function foldAnswer(progress, itemTier, correct, has = () => true) {
  const p = { ...(isObj(progress) ? progress : {}) };
  const t = Math.max(0, Math.min(NUMBER_TIME_TIER_MAX, Math.floor(Number(itemTier) || 0)));
  const before = numberTimeTier(p, has);
  p[`n${t}`] = num(p[`n${t}`]) + 1;
  if (correct) {
    p[`c${t}`] = num(p[`c${t}`]) + 1;
    const c = num(p[`c${t}`]);
    const n = num(p[`n${t}`]);
    // Only an answer at the learner's CURRENT tier can pass it.
    if (t === before && t < NUMBER_TIME_TIER_MAX && c >= PASS_MIN_CORRECT && c / n >= PASS_MIN_ACCURACY) {
      p[`p${t}`] = 1;
    }
  }
  return p;
}

/**
 * Record one graded answer. Re-reads storage first; refuses to write when the
 * stored value is present but unreadable (never overwrite what we can't parse).
 */
export function recordNumberTimeAnswer(itemTier, correct, studiedIds) {
  const { map, ok } = readRaw();
  if (!ok) return false;
  const has = (id) => !!(studiedIds && studiedIds.has(id));
  const next = foldAnswer(map, itemTier, correct, has);
  try {
    localStorage.setItem(getScopedStorageKey(NUMBER_TIME_PROGRESS_KEY), JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}
