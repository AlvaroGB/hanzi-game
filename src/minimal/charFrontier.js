// ── Character frontier: next glyphs to discover ──────────────────────────────
// Frequency-ordered HSK characters that still need map training (unknown/exposed)
// and have a single-character meaning entry we can study as a word.

import { CHAR_LIST } from '../constants/charFrequency.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { charStatus } from './charLedger.js';

/**
 * Resolve the best single-char vocab entry for a glyph (prefer lower HSK).
 * @returns {object|null} vocab entry
 */
export function singleCharWordFor(glyph, allowedHsk = [1, 2, 3]) {
  const meta = CHAR_LIST.find((c) => c.char === glyph)
    || null;
  const ids = meta?.singleIds?.length
    ? meta.singleIds
    : Object.keys(VOCAB_BY_ID).filter((id) => VOCAB_BY_ID[id]?.hanzi === glyph);
  let best = null;
  for (const id of ids) {
    const w = VOCAB_BY_ID[id];
    if (!w || [...(w.hanzi || '')].length !== 1) continue;
    if (!allowedHsk.includes(w.hsk)) continue;
    if (!best || w.hsk < best.hsk) best = w;
  }
  return best;
}

/**
 * Next characters to learn: high-frequency first, unknown/exposed only,
 * must have a single-char meaning card.
 *
 * @param {object} srsMap
 * @param {{ limit?: number, allowedHsk?: number[], ledger?: object }} [opts]
 * @returns {Array<object>} vocab words (not bare glyphs)
 */
export function pickCharFrontierWords(srsMap = {}, opts = {}) {
  const limit = opts.limit ?? 8;
  const allowedHsk = opts.allowedHsk || [1, 2, 3];
  const out = [];
  const seenIds = new Set();

  for (const item of CHAR_LIST) {
    if (out.length >= limit) break;
    if (!item.singleIds?.length) continue; // no clean single-char meaning → skip
    // Prefer glyphs whose min HSK is in allowed set
    if (item.hskMin && !allowedHsk.includes(item.hskMin) && item.hskMin > Math.max(...allowedHsk)) {
      continue;
    }
    const st = charStatus(item.char, srsMap, opts.ledger);
    if (st === 'learning' || st === 'learned') continue;

    const word = singleCharWordFor(item.char, allowedHsk);
    if (!word || seenIds.has(word.id)) continue;
    // Prefer truly new meanings; still allow exposed/map-only glyphs with unintroduced words
    seenIds.add(word.id);
    out.push(word);
  }
  return out;
}

/**
 * How many frontier characters remain (capped scan for UI).
 */
export function countCharFrontier(srsMap = {}, opts = {}) {
  return pickCharFrontierWords(srsMap, { ...opts, limit: opts.limit ?? 500 }).length;
}
