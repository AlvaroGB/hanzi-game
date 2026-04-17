import { ALL_VOCAB } from '../constants/vocabData.js';
import { getDisplayMastery } from './srs.js';

export const HSK_GOAL_LEVELS = [1, 2, 3];
export const HSK_GOAL_STABLE_MIN_MASTERY = 3;

const HSK_GOAL_VOCAB = ALL_VOCAB.filter((vocab) => {
  const level = Number(vocab?.hsk);
  return Number.isInteger(level) && level >= 1 && level <= 3;
});

const HSK_GOAL_TOTALS = (() => {
  const totals = { 1: 0, 2: 0, 3: 0 };
  for (const vocab of HSK_GOAL_VOCAB) {
    for (let level = vocab.hsk; level <= 3; level += 1) {
      totals[level] += 1;
    }
  }
  return totals;
})();

const toPositiveInt = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed);
};

const clampGoalLevel = (level) => (
  HSK_GOAL_LEVELS.includes(Number(level)) ? Number(level) : 1
);

export const getLocalDateKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const parseDateKey = (dateKey) => {
  if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const addDaysToDateKey = (dateKey, days) => {
  const date = parseDateKey(dateKey);
  if (!date) return dateKey;
  date.setDate(date.getDate() + days);
  return getLocalDateKey(date);
};

export const getDefaultHskGoalLevel = (hskLevels) => {
  if (!Array.isArray(hskLevels) || !hskLevels.some(Boolean)) return 1;
  if (hskLevels[2]) return 3;
  if (hskLevels[1]) return 2;
  return 1;
};

export const getSimpleMasteryLabelKey = (level) => {
  const mastery = Math.max(0, Math.min(5, Number(level) || 0));
  if (mastery >= 5) return 'Mastered';
  if (mastery >= 4) return 'Strong';
  if (mastery >= 3) return 'Stable';
  if (mastery >= 1) return 'Learning';
  return 'New';
};

export const computeHskGoalProgress = (srsMap = {}) => {
  const stableByLevel = { 1: 0, 2: 0, 3: 0 };

  for (const vocab of HSK_GOAL_VOCAB) {
    const mastery = getDisplayMastery(srsMap[vocab.id]);
    if (mastery < HSK_GOAL_STABLE_MIN_MASTERY) continue;
    for (let level = vocab.hsk; level <= 3; level += 1) {
      stableByLevel[level] += 1;
    }
  }

  return HSK_GOAL_LEVELS.map((level) => {
    const total = HSK_GOAL_TOTALS[level];
    const stable = stableByLevel[level];
    return {
      level,
      stable,
      total,
      pct: total > 0 ? Math.round((stable / total) * 100) : 0,
    };
  });
};

export const normalizeHskGoalHistory = (history) => {
  if (!history || typeof history !== 'object' || Array.isArray(history)) return {};

  const normalized = {};
  for (const [dateKey, rawEntry] of Object.entries(history)) {
    if (!parseDateKey(dateKey) || !rawEntry || typeof rawEntry !== 'object') continue;
    normalized[dateKey] = {
      stable: {
        1: toPositiveInt(rawEntry?.stable?.[1]),
        2: toPositiveInt(rawEntry?.stable?.[2]),
        3: toPositiveInt(rawEntry?.stable?.[3]),
      },
      total: {
        1: toPositiveInt(rawEntry?.total?.[1]) || HSK_GOAL_TOTALS[1],
        2: toPositiveInt(rawEntry?.total?.[2]) || HSK_GOAL_TOTALS[2],
        3: toPositiveInt(rawEntry?.total?.[3]) || HSK_GOAL_TOTALS[3],
      },
    };
  }

  return normalized;
};

export const upsertHskGoalHistory = (
  history,
  srsMap = {},
  dateKey = getLocalDateKey(),
) => {
  const normalizedHistory = normalizeHskGoalHistory(history);
  const progress = computeHskGoalProgress(srsMap);
  const nextSnapshot = {
    stable: Object.fromEntries(progress.map(({ level, stable }) => [level, stable])),
    total: Object.fromEntries(progress.map(({ level, total }) => [level, total])),
  };
  const existingSnapshot = normalizedHistory[dateKey];
  const changed = JSON.stringify(existingSnapshot) !== JSON.stringify(nextSnapshot);
  if (!changed) return { history: normalizedHistory, changed: false };
  return {
    history: {
      ...normalizedHistory,
      [dateKey]: nextSnapshot,
    },
    changed: true,
  };
};

const diffDays = (startDateKey, endDateKey) => {
  const start = parseDateKey(startDateKey);
  const end = parseDateKey(endDateKey);
  if (!start || !end) return 0;
  const ms = end.getTime() - start.getTime();
  return Math.round(ms / 86400000);
};

export const buildHskGoalForecast = (history, targetLevel) => {
  const level = clampGoalLevel(targetLevel);
  const normalizedHistory = normalizeHskGoalHistory(history);
  const actualPoints = Object.keys(normalizedHistory)
    .sort()
    .map((dateKey) => {
      const entry = normalizedHistory[dateKey];
      const total = entry?.total?.[level] || HSK_GOAL_TOTALS[level];
      const stable = entry?.stable?.[level] || 0;
      return {
        dateKey,
        total,
        stable,
        pct: total > 0 ? (stable / total) * 100 : 0,
      };
    })
    .filter((point) => point.total > 0);

  const latestPoint = actualPoints[actualPoints.length - 1] || {
    dateKey: getLocalDateKey(),
    total: HSK_GOAL_TOTALS[level],
    stable: 0,
    pct: 0,
  };

  if (latestPoint.stable >= latestPoint.total && latestPoint.total > 0) {
    return {
      targetLevel: level,
      total: latestPoint.total,
      stable: latestPoint.total,
      pct: 100,
      actualPoints,
      projection: null,
      status: 'complete',
    };
  }

  if (actualPoints.length < 3) {
    return {
      targetLevel: level,
      total: latestPoint.total,
      stable: latestPoint.stable,
      pct: latestPoint.total > 0 ? Math.round((latestPoint.stable / latestPoint.total) * 100) : 0,
      actualPoints,
      projection: null,
      status: 'insufficient',
    };
  }

  const recentPoints = actualPoints.slice(-7);
  const recentDays = diffDays(recentPoints[0].dateKey, recentPoints[recentPoints.length - 1].dateKey);
  const slope = recentDays > 0
    ? (recentPoints[recentPoints.length - 1].stable - recentPoints[0].stable) / recentDays
    : 0;

  if (!(slope > 0)) {
    return {
      targetLevel: level,
      total: latestPoint.total,
      stable: latestPoint.stable,
      pct: latestPoint.total > 0 ? Math.round((latestPoint.stable / latestPoint.total) * 100) : 0,
      actualPoints,
      projection: null,
      status: 'flat',
    };
  }

  const remaining = Math.max(0, latestPoint.total - latestPoint.stable);
  const daysToGoal = Math.max(1, Math.ceil(remaining / slope));
  const goalDateKey = addDaysToDateKey(latestPoint.dateKey, daysToGoal);

  return {
    targetLevel: level,
    total: latestPoint.total,
    stable: latestPoint.stable,
    pct: latestPoint.total > 0 ? Math.round((latestPoint.stable / latestPoint.total) * 100) : 0,
    actualPoints,
    projection: {
      startDateKey: latestPoint.dateKey,
      endDateKey: goalDateKey,
      endStable: latestPoint.total,
      endPct: 100,
      daysToGoal,
    },
    status: 'projected',
  };
};
