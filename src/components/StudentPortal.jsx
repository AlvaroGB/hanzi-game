import React, { useState, useRef } from 'react';
import { enrollByCode } from './JoinClass.jsx';
import { setUserRole as setUserRoleInFirestore } from '../firebase.js';
import { t } from '../utils/i18n.js';
const UI_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const DISPLAY_FONT = '"Cinzel", serif';
const MUTED = '#cdb992';
const SOFT = '#ab8d63';

export default function StudentPortal({ user, onEnrolled, devUser = false, userRole, onRoleChange, uiLanguage = 'en' }) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
  const [code, setCode] = useState('');
  const [status, setStatus] = useState(null); // null | 'loading' | 'found' | 'not_found' | 'error' | 'joined'
  const [foundClassName, setFoundClassName] = useState('');
  const [joinedClassId, setJoinedClassId] = useState('');
  const inputRef = useRef(null);

  const handleCodeChange = (e) => {
    const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    setCode(val);
    setStatus(null);
  };

  const handleJoin = async () => {
    if (code.length !== 6) return;
    setStatus('loading');

    const result = await enrollByCode(code, user?.uid);

    if (!result.success) {
      if (result.error === 'not_found') {
        setStatus('not_found');
      } else if (result.error === 'not_signed_in') {
        setStatus('error');
      } else {
        setStatus('error');
      }
      return;
    }

    setFoundClassName(result.className);
    setJoinedClassId(result.classId);
    setStatus('joined');

    // Persist classId and redirect into the main app after brief confirmation
    setTimeout(() => {
      onEnrolled(result.classId);
    }, 1600);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && code.length === 6) handleJoin();
  };

  return (
    <div style={{
      minHeight: '100dvh',
      width: '100%',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'radial-gradient(ellipse at 50% 20%, #1f1510 0%, #0e0905 60%)',
      color: '#e8c868',
      fontFamily: UI_FONT,
      padding: 'clamp(24px, 5vw, 64px) clamp(20px, 5vw, 64px)',
      boxSizing: 'border-box',
    }}>
      {/* Logo */}
      <h1 style={{
        fontSize: 'clamp(2.4rem, 6vw, 4rem)',
        lineHeight: 1,
        color: '#e8c868',
        textShadow: '0 0 28px rgba(200,160,40,0.8), 0 0 56px rgba(200,160,40,0.3)',
        letterSpacing: '0.1em',
        fontWeight: 700,
        margin: '0 0 8px',
        textAlign: 'center',
      }}>汉字侠</h1>
      <p style={{ margin: '4px 0 40px', fontSize: 14, color: MUTED, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: DISPLAY_FONT }}>
        {tt('Student Portal')}
      </p>

      {/* Card */}
      <div style={{
        width: '100%', maxWidth: 360,
        background: 'linear-gradient(160deg, #1e1408 0%, #12100a 100%)',
        border: '1px solid rgba(200,160,80,0.2)',
        borderRadius: 16,
        padding: 'clamp(24px, 4vw, 36px)',
        boxShadow: '0 8px 40px rgba(0,0,0,0.5)',
      }}>
        {status === 'joined' ? (
          /* ── Success state ── */
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>✓</div>
            <h2 style={{ margin: '0 0 8px', fontSize: 18, color: '#4ade80' }}>{tt("You're in!")}</h2>
            <p style={{ margin: 0, fontSize: 15, color: MUTED, lineHeight: 1.6, fontWeight: 500 }}>
              {uiLanguage === 'spanish' ? <>Uniéndote a <strong style={{ color: '#e8c868' }}>{foundClassName}</strong>…</> : <>Joining <strong style={{ color: '#e8c868' }}>{foundClassName}</strong>…</>}
            </p>
          </div>
        ) : (
          <>
            <h2 style={{ margin: '0 0 8px', fontSize: 20, color: '#e8c868', textAlign: 'center', fontFamily: DISPLAY_FONT }}>
              {tt('Enter your class code')}
            </h2>
            <p style={{ margin: '0 0 20px', fontSize: 14, color: MUTED, textAlign: 'center', lineHeight: 1.6, fontWeight: 500 }}>
              {tt('Ask your teacher for the 6-character code.')}
            </p>

            {/* Code input */}
            <input
              ref={inputRef}
              value={code}
              onChange={handleCodeChange}
              onKeyDown={handleKeyDown}
              placeholder="ABC123"
              maxLength={6}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              style={{
                width: '100%', boxSizing: 'border-box',
                background: '#0e0a06',
                border: `1px solid ${status === 'not_found' || status === 'error' ? 'rgba(248,113,113,0.5)' : 'rgba(200,160,80,0.25)'}`,
                borderRadius: 10, padding: '14px 16px',
                color: '#e8c868', fontSize: 24, letterSpacing: '0.3em',
                textAlign: 'center', fontFamily: 'monospace',
                textTransform: 'uppercase', outline: 'none',
                marginBottom: 8,
                transition: 'border-color 0.2s',
              }}
            />

            {/* Status messages */}
            {status === 'not_found' && (
              <p style={{ margin: '0 0 12px', fontSize: 13, color: '#f87171', textAlign: 'center', fontWeight: 600 }}>
                {tt('Code not found — check with your teacher.')}
              </p>
            )}
            {status === 'error' && (
              <p style={{ margin: '0 0 12px', fontSize: 13, color: '#f87171', textAlign: 'center', fontWeight: 600 }}>
                {tt('Something went wrong. Please try again.')}
              </p>
            )}
            {(!status || status === 'not_found' || status === 'error') && (
              <div style={{ height: status ? 0 : 12 }} />
            )}

            {/* Join button */}
            <button
              onClick={handleJoin}
              disabled={code.length !== 6 || status === 'loading'}
              style={{
                width: '100%',
                padding: '13px 0',
                borderRadius: 10,
                border: '1px solid rgba(200,160,80,0.35)',
                background: code.length === 6 && status !== 'loading'
                  ? 'linear-gradient(135deg, #3a2a0a, #2a1a06)'
                  : 'rgba(200,160,80,0.06)',
                color: code.length === 6 ? '#e8c868' : 'rgba(200,160,80,0.3)',
                fontSize: 16,
                letterSpacing: '0.03em',
                cursor: code.length === 6 && status !== 'loading' ? 'pointer' : 'default',
                fontFamily: UI_FONT,
                transition: 'background-color 0.15s, color 0.15s, border-color 0.15s',
                fontWeight: 700,
              }}
            >
              {status === 'loading' ? tt('Looking up…') : tt('Join Class')}
            </button>
          </>
        )}
      </div>

      {/* Guest note */}
      {!user && (
        <p style={{ marginTop: 20, fontSize: 13, color: SOFT, textAlign: 'center', maxWidth: 320, lineHeight: 1.6, fontWeight: 500 }}>
          {tt("Sign in with Google first so your progress is saved to your teacher's roster.")}
        </p>
      )}

      {/* Dev escape hatch — only visible to dev account */}
      {devUser && (
        <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <button
            onClick={() => {
              onRoleChange?.(null);
              if (user?.uid) setUserRoleInFirestore(user.uid, null, user.displayName || null).catch(() => {});
            }}
            style={{
              background: 'none', border: 'none',
              color: MUTED, fontFamily: UI_FONT,
              fontSize: 13, letterSpacing: '0.02em', cursor: 'pointer', padding: '4px 8px',
              transition: 'color 0.15s',
              fontWeight: 600,
            }}
            onPointerEnter={e => { e.currentTarget.style.color = '#f1cf7a'; }}
            onPointerLeave={e => { e.currentTarget.style.color = MUTED; }}
          >{`← ${tt('Exit Student Portal')}`}</button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{ fontSize: '7px', color: 'rgba(80,55,30,0.4)', letterSpacing: '0.1em' }}>DEBUG ROLE:</span>
            {['teacher', 'student', null].map(role => (
              <button key={String(role)}
                onClick={() => {
                  onRoleChange?.(role);
                  if (user?.uid) setUserRoleInFirestore(user.uid, role, user.displayName || null).catch(() => {});
                }}
                style={{
                  fontSize: '7px', padding: '2px 6px', borderRadius: 4, cursor: 'pointer',
                  background: userRole === role ? 'rgba(200,160,80,0.2)' : 'rgba(80,55,30,0.12)',
                  border: `1px solid ${userRole === role ? 'rgba(200,160,80,0.4)' : 'rgba(80,55,30,0.2)'}`,
                  color: userRole === role ? 'rgba(200,160,80,0.75)' : 'rgba(80,55,30,0.45)',
                }}
              >{role === null ? tt('Customer') : role.charAt(0).toUpperCase() + role.slice(1)}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
