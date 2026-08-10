// ============================================================
// PROGRESS BACKUP / RESTORE (device file)
// ============================================================
// "Clear all progress" is irreversible by design — the epoch fence in
// progressEpoch.js exists precisely so a wiped account can never be resurrected
// from a stale blob. That makes a file the learner holds themselves the only
// safety net available before the wipe, and the only undo after it.
//
// A backup carries the save blob plus the two side stores that ride it
// (charLedger, sideProgress) and the identity fields a restore must respect
// (ownerUid, progressEpoch).
//
// Restore MERGES (mergeSaves union), never replaces: importing an old backup
// can only add words back, never drop progress made since. The result is
// re-stamped with the account's CURRENT epoch — that re-stamp is what lets a
// backup taken *before* a clear pass the fence it would otherwise fail, and it
// only ever happens because the user explicitly picked the file.

import {
  readLocalSaveData,
  normalizeLoadedSaveData,
  mergeSaves,
  saveGame,
  loadGame,
} from './saveLoad.js';
import { getCachedProgressEpoch, getSaveEpoch } from './progressEpoch.js';
import { CHAR_LEDGER_KEY, hydrateCharLedgerFromSave } from '../minimal/charLedger.js';
import {
  MEANING_OVERRIDES_KEY,
  hydrateMeaningOverridesFromSave,
} from '../minimal/meaningOverrides.js';
import { collectSideProgress, hydrateSideProgress } from './progressSideStores.js';

export const BACKUP_KIND = 'hanzi-progress-backup';
export const BACKUP_FORMAT = 1;

// Post-clear breadcrumb: "you cleared N words, restore <file> to undo". NOT a
// progress key, so clearAllProgress leaves it alone — which is the whole point,
// it has to survive the wipe it describes.
const RESET_HINT_KEY = 'hanzi_progress_reset_hint';

const readJson = (key) => {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
};

const pad2 = (n) => String(n).padStart(2, '0');

export function backupFileName(date = new Date()) {
  return `hanzi-progress-${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}.json`;
}

// What the learner would lose: every meaning ever answered correctly
// (everCorrect, the monotonic funnel marker) or ever put in front of them
// (lastSeen). Deliberately the WIDER of the two — a stake number should never
// undersell the wipe.
export function countStudiedWords(srsMap) {
  if (!srsMap || typeof srsMap !== 'object') return 0;
  let n = 0;
  for (const card of Object.values(srsMap)) {
    if (!card || typeof card !== 'object') continue;
    if (card.everCorrect === true || (Number(card.lastSeen) || 0) > 0) n += 1;
  }
  return n;
}

export function buildProgressBackup({ uid = null } = {}) {
  let save = null;
  try { save = loadGame() || readLocalSaveData(); } catch { save = null; }
  let sideProgress = null;
  try { sideProgress = collectSideProgress(); } catch { sideProgress = null; }
  return {
    kind: BACKUP_KIND,
    format: BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    ownerUid: uid || save?.ownerUid || null,
    progressEpoch: Math.max(getSaveEpoch(save), getCachedProgressEpoch()),
    studiedWords: countStudiedWords(save?.srsMap),
    save,
    charLedger: readJson(CHAR_LEDGER_KEY),
    meaningOverrides: readJson(MEANING_OVERRIDES_KEY),
    sideProgress,
  };
}

// Write the backup to the user's downloads via a Blob URL. Returns the file
// name so the caller can name it back to them (and stash it in the reset hint).
export function downloadProgressBackup({ uid = null, now = new Date() } = {}) {
  const backup = buildProgressBackup({ uid });
  const fileName = backupFileName(now);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch { /* ignore */ } }, 4000);
  return { fileName, studiedWords: backup.studiedWords };
}

