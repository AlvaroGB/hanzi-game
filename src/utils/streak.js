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
export const getStudyActivity = () => {
  try {
    const raw = localStorage.getItem(ACTIVITY_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
};

/**
 * Records that words were studied today (called by incrementDailyWordCount).
 * Adds or increments today's entry.
 */
export const recordStudyActivity = (wordCount = 1) => {
  const today = toDateStr();
  try {
    const raw = localStorage.getItem(ACTIVITY_KEY);
    const activity = raw ? JSON.parse(raw) : {};
    activity[today] = (activity[today] || 0) + wordCount;
    // Prune entries older than 26 weeks
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 182);
    const cutoffStr = toDateStr(cutoff);
    for (const k of Object.keys(activity)) {
      if (k < cutoffStr) delete activity[k];
    }
    localStorage.setItem(ACTIVITY_KEY, JSON.stringify(activity));
  } catch { /* ignore */ }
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

export const getDailyWordProgress = () => {
  try {
    const raw = localStorage.getItem(DAILY_WORDS_KEY);
    if (!raw) return { date: null, count: 0 };
    const parsed = JSON.parse(raw);
    const today = toDateStr();
    if (parsed.date !== today) return { date: today, count: 0 };
    return parsed;
  } catch {
    return { date: null, count: 0 };
  }
};

export const incrementDailyWordCount = (amount = 1) => {
  const today = toDateStr();
  const current = getDailyWordProgress();
  const updated = { date: today, count: (current.count || 0) + amount };
  try { localStorage.setItem(DAILY_WORDS_KEY, JSON.stringify(updated)); } catch { }
  recordStudyActivity(amount);
  return updated;
};

export const getCatchUpWords = () => {
  // Compare yesterday's count to the word goal to show "catch up" message
  try {
    const raw = localStorage.getItem(DAILY_WORDS_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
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
