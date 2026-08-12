import { getActiveSaveKey, getScopedStorageKey } from './saveLoad.js';

// ============================================================
// STUDY STREAK — tracks consecutive days with a Study session
// ============================================================

const STREAK_KEY = 'hanziSamurai_streak';
const DAILY_KEY = 'hanziSamurai_daily';

const readScopedJson = (baseKey, fallback, { key = getActiveSaveKey() } = {}) => {
  try {
    const scopedKey = getScopedStorageKey(baseKey, { key });
    const raw = localStorage.getItem(scopedKey) ?? localStorage.getItem(baseKey);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const writeScopedJson = (baseKey, value, { key = getActiveSaveKey() } = {}) => {
  try {
    localStorage.setItem(getScopedStorageKey(baseKey, { key }), JSON.stringify(value));
    localStorage.removeItem(baseKey);
  } catch {}
};

// ── Study Activity (heatmap) ──────────────────────────────────────────────
const ACTIVITY_KEY = 'hanziSamurai_studyActivity'; // date string → word count

const toDateStr = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/**
 * Returns the full activity map: { 'YYYY-MM-DD': wordCount, ... }
 */
export const getStudyActivity = ({ key = getActiveSaveKey() } = {}) => (
  readScopedJson(ACTIVITY_KEY, {}, { key }) || {}
);

/**
 * Records that words were studied today (called by incrementDailyWordCount).
 * Adds or increments today's entry.
 */
export const recordStudyActivity = (wordCount = 1, { key = getActiveSaveKey() } = {}) => {
  const today = toDateStr();
  const activity = getStudyActivity({ key });
  activity[today] = (activity[today] || 0) + wordCount;
  // Prune entries older than 26 weeks
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 182);
  const cutoffStr = toDateStr(cutoff);
  for (const k of Object.keys(activity)) {
    if (k < cutoffStr) delete activity[k];
  }
  writeScopedJson(ACTIVITY_KEY, activity, { key });
};

/**
 * Returns data for a GitHub-style weekly heatmap.
 * { weeks: [{date, count, level}] } — last 12 weeks (84 days), most recent on the right.
 * level: 0 (no activity), 1 (1-4), 2 (5-9), 3 (10+)
 */
export const getHeatmapData = () => {
  const activity = getStudyActivity();
  const today = new Date();
  const weeks = [];

  // Start from the oldest date that falls on the same weekday as today, 11 weeks ago
  const startDate = new Date(today);
  startDate.setDate(startDate.getDate() - 83); // 12 weeks back
  // Adjust to the start of that week's column (Sunday)
  startDate.setDate(startDate.getDate() - startDate.getDay());

  for (let w = 0; w < 12; w++) {
    const weekDays = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + w * 7 + d);
      const dateStr = toDateStr(date);
      const count = activity[dateStr] || 0;
      let level = 0;
      if (count >= 10) level = 3;
      else if (count >= 5) level = 2;
      else if (count > 0) level = 1;
      weekDays.push({ date: dateStr, count, level });
    }
    weeks.push(weekDays);
  }

  return { weeks };
};

const yesterday = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toDateStr(d);
};

/** Returns the current streak data: { count, lastStudyDate } */
export const getStreak = ({ key = getActiveSaveKey() } = {}) => (
  readScopedJson(STREAK_KEY, { count: 0, lastStudyDate: null }, { key })
);

/**
 * Call once when a Study session completes.
 * Increments the streak if the user hasn't studied today yet.
 * Resets to 1 if last study date was before yesterday (streak broken).
 * Safe to call multiple times — idempotent within a single day.
 * Returns the updated streak object.
 */
export const updateStreak = ({ key = getActiveSaveKey() } = {}) => {
  const today = toDateStr();
  const current = getStreak({ key });

  // Already updated today — nothing to do
  if (current.lastStudyDate === today) return current;

  const newCount = current.lastStudyDate === yesterday()
    ? current.count + 1
    : 1;

  const updated = { count: newCount, lastStudyDate: today };
  writeScopedJson(STREAK_KEY, updated, { key });
  return updated;
};

// ── Daily word goal ───────────────────────────────────────────────────────────
const DAILY_WORDS_KEY = 'hanziSamurai_daily_words';
export const DAILY_WORD_GOAL_DEFAULT = 20;
/**
 * Hard ceiling for "cards today". Dragon is 4× goal (80 @ 20). Real marathon
 * days can exceed that; 800+ matches *meanings studied*, not one day's cards —
 * that was the cloud-merge bug. Cap well above Dragon, well below corpus size.
 */
export const MAX_PLAUSIBLE_DAILY_CARDS = 120;

/**
 * Force today's card counter + heatmap day cell into a consistent, plausible
 * state. Safe to call on every load / after cloud hydrate. Returns { date, count }.
 */
