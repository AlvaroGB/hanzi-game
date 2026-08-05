// ── Learner truth bridges ────────────────────────────────────────────────────
// Surfaces that produce evidence (GrammarCard, Tone Gym, Mock Exam, Characters)
// should update the same knowledge sinks Study uses — without inventing parallel
// "display-only" truth. Soft writers here intentionally skip daily goal / heatmap
// / unlock-ladder inflation (mirrors creditChatProduction).

import PARTICLE_GRAMMAR from '../constants/particleGrammar.js';
import PREPOSITION_GRAMMAR from '../constants/prepositionGrammar.js';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import { VOCAB_BY_ID, ALL_VOCAB, HANZI_TO_IDS } from '../constants/vocabData.js';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import {
  updateSrsSkillWithSiblings,
  isMultiEntry,
  newMultiSrsEntry,
} from '../utils/srs.js';
import {
  updateGrammarCard,
  isGrammarDue,
  getGrammarCard,
  buildGrammarIndex,
} from '../systems/GrammarSrs.js';
import { recordTrialResult } from './phoneticsLedger.js';
import { gradeItem, allItems } from './mockExam.js';
import { splitPinyinSyllables, parseSyllable } from './pinyinTone.js';
import { getDrillByMode } from './drills.js';
import { RATING_QUALITY, isStudied } from './data.js';

/** Soft-rate registry secondary skills (skills[1..]) — primary still uses rateWord. */
export function creditSecondarySkills(vocabId, mode, ratingKey) {
  const quality = RATING_QUALITY[ratingKey];
  if (!Number.isFinite(quality) || !vocabId || !mode) return [];
  const drill = getDrillByMode(mode);
  const skills = drill?.skills;
  if (!Array.isArray(skills) || skills.length < 2) return [];
  const primary = skills[0];
  const secondary = [...new Set(skills.slice(1).filter((s) => s && s !== primary))];
  if (secondary.length === 0) return [];
  const save = loadGame();
  if (!save?.srsMap) return [];
  let srsMap = save.srsMap;
  const credited = [];
  for (const skill of secondary) {
    srsMap = updateSrsSkillWithSiblings(
      srsMap, vocabId, skill, quality, { mode }, ALL_VOCAB, HANZI_TO_IDS,
    );
    credited.push(skill);
  }
  if (credited.length === 0) return [];
  saveGame(srsMap, save.stats || defaultStats(), save.hskLevels);
  return credited;
}

// ── Grammar pattern ids ──────────────────────────────────────────────────────

