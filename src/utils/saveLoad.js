// ============================================================
// SAVE / LOAD (localStorage)
// ============================================================
import { HANZI_TO_IDS, VOCAB_BY_ID } from '../constants/vocabData.js';
import { auth, saveToCloud, deleteCloudSave } from '../firebase';

export const SAVE_KEY = 'hanziSamurai_save';
export const SAVE_VERSION = 7;

export const defaultStats = () => ({
  gamesPlayed: 0,
  stagesCompleted: 0,
  timePlayed: 0,
  enemiesDefeated: 0,
  highestWave: 0,
  longestCombo: 0,
});

export const saveGame = (stageNum, srsMap, stats, hskLevels) => {
  const data = { version: SAVE_VERSION, stageNum, srsMap, stats: stats || defaultStats(), sentenceStats: { attempted: 0, correct: 0, streak: 0 }, chatStats: { messagesExchanged: 0, sessionsStarted: 0 }, grammarMap: {}, encounteredDialogues: [], hskLevels: hskLevels || null, timestamp: Date.now() };
  // Preserve existing fields from current save
  try {
    const existing = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    if (existing.encounteredDialogues) data.encounteredDialogues = existing.encounteredDialogues;
    if (existing.sentenceStats) data.sentenceStats = existing.sentenceStats;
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
    if (!data.stageNum || !data.srsMap) return null;
    // Migrate v1 → v2
    if (!data.version || data.version < 2) {
      data.stats = defaultStats();
      data.encounteredDialogues = [];
      data.version = 2;
    }
    // Migrate v2 → v3: srsMap keys hanzi → id (supports split entries)
    if (data.version < 3) {
      const newSrs = {};
      for (const [key, card] of Object.entries(data.srsMap)) {
        const ids = HANZI_TO_IDS[key];
        if (ids && ids.length > 1) {
          // Split entry: copy progress to all new IDs (generous — user keeps credit)
          ids.forEach(id => { newSrs[id] = { ...card }; });
        } else if (ids) {
          newSrs[ids[0]] = card;
        } else {
          // Unknown key (maybe removed word) — keep as-is
          newSrs[key] = card;
        }
      }
      data.srsMap = newSrs;
      data.version = 3;
    }
    // Migrate v3 → v4: srsMap handles type-split entries (工作 → 工作_do + 工作_job, etc.)
    if (data.version < 4) {
      const newSrs4 = {};
      for (const [key, card] of Object.entries(data.srsMap)) {
        if (VOCAB_BY_ID[key]) {
          // Key still exists in new vocab — keep as-is
          newSrs4[key] = card;
        } else {
          // Key was split — find all new IDs for this base hanzi and copy progress
          const baseHanzi = key.replace(/_.*/, '');
          const ids = HANZI_TO_IDS[baseHanzi];
          if (ids && ids.length > 0) {
            ids.forEach(id => { if (!newSrs4[id]) newSrs4[id] = { ...card }; });
          } else {
            newSrs4[key] = card; // keep unknown keys
          }
        }
      }
      data.srsMap = newSrs4;
      data.version = 4;
    }
    // Migrate v4 → v5: add sentenceStats
    if (data.version < 5) {
      if (!data.sentenceStats) data.sentenceStats = { attempted: 0, correct: 0, streak: 0 };
      data.version = 5;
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
    if (!data.stats) data.stats = defaultStats();
    if (!data.sentenceStats) data.sentenceStats = { attempted: 0, correct: 0, streak: 0 };
    if (!data.chatStats) data.chatStats = { messagesExchanged: 0, sessionsStarted: 0 };
    if (!data.grammarMap) data.grammarMap = {};
    if (!data.encounteredDialogues) data.encounteredDialogues = [];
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
    // Already counted today
    newStreak = streak || 1;
  } else if (lastDate === new Date(Date.now() - 86400000).toISOString().slice(0, 10)) {
    // Studied yesterday → extend streak
    newStreak = (streak || 0) + 1;
  } else {
    // Gap → reset
    newStreak = 1;
  }

  try { localStorage.setItem(STREAK_KEY, JSON.stringify({ streak: newStreak, lastDate: today })); } catch {}
  return newStreak;
};