export function repairDailyWordProgress({ key = getActiveSaveKey() } = {}) {
  const today = toDateStr();
  let activity = getStudyActivity({ key }) || {};
  if (typeof activity !== 'object' || Array.isArray(activity)) activity = {};
  activity = { ...activity };

  let logged = Math.max(0, Math.floor(Number(activity[today]) || 0));
  // Activity day cell can itself be poisoned if something wrote a lifetime total
  // into today's key. Reset absurd spikes (not a real 120+ card day for nearly anyone).
  if (logged > MAX_PLAUSIBLE_DAILY_CARDS) {
    logged = 0;
    activity[today] = 0;
    writeScopedJson(ACTIVITY_KEY, activity, { key });
  }

  const parsed = readScopedJson(DAILY_WORDS_KEY, { date: null, count: 0 }, { key });
  let count = 0;
  if (parsed && typeof parsed === 'object' && parsed.date === today) {
    count = Math.max(0, Math.floor(Number(parsed.count) || 0));
  }
  // Never above the day log; never above the hard ceiling.
  if (count > logged) count = logged;
  if (count > MAX_PLAUSIBLE_DAILY_CARDS) count = Math.min(logged, MAX_PLAUSIBLE_DAILY_CARDS);
  // Prefer the activity cell as authority when they disagree the other way.
  if (logged > count && logged <= MAX_PLAUSIBLE_DAILY_CARDS) count = logged;

  const updated = { date: today, count };
  writeScopedJson(DAILY_WORDS_KEY, updated, { key });
  return updated;
}

export const getDailyWordProgress = ({ key = getActiveSaveKey() } = {}) => {
  // Always repair: cheap, idempotent, fixes Dragon-from-cloud on every read.
  return repairDailyWordProgress({ key });
};

export const incrementDailyWordCount = (amount = 1, { key = getActiveSaveKey() } = {}) => {
  const today = toDateStr();
  const n = Math.max(0, Math.floor(Number(amount) || 0));
  if (n === 0) return repairDailyWordProgress({ key });
  // Start from repaired baseline so a poison 838 never becomes 839.
  const current = repairDailyWordProgress({ key });
  const nextCount = Math.min(
    MAX_PLAUSIBLE_DAILY_CARDS,
    Math.max(0, (current.count || 0) + n),
  );
  const updated = { date: today, count: nextCount };
  writeScopedJson(DAILY_WORDS_KEY, updated, { key });
  // Keep activity in lockstep (and capped).
  const activity = { ...(getStudyActivity({ key }) || {}) };
  const prevLogged = Math.max(0, Math.floor(Number(activity[today]) || 0));
  const safePrev = prevLogged > MAX_PLAUSIBLE_DAILY_CARDS ? 0 : prevLogged;
  activity[today] = Math.min(MAX_PLAUSIBLE_DAILY_CARDS, safePrev + n);
  // Prune old heatmap rows (same as recordStudyActivity).
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 182);
  const cutoffStr = toDateStr(cutoff);
  for (const k of Object.keys(activity)) {
    if (k < cutoffStr) delete activity[k];
  }
  writeScopedJson(ACTIVITY_KEY, activity, { key });
  return updated;
};

export const getCatchUpWords = ({ key = getActiveSaveKey() } = {}) => {
  // Compare yesterday's count to the word goal to show "catch up" message
  try {
    const parsed = readScopedJson(DAILY_WORDS_KEY, null, { key });
    if (!parsed || typeof parsed !== 'object') return 0;
    const yesterdayStr = yesterday();
    if (parsed.date !== yesterdayStr) return 0;
    const savedGoal = (() => {
      try { const v = parseInt(localStorage.getItem('hanzi_daily_word_goal'), 10); return isNaN(v) ? DAILY_WORD_GOAL_DEFAULT : v; } catch { return DAILY_WORD_GOAL_DEFAULT; }
    })();
    const deficit = savedGoal - (parsed.count || 0);
    return deficit > 0 ? deficit : 0;
  } catch {
    return 0;
  }
};

// ── Daily minutes goal ─────────────────────────────────────────────────────
export const DAILY_GOAL_MINUTES = 10;

/** Returns today's studied minutes: { date, minutes } */
export const getDailyProgress = ({ key = getActiveSaveKey() } = {}) => {
  const parsed = readScopedJson(DAILY_KEY, { date: null, minutes: 0 }, { key });
  const today = toDateStr();
  if (parsed.date !== today) return { date: today, minutes: 0 };
  return parsed;
};

/**
 * Adds minutes to today's total. Not idempotent — call once per session.
 * Only call for Smart Train sessions (not Free Practice).
 * Returns the updated progress object.
 */
export const addDailyMinutes = (minutes, { key = getActiveSaveKey() } = {}) => {
  const today = toDateStr();
  const current = getDailyProgress({ key });
  const updated = { date: today, minutes: Math.round((current.minutes || 0) + minutes) };
  writeScopedJson(DAILY_KEY, updated, { key });
  return updated;
};
