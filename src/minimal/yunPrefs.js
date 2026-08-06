// Device-local Yun persona prefs (attitude + interests) and session mood.
// Attitude/interests stick across visits; mood + day crumb refresh per Tea House open.

import {
  DEFAULT_ATTITUDE,
  DEFAULT_INTERESTS,
  YUN_ATTITUDES,
  YUN_INTERESTS,
  YUN_MOODS,
  sanitizeInterests,
  resolveAttitude,
  pickYunMood,
  pickDayCrumb,
  buildPersonaBlocks,
} from '../../api/_ai/yunPersona.js';

export {
  DEFAULT_ATTITUDE,
  DEFAULT_INTERESTS,
  YUN_ATTITUDES,
  YUN_INTERESTS,
  YUN_MOODS,
  sanitizeInterests,
  resolveAttitude,
  pickYunMood,
  pickDayCrumb,
  buildPersonaBlocks,
};

const PREFS_KEY = 'hanzi_yun_prefs_v1';
const OPEN_COUNT_KEY = 'hanzi_yun_open_count_v1';

/** @returns {{ attitude: string, interests: string[] }} */
export function loadYunPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { attitude: DEFAULT_ATTITUDE, interests: [...DEFAULT_INTERESTS] };
    const parsed = JSON.parse(raw);
    return {
      attitude: resolveAttitude(parsed?.attitude).id,
      interests: sanitizeInterests(parsed?.interests),
    };
  } catch {
    return { attitude: DEFAULT_ATTITUDE, interests: [...DEFAULT_INTERESTS] };
  }
}

/** @param {{ attitude?: string, interests?: string[] }} next */
export function saveYunPrefs(next) {
  const cur = loadYunPrefs();
  const merged = {
    attitude: resolveAttitude(next.attitude ?? cur.attitude).id,
    interests: sanitizeInterests(next.interests ?? cur.interests),
  };
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(merged)); } catch { /* ignore */ }
  return merged;
}

export function bumpYunOpenCount() {
  let n = 0;
  try {
    n = (parseInt(localStorage.getItem(OPEN_COUNT_KEY) || '0', 10) || 0) + 1;
    localStorage.setItem(OPEN_COUNT_KEY, String(n));
  } catch { /* ignore */ }
  return n;
}

/**
 * Full persona payload for /api/chat vocabContext.yunPersona.
 * Call once per Tea House mount so mood/crumb stay stable for the visit.
 */
export function buildSessionPersona(opts = {}) {
  const prefs = loadYunPrefs();
  const openCount = opts.openCount ?? bumpYunOpenCount();
  const mood = pickYunMood({
    hour: opts.hour,
    hasStreakPing: !!opts.hasStreakPing,
    openCount,
  });
  // Stable crumb for the calendar day (not every open).
  const daySeed = (() => {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  })();
  return {
    attitude: prefs.attitude,
    interests: prefs.interests,
    mood,
    dayCrumb: pickDayCrumb(daySeed + openCount),
  };
}
