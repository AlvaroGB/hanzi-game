// ── Learner truth bridges (non-grammar) ──────────────────────────────────────
// Soft writers intentionally skip daily goal / heatmap / unlock-ladder inflation
// (mirrors creditChatProduction).
//
// Grammar pattern SRS lives in grammarTruth.js. Mock-exam credit lives in
// examTruth.js. This module must stay free of Study.jsx, mockExam.js, and a
// static phoneticsLedger import so Sounds/Tone Gym never share Study's init graph.

import { VOCAB_BY_ID, ALL_VOCAB, HANZI_TO_IDS } from '../constants/vocabData.js';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import {
  updateSrsSkillWithSiblings,
  isMultiEntry,
  newMultiSrsEntry,
} from '../utils/srs.js';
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
 * Study phonetics grade → Tone Gym tone elements only. Dynamic ledger import
 * keeps phoneticsLedger out of this module's static graph.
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
        keys.push(key);
      }
    }
    if (keys.length) {
      import('./phoneticsLedger.js').then(({ recordTrialResult }) => {
        for (const key of keys) {
          try { recordTrialResult(key, !!correct); } catch { /* */ }
        }
      }).catch(() => {});
    }
  } catch { /* parse unavailable */ }
  return keys;
}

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

// Re-export grammar helpers so existing imports from learnerTruth keep working.
export {
  grammarIdForWord,
  linkedHskGrammarIds,
  rateGrammarEvidence,
  isGrammarWordDue,
  countDueGrammarPatterns,
  grammarRuleStrength,
  featuredPatternIdsForRule,
  isGrammarRuleUnlocked,
  GRAMMAR_MASTERY_EARLY_SLACK,
  GRAMMAR_MASTERY_REPS,
} from './grammarTruth.js';
