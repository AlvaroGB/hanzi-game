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

const toDateStr = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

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
