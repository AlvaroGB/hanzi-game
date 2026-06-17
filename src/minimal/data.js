// Data adapter for the minimal UI prototype.
// Reads the same save store as the main app — non-destructive.
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import {
  getStreak, getDailyWordProgress, getHeatmapData,
  recordStudyActivity, incrementDailyWordCount,
  DAILY_WORD_GOAL_DEFAULT,
} from '../utils/streak.js';
import { updateSrsSkill, isStruggling } from '../utils/srs.js';

const GOAL_KEY = 'hanzi_daily_word_goal';

export function getDailyGoal() {
  try {
    const v = parseInt(localStorage.getItem(GOAL_KEY) || '', 10);
    return Number.isFinite(v) && v > 0 ? v : DAILY_WORD_GOAL_DEFAULT;
  } catch { return DAILY_WORD_GOAL_DEFAULT; }
}

// Cards per Smart Mix / drill session. Discrete presets; default 12.
const SESSION_KEY = 'hanzi_session_length';
export const SESSION_LENGTHS = [8, 12, 20];
export const SESSION_LENGTH_DEFAULT = 12;

export function getSessionLength() {
  try {
    const v = parseInt(localStorage.getItem(SESSION_KEY) || '', 10);
    return SESSION_LENGTHS.includes(v) ? v : SESSION_LENGTH_DEFAULT;
  } catch { return SESSION_LENGTH_DEFAULT; }
}

export function setSessionLength(n) {
  try { localStorage.setItem(SESSION_KEY, String(n)); } catch {}
}

// Quality grade for SM-2: Again=1 (lapse), Hard=2 (barely), Good=4 (correct), Easy=5 (effortless)
export const RATING_QUALITY = { again: 1, hard: 2, good: 4, easy: 5 };

// Persist a single rating for one (word, skill) pair — writes through the same
// save store the main app uses so progress stays unified.
export function rateWord(vocabId, skill, ratingKey) {
  const quality = RATING_QUALITY[ratingKey];
  if (!Number.isFinite(quality)) return;
  const save = loadGame() || { srsMap: {}, stats: defaultStats(), hskLevels: null };
  const entry = save.srsMap[vocabId];
  const next = updateSrsSkill(entry, skill, quality);
  const srsMap = { ...save.srsMap, [vocabId]: next };
  const stats = save.stats || defaultStats();
  saveGame(srsMap, stats, save.hskLevels);
  // Daily progress + heatmap (only on successful grades — failures shouldn't count toward goal)
  if (quality >= 3) {
    incrementDailyWordCount(1);
    recordStudyActivity(1);
  }
}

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
  const rawDaily = getDailyWordProgress();
  const goal = getDailyGoal();
  const current = rawDaily.count || 0;
  const daily = {
    current,
    goal,
    percentage: goal > 0 ? Math.min(100, Math.round((current / goal) * 100)) : 0,
    remaining: Math.max(0, goal - current),
  };
  const heat   = getHeatmapData();

  // "Studied" = words actually practiced (≥1 skill with a successful rep), to
  // match the per-skill mastery denominators and the Progress HSK "touched"
  // metric. Plain deck size (Object.keys(srsMap).length) overcounts words that
  // were only introduced, producing the contradiction of a high "Studied" count
  // sitting next to "0% touched" and every skill reading "Not started".
  let studiedCount = 0;
  for (const card of Object.values(srsMap)) {
    if (card && typeof card === 'object' &&
        SKILLS.some(s => (card[s.key]?.repetitions || 0) > 0)) {
      studiedCount += 1;
    }
  }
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

// Struggling words — any skill track failed repeatedly (live app's isStruggling).
// Returns the set of vocab ids so the Study pool can target them directly.
export function weakIds(srsMap) {
  if (!srsMap) return [];
  const out = [];
  for (const id of Object.keys(srsMap)) {
    if (isStruggling(srsMap[id])) out.push(id);
  }
  return out;
}

export function weakCount(srsMap) {
  return weakIds(srsMap).length;
}
