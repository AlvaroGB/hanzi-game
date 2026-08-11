/* eslint-env node */
// Consolidated account endpoint. Vercel's Hobby plan caps a deployment at 12
// Serverless Functions, so bootstrap, delete-data, clear-progress and the
// progress-backup ops all share one dispatcher. vercel.json rewrites preserve
// the original public paths:
//   /api/account/bootstrap         -> /api/account?op=bootstrap
//   /api/account/delete-data       -> /api/account?op=delete-data
//   /api/account/clear-progress    -> /api/account?op=clear-progress
//   /api/account/restore-progress  -> /api/account?op=restore-progress
//   /api/account/progress-backups  -> /api/account?op=list-progress-backups
//   /api/account/feedback          -> /api/account?op=feedback
import { requireUser } from './_lib/auth.js';
import { adminDb } from './_lib/firebaseAdmin.js';
import { buildBrevoAttributes, ensureUserProfileServer } from './_lib/access.js';
import { sendJson, assertMethod, readJson } from './_lib/http.js';
import {
  SAVE_BACKUPS_COLLECTION,
  backupDocId,
  countStudiedMeanings,
  pickBackup,
  saveHasStudiedProgress,
  stampRestoredSave,
  summarizeBackup,
} from './_lib/saveBackups.js';
import {
  deleteSaveShards,
  hydrateStoredSave,
  readStoredBackup,
  readStoredSave,
  shardRefsForSave,
  writeShardedBackup,
  writeShardedSave,
} from './_lib/shardedSaves.js';
import { syncBrevoProfile, sendLifecycleEmail } from './_lib/lifecycle.js';
import { upsertBrevoContact, sendRawEmail } from './_lib/brevo.js';
import { ACCESS_STATUSES, MARKETING_CONSENT_STATUSES } from '../src/utils/access.js';
// Dependency-free version constant (saveLoad.js itself pulls in the CLIENT
// Firebase SDK + vocab data, which must never load inside a serverless fn).
import { SAVE_VERSION } from '../src/utils/saveVersion.js';

const FEEDBACK_MAX_LEN = 2000;

/** Optional auth — feedback accepts guests; signed-in users attach identity. */
async function tryUser(req) {
  try {
    return await requireUser(req);
  } catch {
    return null;
  }
}

function clampStr(v, max) {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s) return null;
  return s.slice(0, max);
}

/**
 * In-app feedback: store in Firestore + email the owner (Brevo).
 * No new serverless function — lives on the existing account dispatcher.
 */
