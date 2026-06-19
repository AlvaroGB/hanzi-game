// ── Today notifications ──────────────────────────────────────────────────────
// The Today tab keeps a compact, persistent LOG of everything worth telling the
// learner about between sessions — drills they've unlocked on the items-studied
// ladder (see drills.js), tales that became readable, and study-streak
// milestones. Unlike a transient toast, every notification stays in the log so
// it can be reviewed later and re-actioned: clicking one jumps to the unlocked
// item, wherever it lives (the drill picker, the Tales tab, …).
//
// Two layers cooperate:
//   • ANNOUNCED sets (per kind) — the once-only detector. A drill/streak is only
//     ever turned into a log entry the first time it's crossed.
//   • the LOG itself — an append-only, capped, persisted list of typed entries,
//     each carrying its own display fields + a `nav` target so the renderer and
//     the click handler need no cross-module lookups.
//
// New notification kinds layer in by writing a small entry-builder and calling
// pushLog — the log shape and the read/unread machinery stay untouched.

import { DRILLS, unlockedLiveDrills } from './drills.js';

const ANNOUNCED_KEY = 'hanzi_drills_announced';       // string[] of drill ids ever announced
const STREAK_ANNOUNCED_KEY = 'hanzi_streak_announced'; // milestone day-counts ever announced
const HSK_ANNOUNCED_KEY = 'hanzi_hsk_beaten_announced'; // HSK levels ever announced as beaten
const LOG_KEY = 'hanzi_notif_log';                    // the persistent notification log
const NEW_DRILLS_KEY = 'hanzi_drills_new';            // unlocked-but-not-yet-practised drill ids
const LOG_CAP = 60;                                   // keep the most recent N entries

function readArr(key) {
  try { const a = JSON.parse(localStorage.getItem(key)); return Array.isArray(a) ? a : []; }
  catch { return []; }
}
function writeArr(key, arr) {
  try { localStorage.setItem(key, JSON.stringify(arr)); } catch { /* storage unavailable */ }
}

// ── The log ──────────────────────────────────────────────────────────────────
// Append entries (deduped by `key`) to the persistent log, stamping each with a
// timestamp and unread flag. Caller supplies the display + nav fields; this owns
// ordering, capping, and the read state.
function pushLog(entries) {
  if (!entries || entries.length === 0) return;
  const log = readArr(LOG_KEY);
  const have = new Set(log.map(e => e.key));
  const ts = Date.now();
  let added = false;
  for (const e of entries) {
    if (have.has(e.key)) continue;
    log.push({ ...e, ts, read: false });
    have.add(e.key);
    added = true;
  }
  if (added) writeArr(LOG_KEY, log.slice(-LOG_CAP));
}

// Every notification, newest first — the shape the Today feed renders directly.
export function getNotificationLog() {
  return readArr(LOG_KEY).slice().reverse();
}

// How many entries the learner hasn't opened yet (drives a count badge).
export function unreadNotificationCount() {
  return readArr(LOG_KEY).reduce((n, e) => n + (e.read ? 0 : 1), 0);
}

// Mark one entry read (the learner opened it). Idempotent.
export function markNotificationRead(key) {
  const log = readArr(LOG_KEY);
  let changed = false;
  for (const e of log) if (e.key === key && !e.read) { e.read = true; changed = true; }
  if (changed) writeArr(LOG_KEY, log);
}

// Mark the whole log read in one go.
export function markAllNotificationsRead() {
  const log = readArr(LOG_KEY);
  let changed = false;
  for (const e of log) if (!e.read) { e.read = true; changed = true; }
  if (changed) writeArr(LOG_KEY, log);
}

