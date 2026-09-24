// Smart Mix mode palette policy — guest-star new unlocks, cooldown mature ones.
// Skill debt always wins at the word-selection layer; this only chooses which
// MODE skins a chosen skill. See docs/PACING.md.

import { DRILLS, getDrillByMode, isDrillUnlocked } from './drills.js';

export const MODE_MIX_KEY = 'hanzi_mode_mix_meta';
export const GUEST_STAR_MS = 7 * 24 * 60 * 60 * 1000;
export const GUEST_STAR_HITS = 8;
/** Study-days between uses of a mature mode when the skill has many options. */
export const COOLDOWN_STUDY_DAYS = 2;
/** Soft cap on distinct modes in one Smart Mix session (entertainment budget). */
export const MAX_MODES_PER_SESSION = 5;
/** Soft cap on repeats of one mode in a sitting — still several sports, not one quiz. */
export const MAX_SAME_MODE_PER_SESSION = 5;
/** Smart Mix run length: 2 is only orientation; 3–5 lets the drill settle. */
export const MODE_RUN_MIN = 3;
export const MODE_RUN_MAX = 5;

/**
 * Reorder assigned Smart Mix cards into same-drill runs (3–5) so the
 * sitting isn't a new mode every card. Preserves every card; only order changes.
 */
export function clumpModesIntoRuns(cards, { min = MODE_RUN_MIN, max = MODE_RUN_MAX, rng = Math.random } = {}) {
  if (!Array.isArray(cards) || cards.length < 3) return cards;
  const queues = new Map();
  const order = [];
  for (const c of cards) {
    const m = c?.mode || 'recall';
    if (!queues.has(m)) {
      queues.set(m, []);
      order.push(m);
    }
    queues.get(m).push(c);
  }
  if (order.length <= 1) return cards.slice();
  const out = [];
  let last = null;
  const remaining = () => order.filter((m) => queues.get(m).length > 0);
  while (out.length < cards.length) {
    const left = remaining();
    if (!left.length) break;
    const choices = left.filter((m) => m !== last);
    const pool = choices.length ? choices : left;
    const mode = pool[Math.floor(rng() * pool.length)];
    const q = queues.get(mode);
    let n = q.length <= min ? q.length : Math.min(q.length, min + Math.floor(rng() * (max - min + 1)));
    if (q.length - n === 1 && q.length > min) n = q.length;
    out.push(...q.splice(0, n));
    last = mode;
  }
  return out;
}

// Modes that are "specialty" — low weight even when unlocked (picker is primary).
const SPECIALTY_MODES = new Set([
  'register', 'word-family', 'radical-quiz', 'radical-spot',
  'component-build', 'grammar', 'char-disc', 'lookalike-match',
  'collocation', 'context', 'word-chain',
  // char-discover is launched from Characters / drill picker — not random Smart Mix
  // (it injects brand-new meanings and would fight the newcomer new-word cap).
  'char-discover',
]);

// L1 → Chinese production lane — boosted in Smart Mix so recognition doesn't
// dominate once these unlock. (char-pick / assemble-word / recall-produce)
const L1_PRODUCE_MODES = new Set(['recall-produce', 'char-pick', 'assemble-word']);

// Baseline skill → default mode (always allowed when skill is due).
const SKILL_BASELINE = {
  recall: 'recall',
  reading: 'reading',
  listening: 'listening',
  production: 'production',
  phonetics: 'phonetics',
  writing: 'writing',
};

// In-memory mirror so tests and private-mode browsers still work when
// localStorage is missing or throws. localStorage remains the durable store.
let memoryMeta = null;

function todayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function emptyMeta() {
  return { modes: {}, studyDays: [] };
}

