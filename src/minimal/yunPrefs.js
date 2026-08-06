// Device-local Yun persona prefs (attitude + interests + optional soul override)
// and session mood. Attitude/interests/soul stick across visits; mood + day crumb
// refresh per Tea House open.

import {
  DEFAULT_ATTITUDE,
  DEFAULT_INTERESTS,
  YUN_ATTITUDES,
  YUN_INTERESTS,
  YUN_MOODS,
  YUN_SOUL,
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
  YUN_SOUL,
  sanitizeInterests,
  resolveAttitude,
  pickYunMood,
  pickDayCrumb,
  buildPersonaBlocks,
};

const PREFS_KEY = 'hanzi_yun_prefs_v1';
const SOUL_KEY = 'hanzi_yun_soul_v1';
const OPEN_COUNT_KEY = 'hanzi_yun_open_count_v1';
const SOUL_MAX = 12000;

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

/** Canon bundled soul (from api/_ai/yunSoul.js ↔ yunSoul.md). */
export function getCanonSoul() {
  return YUN_SOUL.trim();
}

/**
 * Active soul text: local override if set, else canon.
 * @returns {{ text: string, isOverride: boolean }}
 */
export function loadYunSoul() {
  try {
    const raw = localStorage.getItem(SOUL_KEY);
    if (typeof raw === 'string' && raw.trim()) {
      return { text: raw.slice(0, SOUL_MAX).trim(), isOverride: true };
    }
  } catch { /* ignore */ }
  return { text: getCanonSoul(), isOverride: false };
}

/** Persist a soul override (empty / whitespace / exact canon clears back to canon). */
export function saveYunSoul(text) {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  try {
    if (!trimmed || trimmed === getCanonSoul()) {
      localStorage.removeItem(SOUL_KEY);
      return { text: getCanonSoul(), isOverride: false };
    }
    localStorage.setItem(SOUL_KEY, trimmed.slice(0, SOUL_MAX));
    return { text: trimmed.slice(0, SOUL_MAX), isOverride: true };
  } catch {
    return { text: trimmed || getCanonSoul(), isOverride: !!trimmed };
  }
}

export function clearYunSoulOverride() {
  try { localStorage.removeItem(SOUL_KEY); } catch { /* ignore */ }
  return { text: getCanonSoul(), isOverride: false };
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
  const soul = loadYunSoul();
  return {
    attitude: prefs.attitude,
    interests: prefs.interests,
    mood,
    dayCrumb: pickDayCrumb(daySeed + openCount),
    // Only send override text when customized — keeps payloads smaller.
    ...(soul.isOverride ? { soul: soul.text } : {}),
  };
}
