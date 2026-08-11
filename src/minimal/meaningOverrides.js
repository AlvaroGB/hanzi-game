// ── Meaning overrides: manual domain status without mutating SRS ─────────────
// Parallel to charLedger: right-click cycle writes here; Study grades always
// read srsMap.
//
// Mental model (shared inventory colours across Characters / Sounds / Meanings):
//   Grey / Orange / Blue / Green = domain claim on that map.
//   Meanings green = official SRS-proven "Learned". Manual marks can express
//   Seen / Learning, but never certify knowledge. Green therefore means the
//   same trustworthy thing in the shelf, Today, and HSK completion.

import { isStudied, isWordLearned, isWordSeen, everStudied, isWordForgotten } from './data.js';

export const MEANING_OVERRIDES_KEY = 'hanzi_meaning_overrides';
const VERSION = 2;

/** Cycle / override statuses (To refresh stays study-derived only). */
export const MEANING_STATUSES = ['unseen', 'seen', 'learning'];

const STATUS_RANK = { unseen: 0, seen: 1, learning: 2 };

/** Legacy manual green marks become an honest manual Learning state. */
function coerceStatus(status) {
  if (status === 'mastered' || status === 'learned') return 'learning';
  return status;
}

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
  if (raw.version != null && raw.version !== 1 && raw.version !== VERSION) return null;
  const meanings = {};
  const src = raw.meanings && typeof raw.meanings === 'object' && !Array.isArray(raw.meanings)
    ? raw.meanings
    : {};
  for (const [id, entry] of Object.entries(src)) {
    if (!entry || typeof entry !== 'object') continue;
    const status = coerceStatus(entry.status);
    if (!MEANING_STATUSES.includes(status)) continue;
    meanings[id] = {
      status,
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
  if (isWordLearned(card)) return 'learned';
  if (everStudied(card) && isStudied(card)) return 'learning';
  return 'seen'; // soft Seen or To refresh
}

/**
 * Effective inventory status for the Meanings shelf.
 * @returns {'unseen'|'seen'|'learning'|'learned'}
 */
export function effectiveMeaningStatus(vocabId, card, {
  useOverrides = getShowMeaningOverrides(),
  ledger = null,
} = {}) {
  // Study evidence always wins over an annotation. A manual old “Not yet” must
  // not paint a genuinely mastered meaning grey or make HSK truth opaque.
  if (isWordLearned(card)) return 'learned';
  if (useOverrides) {
    const led = ledger || readMeaningOverrides();
    const entry = led.meanings?.[vocabId];
    if (entry && MEANING_STATUSES.includes(entry.status)) return entry.status;
  }
  return derivedMeaningStatus(card);
}

/**
 * Chip / group key for Library filters.
 * @returns {'undiscovered'|'new'|'learning'|'refresh'|'learned'}
 */
export function meaningShelfFilterKey(vocabId, card, opts = {}) {
  if (isWordLearned(card)) return 'learned';
  const useOverrides = opts.useOverrides ?? getShowMeaningOverrides();
  if (useOverrides) {
    const led = opts.ledger || readMeaningOverrides();
    const entry = led.meanings?.[vocabId];
    if (entry) {
      if (entry.status === 'unseen') return 'undiscovered';
      if (entry.status === 'seen') return 'new';
      if (entry.status === 'learning') return 'learning';
    }
  }
  // Derived partition (includes To refresh).
  if (!isWordSeen(card)) return 'undiscovered';
  if (isWordLearned(card)) return 'learned';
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
  const next = coerceStatus(status);
  if (!MEANING_STATUSES.includes(next)) {
    return clearMeaningOverride(vocabId) ? 'unseen' : null;
  }
  const led = readMeaningOverrides();
  led.meanings[vocabId] = { status: next, updatedAt: Date.now() };
  writeLedger(led);
  return next;
}

export function clearMeaningOverride(vocabId) {
  if (!vocabId) return false;
  const led = readMeaningOverrides();
  if (!led.meanings[vocabId]) return false;
  delete led.meanings[vocabId];
  writeLedger(led);
  return true;
}

/** Drop every manual status mark (prefs kept). Returns { removed }. */
export function clearAllMeaningOverrides() {
  const led = readMeaningOverrides();
  const removed = Object.keys(led.meanings).length;
  if (removed === 0) return { removed: 0 };
  led.meanings = {};
  writeLedger(led);
  return { removed };
}

export function countMeaningOverrides() {
  return Object.keys(readMeaningOverrides().meanings).length;
}

/** Raw override status for an id, or null when none. */
export function getMeaningOverrideStatus(vocabId, ledger = null) {
  if (!vocabId) return null;
  const led = ledger || readMeaningOverrides();
  const entry = led.meanings?.[vocabId];
  if (!entry) return null;
  const status = coerceStatus(entry.status);
  if (!MEANING_STATUSES.includes(status)) return null;
  return status;
}

/**
 * Progress-layer Learned: study-earned only (`isWordLearned`).
 * Manual shelf "Learned" never inflates or demotes Progress / HSK mastery.
 * Independent of the shelf "show marks" display toggle.
 */
export function isProgressMastered(vocabId, card, _ledger = null) {
  void vocabId;
  void _ledger;
  return isWordLearned(card);
}

/** Progress-layer discovery: manual Seen / Learning is valid exposure. */
export function isProgressSeen(vocabId, card, ledger = null) {
  const ov = getMeaningOverrideStatus(vocabId, ledger);
  if (ov === 'unseen') return false;
  if (ov === 'seen' || ov === 'learning') return true;
  return isWordSeen(card);
}

/** Manual inventory marks never impersonate a successful study rep. */
export function isProgressEverStudied(_vocabId, card, _ledger = null) {
  void _vocabId;
  void _ledger;
  return everStudied(card);
}

/** Union of srsMap ids and override ids (for counting progress without SRS stubs). */
export function progressMeaningIds(srsMap, ledger = null) {
  const led = ledger || readMeaningOverrides();
  return new Set([
    ...Object.keys(srsMap || {}),
    ...Object.keys(led.meanings || {}),
  ]);
}

/**
 * Right-click cycle: Not yet → Seen → Learning → Not yet. It records study
 * intent only; SRS evidence is the sole route to official green.
 * @returns {string} next status
 */
export function cycleMeaningOverride(vocabId, card) {
  if (!vocabId) return null;
  if (isWordLearned(card)) return 'learned';
  const cur = getMeaningOverrideStatus(vocabId) || 'unseen';
  const order = MEANING_STATUSES;
  const next = order[(order.indexOf(cur) + 1) % order.length];
  if (next === 'unseen') {
    clearMeaningOverride(vocabId);
  } else {
    setMeaningOverride(vocabId, next);
  }
  return next;
}

/**
 * Label for the Meanings detail-popup button — the exact mirror of
 * charLearningActionLabel in Characters.jsx. The button names the outcome
 * ("Move to Learning") instead of describing the mechanism ("Cycle status"),
 * so the learner knows what one tap will do before making it.
 */
export function meaningLearningActionLabel(status) {
  return status === 'learning' ? 'Remove from Learning' : 'Move to Learning';
}

/**
 * Two-state Learning toggle for the Meanings detail popup — mirrors
 * cycleCharStatus: Learning ↔ Seen, and green is never created here.
 *
 * Distinct from cycleMeaningOverride (the tile hold / right-click gesture),
 * which still walks the full unseen → seen → learning ring for fast browsing.
 * A popup button is a deliberate, one-shot action, so it toggles the single
 * state its label promises rather than advancing an invisible ring.
 *
 * A meaning already Learned through Study is left untouched: effectiveMeaningStatus
 * returns 'learned' ahead of any override, so an annotation could not move it
 * anyway — the caller disables the button rather than offering a no-op.
 *
 * @returns {string} the resulting effective status
 */
export function toggleMeaningLearning(vocabId, card) {
  if (!vocabId) return null;
  if (isWordLearned(card)) return 'learned';
  const cur = effectiveMeaningStatus(vocabId, card);
  const next = cur === 'learning' ? 'seen' : 'learning';
  setMeaningOverride(vocabId, next);
  return next;
}

/** Map effective status → inventory colour key. */
export function meaningStatusToInventory(status) {
  if (status === 'learned') return 'trained';
  if (status === 'learning') return 'learning';
  if (status === 'seen') return 'exposed';
  return 'unseen';
}

export function clearMeaningOverridesLocal() {
  try { localStorage.removeItem(MEANING_OVERRIDES_KEY); } catch { /* */ }
}
