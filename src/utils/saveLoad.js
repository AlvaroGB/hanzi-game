// ============================================================
// SAVE / LOAD (localStorage)
// ============================================================
import { HANZI_TO_IDS, VOCAB_BY_ID } from '../constants/vocabData.js';
import { auth, saveToCloud, deleteCloudSave } from '../firebase';

export const SAVE_KEY = 'hanziSamurai_save';
export const SAVE_VERSION = 7;
export const GUEST_SAVE_KEY = `${SAVE_KEY}_guest`;
export const USER_SAVE_KEY_PREFIX = `${SAVE_KEY}_user_`;
export const LOCAL_SAVE_UPDATED_EVENT = 'hanzi-local-save-updated';
const SMART_SESSION_UNLOCK_RECOVERY_THRESHOLD = 10;

let _activeSaveKey = GUEST_SAVE_KEY;
export const getGuestSaveKey = () => GUEST_SAVE_KEY;
export const getUserSaveKey = (uid) => `${USER_SAVE_KEY_PREFIX}${uid}`;
export const getActiveSaveKey = () => _activeSaveKey;
export const setActiveSaveScope = ({ uid } = {}) => {
  _activeSaveKey = uid ? getUserSaveKey(uid) : GUEST_SAVE_KEY;
  return _activeSaveKey;
};
export const getScopedStorageKey = (baseKey, { key = getActiveSaveKey() } = {}) => `${baseKey}__${key}`;

// Guard: prevents saveGame from writing to Firestore while cloud data is loading.
// Set true before loadFromCloud, cleared when load completes/fails.
let _cloudLoadInProgress = false;
export const setCloudLoadInProgress = (v) => { _cloudLoadInProgress = v; };

export const defaultStats = () => ({
  gamesPlayed: 0,
  timePlayed: 0,
});

const stripUndefinedDeep = (value) => {
  if (Array.isArray(value)) return value.map(stripUndefinedDeep);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, stripUndefinedDeep(v)])
    );
  }
  return value;
};

const parseLocalSave = (raw) => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
};

const cloneSaveData = (data) => {
  if (!data || typeof data !== 'object') return data;
  try {
    return typeof structuredClone === 'function'
      ? structuredClone(data)
      : JSON.parse(JSON.stringify(data));
  } catch (_) {
    return JSON.parse(JSON.stringify(data));
  }
};

const countStudiedMeanings = (srsMap = {}) => (
  Object.values(srsMap).reduce((count, entry) => (
    entry && typeof entry === 'object' && Number(entry.lastSeen) > 0 ? count + 1 : count
  ), 0)
);

const applyDerivedProgressFlags = (data) => {
  if (!data || typeof data !== 'object') return data;
  if (typeof data.firstSmartTrainingCompleted !== 'boolean') data.firstSmartTrainingCompleted = false;
  if (!data.firstSmartTrainingCompleted && countStudiedMeanings(data.srsMap) >= SMART_SESSION_UNLOCK_RECOVERY_THRESHOLD) {
    data.firstSmartTrainingCompleted = true;
  }
  return data;
};

export const readLocalSaveData = ({ key = getActiveSaveKey(), allowLegacy = false } = {}) => {
  const scoped = parseLocalSave(localStorage.getItem(key));
  if (scoped) return scoped;
  if (!allowLegacy || key === SAVE_KEY) return null;

  const legacy = parseLocalSave(localStorage.getItem(SAVE_KEY));
  if (!legacy) return null;
  try {
    localStorage.setItem(key, JSON.stringify(legacy));
    localStorage.removeItem(SAVE_KEY);
  } catch (_) {}
  return legacy;
};

export const readScopedStorageItem = (
  baseKey,
  {
    key = getActiveSaveKey(),
    allowLegacy = true,
    migrateLegacy = false,
    consumeLegacy = false,
  } = {},
) => {
  const scopedKey = getScopedStorageKey(baseKey, { key });
  const scopedValue = localStorage.getItem(scopedKey);
  if (scopedValue !== null) return scopedValue;
  if (!allowLegacy) return null;

  const legacyValue = localStorage.getItem(baseKey);
  if (legacyValue === null) return null;

  if (migrateLegacy) {
    try {
      localStorage.setItem(scopedKey, legacyValue);
      if (consumeLegacy) localStorage.removeItem(baseKey);
    } catch (_) {}
  }

  return legacyValue;
};

