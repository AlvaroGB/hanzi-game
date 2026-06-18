import React, { useState } from 'react';

// ── Drill type definitions for "How it works" screen ────────────────────────

const DRILLS = [
  {
    hanzi: '记',
    label: 'Recall',
    desc: 'See the word, recall the meaning',
    color: '#d4a030',
    bg: 'rgba(212,160,48,0.12)',
    border: 'rgba(212,160,48,0.30)',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#d4a030" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/>
        <line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
    ),
  },
  {
    hanzi: '读',
    label: 'Reading',
    desc: 'Read sentences, understand context',
    color: '#34d399',
    bg: 'rgba(52,211,153,0.10)',
    border: 'rgba(52,211,153,0.28)',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
      </svg>
    ),
  },
  {
    hanzi: '听',
    label: 'Listening',
    desc: 'Hear audio, match to meaning',
    color: '#38bdf8',
    bg: 'rgba(56,189,248,0.10)',
    border: 'rgba(56,189,248,0.28)',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 18V5l12-2v13"/>
        <circle cx="6" cy="18" r="3"/>
        <circle cx="18" cy="16" r="3"/>
      </svg>
    ),
  },
];

// ── Screen 1: Welcome ─────────────────────────────────────────────────────────

function Screen1({ onNext }) {
  return (
    <div style={s.screen}>
      {/* Decorative background character */}
      <div style={{
        position: 'absolute',
        fontSize: 'clamp(160px, 38vw, 240px)',
        color: 'rgba(200,160,60,0.04)',
        fontFamily: "'Noto Serif SC', serif",
        userSelect: 'none',
        pointerEvents: 'none',
        zIndex: 0,
      }}>侠</div>

      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0 }}>
        {/* Title */}
        <h1 style={{
          fontFamily: "'Cormorant Garamond', serif",
          fontSize: 'clamp(3.2rem, 13vw, 5.8rem)',
          color: '#e8c868',
          textShadow: '0 0 40px rgba(200,160,40,0.65), 0 0 80px rgba(200,160,40,0.25)',
          letterSpacing: '0.12em',
          fontWeight: 700,
          margin: 0,
          lineHeight: 1.05,
        }}>汉字侠</h1>

        {/* Subtitle */}
        <p style={{
          marginTop: 18,
          fontSize: 'clamp(18px, 3.6vw, 22px)',
          color: '#e8c868',
          fontFamily: "'Cormorant Garamond', serif",
          letterSpacing: '0.06em',
          textAlign: 'center',
          maxWidth: 340,
          lineHeight: 1.45,
          fontWeight: 600,
        }}>
          Welcome to Hanzi Samurai
        </p>

        {/* Tagline */}
        <p style={{
          marginTop: 12,
          fontSize: 'clamp(15px, 2.8vw, 17px)',
          color: '#eadfc4',
          fontFamily: 'Georgia, serif',
          textAlign: 'center',
          maxWidth: 320,
          lineHeight: 1.55,
        }}>
          Learn Chinese the way your brain actually works.
        </p>

        {/* Divider */}
        <div style={{
          marginTop: 28,
          width: 48,
          height: 1,
          background: 'rgba(200,160,60,0.25)',
        }} />

        {/* CTA */}
        <button
          onClick={onNext}
          style={s.nextBtn}
        >
          How it works →
        </button>
      </div>
    </div>
  );
}

// ── Screen 2: How it works ───────────────────────────────────────────────────

function Screen2({ onNext, onBack }) {
  return (
    <div style={s.screen}>
      <h2 style={s.headline}>Learn → Review → Master</h2>

      {/* Flow arrows */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '20px 0 28px' }}>
        {['Learn', 'Review', 'Master'].map((label, i) => (
          <React.Fragment key={label}>
            {i > 0 && (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(200,160,80,0.35)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <polyline points="9 18 15 12 9 6"/>
              </svg>
            )}
            <div style={{
              padding: '6px 16px',
              borderRadius: 20,
              background: 'rgba(200,160,60,0.14)',
              border: '1px solid rgba(200,160,60,0.45)',
              color: '#eadfc4',
              fontSize: 14,
              fontWeight: 600,
              fontFamily: "'Cormorant Garamond', serif",
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
            }}>
              {label}
            </div>
          </React.Fragment>
        ))}
      </div>

      {/* Three drill type cards */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        width: '100%',
        maxWidth: 360,
        marginBottom: 8,
      }}>
        {DRILLS.map(drill => (
          <div key={drill.label} style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '14px 16px',
            borderRadius: 12,
            background: drill.bg,
            border: `1px solid ${drill.border}`,
          }}>
            {/* Icon */}
            <div style={{
              width: 42,
              height: 42,
              borderRadius: 10,
              background: `${drill.color}18`,
              border: `1px solid ${drill.color}44`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              {drill.icon}
            </div>

            {/* Text */}
            <div style={{ textAlign: 'left' }}>
              <div style={{
                fontFamily: "'Cormorant Garamond', serif",
                fontSize: 17,
                fontWeight: 700,
                color: drill.color,
                letterSpacing: '0.06em',
                marginBottom: 4,
                textTransform: 'uppercase',
              }}>
                {drill.label}
              </div>
              <div style={{
                fontSize: 14,
                color: '#eadfc4',
                fontFamily: 'Georgia, serif',
                lineHeight: 1.45,
              }}>
                {drill.desc}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Nav buttons */}
      <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
        <button onClick={onBack} style={s.backBtn}>← Back</button>
        <button onClick={onNext} style={s.nextBtn}>Next →</button>
      </div>
    </div>
  );
}

// ── Screen 3: Start ───────────────────────────────────────────────────────────

