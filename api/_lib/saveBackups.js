/* eslint-env node */
// ── Pre-clear save backups ───────────────────────────────────────────────────
// "Clear all progress" replaces saves/{uid} with a tombstone (see
// api/account.js op=clear-progress). That is deliberately irreversible from the
// client's point of view — which is exactly how a whole account's study history
// was lost once. So before the tombstone lands, the server copies the doomed
// blob into `saveBackups/{uid}_{epoch}`, keyed by the epoch the clear is about
// to create. The collection is server-only (firestore.rules denies all client
// access) and readable back only through op=restore-progress /
// op=list-progress-backups, both owner-gated by the Firebase ID token.
//
// Everything here is pure so it can be unit-tested without firebase-admin
// (importing api/_lib/firebaseAdmin.js throws without service-account creds).
export const SAVE_BACKUPS_COLLECTION = 'saveBackups';

// One backup per (account, epoch): the epoch a clear produced identifies the
// blob that clear destroyed, and epochs are strictly increasing, so this id is
// naturally unique and idempotent under a retried clear. Auth uids never
// contain '_', so the prefix stays an unambiguous owner marker.
export const backupDocId = (uid, epoch) => `${uid}_${Number(epoch) || 0}`;

// Mirrors countStudiedMeanings in src/utils/saveLoad.js (an entry counts as
// studied once it has been seen at least once). Duplicated rather than imported
// because saveLoad.js pulls in the client Firebase SDK + the vocab bank, which
// must never load inside a serverless function.
// An entry counts as studied if top-level lastSeen>0 (legacy flat cards AND the
// modern multi-skill rollup) OR any nested skill track has lastSeen>0. Defensive
// on both shapes so a skill-only blob is never mistaken for empty and skipped
// from the pre-clear backup.
export const countStudiedMeanings = (srsMap) => {
  if (!srsMap || typeof srsMap !== 'object') return 0;
  let count = 0;
  for (const entry of Object.values(srsMap)) {
    if (!entry || typeof entry !== 'object') continue;
    if (Number(entry.lastSeen) > 0) { count += 1; continue; }
    const nested = Object.values(entry).some(
      (sk) => sk && typeof sk === 'object' && Number(sk.lastSeen) > 0,
    );
    if (nested) count += 1;
  }
  return count;
};

// Only blobs with real study history are worth backing up. A tombstone or an
// already-empty save carries nothing to restore, and writing it would let a
// double-clear shadow the real backup with an empty one.
export const saveHasStudiedProgress = (save) => (
  !!save && typeof save === 'object' && !save._tombstone && countStudiedMeanings(save.srsMap) > 0
);

export const buildBackupDoc = ({ uid, epoch, clearedAt, reason = 'clear-progress', save }) => ({
  uid,
  epoch: Number(epoch) || 0,
  clearedAt: Number(clearedAt) || 0,
  reason,
  studied: countStudiedMeanings(save?.srsMap),
  save,
});

// Re-stamp a backed-up blob for the account's CURRENT epoch. Never lower the
// epoch: the blob was written under an older one, and pushing it back at that
// stamp would be pre-clear residue by definition — the Firestore fence and
// every client merge gate would (correctly) drop it again. The restored blob
// carries a fresh timestamp so the "newer wins" side of a client merge adopts
// it, plus provenance fields for support/debugging.
export const stampRestoredSave = (save, currentEpoch, { restoredAt = Date.now() } = {}) => {
  const epoch = Math.max(Number(save?.progressEpoch) || 0, Number(currentEpoch) || 0);
  const next = { ...save };
  delete next._tombstone;
  delete next.clearedAt;
  next.progressEpoch = epoch;
  next.timestamp = restoredAt;
  next.restoredAt = restoredAt;
  next.restoredFromEpoch = Number(save?.progressEpoch) || 0;
  next.studiedHighWater = countStudiedMeanings(save?.srsMap);
  return next;
};

// Client-facing summary — never the blob itself (a save is large and the list
// call only needs to let the owner pick which snapshot to restore).
export const summarizeBackup = (docId, data) => ({
  id: docId,
  epoch: Number(data?.epoch) || 0,
  clearedAt: Number(data?.clearedAt) || 0,
  reason: data?.reason || null,
  studied: Number.isFinite(Number(data?.studied))
    ? Number(data.studied)
    : countStudiedMeanings(data?.save?.srsMap),
});

// Newest (highest epoch) first, so "restore" with no explicit epoch means
// "undo the most recent clear".
export const sortBackupsNewestFirst = (backups) => (
  [...(backups || [])].sort((a, b) => (Number(b?.epoch) || 0) - (Number(a?.epoch) || 0))
);

// The backup that op=restore-progress should use: an explicitly requested epoch
// when it exists, otherwise the newest. Returns null when nothing matches.
export const pickBackup = (backups, requestedEpoch) => {
  const sorted = sortBackupsNewestFirst(backups);
  const wanted = Number(requestedEpoch);
  if (Number.isFinite(wanted) && wanted > 0) {
    return sorted.find((b) => (Number(b?.epoch) || 0) === wanted) || null;
  }
  return sorted[0] || null;
};
