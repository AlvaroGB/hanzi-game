// Prefix / suffix combination index over HSK vocab.
//
// For a headword H, returns other dictionary entries that:
//   • start with H  → "H + …"  (this word is the left / leading part)
//   • end with H    → "… + H"  (this word is the right / trailing part)
//
// Example: 学 → startsWith: 学生, 学习, 学校… ; endsWith: 大学, 小学…
// Built lazily from ALL_VOCAB and rebuilt when the bank grows (HSK 2/3 load).

import { ALL_VOCAB } from '../constants/vocabData.js';

/** Prefer the first meaning entry for a given hanzi string. */
function primaryForHanzi(hanzi) {
  for (const v of ALL_VOCAB) {
    if (v.hsk < 1 || v.hsk > 3) continue;
    if (v.hanzi === hanzi) return v;
  }
  return null;
}

let cacheLen = -1;
/** @type {Map<string, { startsWith: object[], endsWith: object[] }>} */
let cache = null;

function rebuild() {
  const bank = ALL_VOCAB.filter((v) => v.hsk >= 1 && v.hsk <= 3);
  // One primary entry per unique hanzi (first id wins — matches HANZI_TO_IDS order).
  const uniques = [];
  const seen = new Set();
  for (const v of bank) {
    if (seen.has(v.hanzi)) continue;
    seen.add(v.hanzi);
    uniques.push(v);
  }

  /** @type {Map<string, { startsWith: object[], endsWith: object[] }>} */
  const map = new Map();
  const ensure = (h) => {
    let e = map.get(h);
    if (!e) {
      e = { startsWith: [], endsWith: [] };
      map.set(h, e);
    }
    return e;
  };

  // O(n²) over ~1k uniques — fine once per bank growth.
  for (const base of uniques) {
    ensure(base.hanzi);
  }
  for (const other of uniques) {
    const h = other.hanzi;
    const len = h.length;
    // Every proper prefix of `other` that is itself a dictionary word.
    for (let i = 1; i < len; i++) {
      const prefix = h.slice(0, i);
      if (!seen.has(prefix)) continue;
      ensure(prefix).startsWith.push(other);
    }
    // Every proper suffix (that is NOT also the prefix we already counted
    // when the word is X+X, e.g. 妈妈 — still list once under endsWith only
    // if it didn't start with the same slice… for 妈妈, prefix 妈 and suffix 妈
    // are the same key; both relationships are valid, so allow both lists).
    for (let i = 1; i < len; i++) {
      const suffix = h.slice(len - i);
      if (!seen.has(suffix)) continue;
      // Skip if this slice is the whole-word prefix already (i.e. startsWith
      // already has it for the same base) when the word is prefix+suffix with
      // equal halves? No — for 学生, prefix 学 / suffix 生 are different.
      // For a word that starts AND ends with the same base (rare), both lists
      // get the entry; callers dedupe by id if needed.
      if (h.startsWith(suffix) && suffix.length === i && h.endsWith(suffix)) {
        // Still push to endsWith so "… + H" is complete; UI may show both.
      }
      ensure(suffix).endsWith.push(other);
    }
  }

  // Stable sort: lower HSK first, then shorter compounds, then pinyin.
  const rank = (a, b) =>
    (a.hsk - b.hsk) ||
    (a.hanzi.length - b.hanzi.length) ||
    String(a.pinyin || '').localeCompare(String(b.pinyin || ''));

  for (const e of map.values()) {
    e.startsWith.sort(rank);
    e.endsWith.sort(rank);
  }

  cache = map;
  cacheLen = bank.length;
}

/**
 * @param {string} hanzi
 * @param {{ limit?: number }} [opts]
 * @returns {{ startsWith: object[], endsWith: object[] }}
 */
export function combinationsFor(hanzi, opts = {}) {
  if (!hanzi) return { startsWith: [], endsWith: [] };
  const bankLen = ALL_VOCAB.filter((v) => v.hsk >= 1 && v.hsk <= 3).length;
  if (!cache || cacheLen !== bankLen) rebuild();

  const entry = cache.get(hanzi) || { startsWith: [], endsWith: [] };
  const limit = opts.limit ?? 24;
  // Exclude self if it somehow appears; cap length for the detail pane.
  const clean = (list) =>
    list.filter((v) => v.hanzi !== hanzi).slice(0, limit);

  // If hanzi isn't in the unique map (e.g. multi-meaning secondary), still
  // try via primary lookup so we don't miss combos.
  if (!cache.has(hanzi) && primaryForHanzi(hanzi)) {
    // no-op: map is keyed by hanzi string, multi-meaning shares the same key
  }

  return {
    startsWith: clean(entry.startsWith),
    endsWith: clean(entry.endsWith),
  };
}
