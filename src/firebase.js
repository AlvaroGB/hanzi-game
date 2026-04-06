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
  await deleteCloudSave(user.uid).catch(() => {});
  await user.delete();
};

// ── Institutional: user roles ─────────────────────────────────────────────
// users/{uid} → { role: 'teacher' | 'student' | null, displayName }
export const getUserRole = async (uid) => {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? (snap.data().role || null) : null;
};

export const setUserRole = (uid, role, displayName) =>
  setDoc(doc(db, 'users', uid), { role, ...(displayName ? { displayName } : {}) }, { merge: true });

// ── Institutional: classes ────────────────────────────────────────────────
// classes/{classId} → { name, code, teacherId, curriculum, createdAt }
const generateCode = () =>
  Math.random().toString(36).toUpperCase().slice(2, 8);

export const createClass = async (teacherId, name, curriculum = null) => {
  const code = generateCode();
  const ref = await addDoc(collection(db, 'classes'), {
    name, code, teacherId, curriculum, createdAt: Date.now(),
  });
  return { id: ref.id, name, code, teacherId, curriculum };
};

export const getTeacherClasses = async (teacherId) => {
  const q = query(collection(db, 'classes'), where('teacherId', '==', teacherId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

export const setClassCurriculum = (classId, curriculum) =>
  updateDoc(doc(db, 'classes', classId), { curriculum });

export const getClassByCode = async (code) => {
  const q = query(collection(db, 'classes'), where('code', '==', code.toUpperCase()));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() };
};

// ── Institutional: memberships ────────────────────────────────────────────
// classMemberships/{uid}_{classId} → { uid, classId, displayName, joinedAt }
export const joinClass = (uid, classId, displayName) =>
  setDoc(doc(db, 'classMemberships', `${uid}_${classId}`), {
    uid, classId, displayName, joinedAt: Date.now(),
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