// ── "New" drills ─────────────────────────────────────────────────────────────
// A freshly-unlocked drill stays flagged "New" until the learner actually
// practises it — so it reads as a reward both in the picker and the instant it
// surfaces in a session. This is a separate lifecycle from notification read
// state: glancing at a notification doesn't spend the thrill; doing the drill
// does. Baselines (seeded silently) are never flagged.
export function getNewDrills() {
  return readArr(NEW_DRILLS_KEY);
}
export function isDrillNew(id) {
  return readArr(NEW_DRILLS_KEY).includes(id);
}
function addNewDrills(ids) {
  if (!ids.length) return;
  const set = new Set(readArr(NEW_DRILLS_KEY));
  let changed = false;
  for (const id of ids) if (!set.has(id)) { set.add(id); changed = true; }
  if (changed) writeArr(NEW_DRILLS_KEY, [...set]);
}
// The learner just practised this drill → it's no longer a novelty.
export function markDrillPractised(id) {
  const arr = readArr(NEW_DRILLS_KEY);
  if (!arr.includes(id)) return;
  writeArr(NEW_DRILLS_KEY, arr.filter(x => x !== id));
}

// ── Drill unlocks ──────────────────────────────────────────────────────────
function drillEntry(d) {
  return {
    key: `drill:${d.id}`,
    kind: 'drill-unlock',
    glyph: d.glyph,
    glyphHanzi: true,
    accent: 'var(--mn-skill-reading)',
    title: `New drill: ${d.label}`,
    body: d.blurb,
    nav: { type: 'drill', id: d.id },
  };
}

// Detect live drills that became unlocked since last check, log each exactly
// once, and return the newly-unlocked drill objects (empty array if none). On a
// brand-new profile, `seedOnly` records the baseline silently so a learner who
// already studied a lot before this shipped isn't flooded with entries for
// drills they long since earned.
export function collectNewlyUnlockedDrills(itemsStudied, { seedOnly = false } = {}) {
  const announced = new Set(readArr(ANNOUNCED_KEY));
  const fresh = unlockedLiveDrills(itemsStudied).filter(d => !announced.has(d.id));
  if (fresh.length === 0) return [];
  for (const d of fresh) announced.add(d.id);
  writeArr(ANNOUNCED_KEY, [...announced]);
  if (seedOnly) return [];
  pushLog(fresh.map(drillEntry));
  addNewDrills(fresh.map(d => d.id));   // flag them "New" until practised
  return fresh;
}

// Initialise the announced baseline without logging (call once on load, before
// the first real collect).
export function seedDrillBaseline(itemsStudied) {
  if (readArr(ANNOUNCED_KEY).length === 0) collectNewlyUnlockedDrills(itemsStudied, { seedOnly: true });
}

// Keep the Today notifications box from ever being empty: on a fresh profile
// (no log yet), backfill the drills the learner already has as READ entries —
// a quiet record of "what you've unlocked", never flagged New. Real unlocks
// earned later arrive on top, unread. Call once on mount, after seedDrillBaseline.
export function seedNotificationLogIfEmpty(itemsStudied) {
  if (readArr(LOG_KEY).length > 0) return;
  const drills = unlockedLiveDrills(itemsStudied);
  if (drills.length === 0) return;
  // Stamp slightly-increasing timestamps so unlock order is preserved when the
  // log is reversed for newest-first display.
  const base = Date.now() - drills.length * 1000;
  const log = drills.map((d, i) => ({ ...drillEntry(d), ts: base + i * 1000, read: true }));
  writeArr(LOG_KEY, log.slice(-LOG_CAP));
}

// ── Tale unlocks ──────────────────────────────────────────────────────────
// Tales are detected in utils/tales.js (its own once-only model). This just
// turns the freshly-unlocked story objects into log entries; the dedup in
// pushLog makes re-logging the same tale a no-op.
export function logTaleUnlocks(stories) {
  if (!stories || stories.length === 0) return;
  pushLog(stories.map(s => ({
    key: `tale:${s.id}`,
    kind: 'tale-unlock',
    glyph: '书',
    glyphHanzi: true,
    accent: 'var(--mn-tint)',
    title: 'New tale unlocked',
    body: s.titleEn ? `${s.title} · ${s.titleEn}` : s.title,
    nav: { type: 'tale', id: s.id },
  })));
}

// ── Streak milestones ────────────────────────────────────────────────────────
export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 150, 200, 365];

