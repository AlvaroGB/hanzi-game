import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  collection,
  addDoc,
  query,
  where,
  getDocs,
  updateDoc,
  onSnapshot,
  increment,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  getDailyUsageDocId,
  normalizeAccessProfile,
} from './utils/access.js';
import { isStandaloneShell } from './utils/screenFade.js';
// Static import is safe: progressGuard only reaches back into this module via a
// lazy dynamic import (for logEvent), so there is no import cycle at load time.
import { assertDestructiveAllowed, mayWriteShardedSave } from './utils/progressGuard.js';
import {
  CLOUD_SAVE_SHARDS,
  hydrateSaveFromCloudShards,
  isShardedSaveManifest,
  shardId,
  splitSaveForCloud,
  computeShardEntryUpdates,
  sanitizeForFirestore,
} from './utils/cloudSaveShards.js';

// On production, authDomain is this page's host so Auth iframes are first-party
// (Brave). https://firebase.google.com/docs/auth/web/redirect-best-practices
function resolveAuthDomain() {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'duomian.app' || host === 'www.duomian.app') return host;
  }
  return import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: resolveAuthDomain(),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const hasFirebaseConfig = Object.values(firebaseConfig).every(Boolean);

let appInstance = null;
let authInstance = null;
let dbInstance = null;

if (hasFirebaseConfig) {
  try {
    appInstance = initializeApp(firebaseConfig);
    authInstance = getAuth(appInstance);
    dbInstance = getFirestore(appInstance);
  } catch (error) {
    console.warn('Firebase boot disabled:', error);
  }
} else {
  console.warn('Firebase boot skipped: missing Vite env vars.');
}

export const isFirebaseEnabled = Boolean(authInstance && dbInstance);
export const app = appInstance;
export const auth = authInstance ?? { currentUser: null };
export const db = dbInstance;

const googleProvider = new GoogleAuthProvider();

// SessionStorage flag set just before a redirect-based sign-in navigates away,
// so the app can show a "Finishing sign-in…" affordance when the redirect lands
// back on a cold page load. Read + cleared by the UI (see MinimalApp).
export const AUTH_REDIRECT_FLAG = 'hanzi_auth_redirecting';
const markRedirecting = () => {
  try { sessionStorage.setItem(AUTH_REDIRECT_FLAG, '1'); } catch { /* storage disabled */ }
};

// Handle redirect result on page load (mobile auth flow)
// Must be called early — resolving this unblocks onAuthStateChanged on some browsers.
// `redirectResultReady` lets the UI await the outcome (the returning user, or null
// when there was no pending redirect) so it can clear the "Finishing sign-in…"
// state and greet a fresh redirect sign-in. Resolves to null when Firebase is
// unconfigured, so callers can always await it safely.
let _resolveRedirect;
let _redirectResolved = false;
const resolveRedirectOnce = (value) => {
  if (_redirectResolved) return;
  _redirectResolved = true;
  try { _resolveRedirect?.(value); } catch { /* swallow */ }
  _resolveRedirect = null;
};
export const redirectResultReady = authInstance
  ? new Promise((resolve) => { _resolveRedirect = resolve; })
  : Promise.resolve(null);

if (authInstance) {
  // Race getRedirectResult with a ~5s timeout. Some Android shells/webviews
  // never resolve this promise; the timeout ensures the UI can proceed.
  const timeoutId = setTimeout(() => {
    console.warn('Redirect auth result did not resolve within 5s; proceeding without it.');
    resolveRedirectOnce(null);
  }, 5000);
  getRedirectResult(authInstance).then((result) => {
    if (result?.user) {
      console.debug('Redirect sign-in successful:', result.user.displayName);
    }
    resolveRedirectOnce(result?.user || null);
  }).catch((err) => {
    if (err.code !== 'auth/popup-closed-by-user') {
      console.warn('Redirect auth result error:', err.code, err.message);
    }
    resolveRedirectOnce(null);
  }).finally(() => {
    clearTimeout(timeoutId);
  });
}

