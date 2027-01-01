// ============================================================
// SAVE / LOAD (localStorage)
// ============================================================
import { HANZI_TO_IDS, VOCAB_BY_ID } from '../constants/vocabData.js';
import { auth, saveToCloud, deleteCloudSave } from '../firebase';
import { normalizeHskGoalHistory, upsertHskGoalHistory } from './hskGoalProgress.js';
import { isMultiEntry, healSrsIntervals, toMultiEntry } from './srs.js';
import { SAVE_VERSION } from './saveVersion.js';
import {
  getCachedProgressEpoch, getSaveEpoch, isSaveStaleForEpoch, isProgressTombstone,
} from './progressEpoch.js';
import { mergeCharLedgers, hydrateCharLedgerFromSave, normalizeCharLedger } from '../minimal/charLedger.js';
import {
  mergeMeaningOverrides,
  hydrateMeaningOverridesFromSave,
  normalizeMeaningOverrides,
  MEANING_OVERRIDES_KEY,
} from '../minimal/meaningOverrides.js';
import {
  collectSideProgress,
  hydrateSideProgress,
  mergeSideProgress,
  sideProgressHasData,
  stripMuseumFromSideProgress,
} from './progressSideStores.js';
import { srsMapHasMeaningEvidence, clearOrphanMuseumStores, scrubGhostSrsEntries } from './progressReset.js';
import { guardCloudPush, readProgressMark, writeProgressMark } from './progressGuard.js';
import { backfillKnowledgeEvidence, mergeKnowledgeEvidence } from '../minimal/knowledgeState.js';

export const SAVE_KEY = 'hanziSamurai_save';
// Re-exported from its own dependency-free module so the serverless
// clear-progress endpoint can import the version without pulling in the client
// Firebase SDK + vocab data this file depends on.
export { SAVE_VERSION };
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

// ── Cloud push status ────────────────────────────────────────────────────────
// Tracks the outcome of the most recent cloud writes so the sign-out flow can
// tell the user "your latest progress hasn't finished syncing" instead of
// silently dropping it. Purely additive: `inFlight` counts pushes that haven't
// resolved yet, `lastPushOk` is false after a push rejects (reset to true on the
// next success). See computeCloudSyncRisky for the sign-out gate that reads it.
const _cloudSyncState = { inFlight: 0, lastPushOk: true, lastPushAt: 0 };
export const getCloudSyncState = () => ({ ..._cloudSyncState });
// Pure predicate (unit-tested): a push is in flight, or the last one failed.
export const computeCloudSyncRisky = (state) => (
  !!state && (state.inFlight > 0 || state.lastPushOk === false)
);
export const isCloudSyncRisky = () => computeCloudSyncRisky(_cloudSyncState);
// A background retry (after a failed/backed-off push) eventually succeeded.
if (typeof window !== 'undefined') {
  window.addEventListener('cloud-save-recovered', () => {
    _cloudSyncState.lastPushOk = true;
    _cloudSyncState.lastPushAt = Date.now();
  });
}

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

