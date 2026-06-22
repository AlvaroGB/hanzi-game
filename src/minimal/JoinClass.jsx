import { useEffect, useState } from 'react';
import { postApi } from '../services/apiClient.js';
import {
  firebaseConfigured,
  getMyClasses,
  updateUserProfilePreferences,
} from '../firebase';

// Student-side "Join a class" section for Settings. Any signed-in user can enter
// a 6-character class code and enroll. The admin-only Teacher mode is separate.
//
// Source of truth for the current enrollment on cold start is getMyClasses(uid)
// (queries the user's own membership docs, then reads each class doc for its
// name + level). After a successful join we also optimistically show the class
// and mirror it into the user's own profile doc so the result is instant and
// survives a reload before the membership query runs again.

// hskLevel === null means the class isn't pinned to a single level → all levels.
function studyingLabel(hskLevel) {
  return hskLevel == null ? 'Studying: all levels' : `Studying: HSK ${hskLevel}`;
}

// Map the backend's error strings to friendly, learner-facing copy.
function friendlyJoinError(err) {
  const code = err?.payload?.error || err?.message || '';
  switch (code) {
    case 'invalid_code':
      return "That code doesn't look right — it should be 6 characters.";
    case 'not_found':
      return 'No class found with that code. Double-check it and try again.';
    case 'seat_limit_reached':
      return 'This class is full. Ask your teacher for help.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

export default function JoinClass({ user, onSignIn, signingIn = false }) {
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');
  // Successful-join banner: { className, alreadyEnrolled }
  const [justJoined, setJustJoined] = useState(null);
  // Current enrollment loaded on mount: { classId, className, hskLevel } | null
  const [enrollment, setEnrollment] = useState(null);
  const [loadingEnrollment, setLoadingEnrollment] = useState(true);

  // Cold-start read: query the user's memberships and resolve each class doc.
  useEffect(() => {
    if (!firebaseConfigured || !user?.uid) {
      setLoadingEnrollment(false);
      return undefined;
    }
    let cancelled = false;
    setLoadingEnrollment(true);
    getMyClasses(user.uid)
      .then((list) => {
        if (cancelled) return;
        setEnrollment(list[0] || null);
      })
      .catch(() => { if (!cancelled) setEnrollment(null); })
      .finally(() => { if (!cancelled) setLoadingEnrollment(false); });
    return () => { cancelled = true; };
  }, [user?.uid]);

  const trimmed = code.trim();
  const canJoin = !joining && trimmed.length > 0;

  const onChangeCode = (e) => {
    // Auto-uppercase, drop spaces, cap at 6 characters.
    const next = e.target.value.toUpperCase().replace(/\s+/g, '').slice(0, 6);
    setCode(next);
    if (error) setError('');
  };

  const submit = async () => {
    if (!canJoin) return;
    setError('');
    setJustJoined(null);
    setJoining(true);
    try {
      const res = await postApi('/api/classes/join', { code: trimmed });
      const next = {
        classId: res.classId,
        className: res.className,
        hskLevel: res.hskLevel ?? null,
      };
      setEnrollment(next);
      setJustJoined({ className: res.className, alreadyEnrolled: !!res.alreadyEnrolled });
      setCode('');
      // Mirror into the user's own profile doc for instant cold-start display.
      // Best-effort: the membership query is the real source of truth.
      // `enrolledClass` is intentionally single-class (last-join-wins): it's what
      // the curriculum soft-cap (classCap.js) reads, so the most recently joined
      // class drives the student's study focus.
      if (user?.uid) {
        updateUserProfilePreferences(user.uid, { enrolledClass: next }).catch(() => {});
      }
    } catch (err) {
      setError(friendlyJoinError(err));
    } finally {
      setJoining(false);
    }
  };

  if (!firebaseConfigured) return null;

  return (
    <>
      <div className="mn-section-head" style={{ padding: '24px 4px 0' }}>Join a class</div>

      {/* Current enrollment — shown above the join affordance when present. */}
      {enrollment && (
        <div className="mn-card" style={{ padding: 16, marginBottom: 12 }}>
          <div className="mn-eyebrow" style={{ marginBottom: 4 }}>Your class</div>
          <div style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.3 }}>
            {enrollment.className}
          </div>
          <div className="mn-caption" style={{ marginTop: 3 }}>
            {studyingLabel(enrollment.hskLevel)}
          </div>
        </div>
      )}

      <div className="mn-card" style={{ padding: 16 }}>
        {user && loadingEnrollment ? (
          <div className="mn-caption" style={{ textAlign: 'center', padding: '6px 0' }}>
            Checking your classes…
          </div>
        ) : !user ? (
          // Sign-in required: route to the existing sign-in affordance.
          <>
            <div className="mn-caption" style={{ marginBottom: 12 }}>
              Sign in to join a class with a code from your teacher.
            </div>
            <button
              onClick={onSignIn}
              disabled={signingIn}
              aria-busy={signingIn}
              className="mn-cta"
              style={{ background: 'var(--mn-surface-2)', color: 'var(--mn-text)', boxShadow: 'none', opacity: signingIn ? 0.6 : 1 }}
            >
              {signingIn ? 'Signing in…' : 'Sign in to join'}
            </button>
          </>
        ) : (
          <>
            <div className="mn-caption" style={{ marginBottom: 12 }}>
              Enter the 6-character code from your teacher.
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                value={code}
                onChange={onChangeCode}
                onKeyDown={e => { if (e.key === 'Enter') submit(); }}
                placeholder="Class code"
                aria-label="Class code"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                maxLength={6}
                disabled={joining}
                className="mn-mono"
                style={{
                  flex: 1, minWidth: 0, height: 44, padding: '0 14px',
                  fontSize: 16, borderRadius: 10, letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  background: 'color-mix(in oklab, var(--mn-text) 6%, transparent)',
                }}
              />
              <button
                onClick={submit}
                disabled={!canJoin}
                className="mn-cta"
                style={{ width: 'auto', minWidth: 92, paddingLeft: 18, paddingRight: 18, opacity: canJoin ? 1 : 0.55 }}
              >
                {joining ? 'Joining…' : 'Join'}
              </button>
            </div>

            <div aria-live="polite">
              {error && (
                <div className="mn-caption" style={{ color: 'var(--mn-danger)', marginTop: 10 }}>
                  {error}
                </div>
              )}
              {justJoined && !error && (
                <div className="mn-caption" style={{ color: 'var(--mn-success)', marginTop: 10 }}>
                  {justJoined.alreadyEnrolled
                    ? `You're already in ${justJoined.className}.`
                    : `You've joined ${justJoined.className}.`}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