const requireFirebase = (action = 'use sign-in') => {
  if (!isFirebaseEnabled) {
    throw new Error(`Firebase is unavailable, so the app cannot ${action} right now.`);
  }
};

// Always try popup first (works on all modern browsers including mobile).
// Only fall back to redirect if popup is explicitly blocked (e.g. TWA/webview).
// IMPORTANT: signInWithPopup MUST be called synchronously within the user
// gesture call stack.  Wrapping in async/await defers it to a microtask,
// causing browsers to silently block the popup with no error.
export const signInWithGoogle = () => {
  requireFirebase('sign in');
  // In installed shells (standalone/fullscreen/TWA), popups are unreliable — use redirect directly.
  if (isStandaloneShell()) {
    markRedirecting();
    return signInWithRedirect(authInstance, googleProvider);
  }
  // Call synchronously — returns a promise, but the popup opens NOW
  return signInWithPopup(authInstance, googleProvider).catch((err) => {
    if (
      err.code === 'auth/popup-blocked'
      || err.code === 'auth/cancelled-popup-request'
      || err.code === 'auth/operation-not-supported-in-this-environment'
    ) {
      console.warn('Popup auth unavailable, falling back to redirect');
      markRedirecting();
      return signInWithRedirect(authInstance, googleProvider);
    }
    throw err;
  });
};

export const signOutUser = () => (
  authInstance ? signOut(authInstance) : Promise.resolve()
);

export const onAuthChange = (callback) => {
  if (!authInstance) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(authInstance, callback);
};

// A complete save is still the API seen by the app, but Firestore persists its
// curriculum-sized maps as deterministic child documents. Keeping the transport
// boundary here makes the migration transparent to the merge/epoch safeguards.
const cloudSaveCache = new Map();
const cloudSaveQueues = new Map();

const sameJson = (a, b) => {
  try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
};

const ensureAuthToken = async (force = false) => {
  const user = authInstance?.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(force);
  } catch {
    return null;
  }
};

const isRetryableCloudError = (err) => {
  const code = String(err?.code || '');
  return code === 'unauthenticated'
    || code === 'permission-denied'
    || code === 'unavailable'
    || code === 'deadline-exceeded';
};

const readShardGroups = async (saveRef) => {
  const groups = await Promise.all(CLOUD_SAVE_SHARDS.map(async (descriptor) => {
    const snap = await getDocs(collection(saveRef, descriptor.collection));
    const byId = new Map(snap.docs.map((item) => [item.id, item.data()?.entries || {}]));
    return [descriptor.collection, Array.from(
      { length: descriptor.count },
      (_, index) => byId.get(shardId(index)) || {},
    )];
  }));
  return Object.fromEntries(groups);
};

export const writeShardedSave = async (uid, data) => {
  // Last line of defence: empty/collapsed srsMap must never hit Firestore,
  // even if a caller bypassed saveGame's guardCloudPush.
  if (!mayWriteShardedSave(data)) {
    console.warn('Cloud write blocked: empty/collapsed srsMap.');
    return;
  }
  const saveRef = doc(dbInstance, 'saves', uid);
  const next = splitSaveForCloud(sanitizeForFirestore(data) || {});
  const cached = cloudSaveCache.get(uid);
  const previous = cached?.sharded ? splitSaveForCloud(cached.save) : null;
  const batch = writeBatch(dbInstance);

  // The manifest is deliberately a full replace: it retains the epoch fence
  // while never carrying srsMap/character/meaning maps close to 1 MiB.
  batch.set(saveRef, next.manifest);
  for (const descriptor of CLOUD_SAVE_SHARDS) {
    const before = previous?.shards?.[descriptor.collection];
    const after = next.shards[descriptor.collection];
    for (let index = 0; index < descriptor.count; index += 1) {
      // On migration (or after an uncertain failed push), write every shard.
      // Afterwards a grade normally touches one deterministic document.
      if (!before || !sameJson(before[index], after[index])) {
        const targetRef = doc(saveRef, descriptor.collection, shardId(index));
        // Additive merge: only write NEW/CHANGED keys; never delete.
        const entriesToMerge = before
          ? computeShardEntryUpdates(before[index], after[index])
          : (after[index] || {});
        if (Object.keys(entriesToMerge).length > 0) {
          batch.set(
            targetRef,
            // Firestore note: merge:true applies a field mask of LEAF paths
            // (e.g. "entries.x"), not the parent map ("entries"). This means
            // sibling keys written by another device survive a partial merge.
            // IMPORTANT: an EMPTY map ({ entries: {} }) would mask "entries"
            // itself and wipe the whole nested map — never send an empty merge.
            { entries: entriesToMerge },
            { merge: true },
          );
        }
      }
    }
  }
  await batch.commit();
  cloudSaveCache.set(uid, { save: data, sharded: true });
};

