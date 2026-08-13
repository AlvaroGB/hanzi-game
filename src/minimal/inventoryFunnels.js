// Cross-domain inventory funnels — same four stages on every map:
// learned / learning / linedUp (met only) / unseen.
// Home paints the active HSK focus; Progress paints the HSK 1–3 bank.

import {
  everStudied,
  isWordLearned,
  isWordSeen,
} from './data.js';
import {
  buildCompoundExposureSet,
  charStatus,
  readLedger as readCharLedger,
} from './charLedger.js';
import { syllableStatuses } from './phoneticsLedger.js';
import { splitPinyinSyllables, stripTones } from './pinyinTone.js';
import { soundStageFromEvidence, funnelFromBreakdown } from './homeProgress.js';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import { grammarRuleStrength } from './grammarTruth.js';

export function blankBreakdown() {
  return { learned: 0, learning: 0, linedUp: 0, unseen: 0 };
}

/**
 * Meanings + Characters + Sounds for a vocab slice (focus level or full bank).
 * A lapsed word still counts as Learning here — durable knowledge, not due queue.
 */
export function inventoryBreakdowns(vocab, srsMap) {
  const meanings = blankBreakdown();
  for (const word of vocab || []) {
    const card = srsMap?.[word.id];
    if (isWordLearned(card)) meanings.learned += 1;
    else if (everStudied(card)) meanings.learning += 1;
    else if (isWordSeen(card)) meanings.linedUp += 1;
    else meanings.unseen += 1;
  }

  const characters = blankBreakdown();
  const glyphs = new Set((vocab || []).flatMap((word) => (
    [...String(word.hanzi || '')].filter((char) => /[\u4e00-\u9fff]/.test(char))
  )));
  const charLedger = readCharLedger();
  const compoundExposure = buildCompoundExposureSet(srsMap);
  for (const char of glyphs) {
    const status = charStatus(char, srsMap, charLedger, compoundExposure);
    if (status === 'learned') characters.learned += 1;
    else if (status === 'learning') characters.learning += 1;
    else if (status === 'exposed') characters.linedUp += 1;
    else characters.unseen += 1;
  }

  const soundWords = new Map();
  for (const word of vocab || []) {
    for (const raw of splitPinyinSyllables(word.pinyin)) {
      const base = stripTones(raw);
      if (!base) continue;
      if (!soundWords.has(base)) soundWords.set(base, []);
      soundWords.get(base).push(word);
    }
  }
  const sounds = blankBreakdown();
  const statuses = syllableStatuses(soundWords.keys());
  for (const [base, words] of soundWords) {
    const stage = soundStageFromEvidence({
      gymStatus: statuses.get(base),
      carrierCards: words.map((word) => srsMap?.[word.id]),
      isWordSeen,
      everStudied,
      isWordLearned,
    });
    if (stage === 'learned') sounds.learned += 1;
    else if (stage === 'learning') sounds.learning += 1;
    else if (stage === 'met') sounds.linedUp += 1;
    else sounds.unseen += 1;
  }

  return { meanings, characters, sounds };
}

/**
 * @param {number|number[]} hskLevels — one level or several (e.g. [1,2,3])
 */
export function grammarInventoryBreakdown(hskLevels, _studiedWordCount, _allowedHsk) {
  const levels = new Set(
    (Array.isArray(hskLevels) ? hskLevels : [hskLevels]).map(Number).filter((n) => n >= 1),
  );
  const rules = HSK_GRAMMAR.filter((r) => levels.has(Number(r.hsk)));
  const b = blankBreakdown();
  for (const rule of rules) {
    const strength = grammarRuleStrength(rule.id);
    if (strength === 'learned') b.learned += 1;
    else if (strength === 'learning' || strength === 'refresh') b.learning += 1;
    else if (strength === 'seen') b.linedUp += 1;
    else b.unseen += 1;
  }
  return b;
}

/**
 * Domain funnel objects ready for bars / pipeline shape.
 * @param {{ meanings: object, characters: object, sounds: object }} breakdowns
 * @param {object} grammarBreakdown
 * @param {number|null} meaningsTotal — hard bank size for meanings (focus HSK total)
 */
export function domainFunnelsFromBreakdowns(breakdowns, grammarBreakdown, meaningsTotal = null) {
  return {
    meanings: funnelFromBreakdown(breakdowns?.meanings, meaningsTotal),
    characters: funnelFromBreakdown(breakdowns?.characters),
    sounds: funnelFromBreakdown(breakdowns?.sounds),
    grammar: funnelFromBreakdown(grammarBreakdown),
  };
}
