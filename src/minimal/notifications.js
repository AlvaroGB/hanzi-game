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

import { DRILLS, unlockedLiveDrills, drillSkillColor } from './drills.js';
import { isDrillContentReady } from './drillContentReady.js';
import { getTaleReadAt, getReadTaleIds, storiesByIds } from '../utils/tales.js';

const ANNOUNCED_KEY = 'hanzi_drills_announced';       // string[] of drill ids ever announced
const STREAK_ANNOUNCED_KEY = 'hanzi_streak_announced'; // milestone day-counts ever announced
const HSK_ANNOUNCED_KEY = 'hanzi_hsk_beaten_announced'; // HSK levels ever announced as beaten
const RUSTY_KEY = 'hanzi_tales_rusty';                // { [id]: { at, n } } last re-read nudge
const LOG_KEY = 'hanzi_notif_log';                    // the persistent notification log
const NEW_DRILLS_KEY = 'hanzi_drills_new';            // unlocked-but-not-yet-practised drill ids
const PRACTISED_KEY = 'hanzi_drills_practised';       // drill ids the learner has EVER practised
const LOG_CAP = 60;                                   // keep the most recent N entries

function readArr(key) {
  try { const a = JSON.parse(localStorage.getItem(key)); return Array.isArray(a) ? a : []; }
  catch { return []; }
}
function writeArr(key, arr) {
  try { localStorage.setItem(key, JSON.stringify(arr)); } catch { /* storage unavailable */ }
}
function readObj(key) {
  try { const o = JSON.parse(localStorage.getItem(key)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
  catch { return {}; }
}
function writeObj(key, obj) {
  try { localStorage.setItem(key, JSON.stringify(obj)); } catch { /* storage unavailable */ }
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
//
// DURABILITY: "New" is gated by a permanent "ever practised" set. Once a drill
// has ever been practised it can never read as New again — not from a re-run of
// the unlock scan, a notification-log reset, first-run seeding, or a storage
// migration re-populating the new-list. The transient new-list still exists (it
// records "unlocked, not yet done"), but the ever-practised set always wins.
export function hasPractisedDrill(id) {
  return readArr(PRACTISED_KEY).includes(id);
}
export function getNewDrills() {
  const practised = new Set(readArr(PRACTISED_KEY));
  return readArr(NEW_DRILLS_KEY).filter(id => !practised.has(id));
}
export function isDrillNew(id) {
  return readArr(NEW_DRILLS_KEY).includes(id) && !readArr(PRACTISED_KEY).includes(id);
}
function addNewDrills(ids) {
  if (!ids.length) return;
  const practised = new Set(readArr(PRACTISED_KEY));
  const set = new Set(readArr(NEW_DRILLS_KEY));
  let changed = false;
  // Never (re)flag a drill the learner has ever practised.
  for (const id of ids) if (!set.has(id) && !practised.has(id)) { set.add(id); changed = true; }
  if (changed) writeArr(NEW_DRILLS_KEY, [...set]);
}
// The learner just practised this drill → it's no longer a novelty, ever.
export function markDrillPractised(id) {
  // Permanently record it as practised so it can never be re-flagged New.
  const practised = readArr(PRACTISED_KEY);
  if (!practised.includes(id)) writeArr(PRACTISED_KEY, [...practised, id]);
  // And clear it from the transient new-list if present.
  const arr = readArr(NEW_DRILLS_KEY);
  if (arr.includes(id)) writeArr(NEW_DRILLS_KEY, arr.filter(x => x !== id));
}

// ── Drill unlocks ──────────────────────────────────────────────────────────
function drillEntry(d) {
  return {
    key: `drill:${d.id}`,
    kind: 'drill-unlock',
    glyph: d.glyph,
    glyphHanzi: true,
    accent: drillSkillColor(d), // the drill's own skill colour (matches All drills)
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
// `studiedSet` + optional `srsMap` hold back drills that aren't content-ready
// yet (empty focused pool) so they announce only once they can actually run.
// Omitting srsMap keeps the legacy studiedSet / requiresReady-only behaviour.
export function collectNewlyUnlockedDrills(itemsStudied, {
  seedOnly = false, studiedSet = null, srsMap = null, hskLevels = [1, 2, 3],
} = {}) {
  const announced = new Set(readArr(ANNOUNCED_KEY));
  const ready = (d) => {
    if (srsMap != null) return isDrillContentReady(d, studiedSet, srsMap, hskLevels);
    if (!studiedSet) return true;
    // Legacy: only explicit requiresReady predicates (number-time, look-alikes…).
    return !d.requiresReady || d.requiresReady(studiedSet);
  };
  const fresh = unlockedLiveDrills(itemsStudied).filter(d => !announced.has(d.id) && ready(d));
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
export function seedDrillBaseline(itemsStudied, studiedSet = null, srsMap = null, hskLevels = [1, 2, 3]) {
  if (readArr(ANNOUNCED_KEY).length === 0) {
    collectNewlyUnlockedDrills(itemsStudied, { seedOnly: true, studiedSet, srsMap, hskLevels });
  }
}

// Keep the Today notifications box from ever being empty: on a fresh profile
// (no log yet), backfill the drills the learner already has as READ entries —
// a quiet record of "what you've unlocked", never flagged New. Real unlocks
// earned later arrive on top, unread. Call once on mount, after seedDrillBaseline.
export function seedNotificationLogIfEmpty(itemsStudied, studiedSet = null, srsMap = null, hskLevels = [1, 2, 3]) {
  if (readArr(LOG_KEY).length > 0) return;
  const drills = unlockedLiveDrills(itemsStudied)
    .filter(d => {
      if (srsMap != null) return isDrillContentReady(d, studiedSet, srsMap, hskLevels);
      if (!studiedSet) return true;
      return !d.requiresReady || d.requiresReady(studiedSet);
    });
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

// ── Character-map milestones ─────────────────────────────────────────────────
// Manual marks + study credit raise learned count; celebrate meaningful thresholds
// so progress on the Characters map shows up on Today (not only inside that tab).
const CHAR_MILESTONES = [10, 25, 50, 100, 150, 200, 300, 400, 500, 650, 800, 923];
const CHAR_ANNOUNCED_KEY = 'hanzi_char_milestones_announced';

/**
 * @param {number} learnedCount  current learned glyph count on the frequency map
 */
export function logCharMilestones(learnedCount) {
  const n = Math.max(0, Math.floor(Number(learnedCount) || 0));
  if (n <= 0) return;
  const announced = new Set(readArr(CHAR_ANNOUNCED_KEY));
  const fresh = [];
  for (const m of CHAR_MILESTONES) {
    if (n < m || announced.has(String(m))) continue;
    announced.add(String(m));
    fresh.push({
      key: `char-milestone:${m}`,
      kind: 'char-milestone',
      glyph: '字',
      glyphHanzi: true,
      accent: 'var(--mn-skill-writing)',
      title: m >= 923 ? 'Character map complete' : `${m} characters learned`,
      body: m >= 923
        ? 'Every HSK 1–3 glyph on the map is marked learned. Outstanding.'
        : `You’ve marked ${m} hanzi learned — open Characters to keep painting the map.`,
      nav: { type: 'characters' },
    });
  }
  if (!fresh.length) return;
  writeArr(CHAR_ANNOUNCED_KEY, [...announced]);
  pushLog(fresh);
}

// ── Ear / Tone Gym milestones ────────────────────────────────────────────────
const EAR_ANNOUNCED_KEY = 'hanzi_ear_milestones_announced';

/**
 * @param {{ passed: number, total: number, mastered?: boolean }} summary  masterySummary()
 */
export function logEarMilestones(summary) {
  if (!summary || !summary.total) return;
  const announced = new Set(readArr(EAR_ANNOUNCED_KEY));
  const fresh = [];
  const passed = summary.passed || 0;
  const total = summary.total || 0;
  const keys = [];
  if (passed >= 1) keys.push({ id: 'first-unit', title: 'First ear unit passed', body: 'Tone Gym progress is on the board — keep training weak contrasts.' });
  if (total > 0 && passed >= Math.ceil(total / 2)) {
    keys.push({ id: 'half-units', title: 'Halfway through ear training', body: `${passed} of ${total} curriculum units passed.` });
  }
  if (summary.mastered) {
    keys.push({ id: 'all-units', title: 'Ear training complete', body: 'All Tone Gym curriculum units passed. Sounds map is yours to polish.' });
  }
  for (const k of keys) {
    if (announced.has(k.id)) continue;
    announced.add(k.id);
    fresh.push({
      key: `ear-milestone:${k.id}`,
      kind: 'ear-milestone',
      glyph: '耳',
      glyphHanzi: true,
      accent: 'var(--mn-skill-phonetics)',
      title: k.title,
      body: k.body,
      nav: { type: 'sounds' },
    });
  }
  if (!fresh.length) return;
  writeArr(EAR_ANNOUNCED_KEY, [...announced]);
  pushLog(fresh);
}

// ── Re-read reminders ("rusty" tales) ────────────────────────────────────────
// A story fades from memory like a word does. Once a finished tale has gone
// untouched for a while, nudge the learner to re-read it — comprehension of a
// whole passage is its own skill, and a quick revisit refreshes it. Re-opening
// the tale restamps its recency (utils/tales.js), so acting on the nudge clears
// it naturally. We surface at most ONE reminder per pass (the most overdue tale)
// to keep the Today feed gentle, and re-nudge an ignored tale only after a
// cooldown so it never nags.
const DAY_MS = 24 * 60 * 60 * 1000;
export const RUSTY_AFTER_DAYS = 14;       // a read tale goes "rusty" after this long untouched
const RESUGGEST_AFTER_DAYS = 21;          // wait this long before nudging the same tale again

function rustyEntry(story, days, n) {
  return {
    key: `tale-rusty:${story.id}:${n}`,
    kind: 'tale-rusty',
    glyph: '书',
    glyphHanzi: true,
    accent: 'var(--mn-gold)',
    title: 'Time to re-read',
    body: `${story.titleEn ? `${story.title} · ${story.titleEn}` : story.title} — you last read this ${days} days ago. A quick re-read keeps it fresh.`,
    nav: { type: 'tale', id: story.id },
  };
}

// Find the most-overdue finished tale (read ≥ RUSTY_AFTER_DAYS ago, off
// cooldown), log a single re-read nudge, and return the story (or null). Pass
// `now` for testability.
export function collectRustyReads(now = Date.now()) {
  const readAt = getTaleReadAt();
  const finished = new Set(getReadTaleIds());
  const state = readObj(RUSTY_KEY);
  let pick = null; // { id, ts }
  for (const [id, ts] of Object.entries(readAt)) {
    if (!finished.has(id)) continue;                       // only nudge tales actually completed
    if (typeof ts !== 'number' || now - ts < RUSTY_AFTER_DAYS * DAY_MS) continue;
    const rec = state[id];
    // Skip if we already nudged for this same read-episode, or are still within
    // the cooldown since the last nudge.
    if (rec && (rec.forTs === ts || now - rec.at < RESUGGEST_AFTER_DAYS * DAY_MS)) continue;
    if (!pick || ts < pick.ts) pick = { id, ts };          // oldest = most overdue
  }
  if (!pick) return null;
  const [story] = storiesByIds([pick.id]);
  if (!story) return null;
  const n = (state[pick.id]?.n || 0) + 1;
  state[pick.id] = { at: now, n, forTs: pick.ts };
  writeObj(RUSTY_KEY, state);
  const days = Math.round((now - pick.ts) / DAY_MS);
  pushLog([rustyEntry(story, days, n)]);
  return story;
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

// ── First-run welcome ────────────────────────────────────────────────────────
// A brand-new learner who hasn't studied a single card yet gets ONE warm nudge
// to take their first round — the Today feed's first heartbeat. Announced-once
// via its own flag (robust against the entry ageing out of the capped log), and
// only ever for someone who genuinely hasn't studied: a returning learner with
// progress records the baseline silently (via `hasStudied`/`seedOnly`) so the
// card can never appear retroactively.
const WELCOME_ANNOUNCED_KEY = 'hanzi_welcome_announced';

function welcomeEntry() {
  return {
    key: 'welcome:first-study',
    kind: 'welcome',
    glyph: '学',
    glyphHanzi: true,
    accent: 'var(--mn-tint)',
    title: 'Begin your first round',
    body: 'A few minutes is all it takes. Tap to start your first study session.',
    nav: { type: 'study' },
  };
}

// Log the welcome nudge once, for a fresh learner who hasn't studied yet. Returns
// true iff an entry was actually logged. `hasStudied` (derived from the snapshot)
// gates it: a learner with any reps under their belt is silently baselined
// instead. `seedOnly` forces that silent baseline regardless. Either path sets
// the announced flag, so the nudge fires at most once, ever — no re-fire on
// remount/refresh, and no retroactive card for someone already studying.
export function collectWelcome({ hasStudied = false, seedOnly = false } = {}) {
  let announced = false;
  try { announced = localStorage.getItem(WELCOME_ANNOUNCED_KEY) === '1'; } catch { /* storage unavailable */ }
  if (announced) return false;
  try { localStorage.setItem(WELCOME_ANNOUNCED_KEY, '1'); } catch { /* storage unavailable */ }
  if (seedOnly || hasStudied) return false;   // returning learner → silent baseline
  pushLog([welcomeEntry()]);
  return true;
}

// Record the baseline silently for a learner who already studied before this
// shipped, so the welcome card never surfaces retroactively. A no-op for a fresh
// learner — it leaves the flag unset so collectWelcome can still fire for them.
export function seedWelcomeBaseline(hasStudied) {
  if (hasStudied) collectWelcome({ hasStudied: true, seedOnly: true });
}

// ── Tone Gym milestones ──────────────────────────────────────────────────────
// Tone Gym is SRS-free — its progress lives in the phonetics ledger, not the
// review scheduler — but its curriculum milestones still deserve a Today entry:
// each of the four units passing, and full mastery of the ear-training ladder.
// Keys are stable and self-deduping (a unit/mastery only ever logs once), the
// glyph 耳 ("ear") + phonetics accent match the Tone Gym surface, and nav routes
// back into the gym so tapping the entry resumes training.
const TONEGYM_UNIT_LABEL = { tones: 'Tones', initials: 'Initials', finals: 'Finals', pairs: 'Pairs' };
const TONEGYM_UNIT_BODY = {
  tones: 'You can reliably tell the four tones apart by ear.',
  initials: 'You can hear every consonant contrast.',
  finals: 'You can distinguish the tricky finals.',
  pairs: 'You can hear the tone-pair contours — sandhi and all.',
};

// Log a Tone Gym milestone: either a unit passing ({ unitId }) or full mastery
// ({ mastered: true }). Dedup is free via the stable key, so re-firing on a
// remount or a later correct trial is a no-op. Mirrors the other collect/log
// helpers' pushLog shape.
export function logToneGymMilestone({ unitId, mastered } = {}) {
  if (mastered) {
    pushLog([{
      key: 'tonegym-mastered',
      kind: 'tonegym',
      glyph: '耳',
      glyphHanzi: true,
      accent: 'var(--mn-skill-phonetics)',
      title: 'Tone Gym mastered — your ear is trained',
      body: 'Every tone, consonant, final, and tone pair — trained. Your ear is ready for the real thing.',
      nav: { type: 'tones' },
    }]);
    return;
  }
  if (!unitId) return;
  const label = TONEGYM_UNIT_LABEL[unitId] || unitId;
  pushLog([{
    key: `tonegym-unit:${unitId}`,
    kind: 'tonegym',
    glyph: '耳',
    glyphHanzi: true,
    accent: 'var(--mn-skill-phonetics)',
    title: `Tone Gym: ${label} passed`,
    body: TONEGYM_UNIT_BODY[unitId] || `You've passed the ${label} unit.`,
    nav: { type: 'tones' },
  }]);
}

// Total live drills, for a "you've unlocked X of Y" progress read-out.
export const TOTAL_LIVE_DRILLS = DRILLS.filter(d => d.status === 'live').length;