export function readModeMixMeta() {
  if (memoryMeta) {
    return {
      modes: { ...(memoryMeta.modes || {}) },
      studyDays: [...(memoryMeta.studyDays || [])],
    };
  }
  try {
    const raw = localStorage.getItem(MODE_MIX_KEY);
    if (!raw) return emptyMeta();
    const parsed = JSON.parse(raw);
    memoryMeta = {
      modes: parsed.modes && typeof parsed.modes === 'object' ? parsed.modes : {},
      studyDays: Array.isArray(parsed.studyDays) ? parsed.studyDays : [],
    };
    return {
      modes: { ...memoryMeta.modes },
      studyDays: [...memoryMeta.studyDays],
    };
  } catch {
    return emptyMeta();
  }
}

export function writeModeMixMeta(meta) {
  memoryMeta = {
    modes: { ...(meta.modes || {}) },
    studyDays: [...(meta.studyDays || [])],
  };
  try {
    localStorage.setItem(MODE_MIX_KEY, JSON.stringify(memoryMeta));
  } catch { /* quota / private mode — memory still holds it */ }
}

/** Mark that the learner studied today (for cooldown study-day spacing). */
export function markStudyDay(now = Date.now()) {
  const meta = readModeMixMeta();
  const key = todayKey(now);
  if (!meta.studyDays.includes(key)) {
    meta.studyDays = [...meta.studyDays, key].slice(-60);
    writeModeMixMeta(meta);
  }
  return meta;
}

/**
 * Ensure meta knows when a mode first became available (guest-star clock).
 * Call when building a session if unlocked.
 */
export function ensureModeUnlockedMeta(mode, itemsStudied, now = Date.now()) {
  if (!mode) return;
  const drill = getDrillByMode(mode);
  if (!drill || !isDrillUnlocked(drill, itemsStudied)) return;
  const meta = readModeMixMeta();
  if (!meta.modes[mode]) {
    meta.modes[mode] = {
      unlockedAt: now,
      mixHits: 0,
      lastStudyDay: null,
    };
    writeModeMixMeta(meta);
  }
}

export function isGuestStar(mode, now = Date.now()) {
  const meta = readModeMixMeta();
  const m = meta.modes[mode];
  if (!m) return true; // first appearance — treat as guest
  if ((m.mixHits || 0) < GUEST_STAR_HITS) return true;
  if (typeof m.unlockedAt === 'number' && (now - m.unlockedAt) < GUEST_STAR_MS) return true;
  return false;
}

export function isOnCooldown(mode, now = Date.now()) {
  if (isGuestStar(mode, now)) return false;
  if (SPECIALTY_MODES.has(mode)) return false; // specialty uses weight, not hard skip
  const meta = readModeMixMeta();
  const m = meta.modes[mode];
  if (!m?.lastStudyDay) return false;
  const days = meta.studyDays || [];
  const idx = days.indexOf(m.lastStudyDay);
  if (idx < 0) return false;
  // Eligible again after COOLDOWN_STUDY_DAYS distinct study days since last use.
  const studyDaysSince = days.length - 1 - idx;
  return studyDaysSince < COOLDOWN_STUDY_DAYS;
}

/**
 * Weight for picking `mode` under a skill. Higher = more likely.
 * @param {object} opts
 * @param {string} opts.mode
 * @param {string[]} opts.sessionModes — distinct modes already used this session
 * @param {number} opts.skillModeCount — how many unlocked modes this skill has
 * @param {number} [opts.now]
 */
export function modeWeight(mode, { sessionModes = [], sessionModeCounts = {}, skillModeCount = 1, now = Date.now() } = {}) {
  if (!mode) return 0;
  const sameCount = sessionModeCounts[mode]
    ?? sessionModes.filter((m) => m === mode).length;
  if (sameCount >= MAX_SAME_MODE_PER_SESSION) return 0.05;
  // Soft session diversity: prefer modes not yet in this session once we have variety.
  if (sessionModes.includes(mode) && sessionModes.length >= 2) {
    return 0.35;
  }
  // Hard-ish session cap: once at max distinct modes, only reuse existing ones.
  if (sessionModes.length >= MAX_MODES_PER_SESSION && !sessionModes.includes(mode)) {
    return 0.05;
  }
  if (isOnCooldown(mode, now)) return 0.08;

  let w = 1;
  if (isGuestStar(mode, now)) w = 4.5;
  else if (SPECIALTY_MODES.has(mode)) w = 0.25;
  else if (Object.values(SKILL_BASELINE).includes(mode)) {
    w = 1.2; // baseline of its skill — stable core
  } else if (L1_PRODUCE_MODES.has(mode)) {
    // Meaning → Chinese should show up often once unlocked (not a rare specialty).
    w = 2.4;
  } else {
    w = 1;
  }

  // When a skill has many modes, slightly prefer baselines over stack of variants
  // unless guest-starring. L1-produce modes keep their boost.
  if (skillModeCount >= 4 && !isGuestStar(mode, now) && !SPECIALTY_MODES.has(mode) && !L1_PRODUCE_MODES.has(mode)) {
    const baseline = Object.values(SKILL_BASELINE).includes(mode);
    if (baseline) w *= 1.15;
  }
  return w;
}