const STREAK_BLURB = {
  3: 'Three days running. The habit is forming.',
  7: 'A full week. This is how fluency is built.',
  14: 'Two weeks unbroken. Real momentum now.',
  30: 'Thirty days. A month of steady study.',
  60: 'Two months strong. Remarkable consistency.',
  100: 'One hundred days. Extraordinary discipline.',
  150: 'A hundred and fifty days. Unstoppable.',
  200: 'Two hundred days. The rare and the dedicated.',
  365: 'A full year, every day. Legendary.',
};

// The celebratory line for a streak milestone.
export function streakBlurb(n) {
  return STREAK_BLURB[n] || `${n} days of study in a row.`;
}

// Detect the highest streak milestone just crossed, log it once, and return it
// (or null). Streaks only ever climb by a day at a time, but celebrating the max
// crossed is robust to gaps.
export function collectStreakMilestone(streakCount, { seedOnly = false } = {}) {
  const announced = new Set(readArr(STREAK_ANNOUNCED_KEY).map(Number));
  const reached = STREAK_MILESTONES.filter(m => streakCount >= m && !announced.has(m));
  if (reached.length === 0) return null;
  for (const m of reached) announced.add(m);
  writeArr(STREAK_ANNOUNCED_KEY, [...announced]);
  if (seedOnly) return null;
  const top = Math.max(...reached);
  pushLog([{
    key: `streak:${top}`,
    kind: 'streak',
    glyph: '🔥',
    glyphHanzi: false,
    accent: 'var(--mn-gold)',
    title: `${top}-day streak`,
    body: streakBlurb(top),
    nav: null,
  }]);
  return top;
}

// Record the baseline silently so a returning learner mid-streak isn't shown an
// entry for a milestone they passed before this shipped.
export function seedStreakBaseline(streakCount) {
  if (readArr(STREAK_ANNOUNCED_KEY).length === 0) collectStreakMilestone(streakCount, { seedOnly: true });
}

// ── HSK level beaten ─────────────────────────────────────────────────────────
// The headline progress milestone: mastering a whole HSK level (detected in
// data.js — beatenHskLevels). Worth a celebratory Today entry AND a personal
// note from Yun next time the learner opens the Tea House.
const HSK_BLURB = {
  1: 'You\'ve mastered HSK 1 — the foundation everything else is built on.',
  2: 'HSK 2 mastered. You can hold real everyday conversations now.',
  3: 'HSK 3 mastered — the full beginner span, conquered. Remarkable.',
};
export function hskBeatBlurb(level) {
  return HSK_BLURB[level] || `You've mastered HSK ${level}.`;
}

// Detect HSK levels newly beaten since last check, log each once, and return the
// newly-beaten levels (ascending; empty if none). `seedOnly` records the baseline
// silently so a learner who already finished a level before this shipped isn't
// shown a retroactive card.
export function collectHskBeaten(beatenLevels, { seedOnly = false } = {}) {
  const levels = Array.isArray(beatenLevels) ? beatenLevels : [];
  const announced = new Set(readArr(HSK_ANNOUNCED_KEY).map(Number));
  const fresh = levels.filter(l => !announced.has(l));
  if (fresh.length === 0) return [];
  for (const l of fresh) announced.add(l);
  writeArr(HSK_ANNOUNCED_KEY, [...announced]);
  if (seedOnly) return [];
  pushLog(fresh.map(level => ({
    key: `hsk:${level}`,
    kind: 'hsk-beat',
    glyph: '级',
    glyphHanzi: true,
    accent: 'var(--mn-gold)',
    title: `HSK ${level} mastered`,
    body: hskBeatBlurb(level),
    nav: { type: 'tab', id: 'stats' },
  })));
  return fresh;
}

// Record the baseline silently (call once on mount, before the first collect).
export function seedHskBaseline(beatenLevels) {
  if (readArr(HSK_ANNOUNCED_KEY).length === 0) collectHskBeaten(beatenLevels, { seedOnly: true });
}

// Total live drills, for a "you've unlocked X of Y" progress read-out.
export const TOTAL_LIVE_DRILLS = DRILLS.filter(d => d.status === 'live').length;
