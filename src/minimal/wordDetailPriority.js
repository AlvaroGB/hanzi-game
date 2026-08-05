// Meanings WordDetail layout: which sections sit in the expanded “spine”
// vs collapsed drawers. Pure helpers so density rules are unit-testable.
//
// Design: identity / CTAs / progress stay outside this module. Here we only
// order the reference stack so dense headwords (会, 上, 两…) stay scannable.

import {
  MULTI_MEANING, HANZI_TO_IDS, VOCAB_BY_ID,
  SYNONYM_MAP, ANTONYM_MAP, FAMILY_MAP,
} from '../constants/vocabData.js';
import WORD_BREAKDOWN from '../constants/wordBreakdown.js';
import { SEPARABLE_VERBS } from '../constants/separableVerbs.js';
import PARTICLE_GRAMMAR from '../constants/particleGrammar.js';
import PREPOSITION_GRAMMAR from '../constants/prepositionGrammar.js';
import { COLLOCATION_PAIRS } from '../constants/collocations.js';
import { REGISTER_PAIRS } from '../constants/registerPairs.js';
import { NOUN_MW } from '../constants/measureWords.js';
import { getConfusablesForWord } from '../constants/confusables.js';
import { combinationsFor } from '../utils/wordCombinations.js';
import { bloomsForWord } from '../utils/blooms.js';

/** @typedef {'examples'|'otherMeanings'|'breakdown'|'separable'|'grammar'|'combinations'|'collocations'|'register'|'measure'|'confusables'|'personalConfusions'|'related'|'blooms'} SectionKey */

export const DRAWER_DEFS = [
  {
    id: 'form',
    label: 'Form & grammar',
    sections: /** @type {SectionKey[]} */ (['breakdown', 'separable', 'grammar']),
  },
  {
    id: 'usage',
    label: 'How it’s used',
    sections: /** @type {SectionKey[]} */ (['collocations', 'register', 'measure']),
  },
  {
    id: 'web',
    label: 'Word web',
    sections: /** @type {SectionKey[]} */ (['combinations', 'related', 'otherMeanings']),
  },
  {
    id: 'traps',
    label: 'Traps',
    sections: /** @type {SectionKey[]} */ (['confusables', 'personalConfusions']),
  },
  {
    id: 'yours',
    label: 'Yours',
    sections: /** @type {SectionKey[]} */ (['blooms']),
  },
];

/**
 * @param {object} word
 * @param {object|null|undefined} srsMap
 * @param {{ hasExamples?: boolean }} [opts]
 */
export function detectWordDetailSections(word, srsMap, opts = {}) {
  if (!word?.hanzi) {
    return emptyAvailability();
  }
  const h = word.hanzi;
  const id = word.id;

  const otherMeanings = MULTI_MEANING.has(h)
    ? (HANZI_TO_IDS[h] || []).filter((x) => x !== id).length
    : 0;

  const parts = WORD_BREAKDOWN[h];
  const breakdown = !!(parts && parts.length >= 2 && [...h].length >= 2);

  const separable = SEPARABLE_VERBS.has(h);
  const grammar = !!(PARTICLE_GRAMMAR[h] || PREPOSITION_GRAMMAR[h]);

  const combos = combinationsFor(h, { limit: 48 });
  const combinations = combos.startsWith.length + combos.endsWith.length;

  const collocations = COLLOCATION_PAIRS.filter(
    (p) => p.correctHanzi === h || p.foilHanzi === h,
  ).length;

  const register = REGISTER_PAIRS.filter(
    (p) => p.anchorHanzi === h
      || p.correctHanzi === h
      || (p.options || []).includes(h),
  ).length;

  const measure = (NOUN_MW[id] || NOUN_MW[h] || []).length;

  let confusables = 0;
  try {
    const groups = getConfusablesForWord(h, VOCAB_BY_ID) || [];
    const seen = new Set([...h]);
    for (const g of groups) {
      for (const c of g.confusables || []) {
        if (!c.pinyin || seen.has(c.char)) continue;
        seen.add(c.char);
        confusables += 1;
      }
    }
  } catch {
    confusables = 0;
  }

  const personalConfusions = countPersonalConfusions(id, srsMap);

  const antonyms = (ANTONYM_MAP.get(id) || []).length;
  const synonyms = (SYNONYM_MAP.get(id) || []).length;
  let family = 0;
  const shown = new Set([id]);
  for (const fam of (FAMILY_MAP.get(id) || [])) {
    for (const mid of fam.members || []) {
      if (shown.has(mid)) continue;
      if (VOCAB_BY_ID[mid]) { family += 1; shown.add(mid); }
    }
  }
  const related = antonyms + synonyms + family;

  let blooms = 0;
  try {
    blooms = (bloomsForWord(id) || []).length;
  } catch {
    blooms = 0;
  }

  return {
    examples: !!(opts.hasExamples),
    otherMeanings,
    breakdown: breakdown ? 1 : 0,
    separable: separable ? 1 : 0,
    grammar: grammar ? 1 : 0,
    combinations,
    collocations,
    register,
    measure,
    confusables,
    personalConfusions,
    related,
    blooms,
  };
}