/** Stable GrammarSrs id for a particle/prep headword, or null. */
export function grammarIdForWord(word) {
  if (!word?.hanzi) return null;
  if (PARTICLE_GRAMMAR[word.hanzi]) return `particle_${word.hanzi}`;
  if (PREPOSITION_GRAMMAR[word.hanzi]) return `prep_${word.hanzi}`;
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
 */
export function rateGrammarEvidence(word, ratingKey) {
  const quality = RATING_QUALITY[ratingKey];
  if (!Number.isFinite(quality)) return null;
  const gid = grammarIdForWord(word);
  if (!gid) return null;
  const card = updateGrammarCard(gid, quality);
  for (const hid of linkedHskGrammarIds(word.hanzi)) {
    try { updateGrammarCard(hid, quality); } catch { /* */ }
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

/** Count practiced, overdue particle/prep (+ linked HSK) patterns within unlock gate. */
export function countDueGrammarPatterns(studiedWordCount = 0) {
  const index = buildGrammarIndex(PARTICLE_GRAMMAR, HSK_GRAMMAR, PREPOSITION_GRAMMAR);
  let n = 0;
  for (const g of index) {
    if (g.grammarType === 'hsk') {
      if (!g.raw || !isGrammarRuleUnlocked(g.raw, studiedWordCount)) continue;
    } else if ((g.wordsRequired || 0) > studiedWordCount) {
      continue;
    }
    const card = getGrammarCard(g.id);
    if (!card?.lastSeen) continue;
    if (isGrammarDue(g.id)) n += 1;
  }
  return n;
}

/** Strength label for GrammarRules chips — based on pattern SRS when linked. */
export function grammarRuleStrength(hskRuleId) {
  const card = getGrammarCard(`hsk_${hskRuleId}`);
  if (!card?.lastSeen) return null;
  const reps = card.repetitions || 0;
  if (reps <= 0) return 'seen';
  if (isGrammarDue(`hsk_${hskRuleId}`)) return 'due';
  if (reps >= 5) return 'strong';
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

/**
 * Unlock GrammarRules by studied-word count OR by demonstrated pattern mastery
 * (linked particle/prep / the rule's own hsk_* card), within early-slack.
 */
export function isGrammarRuleUnlocked(rule, studiedWordCount = 0) {
  if (!rule) return false;
  const need = rule.wordsRequired || 0;
  const studied = studiedWordCount || 0;
  if (studied >= need) return true;
  if (studied + GRAMMAR_MASTERY_EARLY_SLACK < need) return false;

  const own = getGrammarCard(`hsk_${rule.id}`);
  if ((own.repetitions || 0) >= GRAMMAR_MASTERY_REPS) return true;

  const featured = featuredPatternIdsForRule(rule);
  if (featured.length === 0) return false;
  return featured.every((id) => (getGrammarCard(id).repetitions || 0) >= GRAMMAR_MASTERY_REPS);
}

// ── Soft vocab skill credit (no daily / char side-effects) ───────────────────

export function softRateSkill(vocabId, skill, ratingKey, options = {}) {
  const quality = RATING_QUALITY[ratingKey];
  if (!Number.isFinite(quality) || !vocabId || !skill) return;
  const save = loadGame();
  if (!save?.srsMap) return;
  const srsMap = updateSrsSkillWithSiblings(
    save.srsMap,
    vocabId,
    skill,
    quality,
    options,
    ALL_VOCAB,
    HANZI_TO_IDS,
  );
  saveGame(srsMap, save.stats || defaultStats(), save.hskLevels);
}

/** Tone Gym pair trial → phonetics SRS (ledger already updated by caller). */
export function creditGymPhonetics(wordId, correct) {
  if (!wordId || !VOCAB_BY_ID[wordId]) return;
  softRateSkill(wordId, 'phonetics', correct ? 'good' : 'again');
}

/**
 * Study phonetics/listening grade → Tone Gym tone elements only (not every
 * contrast set the word happens to touch — that would flood the ledger).
 */
export function recordStudyEarElements(word, correct) {
  if (!word?.pinyin) return [];
  const keys = [];
  try {
    const syls = splitPinyinSyllables(word.pinyin);
    const seen = new Set();
    for (const syl of syls) {
      const { tone } = parseSyllable(syl);
      if (tone >= 1 && tone <= 4) {
        const key = `tone:${tone}`;
        if (seen.has(key)) continue;
        seen.add(key);
        recordTrialResult(key, !!correct);
        keys.push(key);
      }
    }
  } catch { /* parse/ledger unavailable */ }
  return keys;
}

// ── Mock exam → skill + confusion evidence ───────────────────────────────────

const EXAM_SECTION_SKILL = {
  listening: 'listening',
  reading: 'reading',
  writing: 'writing',
};

const EXAM_CREDIT_CAP = 24;

/**
 * After a finished mock exam, soft-rate each answered item's anchor word.
 * Wrong MC with a foil wordId grows confusedWith. No daily-goal inflation.
 */
export function creditMockExamEvidence(exam, responses = {}) {
  if (!exam?.sections) return { credited: 0 };
  let credited = 0;
  for (const item of allItems(exam)) {
    if (credited >= EXAM_CREDIT_CAP) break;
    const response = responses[item.id];
    if (response == null) continue; // unanswered — no evidence either way
    const ok = gradeItem(item, response);
    const skill = EXAM_SECTION_SKILL[item.section] || 'reading';
    const wordId = item.wordId;
    if (!wordId || !VOCAB_BY_ID[wordId]) continue;

    const options = {};
    if (!ok && Array.isArray(item.options)) {
      const opts = item.options;
      const idx = (response && typeof response === 'object')
        ? opts.indexOf(response)
        : response;
      const picked = opts[idx];
      const foilId = picked?.wordId;
      if (foilId && foilId !== wordId) options.confusedWithId = foilId;
    }

    softRateSkill(wordId, skill, ok ? 'good' : 'again', options);
    credited += 1;
  }
  return { credited };
}

// ── Characters map → writing exposure ────────────────────────────────────────

/**
 * Manual "learned" / "learning" on the Characters map is a claim about writing
 * familiarity. Stamp writing.lastSeen on matching single-character vocab so the
 * writing skill isn't a cold parallel truth. Full writing reps only when marking
 * learned AND the word is already studied elsewhere (never invent ladder progress
 * from a map tap alone).
 */
export function creditManualCharWriting(char, { asLearned = false } = {}) {
  if (!char) return [];
  const ids = (HANZI_TO_IDS[char] || []).filter((id) => VOCAB_BY_ID[id]?.hanzi === char);
  if (ids.length === 0) return [];
  const save = loadGame();
  if (!save?.srsMap) {
    // Still allow creating a thin save when Characters is used before any study.
    saveGame({}, defaultStats(), null);
  }
  const baseSave = loadGame() || { srsMap: {}, stats: defaultStats(), hskLevels: null };
  let srsMap = { ...(baseSave.srsMap || {}) };
  const credited = [];
  const now = Date.now();
  for (const id of ids.slice(0, 4)) {
    if (asLearned && isStudied(srsMap[id])) {
      srsMap = updateSrsSkillWithSiblings(
        srsMap, id, 'writing', RATING_QUALITY.hard, {}, ALL_VOCAB, HANZI_TO_IDS,
      );
    } else {
      const existing = srsMap[id];
      const entry = isMultiEntry(existing) ? existing : newMultiSrsEntry();
      srsMap = {
        ...srsMap,
        [id]: {
          ...entry,
          writing: { ...entry.writing, lastSeen: now },
        },
      };
    }
    credited.push(id);
  }
  if (credited.length === 0) return [];
  saveGame(srsMap, baseSave.stats || defaultStats(), baseSave.hskLevels);
  return credited;
}
