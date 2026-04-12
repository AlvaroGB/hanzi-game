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
} from 'firebase/firestore';
import {
  buildInitialAccessProfile,
  getDailyUsageDocId,
  normalizeAccessProfile,
} from './utils/access.js';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

const googleProvider = new GoogleAuthProvider();

// Handle redirect result on page load (mobile auth flow)
// Must be called early — resolving this unblocks onAuthStateChanged on some browsers
getRedirectResult(auth).then((result) => {
  if (result?.user) {
    console.debug('Redirect sign-in successful:', result.user.displayName);
  }
}).catch((err) => {
  if (err.code !== 'auth/popup-closed-by-user') {
    console.warn('Redirect auth result error:', err.code, err.message);
  }
});

// Always try popup first (works on all modern browsers including mobile).
// Only fall back to redirect if popup is explicitly blocked (e.g. TWA/webview).
// IMPORTANT: signInWithPopup MUST be called synchronously within the user
// gesture call stack.  Wrapping in async/await defers it to a microtask,
// causing browsers to silently block the popup with no error.
export const signInWithGoogle = () => {
  // In standalone/TWA mode, popups are always blocked — use redirect directly
  const isStandalone = typeof window !== 'undefined' && (
    window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true
  );
  if (isStandalone) {
    return signInWithRedirect(auth, googleProvider);
  }
  // Call synchronously — returns a promise, but the popup opens NOW
  return signInWithPopup(auth, googleProvider).catch((err) => {
    if (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request') {
      console.warn('Popup blocked, falling back to redirect');
      return signInWithRedirect(auth, googleProvider);
    }
    throw err;
  });
};

export const signOutUser = () => signOut(auth);

export const onAuthChange = (callback) => onAuthStateChanged(auth, callback);

export const saveToCloud = (uid, data) =>
  setDoc(doc(db, 'saves', uid), data);

export const loadFromCloud = async (uid) => {
  const snap = await getDoc(doc(db, 'saves', uid));
  return snap.exists() ? snap.data() : null;
};

export const deleteCloudSave = (uid) =>
  deleteDoc(doc(db, 'saves', uid));

export const submitFeedback = ({ uid, text, appVersion, ...rest }) =>
  addDoc(collection(db, 'feedback'), {
    uid: uid ?? null,
    text,
    appVersion: appVersion ?? 'unknown',
    createdAt: serverTimestamp(),
    ...rest,
  });

// GDPR: delete all user data (cloud save + auth account)
export const deleteUserData = async () => {
  const user = auth.currentUser;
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
  await deleteDoc(doc(db, 'users', user.uid)).catch(() => {});
  await user.delete();
};

// ── Institutional: user roles ─────────────────────────────────────────────
// users/{uid} → { role: 'teacher' | 'student' | null, displayName }
export const getUserRole = async (uid) => {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? (snap.data().role || null) : null;
};

export const getUserProfile = async (uid) => {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? snap.data() : null;
};

export const onUserProfile = (uid, callback) =>
  onSnapshot(doc(db, 'users', uid), (snap) => {
    callback(snap.exists() ? snap.data() : null);
  });

export const ensureUserProfile = async ({ user, preferredLanguage = 'en' }) => {
  if (!user?.uid) return null;
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  const defaults = {
    email: user.email || null,
    displayName: user.displayName || null,
    preferredLanguage,
  };

  if (!snap.exists()) {
    const initial = buildInitialAccessProfile(defaults);
    await setDoc(ref, initial, { merge: true });
    return initial;
  }

  const current = normalizeAccessProfile(snap.data(), defaults);
  const updates = {};

  if (current.email !== (user.email || null)) updates.email = user.email || null;
  if (current.displayName !== (user.displayName || null)) updates.displayName = user.displayName || null;
  if (current.preferredLanguage !== preferredLanguage) updates.preferredLanguage = preferredLanguage;
  if (!current.lastActiveAt) updates.lastActiveAt = Date.now();
  if (!snap.data()?.marketingConsent) updates.marketingConsent = current.marketingConsent;
  if (!snap.data()?.accessStatus) {
    updates.accessPlan = current.accessPlan;
    updates.accessStatus = current.accessStatus;
    updates.trialStartedAt = current.trialStartedAt;
    updates.trialEndsAt = current.trialEndsAt;
    updates.seatLimit = current.seatLimit;
  }

  if (Object.keys(updates).length > 0) {
    await setDoc(ref, updates, { merge: true });
  }
  return { ...current, ...updates };
};

export const updateUserProfilePreferences = (uid, updates = {}) =>
  setDoc(doc(db, 'users', uid), updates, { merge: true });

export const touchUserActivity = (uid) =>
  setDoc(doc(db, 'users', uid), { lastActiveAt: Date.now() }, { merge: true });

export const setUserRole = (uid, role, displayName, extra = {}) =>
  setDoc(doc(db, 'users', uid), { role, ...(displayName ? { displayName } : {}), ...extra }, { merge: true });

export const onDailyUsage = (uid, callback) => {
  if (!uid) {
    callback(0);
    return () => {};
  }
  const ref = doc(db, 'dailyUsage', getDailyUsageDocId(uid));
  return onSnapshot(ref, (snap) => {
    callback(snap.exists() ? (snap.data().smartTrainingSessionsStarted || 0) : 0);
  });
};

export const recordSmartTrainingSession = (uid) =>
  setDoc(doc(db, 'dailyUsage', getDailyUsageDocId(uid)), {
    uid,
    dateKey: getDailyUsageDocId(uid).split('_').slice(1).join('_'),
    smartTrainingSessionsStarted: increment(1),
    updatedAt: serverTimestamp(),
  }, { merge: true });

// ── Institutional: classes ────────────────────────────────────────────────
// classes/{classId} → { name, joinCode, ownerId, hskLevel, createdAt }

export const getTeacherClasses = async (ownerId) => {
  const q = query(collection(db, 'classes'), where('ownerId', '==', ownerId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

export const setClassCurriculum = (classId, curriculum) =>
  updateDoc(doc(db, 'classes', classId), { curriculum });

export const getClassByCode = async (code) => {
  const q = query(collection(db, 'classes'), where('joinCode', '==', code.toUpperCase()));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() };
};

// ── Institutional: memberships ────────────────────────────────────────────
// classMemberships/{auto} → { userId, classId, joinedAt }
export const joinClass = (userId, classId, displayName) =>
  addDoc(collection(db, 'classMemberships'), {
    userId, classId, displayName, joinedAt: Date.now(),
  });

export const getClassMemberships = async (classId) => {
  const q = query(collection(db, 'classMemberships'), where('classId', '==', classId));
  const snap = await getDocs(q);
  return snap.docs.map(d => d.data());
};

// ── Institutional: student progress ──────────────────────────────────────
export const getStudentSave = async (uid) => {
  const snap = await getDoc(doc(db, 'saves', uid));
  return snap.exists() ? snap.data() : null;
};
