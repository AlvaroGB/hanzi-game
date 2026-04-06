// ============================================================
// STUDY STREAK — tracks consecutive days with a Visions session
// ============================================================

const STREAK_KEY = 'hanziSamurai_streak';

const toDateStr = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const yesterday = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toDateStr(d);
};

/** Returns the current streak data: { count, lastStudyDate } */
export const getStreak = () => {
  try {
    const raw = localStorage.getItem(STREAK_KEY);
    if (!raw) return { count: 0, lastStudyDate: null };
    return JSON.parse(raw);
  } catch {
    return { count: 0, lastStudyDate: null };
  }
};

/**
 * Call once when a Visions session completes.
 * Increments the streak if the user hasn't studied today yet.
 * Resets to 1 if last study date was before yesterday (streak broken).
 * Safe to call multiple times — idempotent within a single day.
 * Returns the updated streak object.
 */
export const updateStreak = () => {
  const today = toDateStr();
  const current = getStreak();

  // Already updated today — nothing to do
  if (current.lastStudyDate === today) return current;

  const newCount = current.lastStudyDate === yesterday()
    ? current.count + 1
    : 1;

  const updated = { count: newCount, lastStudyDate: today };
  try { localStorage.setItem(STREAK_KEY, JSON.stringify(updated)); } catch {}
  return updated;
};

// ── Daily minutes goal ─────────────────────────────────────────────────────
const DAILY_KEY = 'hanziSamurai_daily';
export const DAILY_GOAL_MINUTES = 10;

/** Returns today's studied minutes: { date, minutes } */
export const getDailyProgress = () => {
  try {
    const raw = localStorage.getItem(DAILY_KEY);
    if (!raw) return { date: null, minutes: 0 };
    const parsed = JSON.parse(raw);
    const today = toDateStr();
    if (parsed.date !== today) return { date: today, minutes: 0 };
    return parsed;
  } catch {
    return { date: null, minutes: 0 };
  }
};

/**
 * Adds minutes to today's total. Not idempotent — call once per session.
 * Only call for Smart Train sessions (not Free Practice).
 * Returns the updated progress object.
 */
export const addDailyMinutes = (minutes) => {
  const today = toDateStr();
  const current = getDailyProgress();
  const updated = { date: today, minutes: Math.round((current.minutes || 0) + minutes) };
  try { localStorage.setItem(DAILY_KEY, JSON.stringify(updated)); } catch {}
  return updated;
};
