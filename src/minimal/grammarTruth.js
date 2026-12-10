// Grammar pattern truth (GrammarSrs). Kept separate from learnerTruth so Study
// pickPool / Today / GrammarRules can read due state without pulling soft-rate
// helpers — and so Sounds never depends on Study↔learnerTruth init order.

import PARTICLE_GRAMMAR from '../constants/particleGrammar.js';
import PREPOSITION_GRAMMAR from '../constants/prepositionGrammar.js';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import {
  updateGrammarCard,
  isGrammarDue,
  getGrammarCard,
  buildGrammarIndex,
  makeGrammarStudyCard,
} from '../systems/GrammarSrs.js';
import { RATING_QUALITY } from './data.js';
import { loadGame } from '../utils/saveLoad.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { incrementDailyWordCount } from '../utils/streak.js';

// Chinese has a small, closed set of particles/prepositions/HSK patterns (unlike
// the open vocabulary pool), and holding a rule in mind while judging a sentence
// is a heavier cognitive load per card than plain recall — so a grammar-focused
// session stays short even when Settings' session length is 12 or 20.
export const GRAMMAR_SESSION_CAP = 6;

/** Stable GrammarSrs id for a particle/prep headword, or null. */
export function grammarIdForWord(word) {
  if (word?._grammarSrsId) return word._grammarSrsId;
  if (!word?.hanzi) return null;
  const particle = PARTICLE_GRAMMAR[word.hanzi];
  if (particle) return particle.ruleId ? `hsk_${particle.ruleId}` : `particle_${word.hanzi}`;
  const prep = PREPOSITION_GRAMMAR[word.hanzi];
  if (prep) return prep.ruleId ? `hsk_${prep.ruleId}` : `prep_${word.hanzi}`;
  return null;
}

/** HSK topic rule ids whose title/pattern feature this particle/prep hanzi. */
export function linkedHskGrammarIds(hanzi) {
  if (!hanzi) return [];
  const out = [];
  for (const rule of HSK_GRAMMAR) {
    const text = `${rule.title || ''} ${rule.pattern || ''}`;
    if (text.includes(hanzi)) out.push(`hsk_${rule.id}`);
  }
  return out;
}

/**
 * Grade a GrammarCard into the grammar pattern SRS (and linked HSK topics).
 * Vocab reading is still graded separately via rateWord — both are real evidence.
 * Synthetic grammar-rule cards have no vocab id, so Study can opt them into the
 * daily card counter without double-counting vocab-backed grammar cards.
 */
export function rateGrammarEvidence(word, ratingKey, { countDailyCard = false } = {}) {
  const quality = RATING_QUALITY[ratingKey];
  if (!Number.isFinite(quality)) return null;
  const gid = grammarIdForWord(word);
  if (!gid) return null;
  const card = updateGrammarCard(gid, quality);
  for (const hid of new Set(linkedHskGrammarIds(word.hanzi).filter((id) => id !== gid))) {
    try { updateGrammarCard(hid, quality); } catch { /* */ }
  }
  if (countDailyCard) {
    incrementDailyWordCount(1);
  }
  return card;
}

export function isGrammarWordDue(word) {
  const gid = grammarIdForWord(word);
  if (!gid) return false;
  const card = getGrammarCard(gid);
  // First touch uses the random Smart Mix inject — "due" means practiced + overdue.
  if (!card?.lastSeen) return false;
  return isGrammarDue(gid);
}

/** True when a grammar index entry is unlocked for this learner. */
function isGrammarIndexUnlocked(g, studiedWordCount, allowedHsk) {
  if (g.grammarType === 'hsk') {
    return !!(g.raw && isGrammarRuleUnlocked(g.raw, studiedWordCount, allowedHsk));
  }
  return (g.wordsRequired || 0) <= studiedWordCount;
}

/**
 * Long-term grammar inventory for Progress: unlocked bank, practice stages,
 * and due-now (same gate as countDueGrammarPatterns).
 */
