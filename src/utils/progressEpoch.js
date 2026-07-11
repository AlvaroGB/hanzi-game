// ============================================================
// PROGRESS EPOCH — the account-wide "clear all progress" fence
// ============================================================
// Why timestamps can't be the wipe marker: saveGame always stamps
// `timestamp: Date.now()`, so a device re-uploading a STALE pre-wipe blob gives
// it a fresh timestamp and it wins every "newer wins" comparison — silently
// resurrecting progress the user just cleared account-wide.
//
// The fix is a server-owned monotonic counter, `users/{uid}.progressEpoch`
// (absent = 0), incremented by /api/account/clear-progress on every clear. The
// same clear replaces saves/{uid} with a TOMBSTONE (an empty save carrying
// `_tombstone: true` + the new epoch). Every client save blob is stamped with
// the epoch it was written under; any blob stamped BELOW the account's current
// epoch is pre-wipe residue and must be discarded, never merged or re-uploaded.
//
// This module is the client-side cache of that counter plus the tiny pure
// predicates every gate shares (saveLoad merge gates, MinimalApp's cloud-merge
// effect, the legacy HanziSamurai bootstrap). Dependency-free on purpose.
//
// Guests have no cloud account, no epoch, and stay device-local: their cached
// epoch is always 0, which turns every gate here into a no-op.

let _cachedEpoch = 0;

// Cache the account's current epoch (from the users/{uid} profile listener, the
// clear-progress response, or a fetched save blob's stamp). MONOTONIC: the
// server only ever increments the epoch, so a lower value is by definition
// stale info — never let it roll the cache back mid-session.
export const setCachedProgressEpoch = (n) => {
  const v = Number(n) || 0;
  if (v > _cachedEpoch) _cachedEpoch = v;
  return _cachedEpoch;
};

export const getCachedProgressEpoch = () => _cachedEpoch;

// Sign-out / account switch: the next account must not inherit this one's
// epoch (their own profile listener re-seeds it). Also used by tests.
export const resetCachedProgressEpoch = () => { _cachedEpoch = 0; };

// The epoch a save blob was written under. Absent/malformed → 0, which makes
// every pre-feature save read as "written before any clear".
export const getSaveEpoch = (save) => Number(save?.progressEpoch) || 0;

// Is this blob pre-wipe residue? (Callers null-check `save` themselves when
// "no save at all" should not count as stale.)
export const isSaveStaleForEpoch = (save, epoch = getCachedProgressEpoch()) =>
  getSaveEpoch(save) < (Number(epoch) || 0);

// The empty cloud marker the clear endpoint writes in place of saves/{uid}.
// Kept as a real doc (not a delete) so its epoch keeps out-fencing stale
// re-uploads — a deleted doc can't say "everything below epoch N is dead".
export const isProgressTombstone = (save) =>
  !!save?._tombstone && getSaveEpoch(save) > 0;