/** Weighted random pick; returns null if candidates empty. */
export function pickWeighted(candidates, weightFn, rng = Math.random) {
  if (!candidates.length) return null;
  const weights = candidates.map(c => Math.max(0, weightFn(c)));
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return candidates[Math.floor(rng() * candidates.length)];
  let r = rng() * sum;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

/**
 * Unlocked Study modes tagged to a skill (same as liveModesForSkill, re-exported
 * shape for mix). Ensures meta clocks for guest-star.
 */
export function skillModePalette(skillKey, itemsStudied = 0) {
  const modes = [];
  for (const d of DRILLS) {
    if (d.launch !== 'study' || !d.mode) continue;
    if (!d.skills.includes(skillKey)) continue;
    if (!isDrillUnlocked(d, itemsStudied)) continue;
    if (!modes.includes(d.mode)) {
      modes.push(d.mode);
      ensureModeUnlockedMeta(d.mode, itemsStudied);
    }
  }
  // Always include the skill baseline mode name if nothing tagged (safety).
  const base = SKILL_BASELINE[skillKey];
  if (base && !modes.includes(base)) modes.unshift(base);
  return modes;
}

/**
 * Pick a mode for a due skill from renderable candidates.
 * @param {string} skillKey
 * @param {string[]} renderableModes — already filtered by canRenderMode
 * @param {object} ctx
 */
export function pickModeForSkill(skillKey, renderableModes, ctx = {}) {
  const {
    itemsStudied = 0,
    sessionModes = [],
    sessionModeCounts = {},
    prevMode = null,
    now = Date.now(),
    rng = Math.random,
  } = ctx;

  const palette = skillModePalette(skillKey, itemsStudied);
  let candidates = renderableModes.filter(m => palette.includes(m));
  if (!candidates.length) candidates = renderableModes.length ? renderableModes : [SKILL_BASELINE[skillKey] || 'recall'];

  // Avoid back-to-back same mode when another option exists.
  const nonPrev = candidates.filter(m => m !== prevMode);
  if (nonPrev.length) candidates = nonPrev;

  const skillModeCount = palette.length;
  const picked = pickWeighted(
    candidates,
    (m) => modeWeight(m, { sessionModes, sessionModeCounts, skillModeCount, now }),
    rng,
  );
  return picked || candidates[0] || 'recall';
}

/** Record that Smart Mix served this mode (guest-star hit + cooldown day). */
export function recordModeServed(mode, now = Date.now()) {
  if (!mode) return;
  markStudyDay(now);
  const meta = readModeMixMeta();
  const day = todayKey(now);
  const prev = meta.modes[mode] || { unlockedAt: now, mixHits: 0, lastStudyDay: null };
  meta.modes[mode] = {
    ...prev,
    mixHits: (prev.mixHits || 0) + 1,
    lastStudyDay: day,
  };
  writeModeMixMeta(meta);
}

/** Drop the in-memory mirror so the next read reloads localStorage (cloud hydrate). */
export function invalidateModeMixCache() {
  memoryMeta = null;
}

// Test helpers
export function _resetModeMixForTests() {
  memoryMeta = null;
  try { localStorage.removeItem(MODE_MIX_KEY); } catch {}
}