export const writeScopedStorageItem = (
  baseKey,
  value,
  { key = getActiveSaveKey(), removeLegacy = false } = {},
) => {
  const scopedKey = getScopedStorageKey(baseKey, { key });
  try {
    if (value === null || value === undefined) {
      localStorage.removeItem(scopedKey);
    } else {
      localStorage.setItem(scopedKey, String(value));
    }
    if (removeLegacy) localStorage.removeItem(baseKey);
    return true;
  } catch (_) {
    return false;
  }
};

export const removeScopedStorageItem = (
  baseKey,
  { key = getActiveSaveKey(), removeLegacy = false } = {},
) => {
  const scopedKey = getScopedStorageKey(baseKey, { key });
  try {
    localStorage.removeItem(scopedKey);
    if (removeLegacy) localStorage.removeItem(baseKey);
    return true;
  } catch (_) {
    return false;
  }
};

export const writeLocalSaveData = (data, { key = getActiveSaveKey() } = {}) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    if (typeof window !== 'undefined' && window.dispatchEvent) {
      window.dispatchEvent(new CustomEvent(LOCAL_SAVE_UPDATED_EVENT, { detail: { key } }));
    }
    return true;
  } catch (e) {
    window.dispatchEvent(new CustomEvent('save-error', { detail: 'localStorage full' }));
    return false;
  }
};

export const saveGame = (srsMap, stats, hskLevels, metaUpdates = null) => {
  const data = stripUndefinedDeep({
    version: SAVE_VERSION,
    srsMap,
    stats: stats || defaultStats(),
    grammarMap: {},
    hskLevels: hskLevels || null,
    firstSmartTrainingCompleted: false,
    timestamp: Date.now(),
  });
  // Preserve existing fields from current save
  try {
    const existing = readLocalSaveData() || {};
    if (existing.grammarMap) data.grammarMap = existing.grammarMap;
    if (existing.stats && !stats) data.stats = existing.stats;
    if (existing.hskLevels && !hskLevels) data.hskLevels = existing.hskLevels;
    if (typeof existing.firstSmartTrainingCompleted === 'boolean') {
      data.firstSmartTrainingCompleted = existing.firstSmartTrainingCompleted;
    }
  } catch (e) {}
  if (metaUpdates && typeof metaUpdates === 'object') {
    Object.assign(data, stripUndefinedDeep(metaUpdates));
  }
  applyDerivedProgressFlags(data);
  // Local cache (instant)
  writeLocalSaveData(data);
  // Cloud save (non-blocking) — skip if cloud load is in progress to avoid overwriting
  if (auth.currentUser && !_cloudLoadInProgress) {
    saveToCloud(auth.currentUser.uid, data).catch(e => {
      console.warn('Cloud save failed:', e);
      window.dispatchEvent(new CustomEvent('cloud-save-error'));
    });
  }
  return data;
};

export const normalizeLoadedSaveData = (rawData, { key = getActiveSaveKey(), persistRecoveredFlag = false } = {}) => {
  try {
    const data = cloneSaveData(rawData);
    if (!data) return null;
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
          if (entry.speed.recognition !== undefined) entry.speed.reading = entry.speed.recognition;
          delete entry.speed.recognition;
        }
      }
      data.version = 8;
    }
    if (!data.stats) data.stats = defaultStats();
    if (!data.chatStats) data.chatStats = { messagesExchanged: 0, sessionsStarted: 0 };
    if (!data.grammarMap) data.grammarMap = {};
    const hadCompletedFlag = Boolean(data.firstSmartTrainingCompleted);
    applyDerivedProgressFlags(data);
    if (data.hskLevels && !Array.isArray(data.hskLevels)) data.hskLevels = null;
    if (persistRecoveredFlag && data.firstSmartTrainingCompleted && !hadCompletedFlag) {
      writeLocalSaveData(data, { key });
    }
    return data;
  } catch (e) {
    return null;
  }
};

export const loadGame = ({ key = getActiveSaveKey(), allowLegacy = false } = {}) => {
  const data = readLocalSaveData({ key, allowLegacy });
  return normalizeLoadedSaveData(data, { key, persistRecoveredFlag: true });
};

export const clearSave = ({ key = getActiveSaveKey(), deleteCloud = true } = {}) => {
  localStorage.removeItem(key);
  if (deleteCloud && auth.currentUser) {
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