function Screen3({ onStartLearning, onTakeTour, onBack }) {
  return (
    <div style={s.screen}>
      {/* Background decoration */}
      <div style={{
        position: 'absolute',
        fontSize: 'clamp(180px, 40vw, 260px)',
        color: 'rgba(200,160,60,0.03)',
        fontFamily: "'Noto Serif SC', serif",
        userSelect: 'none',
        pointerEvents: 'none',
        zIndex: 0,
      }}>学</div>

      <div style={{ position: 'relative', zIndex: 1 }}>
        <h2 style={s.headline}>Ready to begin?</h2>

        <p style={{
          fontSize: 'clamp(15px, 2.8vw, 17px)',
          color: '#eadfc4',
          lineHeight: 1.6,
          maxWidth: 340,
          margin: '14px auto 30px',
          fontFamily: 'Georgia, serif',
          textAlign: 'center',
        }}>
          Start with HSK 1 to build a solid foundation, or jump into any topic you like.
        </p>

        {/* Primary CTA */}
        <button
          onClick={onStartLearning}
          style={s.ctaBtn}
        >
          Start Learning →
        </button>

        {/* Secondary CTA */}
        <button
          onClick={onTakeTour}
          style={s.tourBtn}
        >
          Take a quick tour
        </button>

        {/* Back */}
        <button onClick={onBack} style={{ ...s.backBtn, marginTop: 20, fontSize: 12 }}>
          ← Back
        </button>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function OnboardingFlow({ onComplete, srsMap = {} }) {
  const [step, setStep] = useState(1);

  const handleComplete = () => {
    try { localStorage.setItem('hanzi_seen_intro', '1'); } catch {}
    // Write '1' to match the minimal UI's flag value (it accepts both, but
    // keeping writers consistent avoids the mismatch entirely).
    try { localStorage.setItem('hanzi_onboarded', '1'); } catch {}
    onComplete();
  };

  const TOTAL = 3;

  return (
    <div style={s.overlay}>

      {/* ── Zone 1: Pagination dots ── */}
      <div style={s.dotsZone}>
        {Array.from({ length: TOTAL }, (_, i) => (
          <div key={i} style={{
            width: 7,
            height: 7,
            borderRadius: '50%',
            background: i + 1 === step ? '#e8c868' : 'rgba(200,160,80,0.2)',
            transition: 'background 0.3s',
          }} />
        ))}
      </div>

      {/* ── Zone 2: Content ── */}
      <div style={s.contentZone}>
        {step === 1 && <Screen1 onNext={() => setStep(2)} />}
        {step === 2 && <Screen2 onNext={() => setStep(3)} onBack={() => setStep(1)} />}
        {step === 3 && <Screen3 onStartLearning={handleComplete} onTakeTour={() => setStep(1)} onBack={() => setStep(2)} />}
      </div>

    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const s = {
  overlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 300,
    background: '#18100a',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    userSelect: 'none',
    animation: 'fadeIn 0.4s ease-out',
  },

  dotsZone: {
    display: 'flex',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 'calc(env(safe-area-inset-top, 0px) + 20px)',
    paddingBottom: 12,
    flexShrink: 0,
  },

  contentZone: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    padding: '16px 28px',
    maxWidth: 480,
    overflowY: 'auto',
    WebkitOverflowScrolling: 'touch',
  },

  screen: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    width: '100%',
    position: 'relative',
    animation: 'fadeInUp 0.3s ease-out',
  },

  headline: {
    fontFamily: "'Cormorant Garamond', serif",
    fontSize: 'clamp(24px, 5.5vw, 32px)',
    color: '#e8c868',
    letterSpacing: '0.06em',
    fontWeight: 700,
    margin: 0,
    lineHeight: 1.2,
    textTransform: 'uppercase',
  },

  backBtn: {
    background: 'transparent',
    border: '1px solid rgba(200,160,80,0.35)',
    borderRadius: 10,
    color: '#c7b28b',
    fontSize: 15,
    fontWeight: 600,
    padding: '11px 22px',
    cursor: 'pointer',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    fontFamily: "'Cormorant Garamond', serif",
  },

  nextBtn: {
    background: 'rgba(200,160,60,0.18)',
    border: '1px solid rgba(200,160,60,0.6)',
    borderRadius: 10,
    color: '#e8c868',
    fontSize: 16,
    fontWeight: 700,
    padding: '13px 30px',
    cursor: 'pointer',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    fontFamily: "'Cormorant Garamond', serif",
    transition: 'background 0.15s',
  },

  ctaBtn: {
    background: 'linear-gradient(135deg, rgba(200,160,60,0.28) 0%, rgba(200,160,60,0.16) 100%)',
    border: '1px solid rgba(232,200,104,0.85)',
    borderRadius: 12,
    color: '#e8c868',
    fontSize: 'clamp(16px, 3.4vw, 19px)',
    fontWeight: 700,
    padding: '15px 36px',
    cursor: 'pointer',
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    fontFamily: "'Cormorant Garamond', serif",
    boxShadow: '0 0 28px rgba(200,160,60,0.28)',
    transition: 'box-shadow 0.2s',
    marginBottom: 14,
    width: '100%',
    maxWidth: 300,
  },

  tourBtn: {
    background: 'transparent',
    border: '1px solid rgba(200,160,80,0.4)',
    borderRadius: 10,
    color: '#eadfc4',
    fontSize: 15,
    fontWeight: 600,
    padding: '12px 26px',
    cursor: 'pointer',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    fontFamily: "'Cormorant Garamond', serif",
    transition: 'border-color 0.15s, color 0.15s',
    width: '100%',
    maxWidth: 300,
  },
};