async function handleFeedback(req, res) {
  try {
    const body = await readJson(req);
    const text = clampStr(body?.text, FEEDBACK_MAX_LEN);
    if (!text || text.length < 2) {
      return sendJson(res, 400, { error: 'Please write a short message.' });
    }

    const auth = await tryUser(req);
    const uid = auth?.userRecord?.uid || clampStr(body?.uid, 128) || null;
    const email = auth?.userRecord?.email
      || clampStr(body?.email, 200)
      || null;
    const displayName = auth?.userRecord?.displayName
      || clampStr(body?.displayName, 120)
      || (uid ? 'signed-in' : 'guest');

    const locIn = body?.location && typeof body.location === 'object' ? body.location : {};
    const cardIndex = Number.isFinite(Number(locIn.cardIndex)) ? Number(locIn.cardIndex) : null;
    const poolSize = Number.isFinite(Number(locIn.poolSize)) ? Number(locIn.poolSize) : null;
    const location = {
      tab: clampStr(locIn.tab, 40),
      session: clampStr(locIn.session, 40),
      mode: clampStr(locIn.mode, 40),
      drillLabel: clampStr(locIn.drillLabel, 80),
      wordId: clampStr(locIn.wordId, 80),
      wordHanzi: clampStr(locIn.wordHanzi, 40),
      wordEnglish: clampStr(locIn.wordEnglish, 200),
      wordPinyin: clampStr(locIn.wordPinyin, 80),
      cardIndex,
      poolSize,
      revealed: typeof locIn.revealed === 'boolean' ? locIn.revealed : null,
      teach: typeof locIn.teach === 'boolean' ? locIn.teach : null,
      path: clampStr(locIn.path, 200),
      href: clampStr(locIn.href, 400),
      screen: clampStr(locIn.screen, 80),
    };

    const doc = {
      text,
      uid,
      email,
      displayName,
      identity: {
        uid,
        email,
        displayName,
        guest: !uid,
      },
      location,
      platform: clampStr(body?.platform, 20),
      appVersion: clampStr(body?.appVersion, 40) || 'unknown',
      userAgent: clampStr(body?.userAgent, 300),
      source: clampStr(body?.source, 40) || 'app',
      createdAt: Date.now(),
    };

    const ref = await adminDb.collection('feedback').add(doc);

    // Notify owner — email and/or webhook. Silent no-ops when unconfigured.
    const notifyTo = process.env.FEEDBACK_NOTIFY_EMAIL
      || process.env.ADMIN_NOTIFY_EMAIL
      || 'alvaro.mieres@gmail.com';
    const cardLine = location.wordHanzi
      ? [
          location.wordHanzi,
          location.wordPinyin,
          location.wordEnglish ? `“${location.wordEnglish}”` : null,
          cardIndex && poolSize ? `(card ${cardIndex}/${poolSize})` : null,
        ].filter(Boolean).join(' ')
      : null;
    const where = [
      location.session,
      location.tab,
      location.drillLabel || location.mode,
      cardLine,
      location.screen,
    ].filter(Boolean).join(' · ') || location.path || location.href || 'app';
    const who = email || displayName || uid || 'guest';
    const subject = `[Hanzi feedback] ${who} — ${where}`.slice(0, 180);
    const canReply = Boolean(email);
    const textBody = [
      `From: ${displayName}${email ? ` <${email}>` : ''}`,
      `UID: ${uid || '—'}`,
      canReply
        ? 'Reply to this email to message the learner (Reply-To is their address).'
        : 'Guest / no email on file — replying to this mail will NOT reach them.',
      `Where: ${where}`,
      location.href ? `URL: ${location.href}` : null,
      location.drillLabel || location.mode
        ? `Drill: ${location.drillLabel || location.mode}${location.mode && location.drillLabel ? ` (${location.mode})` : ''}`
        : null,
      cardLine ? `Card: ${cardLine}` : null,
      location.wordId ? `Word id: ${location.wordId}` : null,
      location.revealed != null ? `Revealed: ${location.revealed ? 'yes' : 'no'}${location.teach ? ' · teach card' : ''}` : null,
      `Platform: ${doc.platform || '—'} · build ${doc.appVersion}`,
      '',
      text,
      '',
      `Doc: feedback/${ref.id}`,
    ].filter((line) => line != null).join('\n');

    await sendRawEmail({
      to: notifyTo,
      subject,
      text: textBody,
      // Only set Reply-To when we have a real learner address — otherwise
      // Gmail would "reply" to yourself / the noreply sender.
      replyTo: canReply ? email : undefined,
      tags: ['feedback'],
    }).catch((err) => {
      console.warn('Feedback notify email failed:', err?.message || err);
    });

    const webhook = process.env.FEEDBACK_WEBHOOK_URL;
    if (webhook) {
      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `*Hanzi feedback* from ${who}\n*Where:* ${where}\n${text}`,
          feedback: { id: ref.id, ...doc },
        }),
      }).catch((err) => {
        console.warn('Feedback webhook failed:', err?.message || err);
      });
    }

    sendJson(res, 200, { ok: true, id: ref.id });
  } catch (error) {
    console.error('/api/account/feedback failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Could not send feedback' });
  }
}

function parseListIds(rawValue) {
  return String(rawValue || '')
    .split(',')
    .map((value) => Number(value.trim()))
    .filter(Boolean);
}

