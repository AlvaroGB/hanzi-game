// ── Tea House highlight knowledge ────────────────────────────────────────────
// What counts as "not yellow" in Yun's replies. Focus: meanings the learner may
// not know — not raw character inventory alone.
//
// A token is treated as known when:
//   1. Its full surface form is a meaning they've met in SRS (any skill lastSeen,
//      live study, or ever-correct), OR
//   2. It's a single character they've acknowledged on the Characters map
//      (status learning | learned — manual mark, drill stamp, or single-char SRS).
//
// Multi-character compounds stay "new" until the *meaning* is known, even if every
// glyph is learned. That matches “I know 学 and 生 but not 学生 yet.”

import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { SKILLS, isStudied, everStudied } from './data.js';
import { charStatus, readLedger } from './charLedger.js';

/** True if any skill track has been graded at least once (Library "seen"). */
function meaningSeen(card) {
  if (!card || typeof card !== 'object') return false;
  if (isStudied(card) || everStudied(card)) return true;
  for (const s of SKILLS) {
    if ((card[s.key]?.lastSeen || 0) > 0) return true;
  }
  return false;
}

/**
 * Build the known-hanzi set for Tea House (and similar) word highlighting.
 * @param {object} [srsMap]
 * @param {object} [opts]
 * @param {object} [opts.ledger]  pre-read char ledger (tests)
 * @returns {Set<string>}
 */
export function buildHighlightKnownSet(srsMap = {}, opts = {}) {
  const known = new Set();
  const map = srsMap && typeof srsMap === 'object' ? srsMap : {};
  const led = opts.ledger || readLedger();

  // 1) Meanings (full hanzi strings the learner has met in drills)
  for (const id of Object.keys(map)) {
    if (!meaningSeen(map[id])) continue;
    const v = VOCAB_BY_ID[id];
    if (v?.hanzi) known.add(v.hanzi);
  }

  // 2) Characters the learner has trained / marked known on the Characters map.
  //    Only single-glyph tokens use these; multi-char words still need a meaning.
  const candidates = new Set(Object.keys(led.chars || {}));
  for (const id of Object.keys(map)) {
    const h = VOCAB_BY_ID[id]?.hanzi;
    if (h && [...h].length === 1) candidates.add(h);
  }
  for (const ch of candidates) {
    if (!ch || [...ch].length !== 1) continue;
    const st = charStatus(ch, map, led);
    if (st === 'learning' || st === 'learned') known.add(ch);
  }

  return known;
}
