import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  deleteDoc,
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

// Use redirect on mobile/TWA (popups blocked), popup on desktop
const isMobileOrTWA = () => {
  if (typeof window === 'undefined') return false;
  // TWA sets display-mode: standalone and has no browser chrome
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  return isMobile || isStandalone;
};

export const signInWithGoogle = () =>
  isMobileOrTWA()
    ? signInWithRedirect(auth, googleProvider)
    : signInWithPopup(auth, googleProvider);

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

// GDPR: delete all user data (cloud save + auth account)
export const deleteUserData = async () => {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in');
  // Delete cloud save first
  await deleteCloudSave(user.uid).catch(() => {});
  // Delete the Firebase Auth account
  await user.delete();
};
