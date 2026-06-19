// ============================================================
// SAVE / LOAD (localStorage)
// ============================================================
import { HANZI_TO_IDS, VOCAB_BY_ID } from '../constants/vocabData.js';
import { auth, saveToCloud, deleteCloudSave } from '../firebase';
import { isMultiEntry } from './srs.js';

export const SAVE_KEY = 'hanziSamurai_save';
export const SAVE_VERSION = 9;

// Re-key any srsMap entries whose key is no longer a current vocab id onto the
// current id(s). Words get re-split as the vocabulary evolves (e.g. 报道 →
// 报道_report_v / 报道_report_n), which orphans the old key. The hanzi→id and
// type-split migrations (v2→v3, v3→v4) only run on very old saves, so a save
// that already reached v7+ never gets reconciled and its orphaned progress
// becomes invisible in per-HSK-level views even though it still counts toward
// the raw studied total. This rebuilds the map against the current vocab.
export const reconcileSrsIds = (srsMap) => {
  if (!srsMap) return {};
  const out = {};
  // First pass: keep entries that already match a current vocab id.
  for (const [key, card] of Object.entries(srsMap)) {
    if (VOCAB_BY_ID[key]) out[key] = card;
  }
  // Second pass: remap orphaned keys by base hanzi → current id(s).
  for (const [key, card] of Object.entries(srsMap)) {
    if (VOCAB_BY_ID[key]) continue;
    const baseHanzi = key.split('_')[0]; // strip any stale meaning suffix
    const ids = HANZI_TO_IDS[baseHanzi];
    if (ids && ids.length > 0) {
      ids.forEach(id => { if (!out[id]) out[id] = { ...card }; });
    } else {
      out[key] = card; // truly unknown (e.g. word removed from HSK 1–3) — keep as-is
    }
  }
  return out;
};

// ── Cloud ↔ local union merge ───────────────────────────────────────────────
// When a user signs in, the cloud blob and the local blob can both hold progress
// the other lacks (e.g. today's session on this device vs. yesterday's words on
// another). Picking a single whole-blob winner by timestamp or word-count loses
// the loser's unique progress. Instead we union both, per vocab id and — for
// multi-dimensional entries — per skill track, so no studied word is ever lost.
const SKILL_TRACKS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

// Pick the more-advanced of two skill cards: later lastSeen wins, then more
// repetitions, then later nextReview. Either may be undefined.
const pickSkillCard = (a, b) => {
  if (!a) return b;
  if (!b) return a;
  const al = a.lastSeen || 0, bl = b.lastSeen || 0;
  if (al !== bl) return al > bl ? a : b;
  const ar = a.repetitions || 0, br = b.repetitions || 0;
  if (ar !== br) return ar > br ? a : b;
  return (a.nextReview || 0) >= (b.nextReview || 0) ? a : b;
};

const mergeSrsEntry = (a, b) => {
  if (!a) return b;
  if (!b) return a;
  // Flat / legacy entries: keep the more recently touched one wholesale.
  if (!isMultiEntry(a) || !isMultiEntry(b)) {
    return (a.lastSeen || 0) >= (b.lastSeen || 0) ? a : b;
  }
  const aNewer = (a.lastSeen || 0) >= (b.lastSeen || 0);
  const primary = aNewer ? a : b;
  const merged = {};
  for (const s of SKILL_TRACKS) merged[s] = pickSkillCard(a[s], b[s]);
  // Mirror updateSrsSkill's rollup: max across core skills + writing (phonetics excluded).
  merged.lastSeen = Math.max(
    merged.recall?.lastSeen || 0, merged.reading?.lastSeen || 0,
    merged.listening?.lastSeen || 0, merged.production?.lastSeen || 0,
    merged.writing?.lastSeen || 0,
  );
  merged.context = primary.context || a.context || b.context;
  merged.speed = primary.speed || a.speed || b.speed;
  merged.lastDrillType = primary.lastDrillType ?? null;
  merged.recoveryShown = primary.recoveryShown ?? null;
  // confusedWith: union, keeping the higher miss-count per confusable id.
  const cw = {};
  for (const src of [a.confusedWith || {}, b.confusedWith || {}]) {
    for (const [k, v] of Object.entries(src)) cw[k] = Math.max(cw[k] || 0, v);
  }
  merged.confusedWith = cw;
  return merged;
};