export function grammarKnowledgeSummary(studiedWordCount = 0, allowedHsk = null) {
  const index = buildGrammarIndex(PARTICLE_GRAMMAR, HSK_GRAMMAR, PREPOSITION_GRAMMAR);
  let unlocked = 0;
  let met = 0;
  let learning = 0;
  let solid = 0;
  let due = 0;
  for (const g of index) {
    if (!isGrammarIndexUnlocked(g, studiedWordCount, allowedHsk)) continue;
    unlocked += 1;
    const card = getGrammarCard(g.id);
    if (!card?.lastSeen) continue;
    met += 1;
    if (isGrammarDue(g.id)) {
      due += 1;
    } else if ((card.repetitions || 0) >= 2) {
      solid += 1;
    } else {
      learning += 1;
    }
  }
  return {
    bank: index.length,
    unlocked,
    met,
    learning,
    solid,
    due,
  };
}

/** Count practiced, overdue particle/prep (+ linked HSK) patterns within unlock gate. */
export function countDueGrammarPatterns(studiedWordCount = 0, allowedHsk = null) {
  return grammarKnowledgeSummary(studiedWordCount, allowedHsk).due;
}

export function focusedGrammarStudyCards(studiedWordCount = 0, allowedHsk = null, limit = GRAMMAR_SESSION_CAP) {
  const levels = allowedHsk == null
    ? null
    : (Array.isArray(allowedHsk) && allowedHsk.length ? allowedHsk.map(Number) : [1]);
  const index = buildGrammarIndex(PARTICLE_GRAMMAR, HSK_GRAMMAR, PREPOSITION_GRAMMAR);
  const eligible = index.filter((g) => {
    if (levels && !levels.includes(Number(g.hsk || g.raw?.hsk || 1))) return false;
    if (g.grammarType === 'hsk') return isGrammarRuleUnlocked(g.raw, studiedWordCount, levels);
    return (g.wordsRequired || 0) <= studiedWordCount;
  });
  const ranked = eligible.map((g) => {
    const card = getGrammarCard(g.id);
    const due = !card?.lastSeen || isGrammarDue(g.id);
    return {
      g,
      due,
      nextReview: card?.nextReview || 0,
      wordsRequired: g.wordsRequired || 0,
      jitter: Math.random(),
    };
  }).sort((a, b) => (Number(b.due) - Number(a.due))
    || (a.nextReview - b.nextReview)
    || (a.wordsRequired - b.wordsRequired)
    || (a.jitter - b.jitter));
  return ranked.slice(0, Math.max(0, limit)).map(({ g }) => makeGrammarStudyCard(g));
}

/** Shared knowledge label for GrammarRules chips; review remains an overlay. */
export function grammarRuleStrength(hskRuleId) {
  const card = getGrammarCard(`hsk_${hskRuleId}`);
  if (!card?.lastSeen) return null;
  const reps = card.repetitions || 0;
  if (reps <= 0) return 'seen';
  if (isGrammarDue(`hsk_${hskRuleId}`)) return 'refresh';
  if (reps >= 2) return 'learned';
  return 'learning';
}

/** Particle/prep GrammarSrs ids featured in an HSK rule's title or pattern. */
export function featuredPatternIdsForRule(rule) {
  if (!rule) return [];
  const text = `${rule.title || ''} ${rule.pattern || ''}`;
  const ids = [];
  for (const ch of Object.keys(PARTICLE_GRAMMAR)) {
    if (text.includes(ch)) ids.push(`particle_${ch}`);
  }
  for (const ch of Object.keys(PREPOSITION_GRAMMAR)) {
    if (text.includes(ch)) ids.push(`prep_${ch}`);
  }
  return ids;
}

// Mastery can open a rule a little early, but not jump HSK3 gates from one particle.
export const GRAMMAR_MASTERY_EARLY_SLACK = 50;
export const GRAMMAR_MASTERY_REPS = 2;

