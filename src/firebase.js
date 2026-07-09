import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  fetchSignInMethodsForEmail,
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
} from 'firebase/firestore';
import {
  getDailyUsageDocId,
  normalizeAccessProfile,
} from './utils/access.js';
import { isStandaloneShell } from './utils/screenFade.js';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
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

// Apple — Firebase's generic OAuth provider keyed to Apple's OpenID issuer.
// Request the same identity fields Google gives us. Apple only returns `name`
// on the user's FIRST authorization (see the console-setup notes), so Firebase
// populates user.displayName just that once; ensureUserProfile mirrors it to
// Firestore then, and it persists on the auth record thereafter.
const appleProvider = new OAuthProvider('apple.com');
appleProvider.addScope('email');
appleProvider.addScope('name');

// Apple sign-in requires server-side console setup that isn't live yet (Apple
// Developer Services ID + key, Firebase Console → Apple provider, return URL —
// see the setup checklist). Until that's done a real attempt throws
// `auth/operation-not-allowed`, so the UI shows the Apple button in a visibly
// DISABLED state instead of letting users tap into an error. Flip this to true
// once the console side is configured — no other code change needed.
export const APPLE_SIGNIN_ENABLED = false;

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
export const redirectResultReady = authInstance
  ? new Promise((resolve) => { _resolveRedirect = resolve; })
  : Promise.resolve(null);

if (authInstance) {
  getRedirectResult(authInstance).then((result) => {
    if (result?.user) {
      console.debug('Redirect sign-in successful:', result.user.displayName);
    }
    _resolveRedirect?.(result?.user || null);
  }).catch((err) => {
    if (err.code !== 'auth/popup-closed-by-user') {
      console.warn('Redirect auth result error:', err.code, err.message);
    }
    _resolveRedirect?.(null);
  });
}

const requireFirebase = (action = 'use sign-in') => {
  if (!isFirebaseEnabled) {
    throw new Error(`Firebase is unavailable, so the app cannot ${action} right now.`);
  }
};

// Popup errors that mean "this environment can't do popups" — the only cases
// where we silently retry as a full-page redirect (e.g. TWA/webview, blockers).
const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/cancelled-popup-request',
  'auth/operation-not-supported-in-this-environment',
]);

// Human labels for the provider ids fetchSignInMethodsForEmail returns, so the
// account-exists message can name the method the user should use instead.
const PROVIDER_LABELS = {
  'google.com': 'Google',
  'apple.com': 'Apple',
  'password': 'email & password',
  'emailLink': 'an email sign-in link',
  'facebook.com': 'Facebook',
  'github.com': 'GitHub',
};

// Turn Firebase's `auth/account-exists-with-different-credential` into a clear,
// human error that tells the user which method to use. We DON'T auto-link — the
// codebase has no linking pattern, and silent linking needs a re-auth dance we
// won't fake. Best-effort: the async method lookup can be empty (email-
// enumeration protection) or fail, in which case we still return the email +
// generic guidance. The wrapped Error carries `.friendlyMessage` so
// friendlyAuthError surfaces it verbatim.
const describeAccountExists = async (err) => {
  const email = err?.customData?.email || null;
  let method = null;
  if (email && authInstance) {
    try {
      const methods = await fetchSignInMethodsForEmail(authInstance, email);
      method = methods.map((m) => PROVIDER_LABELS[m] || m).filter(Boolean)[0] || null;
    } catch { /* fall through to the generic message */ }
  }
  const friendlyMessage = email
    ? (method
        ? `You already have an account for ${email}. Sign in with ${method} instead — you can link another method later from Settings.`
        : `You already have an account for ${email} using a different sign-in method. Please sign in the way you did the first time.`)
    : 'This email is already registered with a different sign-in method. Please sign in the way you did the first time.';
  const wrapped = new Error(friendlyMessage);
  wrapped.code = err.code;
  wrapped.friendlyMessage = friendlyMessage;
  return wrapped;
};

// Shared sign-in runner for every OAuth provider.
// Always try popup first (works on all modern browsers including mobile).
// Only fall back to redirect if popup is explicitly blocked (e.g. TWA/webview).
// IMPORTANT: signInWithPopup MUST be called synchronously within the user
// gesture call stack.  Wrapping in async/await defers it to a microtask,
// causing browsers to silently block the popup with no error. requireFirebase
// and signInWithPopup below run synchronously; only the .catch is deferred.
const runProviderSignIn = (provider) => {
  requireFirebase('sign in');
  // In installed shells (standalone/fullscreen/TWA), popups are unreliable — use redirect directly.
  if (isStandaloneShell()) {
    markRedirecting();
    return signInWithRedirect(authInstance, provider);
  }
  // Call synchronously — returns a promise, but the popup opens NOW
  return signInWithPopup(authInstance, provider).catch(async (err) => {
    if (POPUP_FALLBACK_CODES.has(err.code)) {
      console.warn('Popup auth unavailable, falling back to redirect');
      markRedirecting();
      return signInWithRedirect(authInstance, provider);
    }
    if (err.code === 'auth/account-exists-with-different-credential') {
      throw await describeAccountExists(err);
    }
    throw err;
  });
};

export const signInWithGoogle = () => runProviderSignIn(googleProvider);

// Mirrors signInWithGoogle's popup→redirect fallback and error paths exactly —
// same runner, same fallback codes, same account-exists handling.
export const signInWithApple = () => runProviderSignIn(appleProvider);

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

export const saveToCloud = (uid, data) =>
  dbInstance ? setDoc(doc(dbInstance, 'saves', uid), data) : Promise.resolve();

export const loadFromCloud = async (uid) => {
  if (!dbInstance) return null;
  const snap = await getDoc(doc(dbInstance, 'saves', uid));
  return snap.exists() ? snap.data() : null;
};

export const deleteCloudSave = (uid) =>
  dbInstance ? deleteDoc(doc(dbInstance, 'saves', uid)) : Promise.resolve();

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

// GDPR: delete all user data (cloud save + auth account)
export const deleteUserData = async () => {
  const user = authInstance?.currentUser;
  if (!user) throw new Error('Not signed in');
  const token = await user.getIdToken().catch(() => null);
  if (token) {
    await fetch('/api/account/delete-data', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }).catch(() => {});
  }
  await deleteCloudSave(user.uid).catch(() => {});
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
  // Pre-built human message (e.g. the account-exists case, which names the
  // method to use instead) — surface it verbatim.
  if (e?.friendlyMessage) return e.friendlyMessage;
  const code = e?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null; // user backed out — not an error
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/account-exists-with-different-credential':
      // Fallback if a raw (un-wrapped) error ever reaches here — the wrapped
      // path above carries the method-specific copy.
      return e?.customData?.email
        ? `You already have an account for ${e.customData.email} using a different sign-in method. Please sign in the way you did the first time.`
        : 'This email is already registered with a different sign-in method. Please sign in the way you did the first time.';
    case 'auth/unauthorized-domain':
    case 'auth/operation-not-allowed':
      return 'Sign-in isn’t available on this domain yet.';
    default:
      if (/not configured/i.test(e?.message || '')) return 'Cloud sync isn’t set up in this build.';
      return 'Sign-in failed. Please try again.';
  }
};
