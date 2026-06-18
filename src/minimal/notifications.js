// ── Today notifications ──────────────────────────────────────────────────────
// The Today tab surfaces things worth telling the learner about between sessions.
// The first (and currently primary) kind is a DRILL UNLOCK: as the cumulative
// items-studied count climbs the unlock ladder (see drills.js), each live drill
// it crosses is announced here, exactly once, as a celebratory Today card.
//
// The model mirrors utils/tales.js, minus the nav badge — drills have no tab of
// their own, so the Today card itself IS the notification and it's simply
// dismissed (or actioned) rather than "seen by opening a tab":
//   • announced  — every unlock ever surfaced (once-only, forever)
//   • pending    — unlocks awaiting display; survives reload until dismissed
//   • dismissed  — pending ids the user has cleared from the card
//
// New notification kinds (streak milestones, rank-ups, …) can layer in alongside
// drill unlocks via getTodayNotifications without disturbing this lifecycle.

import { DRILLS, unlockedLiveDrills, getDrill } from './drills.js';

const ANNOUNCED_KEY = 'hanzi_drills_announced'; // string[] of drill ids ever announced
const PENDING_KEY = 'hanzi_drills_pending';     // unlocked, awaiting a Today card
const DISMISSED_KEY = 'hanzi_drills_dismissed';  // pending ids cleared from the card

const STREAK_ANNOUNCED_KEY = 'hanzi_streak_announced'; // milestone day-counts ever announced
const STREAK_PENDING_KEY = 'hanzi_streak_pending';     // milestone awaiting a Today card

function readArr(key) {
  try { const a = JSON.parse(localStorage.getItem(key)); return Array.isArray(a) ? a : []; }
  catch { return []; }
}
function writeArr(key, arr) {
  try { localStorage.setItem(key, JSON.stringify(arr)); } catch { /* storage unavailable */ }
}

// Detect live drills that became unlocked since last check. Records them as
// announced (once-only) and queues them as pending Today cards; returns the
// newly-unlocked drill objects (empty array if none). On a brand-new profile,
// `seedOnly` records the baseline silently so a learner who already studied a lot
// before this shipped isn't flooded with cards for drills they long since earned.
export function collectNewlyUnlockedDrills(itemsStudied, { seedOnly = false } = {}) {
  const announced = new Set(readArr(ANNOUNCED_KEY));
  const fresh = unlockedLiveDrills(itemsStudied).filter(d => !announced.has(d.id));
  if (fresh.length === 0) return [];
  for (const d of fresh) announced.add(d.id);
  writeArr(ANNOUNCED_KEY, [...announced]);
  if (seedOnly) return [];
  const pending = new Set(readArr(PENDING_KEY));
  for (const d of fresh) pending.add(d.id);
  writeArr(PENDING_KEY, [...pending]);
  return fresh;
}

// Initialise the announced baseline without emitting cards (call once on load,
// before the first real collect).
export function seedDrillBaseline(itemsStudied) {
  if (readArr(ANNOUNCED_KEY).length === 0) collectNewlyUnlockedDrills(itemsStudied, { seedOnly: true });
}

// Drill objects to show in the Today unlock card right now (pending minus the
// ones the user dismissed), in unlock order.
export function pendingDrillUnlocks() {
  const dismissed = new Set(readArr(DISMISSED_KEY));
  const want = readArr(PENDING_KEY).filter(id => !dismissed.has(id));
  return want
    .map(getDrill)
    .filter(Boolean)
    .sort((a, b) => a.unlockAt - b.unlockAt);
}

// Dismiss one unlock card (the learner saw it). Removed from pending so it never
// re-queues; announced already prevents it ever re-announcing.
export function dismissDrillUnlock(id) {
  writeArr(PENDING_KEY, readArr(PENDING_KEY).filter(x => x !== id));
  writeArr(DISMISSED_KEY, readArr(DISMISSED_KEY).filter(x => x !== id));
}

// Dismiss everything pending at once (e.g. the learner opened the drill picker).
export function dismissAllDrillUnlocks() {
  writeArr(PENDING_KEY, []);
  writeArr(DISMISSED_KEY, []);
}

// ── Streak milestones ────────────────────────────────────────────────────────
// A second notification kind: hitting a study-streak milestone. Same announce-
// once / pending / dismiss lifecycle as drill unlocks. We celebrate the highest
// milestone just crossed (streaks only ever climb by one day at a time, but this
// is robust to gaps) and never the same one twice.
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

// The celebratory line for a streak milestone — shared by the Today feed and the
// Home streak card so the copy lives in one place.
export function streakBlurb(n) {
  return STREAK_BLURB[n] || `${n} days of study in a row.`;
}

export function collectStreakMilestone(streakCount, { seedOnly = false } = {}) {
  const announced = new Set(readArr(STREAK_ANNOUNCED_KEY).map(Number));
  const reached = STREAK_MILESTONES.filter(m => streakCount >= m && !announced.has(m));
  if (reached.length === 0) return null;
  for (const m of reached) announced.add(m);
  writeArr(STREAK_ANNOUNCED_KEY, [...announced]);
  if (seedOnly) return null;
  const top = Math.max(...reached);     // celebrate only the highest just crossed
  writeArr(STREAK_PENDING_KEY, [top]);
  return top;
}

// Record the baseline silently so a returning learner mid-streak isn't shown a
// card for a milestone they passed before this shipped.
export function seedStreakBaseline(streakCount) {
  if (readArr(STREAK_ANNOUNCED_KEY).length === 0) collectStreakMilestone(streakCount, { seedOnly: true });
}

export function pendingStreakMilestone() {
  const arr = readArr(STREAK_PENDING_KEY);
  return arr.length ? Number(arr[0]) : null;
}

export function dismissStreakMilestone() {
  writeArr(STREAK_PENDING_KEY, []);
}

// Unified Today feed — every pending notification, newest-worthy kinds first,
// shaped as typed entries so the renderer is one component. Each:
// { id, kind, glyph, title, body, drillId? }.
export function getTodayNotifications() {
  const notes = pendingDrillUnlocks().map(d => ({
    id: `drill:${d.id}`,
    kind: 'drill-unlock',
    glyph: d.glyph,
    title: `New drill unlocked: ${d.label}`,
    body: d.blurb,
    drillId: d.id,
  }));
  const streak = pendingStreakMilestone();
  if (streak) {
    notes.push({
      id: `streak:${streak}`,
      kind: 'streak',
      glyph: '🔥',
      title: `${streak}-day streak!`,
      body: streakBlurb(streak),
    });
  }
  return notes;
}

// Total live drills, for a "you've unlocked X of Y" progress read-out.
export const TOTAL_LIVE_DRILLS = DRILLS.filter(d => d.status === 'live').length;
