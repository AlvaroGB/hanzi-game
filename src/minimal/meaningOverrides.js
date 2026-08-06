// ── Meaning overrides: manual shelf status without mutating SRS ─────────────
// Parallel to charLedger: right-click cycle writes here; Study always reads
// srsMap. A prefs flag lets the learner hide overrides and see study-derived
// shelf colours / chips only.

import { isStudied, isWordMastered, isWordSeen, everStudied, isWordForgotten } from './data.js';

export const MEANING_OVERRIDES_KEY = 'hanzi_meaning_overrides';
const VERSION = 1;

/** Cycle / override statuses (To refresh stays study-derived only). */
export const MEANING_STATUSES = ['unseen', 'seen', 'learning', 'mastered'];

const STATUS_RANK = { unseen: 0, seen: 1, learning: 2, mastered: 3 };

function freshLedger() {
  return {
    version: VERSION,
    meanings: {},
    prefs: { showOverrides: true },
  };
}

/** Normalize a raw blob into a ledger shape (or null if unusable). */
export function normalizeMeaningOverrides(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.version != null && raw.version !== VERSION) return null;
  const meanings = {};
  const src = raw.meanings && typeof raw.meanings === 'object' && !Array.isArray(raw.meanings)
    ? raw.meanings
    : {};
  for (const [id, entry] of Object.entries(src)) {
    if (!entry || typeof entry !== 'object') continue;
    if (!MEANING_STATUSES.includes(entry.status)) continue;
    meanings[id] = {
      status: entry.status,
      updatedAt: Number(entry.updatedAt) || 0,
    };
  }
  const prefsIn = raw.prefs && typeof raw.prefs === 'object' ? raw.prefs : {};
  return {
    version: VERSION,
    meanings,
    prefs: {
      showOverrides: prefsIn.showOverrides !== false,
    },
  };
}

export function readMeaningOverrides() {
  try {
    const o = JSON.parse(localStorage.getItem(MEANING_OVERRIDES_KEY));
    return normalizeMeaningOverrides(o) || freshLedger();
  } catch {
    return freshLedger();
  }
}

function writeLocalOnly(led) {
  try {
    localStorage.setItem(MEANING_OVERRIDES_KEY, JSON.stringify(led));
  } catch { /* storage unavailable */ }
}

let _cloudSyncTimer = null;
function scheduleCloudSync(led) {
  if (typeof window === 'undefined') return;
  try {
    if (_cloudSyncTimer) clearTimeout(_cloudSyncTimer);
  } catch { /* */ }
  _cloudSyncTimer = setTimeout(() => {
    _cloudSyncTimer = null;
    import('../utils/saveLoad.js').then(({ saveGame, readLocalSaveData }) => {
      try {
        const existing = readLocalSaveData() || {};
        saveGame(existing.srsMap || {}, undefined, undefined, {
          meaningOverrides: normalizeMeaningOverrides(led) || led,
        });
      } catch { /* ignore */ }
    }).catch(() => {});
  }, 500);
}

function writeLedger(led) {
  writeLocalOnly(led);
  scheduleCloudSync(led);
  try {
    window.dispatchEvent(new CustomEvent('hanzi-meaning-overrides-updated'));
  } catch { /* */ }
}

/**
 * Merge two meaning-override ledgers for cloud↔local sync.
 * Per id: higher status rank wins; then newer updatedAt.
 */
export function mergeMeaningOverrides(a, b) {
  const A = normalizeMeaningOverrides(a) || freshLedger();
  const B = normalizeMeaningOverrides(b) || freshLedger();
  const out = {
    version: VERSION,
    meanings: {},
    prefs: { ...A.prefs, ...B.prefs },
  };
  const keys = new Set([...Object.keys(A.meanings), ...Object.keys(B.meanings)]);
  for (const id of keys) {
    const x = A.meanings[id];
    const y = B.meanings[id];
    if (!x) { out.meanings[id] = { ...y }; continue; }
    if (!y) { out.meanings[id] = { ...x }; continue; }
    const rx = STATUS_RANK[x.status] ?? 0;
    const ry = STATUS_RANK[y.status] ?? 0;
    if (rx !== ry) {
      out.meanings[id] = { ...(rx > ry ? x : y) };
      continue;
    }
    out.meanings[id] = { ...((x.updatedAt || 0) >= (y.updatedAt || 0) ? x : y) };
  }
  return out;
}

