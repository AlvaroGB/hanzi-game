/* eslint-env node */
// Server-side companion to src/utils/cloudSaveShards.js.  The browser and the
// account-recovery route must agree on every shard id: clear/restore is a
// learner-data safety feature, not best-effort cleanup.
import {
  CLOUD_SAVE_SHARDS,
  hydrateSaveFromCloudShards,
  isShardedSaveManifest,
  shardId,
  shardRevKey,
  splitSaveForCloud,
  SHARD_REVS_KEY,
  REV_STAMP_KEY,
} from '../../src/utils/cloudSaveShards.js';
import { countStudiedMeanings } from './saveBackups.js';

export const shardRefsForSave = (saveRef) => (
  CLOUD_SAVE_SHARDS.flatMap((descriptor) => (
    Array.from(
      { length: descriptor.count },
      (_, index) => saveRef.collection(descriptor.collection).doc(shardId(index)),
    )
  ))
);

const shardGroupsFromSnapshots = (snaps) => {
  let offset = 0;
  const groups = {};
  for (const descriptor of CLOUD_SAVE_SHARDS) {
    groups[descriptor.collection] = snaps
      .slice(offset, offset + descriptor.count)
      .map((snap) => (snap.exists ? (snap.data()?.entries || {}) : {}));
    offset += descriptor.count;
  }
  return groups;
};

export const hydrateStoredSave = (rootData, shardSnapshots = []) => {
  if (!rootData) return null;
  if (!isShardedSaveManifest(rootData)) return rootData;
  return hydrateSaveFromCloudShards(rootData, shardGroupsFromSnapshots(shardSnapshots));
};

export const readStoredSave = async (saveRef) => {
  const rootSnap = await saveRef.get();
  if (!rootSnap.exists) return null;
  const rootData = rootSnap.data();
  if (!isShardedSaveManifest(rootData)) return rootData;
  const snaps = await Promise.all(shardRefsForSave(saveRef).map((ref) => ref.get()));
  return hydrateStoredSave(rootData, snaps);
};

// Restore rewrites every shard, so it stamps every shard `rev` and the manifest's
// shardRevs/revStamp (see cloudSaveShards.js) — readers with a cache re-read them.
export const writeShardedSave = (writer, saveRef, save) => {
  const { manifest, shards } = splitSaveForCloud(save);
  const rev = Date.now();
  const shardRevs = {};
  for (const descriptor of CLOUD_SAVE_SHARDS) {
    for (let index = 0; index < descriptor.count; index += 1) {
      shardRevs[shardRevKey(descriptor.collection, index)] = rev;
    }
  }
  writer.set(saveRef, {
    ...manifest,
    [SHARD_REVS_KEY]: shardRevs,
    ...(manifest.timestamp !== undefined ? { [REV_STAMP_KEY]: manifest.timestamp } : {}),
  });
  for (const descriptor of CLOUD_SAVE_SHARDS) {
    for (let index = 0; index < descriptor.count; index += 1) {
      writer.set(
        saveRef.collection(descriptor.collection).doc(shardId(index)),
        { entries: shards[descriptor.collection][index], rev },
      );
    }
  }
};

export const deleteSaveShards = (writer, saveRef) => {
  for (const ref of shardRefsForSave(saveRef)) writer.delete(ref);
};

// Backup metadata stays on a small root document while its learner maps use the
// same shard layout. A 50x account can therefore still be safely recoverable.
export const buildShardedBackup = ({ uid, epoch, clearedAt, reason = 'clear-progress', save }) => {
  const { manifest } = splitSaveForCloud(save);
  return {
    uid,
    epoch: Number(epoch) || 0,
    clearedAt: Number(clearedAt) || 0,
    reason,
    studied: countStudiedMeanings(save?.srsMap),
    save: manifest,
  };
};

export const isShardedBackup = (backup) => isShardedSaveManifest(backup?.save);

export const writeShardedBackup = (writer, backupRef, args) => {
  const backup = buildShardedBackup(args);
  const { shards } = splitSaveForCloud(args.save);
  writer.set(backupRef, backup);
  for (const descriptor of CLOUD_SAVE_SHARDS) {
    for (let index = 0; index < descriptor.count; index += 1) {
      writer.set(
        backupRef.collection(descriptor.collection).doc(shardId(index)),
        { entries: shards[descriptor.collection][index] },
      );
    }
  }
  return backup;
};

export const readStoredBackup = async (backupRef, backupData = null) => {
  const rootData = backupData || (await backupRef.get()).data();
  if (!rootData) return null;
  if (!isShardedBackup(rootData)) return rootData;
  const snaps = await Promise.all(shardRefsForSave(backupRef).map((ref) => ref.get()));
  return { ...rootData, save: hydrateStoredSave(rootData.save, snaps) };
};
