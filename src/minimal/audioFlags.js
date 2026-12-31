// Admin audio-flagging store. Lets the owner mark a word or example-sentence
// whose pronunciation audio is missing or wrong, so it can be re-recorded later.
//
// Two layers, both best-effort:
//  • localStorage (`hanzi_audio_flags`) — instant, offline, never lost, drives
//    the UI's flagged/not-flagged state without a round-trip.
//  • Firestore `audioFlags` (via firebase.js) — durable, shared, queryable when
//    we sit down to re-record. Client SDK only, so no serverless function added.
//
// Only the owner account sees the flag controls — see isAudioAdmin().
import { flagAudio as flagAudioCloud, unflagAudio as unflagAudioCloud } from '../firebase.js';
import { isAdmin } from './admin.js';

const LS_KEY = 'hanzi_audio_flags';

// Reuse the one canonical client admin allow-list (admin.js) — the owner email
// lives in exactly one place, and the real gate is firestore.rules anyway.
// Test hook: on localhost/127.0.0.1 ONLY, `hanzi_e2e_audio_admin=1` in this
// browser's localStorage shows the (local-only) flag control so e2e can lay out
// the header exactly as the owner sees it, without any real account. It grants
// nothing server-side (the real gate is firestore.rules).
const e2eAudioAdmin = () => {
  try {
    return ['localhost', '127.0.0.1'].includes(window.location.hostname)
      && localStorage.getItem('hanzi_e2e_audio_admin') === '1';
  } catch { return false; }
};
export const isAudioAdmin = (user) => isAdmin(user) || e2eAudioAdmin();

// Stable local key for a flag so flag/unflag and "is it flagged?" agree.
export const flagKey = (kind, text) => `${kind}::${text}`;

const readLocal = () => {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; }
  catch { return {}; }
};

const writeLocal = (map) => {
  try { localStorage.setItem(LS_KEY, JSON.stringify(map)); } catch { /* quota — ignore */ }
};

export const getFlags = () => readLocal();

export const isFlagged = (kind, text) => Boolean(readLocal()[flagKey(kind, text)]);

// Flag an audio for re-recording. `entry` carries everything we'd need later:
// { kind: 'word'|'sentence', text (hanzi/zh), pinyin, wordId, hanzi, english }.
// Returns the new local map so callers can refresh state synchronously.
export const addFlag = (entry, user) => {
  const map = readLocal();
  const key = flagKey(entry.kind, entry.text);
  map[key] = { ...entry, by: user?.email || null, ts: Date.now() };
  writeLocal(map);
  // Fire-and-forget cloud write — UI already reflects the local flag.
  flagAudioCloud({ ...entry, by: user?.email || null });
  return map;
};

export const removeFlag = (kind, text) => {
  const map = readLocal();
  delete map[flagKey(kind, text)];
  writeLocal(map);
  unflagAudioCloud(kind, text);
  return map;
};

// Toggle helper used by the flag button. Returns { map, flagged }.
export const toggleFlag = (entry, user) => {
  if (isFlagged(entry.kind, entry.text)) {
    return { map: removeFlag(entry.kind, entry.text), flagged: false };
  }
  return { map: addFlag(entry, user), flagged: true };
};

// All flags as a list, newest first — for the admin export/copy panel.
export const flagList = () =>
  Object.values(readLocal()).sort((a, b) => (b.ts || 0) - (a.ts || 0));