async function handleBootstrap(req, res) {
  try {
    const { userRecord } = await requireUser(req);
    const preferredLanguage = req.body?.preferredLanguage || 'en';
    const { profile, created, ref } = await ensureUserProfileServer({
      uid: userRecord.uid,
      email: userRecord.email || null,
      displayName: userRecord.displayName || null,
      preferredLanguage,
    });

    const listIds = parseListIds(process.env.BREVO_LIST_APP_USERS);
    if (profile.email) {
      await syncBrevoProfile({
        email: profile.email,
        profile,
        listIds,
        attributes: buildBrevoAttributes(profile),
      }).catch((err) => {
        console.warn('Brevo bootstrap sync failed:', err.message);
      });
    }

    if ((created || !profile.lifecycleFlags?.trial_welcome) && profile.email && profile.accessStatus === ACCESS_STATUSES.TRIALING) {
      await sendLifecycleEmail({
        uid: userRecord.uid,
        email: profile.email,
        displayName: profile.displayName,
        kind: 'trial_welcome',
        params: {
          firstName: profile.displayName?.split(' ')[0] || '',
          language: preferredLanguage,
          marketingStatus: profile.marketingConsent?.status || MARKETING_CONSENT_STATUSES.UNKNOWN,
          trialEndsAt: profile.trialEndsAt || '',
        },
      }).catch((err) => {
        console.warn('Trial welcome email failed:', err.message);
      });
    }

    await ref.set({ lastActiveAt: Date.now() }, { merge: true });
    sendJson(res, 200, { ok: true, profile });
  } catch (error) {
    console.error('/api/account/bootstrap failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Bootstrap failed' });
  }
}

// Every doc in saveBackups that belongs to `uid`. Kept small (one per clear)
// and read without an orderBy so no composite index is required — callers sort
// in memory via sortBackupsNewestFirst / pickBackup.
async function fetchBackupsForUid(uid, { includeSave = false } = {}) {
  const snap = await adminDb
    .collection(SAVE_BACKUPS_COLLECTION)
    .where('uid', '==', uid)
    .limit(50)
    .get();
  const entries = snap.docs.map((doc) => {
    const data = doc.data() || {};
    // Defence in depth: the docId prefix AND the stored uid must both match, so
    // a mis-keyed doc can never be handed to the wrong account.
    if (data.uid !== uid) return null;
    return { id: doc.id, ref: doc.ref, data };
  }).filter(Boolean);
  if (!includeSave) return entries.map(({ id, data }) => summarizeBackup(id, data));
  return Promise.all(entries.map(async ({ id, ref, data }) => ({
    id,
    ...(await readStoredBackup(ref, data)),
  })));
}

