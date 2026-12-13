// Pure helpers for SessionResults: the words grid and the next-unlock meter.
import { drillFocusAt } from './drills.js';
import { HANZI_TO_IDS, VOCAB_BY_ID } from '../constants/vocabData.js';

/** Unique met entries (first occurrence wins), new words first. */
function uniqueMet(met) {
  const seen = new Set();
  const out = [];
  for (const m of Array.isArray(met) ? met : []) {
    if (!m?.hanzi || seen.has(m.hanzi)) continue;
    seen.add(m.hanzi);
    out.push(m);
  }
  return out.sort((a, b) => Number(!!b.introduced) - Number(!!a.introduced));
}

/** First meaning of a vocab gloss: "to be; yes" → "to be". */
function shortGloss(text) {
  return String(text || '').split(/[;；]/)[0].trim();
}

/**
 * Every unique word the sitting touched, with pinyin + a short meaning when
 * the vocab table knows it. New words first (same order as metLine).
 */
export function resultWords(met, { spanish = false } = {}) {
  return uniqueMet(met).map((m) => {
    const ids = HANZI_TO_IDS[m.hanzi] || [m.hanzi];
    const entry = ids.map((id) => VOCAB_BY_ID[id]).find(Boolean) || null;
    const gloss = entry ? shortGloss((spanish && entry.spanish) || entry.english) : '';
    return {
      hanzi: m.hanzi,
      pinyin: entry?.pinyin || '',
      gloss,
      introduced: !!m.introduced,
      missed: !!m.missed,
    };
  });
}

/** Distance to the next drill unlock, as the learner sees it (words studied). */
export function unlockProgress(drill, itemsStudied = 0) {
  if (!drill) return null;
  const total = drillFocusAt(drill);
  const studied = Math.max(0, Math.min(total, itemsStudied || 0));
  return {
    total,
    studied,
    left: Math.max(0, total - (itemsStudied || 0)),
    ratio: total > 0 ? studied / total : 1,
  };
}