export const mergeSrsMaps = (localMap = {}, cloudMap = {}) => {
  const out = {};
  const ids = new Set([...Object.keys(localMap || {}), ...Object.keys(cloudMap || {})]);
  for (const id of ids) out[id] = mergeSrsEntry((localMap || {})[id], (cloudMap || {})[id]);
  return out;
};

const mergeCounters = (a = {}, b = {}) => {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    out[k] = Math.max(a[k] || 0, b[k] || 0);
  }
  return out;
};

// Union two save blobs into one (then reconcile orphaned ids — fixes stale keys
// in cloud saves that were already at v9 and so never re-ran reconcileSrsIds).
export const mergeSaves = (local, cloud) => {
  const srsMap = reconcileSrsIds(mergeSrsMaps(local?.srsMap, cloud?.srsMap));
  const localLevels = Array.isArray(local?.hskLevels) ? local.hskLevels : [];
  const cloudLevels = Array.isArray(cloud?.hskLevels) ? cloud.hskLevels : [];
  const unionLevels = [...new Set([...localLevels, ...cloudLevels])].sort();
  return {
    version: SAVE_VERSION,
    srsMap,
    stats: mergeCounters(local?.stats, cloud?.stats),
    chatStats: mergeCounters(local?.chatStats, cloud?.chatStats),
    grammarMap: { ...(cloud?.grammarMap || {}), ...(local?.grammarMap || {}) },
    hskLevels: unionLevels.length ? unionLevels : (local?.hskLevels || cloud?.hskLevels || null),
    timestamp: Math.max(local?.timestamp || 0, cloud?.timestamp || 0),
  };
};

// Cheap content signature for a save's studied progress — used to decide whether
// a merge actually changed anything (avoids the historic infinite-reload loop
// without relying on fragile whole-blob string equality / key ordering).
export const srsSignature = (data) => {
  const map = data?.srsMap || {};
  const keys = Object.keys(map);
  let s = keys.length * 2;
  for (const k of keys) {
    const e = map[k];
    s += Math.floor((e?.lastSeen || 0) / 60000); // minute granularity
  }
  return s;
};

export const defaultStats = () => ({
  gamesPlayed: 0,
  timePlayed: 0,
});

// True when a parsed local save belongs to a *different* signed-in account than
// `uid` — another person's leftover on a shared device. Such a save must never
// be merged into or uploaded to `uid`'s cloud. A null/absent owner is a guest
// (unowned) save and stays adoptable; a matching owner is the user's own copy.
export const isForeignSave = (local, uid) =>
  !!(local && local.ownerUid && local.ownerUid !== uid);

export const saveGame = (srsMap, stats, hskLevels) => {
  // Stamp the save with the uid that owns it (null = guest/signed-out). On the
  // next sign-in this lets the merge tell "my own local copy" apart from a
  // different account's leftover save on a shared device, so one user's progress
  // can't be uploaded into another's cloud. See ownsLocalSave / the merge effects.
  const ownerUid = auth.currentUser ? auth.currentUser.uid : null;
  const data = { version: SAVE_VERSION, srsMap, stats: stats || defaultStats(), chatStats: { messagesExchanged: 0, sessionsStarted: 0 }, grammarMap: {}, hskLevels: hskLevels || null, ownerUid, timestamp: Date.now() };
  // Preserve existing fields from current save
  try {
    const existing = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    if (existing.chatStats) data.chatStats = existing.chatStats;
    if (existing.grammarMap) data.grammarMap = existing.grammarMap;
    if (existing.stats && !stats) data.stats = existing.stats;
    if (existing.hskLevels && !hskLevels) data.hskLevels = existing.hskLevels;
  } catch (e) {}
  // Local cache (instant)
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {
    window.dispatchEvent(new CustomEvent('save-error', { detail: 'localStorage full' }));
  }
  // Cloud save (non-blocking)
  if (auth.currentUser) {
    saveToCloud(auth.currentUser.uid, data).catch(e => {
      console.warn('Cloud save failed:', e);
      window.dispatchEvent(new CustomEvent('cloud-save-error'));
    });
  }
};

