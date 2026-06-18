// ============================================================
// STUDY STREAK — tracks consecutive days with a Study session
// ============================================================

export const STREAK_KEY = 'hanziSamurai_streak';

// ── Study Activity (heatmap) ──────────────────────────────────────────────
export const ACTIVITY_KEY = 'hanziSamurai_studyActivity'; // date string → word count

export const toDateStr = (date = new Date()) =>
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

  // Last column = the current week, so today is always visible.
  // Start = the Sunday 11 weeks before this week's Sunday → 12 aligned columns.
  const startDate = new Date(today);
  startDate.setDate(startDate.getDate() - startDate.getDay() - 77);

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
 * Call once when a Study session completes.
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

// ── Daily word goal ───────────────────────────────────────────────────────────
export const DAILY_WORDS_KEY = 'hanziSamurai_daily_words';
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
export const DAILY_KEY = 'hanziSamurai_daily';
export const DAILY_GOAL_MINUTES = 10;

// Wipe every auxiliary progress key (streak, heatmap, daily word count, daily
// minutes). SRS lives under a separate key cleared by clearSave(). Settings'
// "Clear all progress" calls both. Kept here so the real key names never drift.
export const clearAuxiliaryProgress = () => {
  [STREAK_KEY, ACTIVITY_KEY, DAILY_WORDS_KEY, DAILY_KEY].forEach(k => {
    try { localStorage.removeItem(k); } catch { /* ignore */ }
  });
};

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
