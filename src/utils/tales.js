// ── Tales — unlock + preference helpers ──────────────────────────────────────
// A story "unlocks" once the player has studied enough of its unique words.
// We track which stories have already been announced so we can notify the user
// exactly once when a new tale becomes available.

import STORIES from '../stories.json';
import { segmentSentence } from './segmentSentence.js';

const UNLOCKED_KEY = 'hanzi_tales_unlocked';  // string[] of RELEASED story ids (the user can open these)
const UNSEEN_KEY = 'hanzi_tales_unseen';      // released + nav badge not yet cleared
const CARD_KEY = 'hanzi_tales_card_dismissed'; // dismissed from the Today card
const PINYIN_KEY = 'hanzi_tales_pinyin';      // '1' | '0' — show pinyin by default
const LAST_UNLOCK_KEY = 'hanzi_tales_last_unlock'; // ms timestamp of the last tale RELEASE

// A tale becomes ELIGIBLE to unlock once ≥ this share of its unique words has
// been studied. Eligibility is necessary but not sufficient: releases are paced
// (see below), so a heavy study session never dumps a pile of tales at once.
export const UNLOCK_THRESHOLD = 0.8;

// Pacing: at most one new tale is RELEASED per this interval, so unlocks feel
// like a steady reward as the learner progresses — never more than once a day,
// usually less (a new tale also has to become eligible first). The very first
// release for a profile is immediate (no prior timestamp to gate against).
export const UNLOCK_MIN_INTERVAL_MS = 24 * 60 * 60 * 1000; // 1 day

// ── Length tiers ─────────────────────────────────────────────────────────────
// Tales come in three lengths. A story may carry an explicit `size`; otherwise
// we derive it from line count so older tales (authored before the field) still
// sort correctly. Longer tales naturally unlock later — they hold more unique
// words, so reaching the 80% threshold takes more study.
export const SIZE_META = {
  short:  { label: 'Short',  order: 0 },
  medium: { label: 'Medium', order: 1 },
  long:   { label: 'Long',   order: 2 },
};

export function taleSize(story) {
  if (story?.size && SIZE_META[story.size]) return story.size;
  const n = story?.sentences?.length || 0;
  if (n <= 10) return 'short';
  if (n <= 18) return 'medium';
  return 'long';
}

// ── Topics ───────────────────────────────────────────────────────────────────
// Each tale carries a one-word `topic`. We surface it as a readable, emoji-
// prefixed label (and offer it as a filter), so the grid reads as a themed
// library rather than a flat list. Unknown topics fall back to a title-cased
// version of the raw value so a new topic never renders blank.
export const TOPIC_META = {
  food:     { label: 'Food',     emoji: '🍜' },
  shopping: { label: 'Shopping', emoji: '🛍️' },
  leisure:  { label: 'Leisure',  emoji: '🎴' },
  travel:   { label: 'Travel',   emoji: '✈️' },
  health:   { label: 'Health',   emoji: '🩺' },
  daily:    { label: 'Daily life', emoji: '🏠' },
  weather:  { label: 'Weather',  emoji: '🌤️' },
  friends:  { label: 'Friends',  emoji: '👋' },
  plans:    { label: 'Plans',    emoji: '🗓️' },
  city:     { label: 'City',     emoji: '🏙️' },
  work:     { label: 'Work',     emoji: '💼' },
  festival: { label: 'Festival', emoji: '🧧' },
  family:   { label: 'Family',   emoji: '👪' },
};

export function topicMeta(topic) {
  return TOPIC_META[topic] || {
    label: topic ? topic.charAt(0).toUpperCase() + topic.slice(1) : 'Story',
    emoji: '📖',
  };
}

// Distinct topics present in the library, ordered by first appearance.
export function taleTopics(stories) {
  const seen = [];
  for (const s of stories) if (s.topic && !seen.includes(s.topic)) seen.push(s.topic);
  return seen;
}

const isKnown = (srsMap, vocabIds) => vocabIds.some(id => srsMap?.[id]?.lastSeen > 0);