const writeShardedSaveWithRetry = async (uid, data) => {
  await ensureAuthToken();
  try {
    await writeShardedSave(uid, data);
  } catch (err) {
    if (!isRetryableCloudError(err)) throw err;
    await ensureAuthToken(true);
    await writeShardedSave(uid, data);
  }
};

export const saveToCloud = (uid, data) => {
  if (!mayWriteShardedSave(data)) {
    console.warn('Cloud write blocked: empty/collapsed srsMap.');
    return Promise.resolve();
  }
  if (!dbInstance) return Promise.resolve();
  // Serialise rapid grades per account. Without this, two non-awaited browser
  // writes can complete out of order and let an older shard overwrite a newer
  // one. A failed write does not poison the queue: the richer next save retries.
  const previous = cloudSaveQueues.get(uid) || Promise.resolve();
  const next = previous.catch(() => {}).then(() => writeShardedSaveWithRetry(uid, data));
  cloudSaveQueues.set(uid, next);
  return next.finally(() => {
    if (cloudSaveQueues.get(uid) === next) cloudSaveQueues.delete(uid);
  });
};

const readCloudSave = async (uid) => {
  const saveRef = doc(dbInstance, 'saves', uid);
  const snap = await getDoc(saveRef);
  if (!snap.exists()) return null;
  const manifest = snap.data();
  const data = isShardedSaveManifest(manifest)
    ? hydrateSaveFromCloudShards(manifest, await readShardGroups(saveRef))
    : manifest;
  cloudSaveCache.set(uid, { save: data, sharded: isShardedSaveManifest(manifest) });
  return data;
};

export const loadFromCloud = async (uid) => {
  if (!dbInstance) return null;
  await ensureAuthToken();
  try {
    return await readCloudSave(uid);
  } catch (err) {
    if (!isRetryableCloudError(err)) throw err;
    await ensureAuthToken(true);
    return readCloudSave(uid);
  }
};

export const deleteCloudSave = (uid) =>
  dbInstance ? deleteDoc(doc(dbInstance, 'saves', uid)) : Promise.resolve();

