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
  serverTimestamp,
} from 'firebase/firestore';

const _cfg = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Lazy initialization — only create Firebase when actually needed.
// This prevents "auth/invalid-api-key" from crashing the whole app
// when environment variables aren't set (e.g. local dev without .env).
let _app = null;
let _auth = null;
let _db = null;

const getApp = () => {
  if (!_app) {
    if (!(_cfg.apiKey && _cfg.projectId)) {
      // Firebase not configured — return null and let callers handle gracefully
      return null;
    }
    _app = initializeApp(_cfg);
  }
  return _app;
};

const getAuthSafe = () => {
  const app = getApp();
  if (!app) return null;
  if (!_auth) _auth = getAuth(app);
  return _auth;
};

const getDbSafe = () => {
  const app = getApp();
  if (!app) return null;
  if (!_db) _db = getFirestore(app);
  return _db;
};

// Safe stubs — never throw even when Firebase isn't configured
export const auth = {
  get currentUser() {
    try { const a = getAuthSafe(); return a ? a.currentUser : null; } catch { return null; }
  },
};
export const db = {
  _unsafe_get: () => getDbSafe(),
};

// Firebase not configured? Short-circuit all async operations harmlessly
const _configured = !!(_cfg.apiKey && _cfg.projectId);

if (_configured) {
  const googleProvider = new GoogleAuthProvider();

  // Handle redirect result on page load (mobile auth flow)
  getRedirectResult(getAuthSafe()).then((result) => {
    if (result?.user) console.debug('Redirect sign-in:', result.user.displayName);
  }).catch((err) => {
    if (err.code !== 'auth/popup-closed-by-user') {
      console.warn('Redirect auth error:', err.code, err.message);
    }
  });
}

export const signInWithGoogle = () => {
  if (!_configured) return Promise.reject(new Error('Firebase not configured'));
  const a = getAuthSafe();
  if (!a) return Promise.reject(new Error('Firebase not configured'));
  const isStandalone = typeof window !== 'undefined' && (
    window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true
  );
  const googleProvider = new GoogleAuthProvider();
  if (isStandalone) return signInWithRedirect(a, googleProvider);
  return signInWithPopup(a, googleProvider).catch((err) => {
    if (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request') {
      return signInWithRedirect(a, googleProvider);
    }
    throw err;
  });
};

export const signOutUser = () => { try { const a = getAuthSafe(); if (a) return signOut(a); } catch {} };
export const onAuthChange = (callback) => {
  const a = getAuthSafe();
  if (!a) { callback(null); return () => {}; }
  return onAuthStateChanged(a, callback);
};

export const saveToCloud = (uid, data) => {
  const d = getDbSafe();
  if (!d) return Promise.reject(new Error('Firebase not configured'));
  return setDoc(doc(d, 'saves', uid), data);
};

export const loadFromCloud = async (uid) => {
  const d = getDbSafe();
  if (!d) return null;
  const snap = await getDoc(doc(d, 'saves', uid));
  return snap.exists() ? snap.data() : null;
};

export const deleteCloudSave = (uid) => {
  const d = getDbSafe();
  if (!d) return Promise.resolve();
  return deleteDoc(doc(d, 'saves', uid));
};

export const submitFeedback = ({ uid, text, appVersion, ...rest }) => {
  const d = getDbSafe();
  if (!d) return Promise.reject(new Error('Firebase not configured'));
  return addDoc(collection(d, 'feedback'), {
    uid: uid ?? null,
    text,
    appVersion: appVersion ?? 'unknown',
    createdAt: serverTimestamp(),
    ...rest,
  });
};

export const deleteUserData = async () => {
  const a = getAuthSafe();
  if (!a) throw new Error('Firebase not configured');
  const user = a.currentUser;
  if (!user) throw new Error('Not signed in');
  await deleteCloudSave(user.uid).catch(() => {});
  await user.delete();
};

// ── Institutional: user roles ─────────────────────────────────────────────
export const getUserRole = async (uid) => {
  const d = getDbSafe();
  if (!d) return null;
  const snap = await getDoc(doc(d, 'users', uid));
  return snap.exists() ? (snap.data().role || null) : null;
};

export const setUserRole = (uid, role, displayName) => {
  const d = getDbSafe();
  if (!d) return;
  setDoc(doc(d, 'users', uid), { role, ...(displayName ? { displayName } : {}) }, { merge: true });
};

// ── Institutional: classes ────────────────────────────────────────────────
export const getTeacherClasses = async (ownerId) => {
  const d = getDbSafe();
  if (!d) return [];
  const q = query(collection(d, 'classes'), where('ownerId', '==', ownerId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

export const setClassCurriculum = (classId, curriculum) => {
  const d = getDbSafe();
  if (!d) return;
  updateDoc(doc(d, 'classes', classId), { curriculum });
};

export const getClassByCode = async (code) => {
  const d = getDbSafe();
  if (!d) return null;
  const q = query(collection(d, 'classes'), where('joinCode', '==', code.toUpperCase()));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() };
};

// ── Institutional: memberships ────────────────────────────────────────────
export const joinClass = (userId, classId, displayName) => {
  const d = getDbSafe();
  if (!d) return Promise.resolve();
  return addDoc(collection(d, 'classMemberships'), {
    userId, classId, displayName, joinedAt: Date.now(),
  });
};

export const getClassMemberships = async (classId) => {
  const d = getDbSafe();
  if (!d) return [];
  const q = query(collection(d, 'classMemberships'), where('classId', '==', classId));
  const snap = await getDocs(q);
  return snap.docs.map(d => d.data());
};

// ── Institutional: student progress ──────────────────────────────────────
export const getStudentSave = async (uid) => {
  const d = getDbSafe();
  if (!d) return null;
  const snap = await getDoc(doc(d, 'saves', uid));
  return snap.exists() ? snap.data() : null;
};