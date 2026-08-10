// ── Yun's memory ─────────────────────────────────────────────────────────────
// Tea House conversations are only as good as what Yun remembers. Two things
// persist between sessions, both keyed per user so multiple accounts on one
// device don't bleed into each other:
//
//   • FACTS  — durable, succinct notes about the learner ("has a sister",
//              "lives in Madrid", "likes spicy food"). The chat model emits these
//              as `learnedFacts` on each reply; we merge, dedupe, and cap them,
//              then feed them back in as STUDENT MEMORY on the next turn.
//   • HISTORY — the running transcript, so the conversation is still there when
//              the learner comes back (and they can scroll up, WhatsApp-style).
//
// Shape is deliberately minimal: facts are plain strings, history is the same
// message objects the UI already renders. localStorage only — it rides along
// with the rest of the device-local save; cloud sync is a later concern.

import { auth } from '../firebase';
import { readLocalSaveData, saveGame } from '../utils/saveLoad.js';

const FACTS_PREFIX = 'hanzi_yun_facts_v1';
const CHAT_PREFIX = 'hanzi_yun_chat_v1';
const EVENTS_PREFIX = 'hanzi_yun_events_v1'; // major developments Yun should congratulate on, queued

const MAX_FACTS = 60;     // exhaustive enough to feel known, small enough for the prompt
const MAX_HISTORY = 240;  // ~120 exchanges kept; older turns scroll off the bottom of memory

// Per-user key. Falls back to 'local' for signed-out / unconfigured-Firebase use,
// matching how the rest of the app treats the device as a single learner.
function uid() {
  try { return auth.currentUser?.uid || 'local'; } catch { return 'local'; }
}
const factsKey = () => `${FACTS_PREFIX}__${uid()}`;
const chatKey = () => `${CHAT_PREFIX}__${uid()}`;
const eventsKey = () => `${EVENTS_PREFIX}__${uid()}`;

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : fallback;
  } catch { return fallback; }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full / unavailable */ }
}

// ── Facts ────────────────────────────────────────────────────────────────────
// Durable facts live in the synced GAME SAVE (under `yunFacts`) so Yun's memory
// of the learner follows them across devices via the existing cloud sync (see
// saveLoad mergeSaves / unionYunFacts). When there's no save yet — a guest who
// hasn't studied, or the test environment — we fall back to a local scoped key,
// which also transparently migrates any pre-existing local facts into the save on
// the first write.
function readFacts() {
  const save = readLocalSaveData();
  if (save && Array.isArray(save.yunFacts)) return save.yunFacts;
  return readJson(factsKey(), []);
}
function writeFacts(facts) {
  const save = readLocalSaveData();
  if (save && save.srsMap) {
    // Ride the save's cloud sync; saveGame preserves every other field.
    saveGame(save.srsMap, undefined, undefined, { yunFacts: facts });
  } else {
    writeJson(factsKey(), facts);
  }
}

export function loadFacts() {
  return readFacts();
}

// Normalise for dedupe — trim, lowercase, collapse whitespace. Two facts that
// differ only by casing/spacing are the same fact.
const norm = (s) => String(s).trim().toLowerCase().replace(/\s+/g, ' ');

// Merge freshly-learned facts into the stored set. Newest facts win their slot
// (we keep the most recent MAX_FACTS), duplicates are ignored. Returns the new
// list so the caller can hand it straight back to buildVocabContext.
export function mergeFacts(newFacts) {
  const existing = loadFacts();
  if (!Array.isArray(newFacts) || newFacts.length === 0) return existing;
  const seen = new Set(existing.map(norm));
  const additions = [];
  for (const raw of newFacts) {
    const fact = String(raw || '').trim();
    if (!fact || fact.length > 80) continue;       // skip empties and runaway sentences
    const n = norm(fact);
    if (seen.has(n)) continue;
    seen.add(n);
    additions.push(fact);
  }
  if (additions.length === 0) return existing;
  // Keep newest at the end; drop oldest past the cap.
  const merged = [...existing, ...additions].slice(-MAX_FACTS);
  writeFacts(merged);
  return merged;
}

// Remove one fact (matched case/space-insensitively) — lets the learner correct
// something Yun misremembered, keeping the memory accurate. Returns the new list.
export function removeFact(fact) {
  const target = norm(fact);
  const kept = loadFacts().filter(f => norm(f) !== target);
  writeFacts(kept);
  return kept;
}

export function clearFacts() {
  writeFacts([]);
  try { localStorage.removeItem(factsKey()); } catch { /* ignore */ }
}

// ── Chat history ───────────────────────────────────────────────────────────────
export function loadHistory() {
  return readJson(chatKey(), []);
}

// Persist the transcript (capped). We store the same objects the UI renders so a
// reload restores pinyin/english/newWords too, not just the raw text.
export function saveHistory(messages) {
  if (!Array.isArray(messages)) return;
  writeJson(chatKey(), messages.slice(-MAX_HISTORY));
}

export function clearHistory() {
  try { localStorage.removeItem(chatKey()); } catch { /* ignore */ }
}

// ── "Ping on major developments" ─────────────────────────────────────────────
// When something big happens in the app (mastering an HSK level, hitting a study-
// streak milestone, …), Yun should celebrate it IN PERSON the next time the learner
// opens the Tea House — a ping that feels like a friend noticing, not a system
// toast. Producers queue a typed event the moment it's detected; the Tea House
// drains the queue on mount and turns each into a warm message.
//
// An event is { kind, value } — e.g. { kind: 'hsk', value: 2 } or
// { kind: 'streak', value: 30 }. Deduped by kind+value so each fires once.
const eventId = (e) => `${e.kind}:${e.value}`;

export function noteYunEvent(kind, value) {
  if (!kind || value == null) return;
  const pending = readJson(eventsKey(), []);
  const have = new Set(pending.map(eventId));
  const e = { kind, value };
  if (have.has(eventId(e))) return;
  pending.push(e);
  writeJson(eventsKey(), pending);
}

// HSK 90%-ready milestone: queue the next-focus encouragement and fold the
// accurate fact into Yun's memory. This is not full-level completion.
export function noteHskBeaten(levels) {
  const arr = Array.isArray(levels) ? levels : [levels];
  if (!arr.length) return;
  for (const l of arr) noteYunEvent('hsk', Number(l));
  mergeFacts(arr.map((l) => Number(l) < 3 ? `ready for HSK ${Number(l) + 1}` : 'HSK 3 is 90% learned'));
}

// Study-streak milestone (3, 7, 30, … days). Transient by nature, so no durable
// fact — just the in-person congratulation.
export function noteStreakMilestone(days) {
  if (days) noteYunEvent('streak', Number(days));
}

// Return all queued events and clear the queue (so each is congratulated once).
export function takePendingYunEvents() {
  const pending = readJson(eventsKey(), []).filter(e => e && e.kind);
  if (pending.length) { try { localStorage.removeItem(eventsKey()); } catch { /* ignore */ } }
  return pending;
}