// ── First meeting opens a rule ───────────────────────────────────────────────
// A rule may list `triggers` (hanzi strings, hskGrammar.js). Once the learner has
// met or studied any trigger word, the rule opens — 也 opens "也 also" the day
// 也 is taught, not after N unrelated words. Met = the word has an SRS entry
// that was seen, introduced, or graded (teach card, tale, review).

/** Hanzi of every word met or studied in `srsMap`. */
export function metHanziSet(srsMap) {
  const out = new Set();
  for (const [id, e] of Object.entries(srsMap || {})) {
    if (!e) continue;
    let met = e.introduced === true || (e.lastSeen || 0) > 0;
    if (!met) {
      for (const k of ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing']) {
        if ((e[k]?.repetitions || 0) > 0 || (e[k]?.lastSeen || 0) > 0) { met = true; break; }
      }
    }
    if (!met) continue;
    out.add(VOCAB_BY_ID[id]?.hanzi || String(id).split('_')[0]);
  }
  return out;
}

// Callers that loop over every rule (GrammarRules, summaries) don't pass an
// srsMap; read the save once and reuse it briefly instead of per rule.
const MET_CACHE_MS = 2000;
let metCache = { at: 0, set: null };
function metHanziFromSave(now = Date.now()) {
  if (metCache.set && now - metCache.at < MET_CACHE_MS) return metCache.set;
  let set = new Set();
  try { set = metHanziSet(loadGame()?.srsMap); } catch { /* storage unavailable */ }
  metCache = { at: now, set };
  return set;
}
/** Test hook: forget the cached save read. */
export function resetGrammarTriggerCache() { metCache = { at: 0, set: null }; }

/** True when the learner has met any of the rule's trigger words. */
export function ruleTriggerMet(rule, met) {
  const triggers = Array.isArray(rule?.triggers) ? rule.triggers : [];
  if (!triggers.length) return false;
  const seen = met || metHanziFromSave();
  return triggers.some((h) => seen.has(h));
}

/**
 * Unlock GrammarRules by studied-word count, by meeting a trigger word, OR by
 * demonstrated pattern mastery (linked particle/prep / the rule's own hsk_*
 * card), within early-slack.
 *
 * When `allowedHsk` is provided (the learner's selected study levels), a rule
 * whose `hsk` is outside that set stays locked — studying many HSK 1 words must
 * not open HSK 2/3 grammar, and neither does meeting a trigger word.
 *
 * @param {object} rule
 * @param {number} [studiedWordCount]
 * @param {number[]|null} [allowedHsk] e.g. [1] or [1,2,3]; null = no level gate
 * @param {{ srsMap?: object }} [opts] srsMap for the trigger check (default: the save)
 */
export function isGrammarRuleUnlocked(rule, studiedWordCount = 0, allowedHsk = null, opts = {}) {
  if (!rule) return false;
  if (allowedHsk != null) {
    const levels = Array.isArray(allowedHsk) && allowedHsk.length
      ? allowedHsk.map(Number)
      : [1];
    if (!levels.includes(Number(rule.hsk))) return false;
  }
  const need = rule.wordsRequired || 0;
  const studied = studiedWordCount || 0;
  if (studied >= need) return true;
  if (Array.isArray(rule.triggers) && rule.triggers.length
      && ruleTriggerMet(rule, opts.srsMap ? metHanziSet(opts.srsMap) : null)) return true;
  if (studied + GRAMMAR_MASTERY_EARLY_SLACK < need) return false;

  const own = getGrammarCard(`hsk_${rule.id}`);
  if ((own.repetitions || 0) >= GRAMMAR_MASTERY_REPS) return true;

  const featured = featuredPatternIdsForRule(rule);
  if (featured.length === 0) return false;
  return featured.every((id) => (getGrammarCard(id).repetitions || 0) >= GRAMMAR_MASTERY_REPS);
}
