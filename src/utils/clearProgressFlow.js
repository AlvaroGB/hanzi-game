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
import { clearProgressServer } from '../firebase';
import { setCachedProgressEpoch } from './progressEpoch.js';
import { clearAllProgress } from './progressReset.js';
import { setCloudLoadInProgress } from './saveLoad.js';

export async function clearAllProgressSignedIn() {
  setCloudLoadInProgress(true); // block saveGame's cloud writes until reload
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
