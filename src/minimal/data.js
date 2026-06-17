// Data adapter for the minimal UI prototype.
// Reads the same save store as the main app — non-destructive.
import { loadGame, defaultStats } from '../utils/saveLoad.js';
import { getStreak, getDailyWordProgress, getHeatmapData } from '../utils/streak.js';

export const SKILLS = [
  { key: 'recall',     label: 'Recall',     glyph: '意', hint: 'Meaning from character', color: 'var(--mn-skill-recall)' },
  { key: 'reading',    label: 'Reading',    glyph: '读', hint: 'Word in a sentence',     color: 'var(--mn-skill-reading)' },
  { key: 'listening',  label: 'Listening',  glyph: '听', hint: 'Sound → meaning',        color: 'var(--mn-skill-listening)' },
  { key: 'production', label: 'Production', glyph: '说', hint: 'Speak & write back',     color: 'var(--mn-skill-production)' },
  { key: 'phonetics',  label: 'Phonetics',  glyph: '声', hint: 'Tones & sound pairs',    color: 'var(--mn-skill-phonetics)' },
  { key: 'writing',    label: 'Writing',    glyph: '写', hint: 'Stroke order',           color: 'var(--mn-skill-writing)' },
];

const MASTERY_TARGET = 7; // arbitrary "mature" threshold — repetitions ≥ this counts as mastered

// Skill mastery: fraction of studied words where repetitions >= target for that skill.
export function computeSkillMastery(srsMap) {
  const out = {};
  for (const s of SKILLS) out[s.key] = { studied: 0, mastered: 0 };
  if (!srsMap) return out;
  const entries = Object.values(srsMap);
  for (const card of entries) {
    if (!card || typeof card !== 'object') continue;
    for (const s of SKILLS) {
      const sk = card[s.key];
      if (!sk) continue;
      const reps = sk.repetitions || 0;
      if (reps > 0) out[s.key].studied += 1;
      if (reps >= MASTERY_TARGET) out[s.key].mastered += 1;
    }
  }
  return out;
}

export function loadSnapshot() {
  const save = loadGame();
  const srsMap = save?.srsMap || {};
  const stats  = save?.stats || defaultStats();
  const hsk    = save?.hskLevels || [1];

  const streak = getStreak();
  const daily  = getDailyWordProgress();
  const heat   = getHeatmapData();

  const studiedCount = Object.keys(srsMap).length;
  const skillMastery = computeSkillMastery(srsMap);

  // Aggregate mastery — average of per-skill mastery fractions (only counting skills with any studied)
  let masterySum = 0, masteryDen = 0;
  for (const s of SKILLS) {
    const { studied, mastered } = skillMastery[s.key];
    if (studied > 0) {
      masterySum += mastered / studied;
      masteryDen += 1;
    }
  }
  const overallMastery = masteryDen ? (masterySum / masteryDen) : 0;

  return {
    srsMap,
    stats,
    hsk,
    streak,
    daily,        // { current, goal, percentage, remaining }
    heat,         // array<{ date, count, level }>
    studiedCount,
    skillMastery,
    overallMastery,
  };
}

// Words due now — any skill with nextReview <= now and repetitions>0
export function dueCount(srsMap, now = Date.now()) {
  if (!srsMap) return 0;
  let n = 0;
  for (const card of Object.values(srsMap)) {
    if (!card || typeof card !== 'object') continue;
    for (const s of SKILLS) {
      const sk = card[s.key];
      if (sk && sk.repetitions > 0 && sk.nextReview && sk.nextReview <= now) { n += 1; break; }
    }
  }
  return n;
}