function emptyAvailability() {
  return {
    examples: false,
    otherMeanings: 0,
    breakdown: 0,
    separable: 0,
    grammar: 0,
    combinations: 0,
    collocations: 0,
    register: 0,
    measure: 0,
    confusables: 0,
    personalConfusions: 0,
    related: 0,
    blooms: 0,
  };
}

function countPersonalConfusions(wordId, srsMap) {
  if (!srsMap || !wordId) return 0;
  const counts = new Map();
  const bump = (id, n) => {
    if (!id || id === wordId || !(n > 0)) return;
    counts.set(id, (counts.get(id) || 0) + n);
  };
  const own = srsMap[wordId]?.confusedWith;
  if (own) {
    for (const [otherId, n] of Object.entries(own)) bump(otherId, n);
  }
  for (const [id, entry] of Object.entries(srsMap)) {
    if (id === wordId) continue;
    const n = entry?.confusedWith?.[wordId];
    if (n > 0) bump(id, n);
  }
  return counts.size;
}

function has(avail, key) {
  if (key === 'examples') return !!avail.examples;
  return (avail[key] || 0) > 0;
}

/**
 * Pick up to 3 spine sections + group the rest into drawers.
 * @param {ReturnType<typeof detectWordDetailSections>} avail
 */
export function buildWordDetailLayout(avail) {
  /** @type {SectionKey[]} */
  const spine = [];

  if (has(avail, 'examples')) spine.push('examples');

  // Disambiguation / personal risk — prefer personal traps over multi-meaning.
  if (has(avail, 'personalConfusions')) spine.push('personalConfusions');
  else if (has(avail, 'otherMeanings')) spine.push('otherMeanings');

  // One teaching beat for this word’s type.
  /** @type {SectionKey|null} */
  let teach = null;
  if (has(avail, 'separable')) teach = 'separable';
  else if (has(avail, 'grammar')) teach = 'grammar';
  else if (has(avail, 'collocations')) teach = 'collocations';
  else if (has(avail, 'register')) teach = 'register';
  else if (has(avail, 'measure')) teach = 'measure';
  else if (has(avail, 'breakdown')) teach = 'breakdown';
  if (teach && !spine.includes(teach)) spine.push(teach);

  const spineSet = new Set(spine.slice(0, 3));
  const finalSpine = [...spineSet];

  const drawers = [];
  for (const def of DRAWER_DEFS) {
    const sections = def.sections.filter((k) => has(avail, k) && !spineSet.has(k));
    if (!sections.length) continue;
    const count = sections.reduce((sum, k) => {
      if (k === 'examples') return sum + (avail.examples ? 1 : 0);
      return sum + (avail[k] || 0);
    }, 0);
    drawers.push({
      id: def.id,
      label: def.label,
      sections,
      count,
    });
  }

  return { spine: finalSpine, drawers };
}