// Firestore does not cascade a parent-document delete into subcollections.
// Keep permanent account deletion complete for both live saves and backups.
async function deleteStoredSaveTree(saveRef) {
  const refs = [saveRef, ...shardRefsForSave(saveRef)];
  for (let start = 0; start < refs.length; start += 400) {
    const batch = adminDb.batch();
    refs.slice(start, start + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

async function handleDeleteData(req, res) {
  try {
    const { userRecord, userRef, userProfile } = await requireUser(req);

    // Cloud progress deletion is SERVER-side (Admin SDK): firestore.rules now
    // denies client deletes of saves/{uid} so no browser-side bug or automated
    // session can wipe an account's progress. Permanent erasure therefore has
    // to happen here — including the pre-clear backups, which would otherwise
    // outlive the account they belong to.
    await deleteStoredSaveTree(adminDb.collection('saves').doc(userRecord.uid)).catch((err) => {
      console.warn('Cloud save delete failed:', err.message);
    });
    try {
      const backupDocs = await adminDb.collection(SAVE_BACKUPS_COLLECTION)
        .where('uid', '==', userRecord.uid).limit(50).get();
      await Promise.all(backupDocs.docs.map((backup) => deleteStoredSaveTree(backup.ref).catch(() => {})));
    } catch (err) {
      console.warn('Save-backup purge failed:', err.message);
    }

    if (userProfile?.email || userRecord.email) {
      await upsertBrevoContact({
        email: userProfile?.email || userRecord.email,
        emailBlacklisted: true,
      }).catch((err) => {
        console.warn('Brevo suppression during account delete failed:', err.message);
      });
    }

    await userRef.set({
      marketingConsent: {
        ...(userProfile?.marketingConsent || {}),
        status: MARKETING_CONSENT_STATUSES.UNSUBSCRIBED,
      },
    }, { merge: true });

    sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error('/api/account/delete-data failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Delete sync failed' });
  }
}

// ── Clear all progress (account-wide) ────────────────────────────────────────
// The global "clear all progress" primitive. Wiping only localStorage + deleting
// saves/{uid} (the old flow) was resurrectable: another device still holding the
// pre-wipe blob re-uploaded it on its next sync, and because saveGame always
// stamps a fresh timestamp, the stale blob won every "newer wins" merge. The fix
// is a server-owned monotonic counter:
//
//   1. users/{uid}.progressEpoch += 1 (server-only field; clients can't forge it)
//   2. saves/{uid} is REPLACED with a tombstone — an empty save carrying
//      `_tombstone: true` + the new epoch — rather than deleted, so the doc
//      itself keeps out-fencing stale writes (Firestore rules reject any client
//      write whose progressEpoch is below the stored one).
//
// Clients stamp every save blob with the epoch it was written under and discard
// any blob stamped below the account's current epoch (see
// src/utils/progressEpoch.js). Devices learn of the clear through their
// users/{uid} profile listener and wipe their own local keys.
//
// Deliberately untouched: entitlements/billing, class memberships, the auth
// account, and Brevo — this clears LEARNING PROGRESS, not the account.
function tombstonePayload(progressEpoch, clearedAt) {
  return {
    _tombstone: true,
    progressEpoch,
    clearedAt,
    version: SAVE_VERSION,
    srsMap: {},
    stats: { gamesPlayed: 0, timePlayed: 0 },
    grammarMap: {},
    hskLevels: null,
    timestamp: clearedAt,
  };
}

async function handleClearProgress(req, res) {
  try {
    const { userRecord, userRef } = await requireUser(req);
    const saveRef = adminDb.collection('saves').doc(userRecord.uid);
    const clearedAt = Date.now();
    // Transaction: read the CURRENT epoch inside it so two devices clearing at
    // once still produce two distinct, strictly-increasing epochs. The doomed
    // save is copied to saveBackups/{uid}_{nextEpoch} in the SAME transaction,
    // so a clear can never destroy study history without first preserving it
    // (see api/_lib/saveBackups.js + op=restore-progress).
    const { nextEpoch, backedUp } = await adminDb.runTransaction(async (tx) => {
      const refs = shardRefsForSave(saveRef);
      const snaps = await tx.getAll(userRef, saveRef, ...refs);
      const snap = snaps[0];
      const current = Number(snap.data()?.progressEpoch) || 0;
      const next = current + 1;
      const saveSnap = snaps[1];
      const existingSave = saveSnap.exists ? hydrateStoredSave(saveSnap.data(), snaps.slice(2)) : null;
      let wroteBackup = false;
      if (saveHasStudiedProgress(existingSave)) {
        const backupRef = adminDb.collection(SAVE_BACKUPS_COLLECTION).doc(backupDocId(userRecord.uid, next));
        writeShardedBackup(tx, backupRef, {
          uid: userRecord.uid,
          epoch: next,
          clearedAt,
          reason: 'clear-progress',
          save: existingSave,
        });
        wroteBackup = true;
      }
      tx.set(userRef, { progressEpoch: next, progressClearedAt: clearedAt }, { merge: true });
      tx.set(saveRef, tombstonePayload(next, clearedAt)); // full replace, not merge
      deleteSaveShards(tx, saveRef);
      return { nextEpoch: next, backedUp: wroteBackup };
    });
    sendJson(res, 200, { ok: true, progressEpoch: nextEpoch, clearedAt, backedUp });
  } catch (error) {
    console.error('/api/account/clear-progress failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Clear progress failed' });
  }
}

// ── Restore a pre-clear backup ───────────────────────────────────────────────
// Owner-only undo for "clear all progress". Body: { epoch? } — omit it to
// restore the most recent backup. The blob is re-stamped with the account's
// CURRENT progressEpoch (never lowered) so it lands ABOVE the tombstone's fence
// instead of being dropped as pre-clear residue by the very gates that made the
// clear stick. The Admin SDK bypasses firestore.rules, which is why this write
// is allowed to replace a tombstone at all.
async function handleRestoreProgress(req, res) {
  try {
    const { userRecord, userRef } = await requireUser(req);
    const body = await readJson(req).catch(() => ({}));
    const backups = await fetchBackupsForUid(userRecord.uid, { includeSave: true });
    const backup = pickBackup(backups, body?.epoch);
    if (!backup) {
      return sendJson(res, 404, { error: 'No progress backup found for this account' });
    }
    if (!saveHasStudiedProgress(backup.save)) {
      return sendJson(res, 409, { error: 'That backup holds no study progress' });
    }
    const profileSnap = await userRef.get();
    const currentEpoch = Number(profileSnap.data()?.progressEpoch) || 0;
    const restored = stampRestoredSave(backup.save, currentEpoch);

    // Union with whatever is live when it isn't a tombstone — clear → study a
    // few words → undo must not discard the post-clear study. A tombstone
    // contributes nothing, so a plain set is fine there.
    const saveRef = adminDb.collection('saves').doc(userRecord.uid);
    const live = await readStoredSave(saveRef);
    let toWrite = restored;
    if (live && !live._tombstone && saveHasStudiedProgress(live)) {
      // Lightweight server-side union: prefer richer cards (higher lastSeen /
      // nested lastSeen). Avoid importing client saveLoad.js into the function.
      const union = { ...restored, srsMap: { ...(restored.srsMap || {}) } };
      for (const [id, card] of Object.entries(live.srsMap || {})) {
        if (!union.srsMap[id]) {
          union.srsMap[id] = card;
          continue;
        }
        const a = union.srsMap[id];
        const aSeen = Number(a?.lastSeen) || 0;
        const bSeen = Number(card?.lastSeen) || 0;
        if (bSeen > aSeen) union.srsMap[id] = card;
      }
      union.studiedHighWater = Math.max(
        Number(union.studiedHighWater) || 0,
        countStudiedMeanings(union.srsMap),
        countStudiedMeanings(live.srsMap),
      );
      toWrite = union;
    }

    const batch = adminDb.batch();
    writeShardedSave(batch, saveRef, toWrite);
    await batch.commit();
    sendJson(res, 200, {
      ok: true,
      restoredFromEpoch: backup.epoch,
      progressEpoch: toWrite.progressEpoch,
      studied: countStudiedMeanings(toWrite.srsMap),
    });
  } catch (error) {
    console.error('/api/account/restore-progress failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Restore progress failed' });
  }
}

// Summaries only (never the blobs) so the owner can see what is recoverable and
// pick an epoch to restore.
async function handleListProgressBackups(req, res) {
  try {
    const { userRecord } = await requireUser(req);
    const backups = await fetchBackupsForUid(userRecord.uid);
    sendJson(res, 200, { ok: true, backups: backups.sort((a, b) => b.epoch - a.epoch) });
  } catch (error) {
    console.error('/api/account/progress-backups failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'List backups failed' });
  }
}

export default async function handler(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

  const op = (req.query?.op || 'bootstrap').toString();
  if (op === 'delete-data') return handleDeleteData(req, res);
  if (op === 'clear-progress') return handleClearProgress(req, res);
  if (op === 'restore-progress') return handleRestoreProgress(req, res);
  if (op === 'list-progress-backups') return handleListProgressBackups(req, res);
  if (op === 'feedback') return handleFeedback(req, res);
  if (op === 'bootstrap') return handleBootstrap(req, res);
  return sendJson(res, 404, { error: 'Unknown account operation' });
}
