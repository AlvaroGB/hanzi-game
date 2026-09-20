// ── Character frontier: next glyphs to discover ──────────────────────────────
// Frequency-ordered HSK characters that still need map training (unknown/exposed)
// and have a single-character meaning entry we can study as a word.

import { CHAR_LIST, CHAR_BY_GLYPH } from '../constants/charFrequency.js';
import { HANZI_TO_IDS, VOCAB_BY_ID } from '../constants/vocabData.js';
import { charStatus } from './charLedger.js';

function cardHasStudyEvidence(card) {
  if (!card || typeof card !== 'object') return false;
  if (card.introduced === true || card.everCorrect === true || (Number(card.lastSeen) || 0) > 0) return true;
  for (const key of ['recall', 'reading', 'listening', 'production', 'writing', 'phonetics']) {
    const sk = card[key];
    if (!sk || typeof sk !== 'object') continue;
    if ((Number(sk.repetitions) || 0) > 0 || (Number(sk.lastSeen) || 0) > 0) return true;
  }
  return false;
}

function glyphAlreadyMetAsSingleChar(glyph, srsMap) {
  if (!glyph || !srsMap || typeof srsMap !== 'object') return false;
  for (const [id, card] of Object.entries(srsMap)) {
    const w = VOCAB_BY_ID[id];
    if (w?.hanzi === glyph && [...w.hanzi].length === 1 && cardHasStudyEvidence(card)) return true;
  }
  return false;
}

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
 * Resolve a Characters / Library launch into a live vocab entry.
 * Study-next rows pass CHAR_LIST.singleIds[0], which may be HSK 2/3 or an
 * id that is not in the boot HSK-1 bank. Never return null when any loaded
 * meaning for that glyph exists.
 */
export function resolveLaunchWord(wordId, hanzi = null) {
  if (wordId && VOCAB_BY_ID[wordId]) return VOCAB_BY_ID[wordId];
  const glyph = hanzi
    || (wordId && CHAR_LIST.find((c) => c.singleIds?.includes(wordId))?.char)
    || null;
  if (!glyph) return null;
  const single = singleCharWordFor(glyph, [1, 2, 3]);
  if (single) return single;
  const meta = CHAR_BY_GLYPH[glyph];
  for (const id of meta?.singleIds || []) {
    if (VOCAB_BY_ID[id]) return VOCAB_BY_ID[id];
  }
  const exact = HANZI_TO_IDS[glyph] || [];
  for (const id of exact) {
    if (VOCAB_BY_ID[id]) return VOCAB_BY_ID[id];
  }
  let fallback = null;
  for (const w of Object.values(VOCAB_BY_ID)) {
    if (!w?.hanzi || !w.hanzi.includes(glyph)) continue;
    if (!fallback || w.hanzi.length < fallback.hanzi.length) fallback = w;
  }
  return fallback;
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
    if (glyphAlreadyMetAsSingleChar(item.char, srsMap)) continue;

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
