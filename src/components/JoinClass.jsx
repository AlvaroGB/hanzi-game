import { postApi } from '../services/apiClient.js';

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
    const result = await postApi('/api/classes/join', { code: normalized });
    return {
      success: true,
      classId: result.classId,
      className: result.className,
      alreadyEnrolled: Boolean(result.alreadyEnrolled),
    };
  } catch (err) {
    console.error('enrollByCode error:', err);
    if (err?.payload?.error === 'seat_limit_reached') {
      return { success: false, error: 'seat_limit_reached' };
    }
    if (err?.status === 404) {
      return { success: false, error: 'not_found' };
    }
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