// Account-wide "clear all progress": asks the server to bump the account's
// progressEpoch and replace saves/{uid} with an epoch-stamped tombstone, so no
// device can re-upload pre-wipe progress (see src/utils/progressEpoch.js and
// api/account.js op=clear-progress). Returns { ok, progressEpoch, clearedAt }.
// This replaced deleteCloudSave in the clear flow — a deleted doc can't fence
// out stale re-uploads; a tombstone with a monotonic epoch can.
// The server also copies the doomed blob into saveBackups/{uid}_{epoch} inside
// the same transaction, so a clear is recoverable via restoreProgressServer.
export const clearProgressServer = async () => {
  // Refuse to wipe a live account from an automated browser session on a
  // non-localhost origin. An agent driving a signed-in production session is
  // exactly how an account's history was destroyed once; QA belongs on
  // localhost. Best-effort (navigator.webdriver is spoofable) but free.
  assertDestructiveAllowed('clear all progress');
  const token = await getIdToken();
  if (!token) throw new Error('Not signed in');
  const res = await fetch('/api/account/clear-progress', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Clear failed');
  return res.json();
};

// Undo a clear: re-upload the pre-clear backup, re-stamped with the account's
// CURRENT progressEpoch so it lands above the tombstone's fence instead of being
// dropped as residue. `epoch` selects a specific backup; omit it for the latest.
export const restoreProgressServer = async ({ epoch } = {}) => {
  const token = await getIdToken();
  if (!token) throw new Error('Not signed in');
  const res = await fetch('/api/account/restore-progress', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(epoch ? { epoch } : {}),
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(detail?.error || 'Restore failed');
  }
  return res.json();
};

// Summaries of what is recoverable ({ id, epoch, clearedAt, reason, studied }).
export const listProgressBackups = async () => {
  const token = await getIdToken();
  if (!token) throw new Error('Not signed in');
  const res = await fetch('/api/account/progress-backups', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Could not list progress backups');
  const data = await res.json();
  return Array.isArray(data?.backups) ? data.backups : [];
};

// Admin audio-flagging — record a word/sentence whose pronunciation audio is
// missing or wrong, so it can be re-recorded later. Writes to the `audioFlags`
// collection (client SDK → no serverless function, no 12-fn-cap impact). The
// deterministic id (kind + text) makes re-flagging idempotent and lets us clear
// a flag once the audio is fixed. Best-effort — never throws into the UI.
const audioFlagId = (kind, text) =>
  `${kind}__${String(text).replace(/[/.#$[\]]/g, '_')}`.slice(0, 480);

export const flagAudio = async (entry) => {
  if (!dbInstance) return false;
  const { kind, text } = entry;
  if (!kind || !text) return false;
  // Firestore rejects `undefined` field values — drop any before writing so an
  // entry missing e.g. an english gloss still persists its cloud mirror.
  const clean = Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined));
  try {
    await setDoc(
      doc(dbInstance, 'audioFlags', audioFlagId(kind, text)),
      { ...clean, status: 'open', updatedAt: serverTimestamp() },
      { merge: true },
    );
    return true;
  } catch (e) {
    console.warn('flagAudio failed', e);
    return false;
  }
};

export const unflagAudio = async (kind, text) => {
  if (!dbInstance || !kind || !text) return false;
  try {
    await deleteDoc(doc(dbInstance, 'audioFlags', audioFlagId(kind, text)));
    return true;
  } catch (e) {
    console.warn('unflagAudio failed', e);
    return false;
  }
};

export const listAudioFlags = async () => {
  if (!dbInstance) return [];
  try {
    const snap = await getDocs(collection(dbInstance, 'audioFlags'));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.warn('listAudioFlags failed', e);
    return [];
  }
};

// Current user's Firebase ID token, or null when signed out / unconfigured.
// Attached as `Authorization: Bearer` on calls to the paid API endpoints so the
// server can verify the caller. Best effort — never throws.
export const getIdToken = async () => {
  const user = authInstance?.currentUser;
  if (!user) return null;
  return user.getIdToken().catch(() => null);
};

// Build fetch headers for a paid-API call, including the auth token when signed
// in. Always returns at least Content-Type.
export const authHeaders = async () => {
  const headers = { 'Content-Type': 'application/json' };
  const token = await getIdToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
};

export const submitFeedback = ({ uid, text, appVersion, ...rest }) =>
  dbInstance
    ? addDoc(collection(dbInstance, 'feedback'), {
        uid: uid ?? null,
        text,
        appVersion: appVersion ?? 'unknown',
        createdAt: serverTimestamp(),
        ...rest,
      })
    : Promise.reject(new Error('Firebase is unavailable'));

