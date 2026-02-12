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

// Use redirect on mobile/TWA (popups fail), popup on desktop
const _isMobileOrTWA = typeof window !== 'undefined' && (
  'ontouchstart' in window ||
  navigator.maxTouchPoints > 0 ||
  window.matchMedia('(display-mode: standalone)').matches
);

export const signInWithGoogle = () =>
  _isMobileOrTWA
    ? signInWithRedirect(auth, googleProvider)
    : signInWithPopup(auth, googleProvider);

// Call on app load to handle redirect result
export const handleRedirectResult = () => getRedirectResult(auth);

export const signOutUser = () => signOut(auth);

export const onAuthChange = (callback) => onAuthStateChanged(auth, callback);

export const saveToCloud = (uid, data) =>
  setDoc(doc(db, 'saves', uid), { ...data, serverModified: serverTimestamp() });

// Retry wrapper with exponential backoff
export const saveToCloudWithRetry = async (uid, data, maxRetries = 3) => {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await saveToCloud(uid, data);
      return true;
    } catch (e) {
      if (attempt === maxRetries) throw e;
      await new Promise(r => setTimeout(r, 1000 * Math.pow(2, attempt)));
    }
  }
};

export const loadFromCloud = async (uid) => {
  const snap = await getDoc(doc(db, 'saves', uid));
  return snap.exists() ? snap.data() : null;
};

export const deleteCloudSave = (uid) =>
  deleteDoc(doc(db, 'saves', uid));