// Share of a story's unique words the player has studied (0–1).
export function knownShare(story, srsMap) {
  const seen = new Map();
  for (const line of story?.sentences || []) {
    for (const tok of segmentSentence(line.zh)) {
      if (tok.type === 'word' && !seen.has(tok.text)) seen.set(tok.text, isKnown(srsMap, tok.vocabIds));
    }
  }
  if (seen.size === 0) return 0;
  let known = 0;
  for (const k of seen.values()) if (k) known++;
  return known / seen.size;
}

export const isUnlocked = (story, srsMap) => knownShare(story, srsMap) >= UNLOCK_THRESHOLD;

// ── Pinyin preference (persisted, default ON) ────────────────────────────────
export function getPinyinPref() {
  try { return localStorage.getItem(PINYIN_KEY) !== '0'; } catch { return true; }
}
export function setPinyinPref(on) {
  try { localStorage.setItem(PINYIN_KEY, on ? '1' : '0'); } catch { /* storage unavailable */ }
}

// ── Unlock tracking ──────────────────────────────────────────────────────────
// "Released" tales = the ones the user has actually been given (and can open).
// This is the durable record behind the grid AND the unlock notification, kept
// deliberately separate from raw eligibility (knownShare) so we can PACE how
// fast eligible tales are handed out.
function getAnnounced() {
  try { return JSON.parse(localStorage.getItem(UNLOCKED_KEY)) || []; } catch { return []; }
}
function setAnnounced(ids) {
  try { localStorage.setItem(UNLOCKED_KEY, JSON.stringify(ids)); } catch { /* storage unavailable */ }
}

// Ids the user can open right now (released). The grid renders these as cards;
// everything else (locked or merely eligible-but-not-yet-released) is a teaser.
export function getReleasedIds() { return getAnnounced(); }
export function isReleased(story) { return getAnnounced().includes(story?.id); }

function getLastUnlockTs() {
  try { const t = Number(localStorage.getItem(LAST_UNLOCK_KEY)); return Number.isFinite(t) && t > 0 ? t : null; }
  catch { return null; }
}
function setLastUnlockTs(ts) {
  try { localStorage.setItem(LAST_UNLOCK_KEY, String(ts)); } catch { /* storage unavailable */ }
}

// Small persisted id-sets backing the nav badge and the Today card. Kept
// separate from `announced` (which is once-only forever) so the badge can
// outlive a reload and the card can be dismissed without clearing the badge.
function readSet(key) {
  try { const a = JSON.parse(localStorage.getItem(key)); return new Set(Array.isArray(a) ? a : []); }
  catch { return new Set(); }
}
function writeSet(key, set) {
  try { localStorage.setItem(key, JSON.stringify([...set])); } catch { /* storage unavailable */ }
}

// Story ids unlocked but not yet acknowledged — drives the Tales nav badge.
export function getUnseenUnlocked() { return [...readSet(UNSEEN_KEY)]; }

// Opening the Tales tab acknowledges every pending unlock: clears the badge
// and resets the card-dismissed set for the next batch.
export function markTalesSeen() {
  writeSet(UNSEEN_KEY, new Set());
  writeSet(CARD_KEY, new Set());
}

// Story ids to show in the Today "unlocked" card right now (unseen minus the
// ones the user explicitly dismissed from the card).
export function talesCardIds() {
  const unseen = readSet(UNSEEN_KEY);
  const dismissed = readSet(CARD_KEY);
  return [...unseen].filter(id => !dismissed.has(id));
}

// Dismiss the Today card without touching the nav badge (the badge is the
// durable trail; the card is the momentary celebration).
export function dismissTalesCard() {
  writeSet(CARD_KEY, readSet(UNSEEN_KEY));
}

// Resolve ids to their story objects (order follows STORIES).
export function storiesByIds(ids) {
  const want = new Set(ids);
  return STORIES.filter(s => want.has(s.id));
}

