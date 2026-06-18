// ── Tales — unlock + preference helpers ──────────────────────────────────────
// A story "unlocks" once the player has studied enough of its unique words.
// We track which stories have already been announced so we can notify the user
// exactly once when a new tale becomes available.

import STORIES from '../stories.json';
import { segmentSentence } from './segmentSentence.js';

const UNLOCKED_KEY = 'hanzi_tales_unlocked';  // string[] of announced story ids
const UNSEEN_KEY = 'hanzi_tales_unseen';      // unlocked + nav badge not yet cleared
const CARD_KEY = 'hanzi_tales_card_dismissed'; // dismissed from the Today card
const PINYIN_KEY = 'hanzi_tales_pinyin';      // '1' | '0' — show pinyin by default

// A tale is readable once ≥ this share of its unique words has been studied.
export const UNLOCK_THRESHOLD = 0.6;

const isKnown = (srsMap, vocabIds) => vocabIds.some(id => srsMap?.[id]?.lastSeen > 0);

// Share of a story's unique words the player has studied (0–1).
export function knownShare(story, srsMap) {
  const seen = new Map();
  for (const line of story.sentences) {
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
function getAnnounced() {
  try { return JSON.parse(localStorage.getItem(UNLOCKED_KEY)) || []; } catch { return []; }
}
function setAnnounced(ids) {
  try { localStorage.setItem(UNLOCKED_KEY, JSON.stringify(ids)); } catch { /* storage unavailable */ }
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

// How many tales are currently unlocked for this srsMap.
export function unlockedCount(srsMap) {
  return STORIES.reduce((n, s) => n + (isUnlocked(s, srsMap) ? 1 : 0), 0);
}

// Detect tales that became unlocked since last check. Records them as announced
// and returns the newly-unlocked story objects (empty array if none).
// On a brand-new profile we seed the announced set silently so the player isn't
// flooded with toasts for tales that were already unlocked before this shipped.
export function collectNewlyUnlocked(srsMap, { seedOnly = false } = {}) {
  const announced = new Set(getAnnounced());
  const nowUnlocked = STORIES.filter(s => isUnlocked(s, srsMap));
  const fresh = nowUnlocked.filter(s => !announced.has(s.id));
  if (fresh.length === 0) return [];
  for (const s of fresh) announced.add(s.id);
  setAnnounced([...announced]);
  if (seedOnly) return [];
  // Persist into the unseen set so the nav badge survives a reload even if the
  // user never opens Tales this session.
  const unseen = readSet(UNSEEN_KEY);
  for (const s of fresh) unseen.add(s.id);
  writeSet(UNSEEN_KEY, unseen);
  return fresh;
}

// Initialise the announced set without emitting notifications (call once on load).
export function seedUnlockedBaseline(srsMap) {
  if (getAnnounced().length === 0) collectNewlyUnlocked(srsMap, { seedOnly: true });
}