// Studied = top-level lastSeen>0 (legacy flat + modern skill rollup) OR any
// nested skill track lastSeen>0. Keep in sync with api/_lib/saveBackups.js.
const countStudiedMeanings = (srsMap = {}) => (
  Object.values(srsMap).reduce((count, entry) => {
    if (!entry || typeof entry !== 'object') return count;
    if (Number(entry.lastSeen) > 0) return count + 1;
    const nested = Object.values(entry).some(
      (sk) => sk && typeof sk === 'object' && Number(sk.lastSeen) > 0,
    );
    return nested ? count + 1 : count;
  }, 0)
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

/** Drop embedded ledgers so an empty new account can't rehydrate another user's side stores. */
export const stripEmbeddedSideProgress = (data) => {
  if (!data || typeof data !== 'object') return data;
  const next = { ...data };
  delete next.charLedger;
  delete next.sideProgress;
  delete next.meaningOverrides;
  next.grammarMap = {};
  return next;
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

  // ── progress-epoch clobber guard ────────────────────────────────────────────
  // A disk blob stamped BELOW the account's current epoch is residue from before
  // the last account-wide "clear all progress" (see progressEpoch.js). Unioning
  // it into this write would resurrect wiped words, so it's dropped wholesale —
  // this write REPLACES it. For any account that never cleared (epoch 0, the
  // overwhelmingly common case) this is a strict no-op.
  const cachedEpoch = getCachedProgressEpoch();
  if (cachedEpoch > 0 && isSaveStaleForEpoch(existing, cachedEpoch)) {
    existing = {};
  }

  // ── srsMap clobber guard ────────────────────────────────────────────────────
  // The caller hands us an in-memory `srsMap` that may be STALE relative to what's
  // already on disk. The classic race (signed-in only): the user studies a card,
  // markSeen/rateWord synchronously write the fresh word to localStorage, then an
  // async cloud-settle / entitlement-refresh path fires saveGame() with a srsMap
  // snapshot taken BEFORE those per-card writes — blindly spreading it would drop
  // the just-studied words. So we never trust the incoming map to be a superset of
  // disk: we union it against the current on-disk map, per vocab id AND per skill
  // track (mergeSrsMaps -> mergeSrsEntry), with "more-recently-touched wins" on a
  // conflict. That keeps disk-only ids/tracks (the clobber we're preventing) while
  // still letting an intentionally-updated entry (a fresh grade, or a cloud-merge
  // result with newer progress) win, since its lastSeen is newer. For the guest /
  // normal sequential path the incoming map is already a superset of disk, so the
  // union is a no-op. Skipped when the caller clears the map (sign-out reset / fresh
  // onboarding) — those deliberately replace, not extend, the saved map.
  // Also skipped when metaUpdates.replaceSrsMap is true (intentional deletes such
  // as undoing a soft-known mark) — the incoming map is authoritative, including
  // missing keys.
  let safeSrsMap = srsMap;
  const replaceSrsMap = !!(metaUpdates && metaUpdates.replaceSrsMap);
  if (!replaceSrsMap && srsMap && typeof srsMap === 'object' && Object.keys(srsMap).length > 0) {
    const diskSrsMap = existing && typeof existing.srsMap === 'object' ? existing.srsMap : null;
    if (diskSrsMap && diskSrsMap !== srsMap) {
      safeSrsMap = mergeSrsMaps(diskSrsMap, srsMap);
    }
  }

  const data = stripUndefinedDeep({
    ...existing,
    version: SAVE_VERSION,
    srsMap: safeSrsMap,
    stats: stats === undefined ? (existing.stats || defaultStats()) : (stats || defaultStats()),
    grammarMap: existing.grammarMap || {},
    hskLevels: hskLevels === undefined ? (existing.hskLevels ?? null) : hskLevels,
    firstSmartTrainingCompleted: typeof existing.firstSmartTrainingCompleted === 'boolean'
      ? existing.firstSmartTrainingCompleted
      : false,
    // Stamp the epoch this blob is written under (max of what disk already
    // carried and the live cache) — the fence every merge/upload gate keys on.
    progressEpoch: Math.max(getSaveEpoch(existing), cachedEpoch),
    timestamp: Date.now(),
  });
  // Characters map ledger rides the same cloud save as srsMap (device-local
  // hanzi_char_ledger alone does not follow sign-in). Always re-embed the
  // current device ledger so manual marks and drill stamps sync.
  try {
    const raw = localStorage.getItem('hanzi_char_ledger');
    if (raw) {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object' && o.chars && typeof o.chars === 'object') {
        // Coerce legacy manual/drill greens to Learning before any whole-save
        // cloud write. Character green is derived only from live SRS mastery.
        data.charLedger = normalizeCharLedger(o) || o;
      }
    }
  } catch { /* ignore */ }
  // Meanings shelf manual overrides (Not yet / Seen / Learning / Mastered).
  try {
    const raw = localStorage.getItem(MEANING_OVERRIDES_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object' && o.meanings && typeof o.meanings === 'object') {
        // v1 manual green marks migrate to v2 Learning on the next normal save
        // (including cloud sync), never by touching the SRS card itself.
        data.meaningOverrides = normalizeMeaningOverrides(o) || o;
      }
    }
  } catch { /* ignore */ }
  // All other learning side stores (phonetics, blooms, belts, path, tales,
  // drills meta, streak/activity, grammar SRS, Yun chat, …) — same cloud ride.
  // Preferences (theme, volume, session length) stay device-local on purpose.
  try {
    const bag = collectSideProgress();
    if (sideProgressHasData(bag)) data.sideProgress = bag;
  } catch { /* ignore */ }
  if (!srsMapHasMeaningEvidence(safeSrsMap)) {
    delete data.charLedger;
    delete data.meaningOverrides;
    if (data.sideProgress) data.sideProgress = stripMuseumFromSideProgress(data.sideProgress);
  }
  if (metaUpdates && typeof metaUpdates === 'object') {
    const { replaceSrsMap: _replaceFlag, ...rest } = metaUpdates;
    Object.assign(data, stripUndefinedDeep(rest));
  }
  applyDerivedProgressFlags(data);
  const { history: nextHskGoalHistory } = upsertHskGoalHistory(data.hskGoalHistory, data.srsMap);
  data.hskGoalHistory = nextHskGoalHistory;
  // Embed the studied high-water mark alongside the blob. The authoritative copy
  // lives in localStorage (per save scope), but carrying it on the save means a
  // restored/backed-up blob still describes how much progress it should hold —
  // useful for diagnosing a shrink after the fact.
  const saveKey = getActiveSaveKey();
  const outgoingStudied = countStudiedMeanings(data.srsMap);
  data.studiedHighWater = Math.max(readProgressMark(saveKey).studied, outgoingStudied);
  data.studiedHighWaterEpoch = getSaveEpoch(data);
  // Local cache (instant)
  writeLocalSaveData(data);
  // Cloud save (non-blocking) — skip if cloud load is in progress to avoid
  // overwriting, and NEVER push a blob stamped below the account's current
  // epoch (pre-clear residue; the Firestore rules would reject it anyway,
  // this just avoids the doomed write + its error toast).
  if (auth.currentUser && !_cloudLoadInProgress && !isSaveStaleForEpoch(data, getCachedProgressEpoch())) {
    // Shrink guard: refuse to REPLACE a rich cloud save with a collapsed/empty
    // one unless the epoch advanced (i.e. the user just cleared on purpose).
    // Local storage above already has the blob, so a blocked push costs nothing
    // but the sync. See src/utils/progressGuard.js.
    const verdict = guardCloudPush({ saveKey, studied: outgoingStudied, epoch: getSaveEpoch(data) });
    if (verdict.allowed) {
      const pushUid = auth.currentUser.uid;
      _cloudSyncState.inFlight += 1;
      saveToCloud(pushUid, stripUndefinedDeep(data))
        .then((result) => {
          _cloudSyncState.lastPushOk = true;
          _cloudSyncState.lastPushAt = Date.now();
          if (result?.status === 'written' && result.cloudContributed) {
            foldCloudPushResult(pushUid, result.merged);
          }
        })
        .catch(e => {
          _cloudSyncState.lastPushOk = false;
          console.warn('Cloud save failed:', e);
          window.dispatchEvent(new CustomEvent('cloud-save-error'));
        })
        .finally(() => { _cloudSyncState.inFlight = Math.max(0, _cloudSyncState.inFlight - 1); });
    }
  }
  return data;
};