// ── Read recency (for "re-read" reminders) ───────────────────────────────────
// A story, like a word, fades if left untouched. We stamp the time a tale was
// last opened so the notifications layer can nudge the learner to revisit one
// that's gone stale. Re-opening refreshes the stamp, resetting its rustiness —
// the same logic SRS applies to vocabulary.
const READ_AT_KEY = 'hanzi_tales_read_at';   // { [id]: lastOpenedTimestamp }
const READ_KEY = 'hanzi_tales_read';         // string[] of finished story ids (owned by Tales.jsx)

export function getTaleReadAt() {
  try { const o = JSON.parse(localStorage.getItem(READ_AT_KEY)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
  catch { return {}; }
}

// Stamp a tale as just-opened (call when the reader opens it).
export function markTaleOpened(id, at = Date.now()) {
  if (!id) return;
  try {
    const o = getTaleReadAt();
    o[id] = at;
    localStorage.setItem(READ_AT_KEY, JSON.stringify(o));
  } catch { /* storage unavailable */ }
}

// Ids the learner has marked finished (read).
export function getReadTaleIds() {
  try { const a = JSON.parse(localStorage.getItem(READ_KEY)); return Array.isArray(a) ? a : []; }
  catch { return []; }
}

// One-time backfill: tales already marked read before read-recency tracking
// shipped have no stamp. Treat "now" as their last-read time so they age into a
// re-read reminder going forward instead of all firing at once on first run.
export function seedTaleReadBaseline(at = Date.now()) {
  const readAt = getTaleReadAt();
  let changed = false;
  for (const id of getReadTaleIds()) {
    if (readAt[id] == null) { readAt[id] = at; changed = true; }
  }
  if (changed) {
    try { localStorage.setItem(READ_AT_KEY, JSON.stringify(readAt)); } catch { /* storage unavailable */ }
  }
}

// How many tales are currently unlocked for this srsMap.
export function unlockedCount(srsMap) {
  return STORIES.reduce((n, s) => n + (isUnlocked(s, srsMap) ? 1 : 0), 0);
}

// Release newly-earned tales, PACED. Of all tales now eligible but not yet
// released, hand out at most ONE per UNLOCK_MIN_INTERVAL_MS (in STORIES order,
// i.e. roughly easiest-first), so a big study session doesn't dump a pile at
// once — the rest stay pending and trickle out on later checks. Returns the
// story objects actually released this pass (≤1; empty if none or still within
// the cooldown). `now` is injectable for tests.
//
// On a brand-new profile we seed the released set silently (seedOnly) so a
// learner who already studied a lot before this shipped isn't drip-fed tales
// they'd long since earned — they all open at once, but quietly (no toasts) and
// without arming the cooldown, so the next genuinely-new tale can still release
// promptly.
export function collectNewlyUnlocked(srsMap, { seedOnly = false, now = Date.now() } = {}) {
  const announced = new Set(getAnnounced());
  const pending = STORIES.filter(s => isUnlocked(s, srsMap) && !announced.has(s.id));
  if (pending.length === 0) return [];

  if (seedOnly) {
    // Baseline: release everything currently eligible, silently, no cooldown.
    for (const s of pending) announced.add(s.id);
    setAnnounced([...announced]);
    return [];
  }

  // Pace it: only release if the cooldown since the last release has elapsed
  // (the first ever release is immediate).
  const last = getLastUnlockTs();
  if (last != null && now - last < UNLOCK_MIN_INTERVAL_MS) return [];

  const release = pending[0]; // STORIES order ≈ curriculum order (easy → hard)
  announced.add(release.id);
  setAnnounced([...announced]);
  setLastUnlockTs(now);
  // Persist into the unseen set so the nav badge survives a reload even if the
  // user never opens Tales this session.
  const unseen = readSet(UNSEEN_KEY);
  unseen.add(release.id);
  writeSet(UNSEEN_KEY, unseen);
  return [release];
}

// Initialise the announced set without emitting notifications (call once on load).
export function seedUnlockedBaseline(srsMap) {
  if (getAnnounced().length === 0) collectNewlyUnlocked(srsMap, { seedOnly: true });
}
