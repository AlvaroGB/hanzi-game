// ============================================================
// SAVE / LOAD (localStorage)
// ============================================================
import { HANZI_TO_IDS, VOCAB_BY_ID } from '../constants/vocabData.js';
import { auth, saveToCloud, deleteCloudSave } from '../firebase';
import { upsertHskGoalHistory } from './hskGoalProgress.js';

export const SAVE_KEY = 'hanziSamurai_save';
export const SAVE_VERSION = 9;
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

export const countStudiedSaveMeanings = (data) => (
  data && typeof data === 'object' ? countStudiedMeanings(data.srsMap) : 0
);

export const getSaveTimestamp = (data) => {
  const timestamp = Number(data?.timestamp);
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : 0;
};

export const canAdoptGuestSave = ({ guestSave = null, currentSrsMap = null } = {}) => (
  countStudiedSaveMeanings(guestSave) > 0 || countStudiedMeanings(currentSrsMap || {}) > 0
);

export const resolveSignedInSave = ({ localSave = null, cloudSave = null } = {}) => {
  if (localSave && cloudSave) {
    const localStudied = countStudiedSaveMeanings(localSave);
    const cloudStudied = countStudiedSaveMeanings(cloudSave);

    // Prefer real studied progress over a blank save, even when the blank copy is newer.
    if (localStudied === 0 && cloudStudied > 0) {
      return {
        resolvedSave: cloudSave,
        shouldCacheLocally: true,
        shouldSyncToCloud: false,
      };
    }
    if (cloudStudied === 0 && localStudied > 0) {
      return {
        resolvedSave: localSave,
        shouldCacheLocally: false,
        shouldSyncToCloud: true,
      };
    }

    if (getSaveTimestamp(localSave) >= getSaveTimestamp(cloudSave)) {
      return {
        resolvedSave: localSave,
        shouldCacheLocally: false,
        shouldSyncToCloud: getSaveTimestamp(localSave) > getSaveTimestamp(cloudSave),
      };
    }

    return {
      resolvedSave: cloudSave,
      shouldCacheLocally: true,
      shouldSyncToCloud: false,
    };
  }

  if (cloudSave) {
    return {
      resolvedSave: cloudSave,
      shouldCacheLocally: true,
      shouldSyncToCloud: false,
    };
  }

  if (localSave) {
    return {
      resolvedSave: localSave,
      shouldCacheLocally: false,
      shouldSyncToCloud: true,
    };
  }

  return {
    resolvedSave: null,
    shouldCacheLocally: false,
    shouldSyncToCloud: false,
  };
};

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
  let existing = {};
  try {
    existing = readLocalSaveData() || {};
  } catch (e) {}

  const data = stripUndefinedDeep({
    ...existing,
    version: SAVE_VERSION,
    srsMap,
    stats: stats === undefined ? (existing.stats || defaultStats()) : (stats || defaultStats()),
    grammarMap: existing.grammarMap || {},
    hskLevels: hskLevels === undefined ? (existing.hskLevels ?? null) : hskLevels,
    firstSmartTrainingCompleted: typeof existing.firstSmartTrainingCompleted === 'boolean'
      ? existing.firstSmartTrainingCompleted
      : false,
    timestamp: Date.now(),
  });
  if (metaUpdates && typeof metaUpdates === 'object') {
    Object.assign(data, stripUndefinedDeep(metaUpdates));
  }
  applyDerivedProgressFlags(data);
  const { history: nextHskGoalHistory } = upsertHskGoalHistory(data.hskGoalHistory, data.srsMap);
  data.hskGoalHistory = nextHskGoalHistory;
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
    let shouldPersistNormalized = false;
    // Migrate v1 → v2
    if (!data.version || data.version < 2) {
      data.stats = defaultStats();
      data.version = 2;
      shouldPersistNormalized = true;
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
      shouldPersistNormalized = true;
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
      shouldPersistNormalized = true;
    }
    // Migrate v5 → v6: add chatStats
    if (data.version < 6) {
      if (!data.chatStats) data.chatStats = { messagesExchanged: 0, sessionsStarted: 0 };
      data.version = 6;
      shouldPersistNormalized = true;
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
      shouldPersistNormalized = true;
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
      shouldPersistNormalized = true;
    }
    // Migrate v8 → v9: add HSK goal history
    if (data.version < 9) {
      if (!data.hskGoalHistory) data.hskGoalHistory = {};
      data.version = 9;
      shouldPersistNormalized = true;
    }
    if (!data.stats) data.stats = defaultStats();
    if (!data.chatStats) data.chatStats = { messagesExchanged: 0, sessionsStarted: 0 };
    if (!data.grammarMap) data.grammarMap = {};
    const hadCompletedFlag = Boolean(data.firstSmartTrainingCompleted);
    applyDerivedProgressFlags(data);
    if (data.hskLevels && !Array.isArray(data.hskLevels)) data.hskLevels = null;
    const { history: nextHskGoalHistory, changed: historyChanged } = upsertHskGoalHistory(data.hskGoalHistory, data.srsMap);
    data.hskGoalHistory = nextHskGoalHistory;
    if (historyChanged) shouldPersistNormalized = true;
    if (persistRecoveredFlag && (shouldPersistNormalized || (data.firstSmartTrainingCompleted && !hadCompletedFlag))) {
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
  if (typeof window !== 'undefined' && window.dispatchEvent) {
    window.dispatchEvent(new CustomEvent(LOCAL_SAVE_UPDATED_EVENT, { detail: { key, cleared: true } }));
  }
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
