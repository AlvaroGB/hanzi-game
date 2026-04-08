import { collection, query, where, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';

/**
 * Enrolls a student in a class by join code.
 * Returns { success, classId, className, error }.
 */
export async function enrollByCode(code, userId) {
  const normalized = code.trim().toUpperCase();
  if (!normalized || normalized.length !== 6) {
    return { success: false, error: 'invalid_code' };
  }
  if (!userId) {
    return { success: false, error: 'not_signed_in' };
  }

  try {
    // Look up the class by joinCode
    const classQ = query(collection(db, 'classes'), where('joinCode', '==', normalized));
    const classSnap = await getDocs(classQ);
    if (classSnap.empty) {
      return { success: false, error: 'not_found' };
    }

    const classDoc = classSnap.docs[0];
    const classId = classDoc.id;
    const className = classDoc.data().name || 'Class';

    // Check if already a member
    const existingQ = query(
      collection(db, 'classMemberships'),
      where('classId', '==', classId),
      where('userId', '==', userId),
    );
    const existingSnap = await getDocs(existingQ);
    if (!existingSnap.empty) {
      return { success: true, classId, className, alreadyEnrolled: true };
    }

    // Create membership doc
    await addDoc(collection(db, 'classMemberships'), {
      classId,
      userId,
      joinedAt: serverTimestamp(),
    });

    return { success: true, classId, className };
  } catch (err) {
    console.error('enrollByCode error:', err);
    return { success: false, error: 'firestore_error' };
  }
}

// JoinClass is also usable as a component (renders nothing — just an enrollment trigger).
// Usage: <JoinClass code="ABC123" userId={uid} onDone={({success, classId}) => ...} />
import React, { useEffect, useRef } from 'react';

export default function JoinClass({ code, userId, onDone }) {
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current || !code || !userId) return;
    ran.current = true;
    enrollByCode(code, userId).then(onDone);
  }, [code, userId, onDone]);
  return null;
}
