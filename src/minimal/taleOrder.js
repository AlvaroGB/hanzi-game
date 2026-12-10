// ============================================================
// TALE-LED NEW-WORD ORDER
// ------------------------------------------------------------
// After the curated starter list, brand-new words used to come in random
// order, so the first non-micro tale needed ~330 words before it unlocked.
// Instead, rank fresh words by membership in the CLOSEST locked tale (highest
// knownShare, then fewest words still missing): its missing words first, in
// the order the tale uses them, then the next-closest tale's, and so on. Every
// few sessions another story opens.
//
// Pure over (srsMap, stories): Study.jsx pickPool sorts its fresh bucket by
// starter rank, then this rank, then random.
// ============================================================
import STORIES from '../stories.json';
import { knownShare, UNLOCK_THRESHOLD } from '../utils/tales.js';
import { segmentSentence } from '../utils/segmentSentence.js';
import { HANZI_TO_IDS } from '../constants/vocabData.js';

let tokenCache = { size: -1, byId: new Map() };

// Unique word tokens of a story in first-appearance order. Segmentation depends
// on the loaded vocab index, so the cache resets when HSK packs merge.
function storyTokens(story) {
  const size = Object.keys(HANZI_TO_IDS).length;
  if (tokenCache.size !== size) tokenCache = { size, byId: new Map() };
  const hit = tokenCache.byId.get(story.id);
  if (hit) return hit;
  const seen = new Set();
  const out = [];
  for (const line of story.sentences || []) {
    for (const tok of segmentSentence(line.zh)) {
      if (tok.type !== 'word' || seen.has(tok.text)) continue;
      seen.add(tok.text);
      out.push({ text: tok.text, vocabIds: tok.vocabIds || [] });
    }
  }
  tokenCache.byId.set(story.id, out);
  return out;
}

const known = (srsMap, ids) => ids.some((id) => srsMap?.[id]?.lastSeen > 0);

/**
 * Locked tales (within `levels`) ordered closest-first.
 * @returns {{ story, share:number, missing:number }[]}
 */
export function closestLockedTales(srsMap, { levels = [1, 2, 3], stories = STORIES } = {}) {
  const allowed = new Set((levels || []).map(Number));
  const rows = [];
  for (const story of stories) {
    if (allowed.size && !allowed.has(Number(story.hsk || 1))) continue;
    const share = knownShare(story, srsMap);
    if (share >= UNLOCK_THRESHOLD) continue;
    const missing = storyTokens(story).filter((t) => !known(srsMap, t.vocabIds)).length;
    rows.push({ story, share, missing });
  }
  rows.sort((a, b) => (b.share - a.share) || (a.missing - b.missing));
  return rows;
}

/**
 * Rank for each fresh word: lower = introduce sooner. A tale token with several
 * meaning ids ranks only its first id that `isFresh` accepts (learning one
 * meaning is what the tale needs).
 * @param {object} srsMap
 * @param {{ levels?:number[], isFresh:(id:string)=>boolean, stories?:object[] }} opts
 * @returns {Map<string, number>}
 */
export function taleLedFreshRank(srsMap, { levels, isFresh, stories } = {}) {
  const rank = new Map();
  let next = 0;
  for (const { story } of closestLockedTales(srsMap, { levels, stories })) {
    for (const tok of storyTokens(story)) {
      if (known(srsMap, tok.vocabIds)) continue;
      const id = tok.vocabIds.find((v) => !rank.has(v) && (!isFresh || isFresh(v)));
      if (id && !rank.has(id)) rank.set(id, next++);
    }
  }
  return rank;
}

/**
 * Keep a newcomer on HSK 1 even when HSK 1–3 is selected: while they are still
 * a newcomer (`itemsStudied < newcomerMax`) or any HSK 1 starter word is unmet,
 * brand-new words come from HSK 1 only. Reviews are never filtered.
 */
export function keepNewcomerOnHsk1(allowed, srsMap, itemsStudied, { starterIds = [], newcomerMax = 15 } = {}) {
  const levels = (allowed || []).map(Number);
  if (!levels.includes(1) || !levels.some((l) => l > 1)) return false;
  if ((itemsStudied || 0) < newcomerMax) return true;
  return starterIds.some((id) => !srsMap?.[id]);
}