// Accepts either a wrapper written by buildProgressBackup or a bare save blob
// (someone pasting saves/{uid} out of the console). Throws user-facing messages
// — the Settings card renders them verbatim.
export function normalizeProgressBackup(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error("That file doesn't look like a Hanzi Samurai backup.");
  }
  const wrapped = raw.kind === BACKUP_KIND || !!raw.save;
  const save = wrapped ? raw.save : raw;
  if (!save || typeof save !== 'object' || !save.srsMap || typeof save.srsMap !== 'object') {
    throw new Error("That file doesn't look like a Hanzi Samurai backup.");
  }
  return {
    save,
    charLedger: (wrapped ? raw.charLedger : null) || save.charLedger || null,
    meaningOverrides: (wrapped ? raw.meaningOverrides : null) || save.meaningOverrides || null,
    sideProgress: (wrapped ? raw.sideProgress : null) || save.sideProgress || null,
    ownerUid: (wrapped ? raw.ownerUid : null) || save.ownerUid || null,
    progressEpoch: (wrapped ? Number(raw.progressEpoch) || 0 : 0) || getSaveEpoch(save),
    exportedAt: (wrapped ? raw.exportedAt : null) || null,
    studiedWords: countStudiedWords(save.srsMap),
  };
}

export function parseProgressBackup(text) {
  let raw;
  try {
    raw = JSON.parse(String(text));
  } catch {
    throw new Error("That file isn't valid JSON. Pick a hanzi-progress-….json backup.");
  }
  return normalizeProgressBackup(raw);
}

// A backup stamped with someone else's uid must never be folded into this
// account — on a shared device that would hand one learner another's words.
// Guests count as "no owner": an owned backup needs its account signed in.
export function backupOwnerMismatch(backup, uid = null) {
  return !!(backup?.ownerUid && backup.ownerUid !== uid);
}

export function importProgressBackup(backup, { uid = null } = {}) {
  const parsed = backup?.save ? backup : normalizeProgressBackup(backup);
  if (backupOwnerMismatch(parsed, uid)) {
    throw new Error(uid
      ? 'That backup belongs to a different account. Sign in with that account to restore it.'
      : 'That backup belongs to a signed-in account. Sign in with it first, then restore.');
  }

  const incoming = normalizeLoadedSaveData(parsed.save) || parsed.save;
  const local = readLocalSaveData();
  const before = countStudiedWords(local?.srsMap);
  const merged = mergeSaves(local, incoming);
  merged.progressEpoch = Math.max(getSaveEpoch(merged), getCachedProgressEpoch());

  // Side stores go to localStorage FIRST: saveGame re-collects charLedger and
  // sideProgress off the device when it writes, so hydrating afterwards would
  // be immediately overwritten by the pre-import values.
  if (parsed.charLedger) {
    try { hydrateCharLedgerFromSave({ charLedger: parsed.charLedger }); } catch { /* ignore */ }
  }
  if (parsed.meaningOverrides) {
    try { hydrateMeaningOverridesFromSave({ meaningOverrides: parsed.meaningOverrides }); } catch { /* ignore */ }
  }
  if (parsed.sideProgress) {
    try { hydrateSideProgress(parsed.sideProgress); } catch { /* ignore */ }
  }

  const saved = saveGame(merged.srsMap, merged.stats, merged.hskLevels, {
    ...(uid ? { ownerUid: uid } : {}),
    chatStats: merged.chatStats,
    grammarMap: merged.grammarMap,
    hskGoalHistory: merged.hskGoalHistory,
    ...(merged.hskFocusLevel ? { hskFocusLevel: merged.hskFocusLevel } : {}),
    ...(merged.yunFacts ? { yunFacts: merged.yunFacts } : {}),
    ...(merged.mockExams ? { mockExams: merged.mockExams } : {}),
    ...(merged.rankRecords ? { rankRecords: merged.rankRecords } : {}),
    firstSmartTrainingCompleted: merged.firstSmartTrainingCompleted,
    progressEpoch: merged.progressEpoch,
  });

  const total = countStudiedWords(saved?.srsMap);
  return { total, added: Math.max(0, total - before), fromBackup: parsed.studiedWords };
}

export function writeResetHint({ file = null, words = 0 } = {}) {
  try {
    localStorage.setItem(RESET_HINT_KEY, JSON.stringify({ at: Date.now(), file, words }));
  } catch { /* storage full / disabled */ }
}

export function readResetHint() {
  const hint = readJson(RESET_HINT_KEY);
  return hint && typeof hint === 'object' && !Array.isArray(hint) ? hint : null;
}

export function clearResetHint() {
  try { localStorage.removeItem(RESET_HINT_KEY); } catch { /* ignore */ }
}
