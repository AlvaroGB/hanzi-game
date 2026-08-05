// ============================================================
// CLEAR-ALL-PROGRESS FLOW (signed-in) — shared by every clear button
// ============================================================
// The one sequence both the minimal Settings "Clear all progress" and the
// legacy MainMenu "Erase & Reset" run for a SIGNED-IN user, so the two can
// never drift apart:
//
//   1. Block saveGame's cloud pushes (a stray auto-save mid-clear must not
//      race the tombstone).
//   2. Server: bump users/{uid}.progressEpoch and replace saves/{uid} with an
//      epoch-stamped tombstone (api/account.js op=clear-progress). This is
//      what makes the clear ACCOUNT-WIDE: other devices learn of it via their
//      profile listener and wipe themselves; any that don't (offline, closed)
//      get their stale blobs fenced out by the epoch gates on merge/upload
//      and by the Firestore rules.
//   3. Cache the new epoch so anything that runs before the caller's reload
//      already stamps/gates against it.
//   4. Wipe every local progress key (SRS, streak/daily, drills, tales,
//      blooms, grammar, Tea House memory — see progressReset.js).
//
// On server failure: restore normal syncing and THROW without wiping local —
// the caller surfaces the error and the user keeps their data to retry. Never
// a false "success" that a refresh would undo.
//
// The caller reloads on success; the cloud-push guard intentionally stays set
// until then (reload resets module state).
//
// Guests have no cloud account to coordinate — their path stays plain
// clearAllProgress() at the call site.
// Two extra safety steps wrap the sequence now, after a wipe destroyed a real
// account's history: a FORCED local snapshot before the server call (IndexedDB,
// untouched by every localStorage wipe below — see saveSnapshots.js), and a
// `progress_cleared` telemetry event recording where the clear came from. The
// server takes its own copy inside the clear transaction
// (saveBackups/{uid}_{epoch}, restorable via /api/account/restore-progress), so
// after this change a clear is recoverable both locally and server-side.
import { auth, clearProgressServer, logEvent } from '../firebase';
import { setCachedProgressEpoch } from './progressEpoch.js';
import { destructiveContext } from './progressGuard.js';
import { clearAllProgress } from './progressReset.js';
import { getActiveSaveKey, readLocalSaveData, setCloudLoadInProgress } from './saveLoad.js';
import { takeProgressSnapshot } from './saveSnapshots.js';

export async function clearAllProgressSignedIn() {
  setCloudLoadInProgress(true); // block saveGame's cloud writes until reload
  const uid = auth?.currentUser?.uid ?? null;
  const saveKey = getActiveSaveKey();
  // Best-effort, and awaited on purpose: the whole point is that it lands BEFORE
  // anything is destroyed. Zero-studied saves are skipped by policy.
  try {
    await takeProgressSnapshot({
      save: readLocalSaveData({ key: saveKey }),
      scope: saveKey,
      ownerUid: uid,
      reason: 'pre-clear',
      force: true,
    });
  } catch { /* snapshotting must never block the user's own clear */ }
  try { logEvent?.('progress_cleared', { ...destructiveContext(), uid: uid || null }); } catch { /* */ }
  let result;
  try {
    result = await clearProgressServer();
  } catch (e) {
    setCloudLoadInProgress(false); // failed — resume normal sync, keep local data
    throw e;
  }
  setCachedProgressEpoch(result?.progressEpoch);
  try { clearAllProgress(); } catch { /* best-effort local wipe */ }
  return result;
}