/** Hydrate device localStorage from a save blob's `meaningOverrides`. */
export function hydrateMeaningOverridesFromSave(saveOrLedger) {
  const incoming = normalizeMeaningOverrides(saveOrLedger?.meaningOverrides ?? saveOrLedger);
  if (!incoming) return readMeaningOverrides();
  const local = readMeaningOverrides();
  const merged = mergeMeaningOverrides(local, incoming);
  writeLocalOnly(merged);
  return merged;
}

export function getShowMeaningOverrides() {
  return readMeaningOverrides().prefs.showOverrides !== false;
}

export function setShowMeaningOverrides(on) {
  const led = readMeaningOverrides();
  led.prefs.showOverrides = !!on;
  writeLedger(led);
  return led.prefs.showOverrides;
}

/** Study-derived shelf status (no override). Refresh collapses to `seen` for cycle. */
export function derivedMeaningStatus(card) {
  if (!isWordSeen(card)) return 'unseen';
  if (isWordMastered(card)) return 'mastered';
  if (everStudied(card) && isStudied(card)) return 'learning';
  return 'seen'; // soft Seen or To refresh
}

/**
 * Effective inventory status for the Meanings shelf.
 * @returns {'unseen'|'seen'|'learning'|'mastered'}
 */
export function effectiveMeaningStatus(vocabId, card, {
  useOverrides = getShowMeaningOverrides(),
  ledger = null,
} = {}) {
  if (useOverrides) {
    const led = ledger || readMeaningOverrides();
    const entry = led.meanings?.[vocabId];
    if (entry && MEANING_STATUSES.includes(entry.status)) return entry.status;
  }
  return derivedMeaningStatus(card);
}

/**
 * Chip / group key for Library filters.
 * @returns {'undiscovered'|'new'|'learning'|'refresh'|'mastered'}
 */
export function meaningShelfFilterKey(vocabId, card, opts = {}) {
  const useOverrides = opts.useOverrides ?? getShowMeaningOverrides();
  if (useOverrides) {
    const led = opts.ledger || readMeaningOverrides();
    const entry = led.meanings?.[vocabId];
    if (entry) {
      if (entry.status === 'unseen') return 'undiscovered';
      if (entry.status === 'seen') return 'new';
      if (entry.status === 'learning') return 'learning';
      if (entry.status === 'mastered') return 'mastered';
    }
  }
  // Derived partition (includes To refresh).
  if (!isWordSeen(card)) return 'undiscovered';
  if (isWordMastered(card)) return 'mastered';
  if (everStudied(card) && isStudied(card)) return 'learning';
  if (isWordForgotten(card)) return 'refresh';
  return 'new';
}

/** Whether the shelf treats this meaning as discovered (Seen+). */
export function meaningShelfSeen(vocabId, card, opts = {}) {
  return meaningShelfFilterKey(vocabId, card, opts) !== 'undiscovered';
}

export function setMeaningOverride(vocabId, status) {
  if (!vocabId) return null;
  if (!MEANING_STATUSES.includes(status)) {
    return clearMeaningOverride(vocabId) ? 'unseen' : null;
  }
  const led = readMeaningOverrides();
  led.meanings[vocabId] = { status, updatedAt: Date.now() };
  writeLedger(led);
  return status;
}

export function clearMeaningOverride(vocabId) {
  if (!vocabId) return false;
  const led = readMeaningOverrides();
  if (!led.meanings[vocabId]) return false;
  delete led.meanings[vocabId];
  writeLedger(led);
  return true;
}

/**
 * Right-click cycle: Not yet → Seen → Learning → Mastered → Not yet.
 * Writes overrides only; never mutates srsMap.
 * If the next step matches study-derived status, clear the override.
 * @returns {string} next status
 */
export function cycleMeaningOverride(vocabId, card) {
  if (!vocabId) return null;
  const cur = effectiveMeaningStatus(vocabId, card, { useOverrides: true });
  const order = MEANING_STATUSES;
  const next = order[(order.indexOf(cur) + 1) % order.length];
  const derived = derivedMeaningStatus(card);
  if (next === derived) {
    clearMeaningOverride(vocabId);
  } else {
    setMeaningOverride(vocabId, next);
  }
  return next;
}

/** Map effective status → inventory colour key. */
export function meaningStatusToInventory(status) {
  if (status === 'mastered') return 'trained';
  if (status === 'learning') return 'learning';
  if (status === 'seen') return 'exposed';
  return 'unseen';
}

export function clearMeaningOverridesLocal() {
  try { localStorage.removeItem(MEANING_OVERRIDES_KEY); } catch { /* */ }
}