export const loadGame = () => {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data.srsMap) return null;
    // Migrate v1 → v2
    if (!data.version || data.version < 2) {
      data.stats = defaultStats();
      data.version = 2;
    }
    // Migrate v2 → v3: srsMap keys hanzi → id (supports split entries)
    if (data.version < 3) {
      const newSrs = {};
      for (const [key, card] of Object.entries(data.srsMap)) {
        const ids = HANZI_TO_IDS[key];
        if (ids && ids.length > 1) {
          ids.forEach(id => { newSrs[id] = { ...card }; });
        } else if (ids) {
          newSrs[ids[0]] = card;
        } else {
          newSrs[key] = card;
        }
      }
      data.srsMap = newSrs;
      data.version = 3;
    }
    // Migrate v3 → v4: srsMap handles type-split entries
    if (data.version < 4) {
      const newSrs4 = {};
      for (const [key, card] of Object.entries(data.srsMap)) {
        if (VOCAB_BY_ID[key]) {
          newSrs4[key] = card;
        } else {
          const baseHanzi = key.replace(/_.*/, '');
          const ids = HANZI_TO_IDS[baseHanzi];
          if (ids && ids.length > 0) {
            ids.forEach(id => { if (!newSrs4[id]) newSrs4[id] = { ...card }; });
          } else {
            newSrs4[key] = card;
          }
        }
      }
      data.srsMap = newSrs4;
      data.version = 4;
    }
    // Migrate v5 → v6: add chatStats
    if (data.version < 6) {
      if (!data.chatStats) data.chatStats = { messagesExchanged: 0, sessionsStarted: 0 };
      data.version = 6;
    }
    // Migrate v6 → v7: flat SRS cards → multi-dimensional per-skill cards
    if (data.version < 7) {
      const newSrs = {};
      for (const [id, card] of Object.entries(data.srsMap)) {
        if (card && typeof card === 'object') {
          const flat = {
            interval: card.interval || 0, repetitions: card.repetitions || 0,
            easeFactor: card.easeFactor || 2.5, nextReview: card.nextReview || 0,
            lastSeen: card.lastSeen || 0,
          };
          newSrs[id] = {
            recall: { ...flat }, reading: { ...flat }, listening: { ...flat },
            context: { isolationHits: 0, isolationMisses: 0, contextHits: 0, contextMisses: 0 },
            speed: { recall: null, reading: null, listening: null },
            confusedWith: {},
            lastSeen: flat.lastSeen,
          };
        }
      }
      data.srsMap = newSrs;
      if (!data.grammarMap) data.grammarMap = {};
      data.version = 7;
    }
    // Migrate v7 → v8: rename recognition → reading skill key
    if (data.version < 8) {
      for (const entry of Object.values(data.srsMap)) {
        if (entry && typeof entry === 'object' && entry.recognition) {
          entry.reading = entry.recognition;
          delete entry.recognition;
        }
        if (entry?.speed && 'recognition' in entry.speed) {
          entry.speed.reading = entry.speed.recognition;
          delete entry.speed.recognition;
        }
      }
      data.version = 8;
    }
    // Migrate v8 → v9: reconcile orphaned srsMap keys against current vocab ids
    if (data.version < 9) {
      data.srsMap = reconcileSrsIds(data.srsMap);
      data.version = 9;
    }
    if (!data.stats) data.stats = defaultStats();
    if (!data.chatStats) data.chatStats = { messagesExchanged: 0, sessionsStarted: 0 };
    if (!data.grammarMap) data.grammarMap = {};
    if (data.hskLevels && !Array.isArray(data.hskLevels)) data.hskLevels = null;
    return data;
  } catch (e) {
    return null;
  }
};

export const clearSave = () => {
  localStorage.removeItem(SAVE_KEY);
  if (auth.currentUser) {
    deleteCloudSave(auth.currentUser.uid).catch(e => console.warn('Cloud delete failed:', e));
  }
};

// ── Daily streak helpers ──────────────────────────────────────
const STREAK_KEY = 'hanzi_daily_streak';

export const loadDailyStreak = () => {
  try {
    const raw = localStorage.getItem(STREAK_KEY);
    if (!raw) return { streak: 0, lastDate: null };
    return JSON.parse(raw);
  } catch { return { streak: 0, lastDate: null }; }
};

// Call once at the end of a study session.
// Returns the new streak value.
export const touchDailyStreak = () => {
  const today = new Date().toISOString().slice(0, 10); // 'YYYY-MM-DD'
  const { streak, lastDate } = loadDailyStreak();

  let newStreak;
  if (lastDate === today) {
    newStreak = streak || 1;
  } else if (lastDate === new Date(Date.now() - 86400000).toISOString().slice(0, 10)) {
    newStreak = (streak || 0) + 1;
  } else {
    newStreak = 1;
  }

  try { localStorage.setItem(STREAK_KEY, JSON.stringify({ streak: newStreak, lastDate: today })); } catch {}
  return newStreak;
};
