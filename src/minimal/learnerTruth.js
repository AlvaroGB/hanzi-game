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
import { RATING_QUALITY, isStudied, isWordSeen, rateWord } from './data.js';
import { creditCharsFromGrade } from './charLedger.js';
import { resolveNotebookVocabId } from './notebookCopy.js';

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
 * Smart Mix sentence-discovery finale — soft reading only (no daily-goal bump).
 * @param {Array<{ wordId: string, correct: boolean }>} grades
 * @returns {{ understood: number, missed: number }}
 */
export function creditSentenceDiscovery(grades) {
  const out = { understood: 0, missed: 0 };
  if (!Array.isArray(grades)) return out;
  for (const g of grades) {
    const id = g?.wordId;
    if (!id || !VOCAB_BY_ID[id]) continue;
    if (g.correct) {
      try {
        softRateSkill(id, 'reading', 'good', { mode: 'sentence-discovery' });
        out.understood += 1;
      } catch { /* */ }
    } else {
      try {
        softRateSkill(id, 'reading', 'again', { mode: 'sentence-discovery' });
        out.missed += 1;
      } catch { /* */ }
    }
  }
  return out;
}

/**
 * Notebook Copy end-of-round self-check.
 * Learner taps what they wrote correctly on paper.
 *
 * - Correct → writing via rateWord (daily goal + map) + soft reading credit
 * - Missed  → writing `again` (no daily bump)
 * Glyph-only items (no vocab id) still update the Characters map when possible.
 *
 * @param {Array<{ item: object, correct: boolean }>} grades
 * @returns {{ writing: number, reading: number, missed: number }}
 */
export function creditNotebookRound(grades) {
  const out = { writing: 0, reading: 0, missed: 0 };
  if (!Array.isArray(grades) || grades.length === 0) return out;

  for (const g of grades) {
    const item = g?.item;
    if (!item) continue;
    const correct = !!g.correct;
    const vocabId = resolveNotebookVocabId(item);
    const hanzi = item.text || VOCAB_BY_ID[vocabId]?.hanzi;

    if (vocabId) {
      if (correct) {
        try {
          rateWord(vocabId, 'writing', 'good', { mode: 'notebook-copy' });
          out.writing += 1;
        } catch { /* */ }
        try {
          softRateSkill(vocabId, 'reading', 'good', { mode: 'notebook-copy' });
          out.reading += 1;
        } catch { /* */ }
      } else {
        try {
          rateWord(vocabId, 'writing', 'again', { mode: 'notebook-copy' });
          out.missed += 1;
        } catch { /* */ }
      }
    } else if (hanzi) {
      // No shelf entry — still reinforce the Characters map for single glyphs.
      try {
        creditCharsFromGrade(hanzi, correct ? 4 : 1, {
          skill: 'writing',
          mode: 'notebook-copy',
        });
        if (correct) out.writing += 1;
        else out.missed += 1;
      } catch { /* */ }
    }
  }
  return out;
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
 * familiarity — not meaning discovery.
 *
 * Only standalone 1-character HSK bank entries are eligible (never compounds).
 * Map taps never invent a Meanings-shelf entry: we only deepen writing on words
 * already discovered via study / tales / etc. (see isWordSeen).
 */
export function creditManualCharWriting(char, { asLearned = false } = {}) {
  if (!char) return [];
  const ids = (HANZI_TO_IDS[char] || []).filter((id) => {
    const w = VOCAB_BY_ID[id];
    return !!w && w.hanzi === char && w.hsk >= 1 && w.hsk <= 3;
  });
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
    const existing = srsMap[id];
    // Do not discover meanings from a glyph tap.
    if (!isWordSeen(existing) && !isStudied(existing)) continue;
    if (asLearned && isStudied(existing)) {
      srsMap = updateSrsSkillWithSiblings(
        srsMap, id, 'writing', RATING_QUALITY.hard, {}, ALL_VOCAB, HANZI_TO_IDS,
      );
    } else {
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
  focusedGrammarStudyCards,
  grammarRuleStrength,
  featuredPatternIdsForRule,
  isGrammarRuleUnlocked,
  GRAMMAR_MASTERY_EARLY_SLACK,
  GRAMMAR_MASTERY_REPS,
} from './grammarTruth.js';
