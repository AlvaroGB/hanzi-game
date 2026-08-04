// ── Tales line annotation from the character map ─────────────────────────────
// Pure helpers: decorate tale zh with charStatus so the reader can underline
// glyphs that aren't marked learned yet. Never gates unlock (word-SRS stays
// authoritative in utils/tales.js).

import { charStatus } from './charLedger.js';

const isHanzi = (c) => /[\u4e00-\u9fff]/.test(c);

/**
 * @param {string} zh
 * @param {object|null} srsMap
 * @returns {{ ch: string, status: 'learned'|'learning'|'unknown'|'other' }[]}
 */
export function annotateTaleLine(zh, srsMap = null) {
  if (!zh) return [];
  const out = [];
  for (const ch of [...zh]) {
    if (!isHanzi(ch)) {
      out.push({ ch, status: 'other' });
      continue;
    }
    const st = charStatus(ch, srsMap);
    // learned = plain; everything else (learning / exposed / unknown) can be marked
    out.push({
      ch,
      status: st === 'learned' || st === 'learning' || st === 'exposed' ? st : 'unknown',
    });
  }
  return out;
}

/**
 * Share of unique hanzi in a tale that are status `learned` on the character map.
 * @param {{ sentences?: { zh?: string }[] }} story
 * @param {object|null} srsMap
 * @returns {number} 0–1
 */
export function taleCharKnownShare(story, srsMap = null) {
  const seen = new Set();
  let learned = 0;
  for (const line of story?.sentences || []) {
    if (!line?.zh) continue;
    for (const ch of [...line.zh]) {
      if (!isHanzi(ch) || seen.has(ch)) continue;
      seen.add(ch);
      if (charStatus(ch, srsMap) === 'learned') learned += 1;
    }
  }
  if (seen.size === 0) return 0;
  return learned / seen.size;
}

/** Unique hanzi counts for UI captions. */
export function taleCharStats(story, srsMap = null) {
  const unique = new Set();
  let learned = 0;
  let learning = 0;
  let unknown = 0;
  for (const line of story?.sentences || []) {
    if (!line?.zh) continue;
    for (const ch of [...line.zh]) {
      if (!isHanzi(ch) || unique.has(ch)) continue;
      unique.add(ch);
      const st = charStatus(ch, srsMap);
      if (st === 'learned') learned += 1;
      else if (st === 'learning') learning += 1;
      else unknown += 1;
    }
  }
  const total = unique.size;
  return {
    total,
    learned,
    learning,
    unknown,
    learnedShare: total ? learned / total : 0,
  };
}