// ── Lightweight telemetry + crash reporting ───────────────────────────────
// Fire-and-forget, anonymous-friendly writes to events/ and errors/. Both
// collections are create-only from the client (see firestore.rules) — clients
// can never read them back. Every call is best-effort: it never throws and
// never blocks the UI, and is a silent no-op when Firebase isn't configured.
const SESSION_ID = (() => {
  try { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
  catch { return 'anon'; }
})();
const APP_VERSION = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';
const currentUid = () => authInstance?.currentUser?.uid ?? null;

// Record a product event (tab_view, study_session_end, tale_complete,
// teahouse_turn, paywall_view, …). `data` is a small flat object.
export const logEvent = (event, data = {}) => {
  if (!dbInstance || typeof event !== 'string') return Promise.resolve();
  return addDoc(collection(dbInstance, 'events'), {
    event: event.slice(0, 64),
    data: data && typeof data === 'object' ? data : {},
    uid: currentUid(),
    sessionId: SESSION_ID,
    appVersion: APP_VERSION,
    ts: serverTimestamp(),
  }).catch(() => {});
};

// Cap error writes per page load so a render loop can't hammer Firestore, and
// skip identical back-to-back messages (the common runaway pattern).
let errorBudget = 25;
let lastErrorMessage = '';
export const reportError = (error, context = {}) => {
  if (!dbInstance || errorBudget <= 0) return Promise.resolve();
  const message = String(error?.message ?? error ?? 'unknown error').slice(0, 2000);
  if (message === lastErrorMessage) return Promise.resolve();
  lastErrorMessage = message;
  errorBudget -= 1;
  return addDoc(collection(dbInstance, 'errors'), {
    message,
    stack: String(error?.stack ?? '').slice(0, 4000),
    context: context && typeof context === 'object' ? context : {},
    uid: currentUid(),
    sessionId: SESSION_ID,
    appVersion: APP_VERSION,
    url: (typeof location !== 'undefined' ? location.href : '').slice(0, 500),
    ts: serverTimestamp(),
  }).catch(() => {});
};

// Install global handlers once (HMR / double-mount safe). Catches uncaught
// errors and unhandled promise rejections; React render crashes are caught
// separately by the ErrorBoundary, which also calls reportError.
let crashReportingInstalled = false;
export const installCrashReporting = () => {
  if (crashReportingInstalled || typeof window === 'undefined') return;
  crashReportingInstalled = true;
  window.addEventListener('error', (e) => {
    reportError(e?.error ?? e?.message, { kind: 'window.onerror', filename: e?.filename, line: e?.lineno });
  });
  window.addEventListener('unhandledrejection', (e) => {
    reportError(e?.reason, { kind: 'unhandledrejection' });
  });
};

// GDPR: delete all user data (cloud save + auth account).
//
// The cloud save (and its pre-clear backups) are now deleted SERVER-side, by
// /api/account/delete-data using the Admin SDK — firestore.rules denies client
// deletes of saves/{uid} so that no browser-side bug or automated session can
// destroy an account's progress. That means the server call is no longer
// best-effort decoration: if it fails we must NOT go on to delete the auth
// account, or the user would lose their login while their data lingered.
export const deleteUserData = async () => {
  const user = authInstance?.currentUser;
  if (!user) throw new Error('Not signed in');
  assertDestructiveAllowed('account deletion');
  const token = await user.getIdToken().catch(() => null);
  if (!token) throw new Error('Not signed in');
  const res = await fetch('/api/account/delete-data', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Account data deletion failed');
  // Purge IndexedDB snapshots for THIS owner so study history doesn't linger
  // on the device after the account is gone (Settings and MainMenu both use
  // this path). Failures here must not block auth deletion — the cloud wipe
  // already succeeded.
  try {
    const { purgeProgressSnapshots } = await import('./utils/saveSnapshots.js');
    await purgeProgressSnapshots({ ownerUid: user.uid });
  } catch { /* best-effort */ }
  if (dbInstance) {
    await deleteDoc(doc(dbInstance, 'users', user.uid)).catch(() => {});
  }
  await user.delete();
};

// ── Institutional: user roles ─────────────────────────────────────────────
// users/{uid} → { role: 'teacher' | 'student' | null, displayName }
export const getUserRole = async (uid) => {
  if (!dbInstance) return null;
  const snap = await getDoc(doc(dbInstance, 'users', uid));
  return snap.exists() ? (snap.data().role || null) : null;
};

export const getUserProfile = async (uid) => {
  if (!dbInstance) return null;
  const snap = await getDoc(doc(dbInstance, 'users', uid));
  return snap.exists() ? snap.data() : null;
};

export const onUserProfile = (uid, callback) => {
  if (!dbInstance || !uid) {
    callback(null);
    return () => {};
  }
  return onSnapshot(doc(dbInstance, 'users', uid), (snap) => {
    callback(snap.exists() ? snap.data() : null);
  });
};

// Ensure the signed-in user's profile reflects their current name/email/prefs.
//
// Entitlement + billing fields (accessStatus, trial, subscription…) are NOT
// touched here — they're server-only (firestore.rules), seeded and corrected by
// /api/account/bootstrap (ensureUserProfileServer, Admin SDK). The client never
// creates the profile either: if it doesn't exist yet, the server bootstrap is
// the sole creator (so a new account lands in the 7-day trial under rules the
// client can't forge). This function only patches the safe, user-owned prefs.
export const ensureUserProfile = async ({ user, preferredLanguage = 'en' }) => {
  if (!dbInstance || !user?.uid) return null;
  const ref = doc(dbInstance, 'users', user.uid);
  const snap = await getDoc(ref);
  const defaults = {
    email: user.email || null,
    displayName: user.displayName || null,
    preferredLanguage,
  };

  // No doc yet → let the server create it (with the trial). Don't race it here.
  if (!snap.exists()) return null;

  const current = normalizeAccessProfile(snap.data(), defaults);
  const updates = {};

  if (current.email !== (user.email || null)) updates.email = user.email || null;
  if (current.displayName !== (user.displayName || null)) updates.displayName = user.displayName || null;
  if (current.preferredLanguage !== preferredLanguage) updates.preferredLanguage = preferredLanguage;
  if (!current.lastActiveAt) updates.lastActiveAt = Date.now();
  if (!snap.data()?.marketingConsent) updates.marketingConsent = current.marketingConsent;

  if (Object.keys(updates).length > 0) {
    await setDoc(ref, updates, { merge: true });
  }
  return { ...current, ...updates };
};

export const updateUserProfilePreferences = (uid, updates = {}) =>
  dbInstance
    ? setDoc(doc(dbInstance, 'users', uid), updates, { merge: true })
    : Promise.resolve();

export const touchUserActivity = (uid) =>
  dbInstance
    ? setDoc(doc(dbInstance, 'users', uid), { lastActiveAt: Date.now() }, { merge: true })
    : Promise.resolve();

export const setUserRole = (uid, role, displayName, extra = {}) =>
  dbInstance
    ? setDoc(doc(dbInstance, 'users', uid), { role, ...(displayName ? { displayName } : {}), ...extra }, { merge: true })
    : Promise.resolve();

export const onDailyUsage = (uid, callback) => {
  if (!dbInstance || !uid) {
    callback(0);
    return () => {};
  }
  const ref = doc(dbInstance, 'dailyUsage', getDailyUsageDocId(uid));
  return onSnapshot(
    ref,
    (snap) => {
      callback(snap.exists() ? (snap.data().smartTrainingSessionsStarted || 0) : 0);
    },
    (err) => {
      // Don't fail silently: surface the error and degrade to the safe default
      // (0 sessions used) so the UI doesn't hang on stale state.
      console.warn('onDailyUsage snapshot error', err);
      callback(0);
    },
  );
};

export const recordSmartTrainingSession = (uid) =>
  dbInstance
    ? setDoc(doc(dbInstance, 'dailyUsage', getDailyUsageDocId(uid)), {
        uid,
        dateKey: getDailyUsageDocId(uid).split('_').slice(1).join('_'),
        smartTrainingSessionsStarted: increment(1),
        updatedAt: serverTimestamp(),
      }, { merge: true })
    : Promise.resolve();

// ── Institutional: classes ────────────────────────────────────────────────
// classes/{classId} → { name, joinCode, ownerId, hskLevel, createdAt }

export const getTeacherClasses = async (ownerId) => {
  if (!dbInstance) return [];
  const q = query(collection(dbInstance, 'classes'), where('ownerId', '==', ownerId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

export const setClassCurriculum = (classId, curriculum) =>
  dbInstance ? updateDoc(doc(dbInstance, 'classes', classId), { curriculum }) : Promise.resolve();

export const getClassByCode = async (code) => {
  if (!dbInstance) return null;
  const q = query(collection(dbInstance, 'classes'), where('joinCode', '==', code.toUpperCase()));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() };
};

// ── Institutional: memberships ────────────────────────────────────────────
// classMemberships/{auto} → { userId, classId, joinedAt }
export const joinClass = (userId, classId, displayName) =>
  dbInstance
    ? addDoc(collection(dbInstance, 'classMemberships'), {
        userId, classId, displayName, joinedAt: Date.now(),
      })
    : Promise.reject(new Error('Firebase is unavailable'));

export const getClassMemberships = async (classId) => {
  if (!dbInstance) return [];
  const q = query(collection(dbInstance, 'classMemberships'), where('classId', '==', classId));
  const snap = await getDocs(q);
  return snap.docs.map(d => d.data());
};

// Student-side: classes the signed-in user has joined. Source of truth for the
// learner's enrollment on cold start. Mirrors getTeacherClasses' style.
//
// Rules permit a user to read their own membership docs (id `${classId}_${uid}`)
// and any signed-in user to read a class doc — so we query memberships by
// userId, then fetch each referenced class for its name + hskLevel. Best-effort
// per class: a class that fails to read is skipped rather than failing the lot.
export const getMyClasses = async (uid) => {
  if (!dbInstance || !uid) return [];
  const q = query(collection(dbInstance, 'classMemberships'), where('userId', '==', uid));
  const snap = await getDocs(q);
  const results = await Promise.all(snap.docs.map(async (m) => {
    const { classId } = m.data();
    if (!classId) return null;
    try {
      const classSnap = await getDoc(doc(dbInstance, 'classes', classId));
      if (!classSnap.exists()) return null;
      const data = classSnap.data();
      return {
        classId,
        className: data.name || 'Your class',
        hskLevel: data.hskLevel ?? null,
      };
    } catch {
      return null;
    }
  }));
  return results.filter(Boolean);
};

// ── Institutional: student progress ──────────────────────────────────────
export const getStudentSave = async (uid) => {
  if (!dbInstance) return null;
  const snap = await getDoc(doc(dbInstance, 'saves', uid));
  return snap.exists() ? snap.data() : null;
};

// --- Compatibility shims for the minimal UI (src/minimal/*) ---
// The minimal UI (mounted at ?ui=minimal) imports `firebaseConfigured` (an
// alias of isFirebaseEnabled) and `friendlyAuthError`. They lived only as
// uncommitted working-tree edits on the ui-minimal-apple branch; re-homed here
// so the minimal screens resolve against the mainline firebase module.
export const firebaseConfigured = isFirebaseEnabled;
export const friendlyAuthError = (e) => {
  const code = e?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null; // user backed out — not an error
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/unauthorized-domain':
    case 'auth/operation-not-allowed':
      return 'Sign-in isn’t available on this domain yet.';
    default:
      if (/not configured/i.test(e?.message || '')) return 'Cloud sync isn’t set up in this build.';
      return 'Sign-in failed. Please try again.';
  }
};
