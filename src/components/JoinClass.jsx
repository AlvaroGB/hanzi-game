import React, { useState } from 'react';
import { getClassByCode, joinClass, setUserRole } from '../firebase';

const STYLE = {
  overlay: {
    position: 'fixed', inset: 0, zIndex: 9000,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'rgba(10,6,3,0.85)', backdropFilter: 'blur(6px)',
  },
  card: {
    background: '#1a1008', border: '1px solid #3a2a1a',
    borderRadius: 16, padding: '28px 24px', width: '100%', maxWidth: 340,
    margin: '0 16px', display: 'flex', flexDirection: 'column', gap: 16,
  },
  title: {
    fontFamily: "'Cinzel', serif", color: '#c8a050',
    fontSize: 16, fontWeight: 700, margin: 0, letterSpacing: '0.06em',
  },
  label: { fontSize: 12, color: '#8a7a62', display: 'block', marginBottom: 6 },
  input: {
    width: '100%', background: '#0f0a06', color: '#f0e6d3',
    border: '1px solid #3a2a1a', borderRadius: 8,
    padding: '10px 14px', fontSize: 22, fontWeight: 700,
    letterSpacing: '0.25em', textAlign: 'center', outline: 'none',
    textTransform: 'uppercase', boxSizing: 'border-box',
    fontFamily: 'monospace',
  },
  btn: {
    width: '100%', padding: '10px 0', borderRadius: 8,
    fontFamily: "'Cinzel', serif", fontSize: 13, fontWeight: 700,
    letterSpacing: '0.05em', border: 'none', cursor: 'pointer',
    transition: 'opacity 0.15s',
  },
  error: { fontSize: 12, color: '#f87171', margin: 0 },
  success: { fontSize: 13, color: '#6ee7b7', margin: 0, textAlign: 'center', lineHeight: 1.5 },
  closeBtn: {
    background: 'none', border: 'none', color: '#7a6a52',
    fontSize: 13, cursor: 'pointer', padding: 0, alignSelf: 'flex-end',
  },
};

export default function JoinClass({ user, onClose, onRoleGranted }) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [joined, setJoined] = useState(null); // class name on success

  const handleSubmit = async () => {
    const trimmed = code.trim().toUpperCase();
    if (trimmed.length !== 6) { setError('Enter the 6-character class code.'); return; }
    if (!user) { setError('You must be signed in to join a class.'); return; }
    setLoading(true);
    setError(null);
    try {
      const cls = await getClassByCode(trimmed);
      if (!cls) { setError('No class found with that code. Check with your teacher.'); return; }
      await joinClass(user.uid, cls.id, user.displayName || user.email || user.uid);
      await setUserRole(user.uid, 'student', user.displayName || user.email || null);
      if (onRoleGranted) onRoleGranted('student');
      setJoined(cls.name);
    } catch (e) {
      console.warn('joinClass error:', e);
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={STYLE.overlay} onClick={onClose}>
      <div style={STYLE.card} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <p style={STYLE.title}>Join a Class</p>
          <button style={STYLE.closeBtn} onClick={onClose}>✕</button>
        </div>

        {joined ? (
          <>
            <p style={STYLE.success}>
              ✓ You&apos;ve joined<br />
              <strong style={{ color: '#c8a050' }}>{joined}</strong>
            </p>
            <button style={{ ...STYLE.btn, background: '#2a1a0c', color: '#c8a050' }} onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <>
            <div>
              <label style={STYLE.label}>Class code (6 characters)</label>
              <input
                style={STYLE.input}
                value={code}
                maxLength={6}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="XXXXXX"
                onChange={e => { setCode(e.target.value.toUpperCase().slice(0, 6)); setError(null); }}
                onKeyDown={e => { if (e.key === 'Enter') handleSubmit(); }}
              />
            </div>
            {error && <p style={STYLE.error}>{error}</p>}
            <button
              style={{
                ...STYLE.btn,
                background: code.length === 6 && !loading ? '#7c5c28' : '#2a1a0c',
                color: code.length === 6 && !loading ? '#f5e6d0' : '#5a4a38',
                opacity: loading ? 0.6 : 1,
              }}
              disabled={loading || code.length !== 6}
              onClick={handleSubmit}
            >
              {loading ? 'Joining…' : 'Join Class'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
