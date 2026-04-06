import { useState, useEffect } from 'react';
import { onAuthChange, getUserRole } from '../firebase';

export function useFirebaseAuth() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [userRole, setUserRole] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthChange((firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      if (firebaseUser) {
        getUserRole(firebaseUser.uid).then(role => setUserRole(role)).catch(() => setUserRole(null));
      } else {
        setUserRole(null);
      }
    });
    return unsubscribe;
  }, []);

  return { user, authLoading, userRole, setUserRole };
}