// Fold a merged cloud copy back into THIS device without a reload. Merge-only:
// never calls saveGame (that would push again).
export const foldCloudPushResult = (uid, merged) => {
  try {
    if (!uid || !merged || getActiveSaveKey() !== getUserSaveKey(uid) || isSaveStaleForEpoch(merged, getCachedProgressEpoch())) {
      return false;
    }
    const fresh = readLocalSaveData();
    if (!fresh || isForeignSave(fresh, uid)) return false;
    const next = { ...fresh, ...mergeSaves(fresh, merged) };
    writeLocalSaveData(next);
    if (srsMapHasMeaningEvidence(next.srsMap)) {
      if (merged.charLedger) {
        try { hydrateCharLedgerFromSave(merged); } catch { /* ignore */ }
      }
      if (merged.meaningOverrides) {
        try { hydrateMeaningOverridesFromSave(merged); } catch { /* ignore */ }
      }
      if (merged.sideProgress) {
        try { hydrateSideProgress(merged.sideProgress); } catch { /* ignore */ }
      }
    }
    writeProgressMark(getActiveSaveKey(), {
      studied: countStudiedMeanings(next.srsMap),
      epoch: getSaveEpoch(next),
    });
    return true;
  } catch {
    return false;
  }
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
    // Migrate v9 → v10: backfill the `introduced` (taught) marker.
    // The teach-card gate used to key on lastSeen>0, conflating "ever shown" with
    // "already taught in study". Now a distinct `introduced` flag (set only by the
    // study teach-card path, NOT by tale reading) drives the gate. Every word that
    // existed before this change predates the tale-seen-marker, so each one with any
    // real progress (lastSeen>0 or a successful rep on any skill) is genuinely
    // already-introduced — stamp it so existing users are never re-taught known
    // words. Words first surfaced by a tale AFTER this migration won't carry the
    // flag and will correctly still get their first-encounter teach card.
    if (data.version < 10) {
      for (const entry of Object.values(data.srsMap)) {
        if (!entry || typeof entry !== 'object') continue;
        const hasProgress = (entry.lastSeen || 0) > 0 ||
          ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing']
            .some(s => (entry[s]?.repetitions || 0) > 0);
        if (hasProgress) entry.introduced = true;
      }
      data.version = 10;
      shouldPersistNormalized = true;
    }
    // Migrate v10 → v11: backfill the monotonic `everCorrect` marker.
    // The user-facing "studied" funnel now keys on a persistent everCorrect flag
    // (set the first time any skill reaches reps>0, never unset) so the count never
    // drops when a review lapses repetitions back to 0. Seed it from current live
    // reps: any entry with a successful rep on any track today has clearly been
    // learned. Known limitation: a word that ALREADY lapsed before this migration
    // (no live reps, no stored history) backfills as NOT-everCorrect and will
    // reclassify the next time it's graded correctly — acceptable because it never
    // causes a count to DROP (the flag only ever turns on), it just defers a few
    // already-lapsed words into "studied" until their next correct grade.
    if (data.version < 11) {
      for (const entry of Object.values(data.srsMap)) {
        if (!entry || typeof entry !== 'object') continue;
        const hasLiveRep = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing']
          .some(s => (entry[s]?.repetitions || 0) > 0);
        if (hasLiveRep) entry.everCorrect = true;
      }
      data.version = 11;
      shouldPersistNormalized = true;
    }
    // Migrate v11 → v12: drop Characters-map-only "discoveries". Manual glyph
    // marks used to stamp writing.lastSeen on matching 1-char vocab, which made
    // Meanings list HSK 2/3 senses the learner never met as words. Remove stubs
    // that have writing.lastSeen only — no other skill exposure, no reps, no
    // introduced/everCorrect. Real study/tale progress is untouched.
    if (data.version < 12) {
      const meaningSkills = ['recall', 'reading', 'listening', 'production', 'phonetics'];
      const allTracks = [...meaningSkills, 'writing'];
      for (const id of Object.keys(data.srsMap || {})) {
        const entry = data.srsMap[id];
        if (!entry || typeof entry !== 'object') continue;
        if (entry.everCorrect === true || entry.introduced === true) continue;
        if (allTracks.some((s) => (entry[s]?.repetitions || 0) > 0)) continue;
        if (meaningSkills.some((s) => (entry[s]?.lastSeen || 0) > 0)) continue;
        if ((entry.writing?.lastSeen || 0) > 0) delete data.srsMap[id];
      }
      data.version = 12;
      shouldPersistNormalized = true;
    }
    // Migrate v12 → v13: retain historic green achievements as Learned plus
    // ever-Mastered before the new direct-proof model starts recording evidence.
    if (data.version < 13) {
      for (const [id, entry] of Object.entries(data.srsMap || {})) {
        const next = backfillKnowledgeEvidence(entry);
        if (next !== entry) data.srsMap[id] = next;
      }
      data.version = 13;
      shouldPersistNormalized = true;
    }
    // Reconcile orphaned srsMap ids on EVERY load — not just cloud merges. Vocab
    // ids drift as words get meaning-split or re-glossed (报道 → 报道_report_v/_n),
    // which strands progress under a now-dead key. The Library looks words up by
    // their *current* id, so an orphaned key is invisible there even though it
    // still counts toward the raw studied total. The v3→v4 migration repairs this
    // once, but only for saves below v4 — anything already at v9 never re-ran it.
    // reconcileSrsIds is a pure, idempotent remap; persist only when it actually
    // moved a key so we don't rewrite the save on every launch.
    const reconciledSrs = reconcileSrsIds(data.srsMap);
    const reconcileChanged =
      Object.keys(data.srsMap).some(k => !(k in reconciledSrs)) ||
      Object.keys(reconciledSrs).length !== Object.keys(data.srsMap).length;
    if (reconcileChanged) {
      data.srsMap = reconciledSrs;
      shouldPersistNormalized = true;
    }
    // Heal any corrupt/exploded per-skill intervals so a runaway nextReview can
    // never render as a garbage countdown (e.g. "In 2032836337029475 d"). Runs on
    // every load; idempotent and progress-preserving (see healSrsIntervals).
    if (healSrsIntervals(data.srsMap)) {
      shouldPersistNormalized = true;
    }
    if (!data.stats) data.stats = defaultStats();
    if (!data.chatStats) data.chatStats = { messagesExchanged: 0, sessionsStarted: 0 };
    if (!data.grammarMap) data.grammarMap = {};
    // Additive, back-compatible default (no version bump): legacy blobs written
    // before mock exams shipped simply gain an empty history in-memory, matching
    // how stats/chatStats/grammarMap default above.
    if (!Array.isArray(data.mockExams)) data.mockExams = [];
    // Characters map: fold cloud/local save stamps into device localStorage so
    // the Characters tab matches the account, not just this browser.
    // An empty SRS save must not re-paint another occupant's ledgers / tale
    // unlocks onto this device (new Google login on localhost).
    const emptySrs = !data.srsMap || Object.keys(data.srsMap).length === 0;
    const untouchedMeanings = emptySrs || !srsMapHasMeaningEvidence(data.srsMap);
    if (untouchedMeanings) {
      const { map, removed } = scrubGhostSrsEntries(data.srsMap);
      if (removed) {
        data.srsMap = map;
        shouldPersistNormalized = true;
      }
      if (data.charLedger) delete data.charLedger;
      if (data.meaningOverrides) delete data.meaningOverrides;
      if (data.sideProgress) data.sideProgress = stripMuseumFromSideProgress(data.sideProgress);
      try { clearOrphanMuseumStores(); } catch { /* */ }
    } else {
      if (data.charLedger) {
        try { hydrateCharLedgerFromSave(data); } catch { /* ignore */ }
      }
      if (data.meaningOverrides) {
        try { hydrateMeaningOverridesFromSave(data); } catch { /* ignore */ }
      }
      if (data.sideProgress) {
        try { hydrateSideProgress(data.sideProgress); } catch { /* ignore */ }
      }
    }
    // Kill poison "838 cards / Dragon today" after every cloud hydrate.
    try {
      import('./streak.js').then((s) => s.repairDailyWordProgress?.()).catch(() => {});
    } catch { /* */ }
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

// Drop ONE local save blob. `deleteCloud` defaults to FALSE: this used to
// default to true, so any caller that wrote `clearSave()` for a purely local
// purpose (dev-data reset, adopting a guest slate, dropping a foreign save) also
// silently destroyed the signed-in user's cloud progress. Cloud-side removal is
// now server-owned — clear-progress writes an epoch-stamped tombstone and
// account deletion purges the doc via the Admin SDK (api/account.js
// op=delete-data) — and firestore.rules denies client deletes of saves/{uid}
// outright, so the flag exists only for legacy call sites.
export const clearSave = ({ key = getActiveSaveKey(), deleteCloud = false } = {}) => {
  localStorage.removeItem(key);
  if (typeof window !== 'undefined' && window.dispatchEvent) {
    window.dispatchEvent(new CustomEvent(LOCAL_SAVE_UPDATED_EVENT, { detail: { key, cleared: true } }));
  }
  if (deleteCloud && auth.currentUser) {
    deleteCloudSave(auth.currentUser.uid).catch(e => console.warn('Cloud delete failed:', e));
  }
};

// ── Daily streak ──────────────────────────────────────────────
// The streak lives in src/utils/streak.js (getStreak / updateStreak), which
// keys days off LOCAL time and stores per-account scoped keys.
//
// A second, unused implementation used to sit here (loadDailyStreak /
// touchDailyStreak on a `hanzi_daily_streak` key). It had no callers and was
// wrong in two ways worth remembering if anyone is tempted to reinstate it: it
// derived the day from `toISOString()` (UTC), so a 01:00 local session in
// UTC+2 recorded the PREVIOUS day, and it wrote an unscoped key, so streaks
// would have crossed accounts on a shared device. progressReset.js still lists
// `hanzi_daily_streak` so the retired key is cleared on old installs.

// ── Additive helpers used by the minimal UI (MinimalApp cloud-merge flow) ──
// Pure functions ported from the minimal-UI branch; layered on top of the
// production save model above without changing saveGame/loadGame.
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

export const mergeSrsEntry = (rawA, rawB) => {
  if (!rawA) return toMultiEntry(rawB);
  if (!rawB) return toMultiEntry(rawA);
  // Legacy v6 flat entries are upgraded to the multi shape BEFORE merging rather
  // than being passed through wholesale. Returning a flat card here used to put
  // it straight into the live srsMap (the v6→v7 migration runs on the stored
  // blob and is gated on version < 7, so it never re-runs on merge output), and
  // every `card[skill]?.…` predicate then reported the word as never seen.
  const a = toMultiEntry(rawA);
  const b = toMultiEntry(rawB);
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
  // `introduced` (taught in study) is sticky — once either side has taught the word,
  // the merge must keep it so the teach card never re-fires. A plain "primary wins"
  // would let a stale snapshot un-teach a known word.
  if (a.introduced === true || b.introduced === true) merged.introduced = true;
  // `everCorrect` (ever answered correctly) is sticky for the same reason: it backs
  // the monotonic "studied" funnel and the Tea House gate, which must never go
  // backward. A plain "primary wins" would let a stale snapshot un-set it after a
  // lapse zeroed the live reps on the newer side, dropping a count the user already saw.
  if (a.everCorrect === true || b.everCorrect === true) merged.everCorrect = true;
  // confusedWith: union, keeping the higher miss-count per confusable id.
  const cw = {};
  for (const src of [a.confusedWith || {}, b.confusedWith || {}]) {
    for (const [k, v] of Object.entries(src)) cw[k] = Math.max(cw[k] || 0, v);
  }
  merged.confusedWith = cw;
  const knowledgeEvidence = mergeKnowledgeEvidence(a.knowledgeEvidence, b.knowledgeEvidence);
  if (knowledgeEvidence) merged.knowledgeEvidence = knowledgeEvidence;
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

// Union Yun's durable facts across two saves (e.g. phone + laptop), so her memory
// of the learner follows them everywhere. Case/space-insensitive dedup, newest-
// wins, capped to match yunMemory's own cap. Cloud facts first, then any local-
// only ones appended — keeping the most recent MAX_YUN_FACTS.
const MAX_YUN_FACTS = 60;
export const unionYunFacts = (a, b) => {
  const norm = (s) => String(s).trim().toLowerCase().replace(/\s+/g, ' ');
  const out = [];
  const seen = new Set();
  for (const f of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) {
    const fact = String(f || '').trim();
    if (!fact) continue;
    const n = norm(fact);
    if (seen.has(n)) continue;
    seen.add(n);
    out.push(fact);
  }
  return out.slice(-MAX_YUN_FACTS);
};

// Union two HSK-goal history maps (phone + laptop each snapshot the day's stable
// counts under a YYYY-MM-DD key). Two devices can hold a snapshot for the same
// date; picking one whole side would drop the other's days AND lose the higher
// stable count on a shared date. So we merge per date, and per level keep the
// MAX stable (progress only ever climbs) and MAX total. normalizeHskGoalHistory
// drops malformed keys/entries. Empty → {} (matches upsertHskGoalHistory seed).
const unionHskGoalHistory = (a, b) => {
  const ah = normalizeHskGoalHistory(a);
  const bh = normalizeHskGoalHistory(b);
  const out = {};
  for (const dateKey of new Set([...Object.keys(ah), ...Object.keys(bh)])) {
    const ea = ah[dateKey];
    const eb = bh[dateKey];
    if (!ea) { out[dateKey] = eb; continue; }
    if (!eb) { out[dateKey] = ea; continue; }
    out[dateKey] = {
      stable: {
        1: Math.max(ea.stable[1] || 0, eb.stable[1] || 0),
        2: Math.max(ea.stable[2] || 0, eb.stable[2] || 0),
        3: Math.max(ea.stable[3] || 0, eb.stable[3] || 0),
      },
      total: {
        1: Math.max(ea.total[1] || 0, eb.total[1] || 0),
        2: Math.max(ea.total[2] || 0, eb.total[2] || 0),
        3: Math.max(ea.total[3] || 0, eb.total[3] || 0),
      },
    };
  }
  return out;
};

// ── Mock-exam result history ────────────────────────────────────────────────
// A completed HSK mock-exam sitting (see src/minimal/mockExam.js `scoreExam`)
// yields a result blob { level, dateISO, seed, sections, scaledTotal, scaledMax,
// passed, durationSec }. We keep a bounded, most-recent history of them ON the
// synced game save (under `mockExams`) so a learner's practice-exam record
// follows them across devices via the existing cloud sync — exactly like
// yunFacts / hskGoalHistory. A sitting's identity is (dateISO, seed, level): the
// same seed re-sat on another day is a different sitting, and one clock instant
// can't host two different seeds. The union merges by that key so neither
// device's sittings are dropped, then keeps only the MAX_MOCK_EXAMS most recent.
export const MAX_MOCK_EXAMS = 20;

const mockExamKey = (r) => `${r?.dateISO || ''}|${r?.seed ?? ''}|${r?.level ?? ''}`;

// Drop anything that isn't a plausible result blob (must at least carry the
// dateISO the identity + recency ordering key on).
const normalizeMockExams = (list) => (Array.isArray(list)
  ? list.filter((r) => r && typeof r === 'object' && r.dateISO)
  : []);

// Keep only the MAX_MOCK_EXAMS most recent by dateISO (ISO-8601 strings sort
// lexicographically by time), oldest dropped first.
export const capMockExams = (list) => normalizeMockExams(list)
  .slice()
  .sort((a, b) => String(a.dateISO).localeCompare(String(b.dateISO)))
  .slice(-MAX_MOCK_EXAMS);

// Union two devices' mock-exam histories: dedup by (dateISO, seed, level) with
// last-seen winning a same-key collision, then cap to the most-recent window.
// Mirrors unionYunFacts (dedup + cap) rather than a whole-side winner, so a
// sitting present on only one device is never lost on a cloud↔local merge.
export const unionMockExams = (a, b) => {
  const byKey = new Map();
  for (const r of [...normalizeMockExams(a), ...normalizeMockExams(b)]) {
    byKey.set(mockExamKey(r), r);
  }
  return capMockExams([...byKey.values()]);
};

// Append one sitting to the synced history (deduped + capped) and persist it.
// Rides the game save's cloud sync exactly like yunMemory.writeFacts: saveGame
// preserves every other field and pushes to Firestore when signed in. The mock
// exam is gated behind substantial study, so a save always exists by the time
// this runs; the `?? {}` fallbacks only guard the degenerate no-save case.
export const saveMockExamResult = (result) => {
  if (!result || typeof result !== 'object' || !result.dateISO) return null;
  const existing = readLocalSaveData();
  const nextList = unionMockExams(existing?.mockExams, [result]);
  return saveGame(existing?.srsMap || {}, undefined, undefined, { mockExams: nextList });
};

// The fresh-start blob a clear-progress tombstone resolves to: everything a
// brand-new account starts with, stamped with the tombstone's epoch so it keeps
// out-fencing stale blobs when persisted or uploaded.
export const emptyBaselineFromTombstone = (tomb) => ({
  version: SAVE_VERSION,
  srsMap: {},
  stats: defaultStats(),
  chatStats: { messagesExchanged: 0, sessionsStarted: 0 },
  grammarMap: {},
  hskLevels: null,
  firstSmartTrainingCompleted: false,
  mockExams: [],
  // Explicit empty so a post-clear merge does not re-hydrate a stale device ledger.
  charLedger: { version: 1, chars: {}, prefs: { filter: 'all', range: 'all' } },
  meaningOverrides: { version: 1, meanings: {}, prefs: { showOverrides: true } },
  sideProgress: {},
  progressEpoch: getSaveEpoch(tomb),
  timestamp: Math.max(Number(tomb?.clearedAt) || 0, Number(tomb?.timestamp) || 0) || Date.now(),
});

// Union two save blobs into one (then reconcile orphaned ids — fixes stale keys
// in cloud saves that were already at v9 and so never re-ran reconcileSrsIds).
export const mergeSaves = (local, cloud) => {
  // Tombstone fast-path: a clear-progress tombstone KILLS any blob stamped
  // below its epoch (pre-wipe residue) — the union below would resurrect it.
  // A blob stamped AT/ABOVE the tombstone's epoch is post-clear study and
  // falls through to the normal union (where the tombstone's empty srsMap
  // contributes nothing), so studying right after a clear is never lost.
  if (isProgressTombstone(cloud) && isSaveStaleForEpoch(local, getSaveEpoch(cloud))) {
    return emptyBaselineFromTombstone(cloud);
  }
  if (isProgressTombstone(local) && isSaveStaleForEpoch(cloud, getSaveEpoch(local))) {
    return emptyBaselineFromTombstone(local);
  }
  const srsMap = reconcileSrsIds(mergeSrsMaps(local?.srsMap, cloud?.srsMap));
  const localLevels = Array.isArray(local?.hskLevels) ? local.hskLevels : [];
  const cloudLevels = Array.isArray(cloud?.hskLevels) ? cloud.hskLevels : [];
  const unionLevels = [...new Set([...localLevels, ...cloudLevels])].sort();
  // Explicit Settings/onboarding choice wins when either side stamped a time.
  // Otherwise keep the furthest saved focus so a stale device cannot quietly
  // push the learner back to HSK 1.
  const localFocusAt = Number(local?.hskFocusSetAt) || 0;
  const cloudFocusAt = Number(cloud?.hskFocusSetAt) || 0;
  const focusCandidates = [local?.hskFocusLevel, cloud?.hskFocusLevel]
    .map(Number)
    .filter((level) => [1, 2, 3].includes(level));
  const newerFocus = localFocusAt || cloudFocusAt
    ? (localFocusAt >= cloudFocusAt ? local?.hskFocusLevel : cloud?.hskFocusLevel)
    : null;
  const hskFocusLevel = [1, 2, 3].includes(Number(newerFocus))
    ? Number(newerFocus)
    : (focusCandidates.length ? Math.max(...focusCandidates) : null);
  const hskFocusSetAt = Math.max(localFocusAt, cloudFocusAt) || null;
  const yunFacts = unionYunFacts(local?.yunFacts, cloud?.yunFacts);
  const hskGoalHistory = unionHskGoalHistory(local?.hskGoalHistory, cloud?.hskGoalHistory);
  const mockExams = unionMockExams(local?.mockExams, cloud?.mockExams);
  // Characters map: merge per-glyph status (manual marks + drill stamps).
  let charLedger = mergeCharLedgers(local?.charLedger, cloud?.charLedger);
  if (charLedger && !Object.keys(charLedger.chars || {}).length) charLedger = null;
  let meaningOverrides = mergeMeaningOverrides(local?.meaningOverrides, cloud?.meaningOverrides);
  if (meaningOverrides && !Object.keys(meaningOverrides.meanings || {}).length) {
    // Keep prefs-only ledgers (e.g. showOverrides: false) so the toggle syncs.
    if (meaningOverrides.prefs?.showOverrides !== false) meaningOverrides = null;
  }
  // Learning side stores (phonetics, blooms, belts, path, tales, …).
  const sideProgress = mergeSideProgress(local?.sideProgress, cloud?.sideProgress);
  // Lifetime daily-rank records: take the better form and more 龙 days, keep the
  // more recent lastDragonDate so a same-day re-count stays stable across devices.
  const lr = local?.rankRecords || {};
  const cr = cloud?.rankRecords || {};
  const bestIndex = Math.max(
    Number.isFinite(lr.bestIndex) ? lr.bestIndex : -1,
    Number.isFinite(cr.bestIndex) ? cr.bestIndex : -1,
  );
  const dragonDays = Math.max(
    Number.isFinite(lr.dragonDays) ? lr.dragonDays : 0,
    Number.isFinite(cr.dragonDays) ? cr.dragonDays : 0,
  );
  const lastDragonDate = [lr.lastDragonDate, cr.lastDragonDate]
    .filter((d) => typeof d === 'string' && d)
    .sort()
    .pop() || null;
  const rankRecords = (bestIndex >= 0 || dragonDays > 0)
    ? { bestIndex, dragonDays, lastDragonDate }
    : null;
  return {
    version: SAVE_VERSION,
    srsMap,
    stats: mergeCounters(local?.stats, cloud?.stats),
    chatStats: mergeCounters(local?.chatStats, cloud?.chatStats),
    grammarMap: { ...(cloud?.grammarMap || {}), ...(local?.grammarMap || {}) },
    hskLevels: unionLevels.length ? unionLevels : (local?.hskLevels || cloud?.hskLevels || null),
    ...(hskFocusLevel ? { hskFocusLevel } : {}),
    ...(hskFocusSetAt ? { hskFocusSetAt } : {}),
    // firstSmartTrainingCompleted is a monotonic "ever done a smart session"
    // flag — sticky like introduced/everCorrect. If either device has it, keep
    // it so a merge-reload never re-locks a feature the learner already unlocked.
    firstSmartTrainingCompleted:
      local?.firstSmartTrainingCompleted === true || cloud?.firstSmartTrainingCompleted === true,
    // hskGoalHistory: per-date, per-level MAX union so neither device's progress
    // forecast points are dropped (see unionHskGoalHistory).
    ...(Object.keys(hskGoalHistory).length ? { hskGoalHistory } : {}),
    ...(yunFacts.length ? { yunFacts } : {}),
    // mockExams: union of both devices' sittings, deduped by (dateISO,seed,level)
    // and capped to the most-recent window (see unionMockExams). Conditionally
    // spread so a legacy/never-sat merge stays byte-clean (no empty array).
    ...(mockExams.length ? { mockExams } : {}),
    ...(rankRecords ? { rankRecords } : {}),
    // Characters map ledger — union of both devices' glyph marks.
    ...(charLedger ? { charLedger } : {}),
    ...(meaningOverrides ? { meaningOverrides } : {}),
    // Side progress bag — union of both devices' learning meta.
    ...(sideProgressHasData(sideProgress) ? { sideProgress } : {}),
    // The merge carries the HIGHER epoch stamp — a union of post-clear data is
    // itself post-clear data (0 when neither side ever cleared).
    progressEpoch: Math.max(getSaveEpoch(local), getSaveEpoch(cloud)),
    timestamp: Math.max(local?.timestamp || 0, cloud?.timestamp || 0),
  };
};

// Epoch-aware wrapper around mergeSaves for the sign-in cloud↔local merge: gates
// BOTH sides against the account's progress epoch before unioning, so a blob
// written before the last account-wide clear can never leak back in. The
// effective epoch is the max of the profile's cached value and both blobs'
// stamps — a tombstone (or a post-clear save) fetched from the cloud carries
// the truth even if the users/{uid} profile listener hasn't delivered it yet.
// Returns { merged, effectiveEpoch, localStale } so the caller can (a) cache the
// epoch and (b) wipe local residue keys when its blob was dropped.
export const mergeSavesRespectingEpoch = (local, cloud, epoch = 0) => {
  const effectiveEpoch = Math.max(Number(epoch) || 0, getSaveEpoch(local), getSaveEpoch(cloud));
  const localStale = !!local && isSaveStaleForEpoch(local, effectiveEpoch);
  const cloudStale = !!cloud && (isProgressTombstone(cloud) || isSaveStaleForEpoch(cloud, effectiveEpoch));
  const merged = mergeSaves(localStale ? null : local, cloudStale ? null : cloud);
  if (effectiveEpoch > 0) {
    merged.progressEpoch = Math.max(getSaveEpoch(merged), effectiveEpoch);
  }
  return { merged, effectiveEpoch, localStale };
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

// True when a parsed local save belongs to a *different* signed-in account than
// `uid` — another person's leftover on a shared device. Such a save must never
// be merged into or uploaded to `uid`'s cloud. A null/absent owner is a guest
// (unowned) save and stays adoptable; a matching owner is the user's own copy.
export const isForeignSave = (local, uid) =>
  !!(local && local.ownerUid && local.ownerUid !== uid);
