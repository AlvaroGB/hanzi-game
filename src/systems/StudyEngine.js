// src/systems/StudyEngine.js
// Card-rating engine — drillType→skill mapping, quality adjustment,
// and confusedWith tracking. Extracted from HanziSamurai.jsx handleStudyRate.

import { updateSrsSkill, updateSrsSkillWithSiblings } from '../utils/srs.js';
import { ALL_VOCAB, HANZI_TO_IDS } from '../constants/vocabData.js';

// ── Drill type → SRS skill mapping ────────────────────────────────────
export const drillTypeToSkill = (drillType) => {
  switch (drillType) {
    case 'activeRecall': return 'recall';
    case 'reading':      return 'reading';
    case 'listening':    return 'listening';
    case 'production':   return 'production';
    case 'writing':      return 'writing';
    case 'phonetics':    return 'phonetics';
    // Compound drills route to production or reading
    case 'cloze':        return 'recall';
    case 'context':      return 'reading';
    case 'collocation':  return 'recall';
    case 'charMeaning':  return 'reading';
    case 'antonym':      return 'reading';
    case 'synonym':      return 'reading';
    case 'measureWord':  return 'reading';
    case 'charDisc':     return 'reading';
    case 'wordFamily':   return 'reading';
    case 'radicalQuiz':  return 'reading';
    default:             return 'reading';
  }
};

// ── Card urgency score (higher = more urgent) ──────────────────────────
export const getCardUrgency = (card, srsMap) => {
  const entry = srsMap[card.id];
  if (!entry) return 999; // never seen = most urgent
  const skill = drillTypeToSkill(card._drillType || 'reading');
  const skillCard = entry[skill] || {};
  const overdue = skillCard.nextReview
    ? Math.max(0, (Date.now() - skillCard.nextReview) / 86400000)
    : 999;
  return overdue + (1 / (skillCard.easeFactor || 2.5));
};

// ── Record a confusion event in the word's confusedWith map ─────────────
export const recordConfusion = (srsMap, wordId, confusedId, quality) => {
  if (quality >= 3 || !confusedId || wordId === confusedId) return srsMap;
  const entry = srsMap[wordId];
  if (!entry) return srsMap;
  return {
    ...srsMap,
    [wordId]: {
      ...entry,
      confusedWith: {
        ...(entry.confusedWith || {}),
        [confusedId]: (entry.confusedWith[confusedId] || 0) + 1,
      },
    },
  };
};

// ── Main card rating function ──────────────────────────────────────────
// srsMap:     current SRS map
// card:       the study card being rated
// rating:     1-4 (Again/Hard/Good/Easy)
// responseTimeMs: time taken to respond
// drillType:  the drill mode being used
// returns:    { newSrsMap, confusedWithId }
export const rateCard = (srsMap, card, rating, responseTimeMs, drillType) => {
  const skill = drillTypeToSkill(drillType);
  let newMap = { ...srsMap };
  let confusedWithId;

  // For charDisc: extract the foil vocab id when rating is wrong
  if (drillType === 'charDisc' && rating < 3 && card._foilVocab) {
    confusedWithId = card._foilVocab.id;
  }

  // Apply the SRS update ONCE. updateSrsSkillWithSiblings updates the primary
  // entry itself (see src/utils/srs.js) before fanning out to siblings — so this
  // is the single source of the primary card's SM-2 rating. Calling updateSrsSkill
  // separately first (as this used to) double-applied the rating to the primary.
  // confusedWithId is deliberately NOT threaded through here: it's specific to the
  // primary card, and these shared options also reach the siblings — recordConfusion
  // below handles the primary's confusedWith map on its own.
  newMap = updateSrsSkillWithSiblings(
    newMap, card.id, skill, rating,
    { isContext: drillType === 'context', responseTimeMs: responseTimeMs || undefined },
    ALL_VOCAB, HANZI_TO_IDS,
  );

  // Track confusion in the word's confusedWith map (primary card only)
  if (confusedWithId) {
    newMap = recordConfusion(newMap, card.id, confusedWithId, rating);
  }

  return { newSrsMap: newMap, confusedWithId };
};

// ── Rating button definitions (consistent across all card types) ────────
export const RATING_LABELS = [
  { label: 'Again', color: '#ef4444', rating: 1 },
  { label: 'Hard',  color: '#f97316', rating: 2 },
  { label: 'Good',  color: '#22c55e', rating: 3 },
  { label: 'Easy',  color: '#3b82f6', rating: 4 },
];