import { useState } from 'react';
import { t } from '../utils/i18n.js';
const UI_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const DISPLAY_FONT = '"Cinzel", serif';
const BODY = '#eadfc4';
const MUTED = '#ccb792';
const SOFT = '#ab8d63';

// ── Skill chip data ────────────────────────────────────────────────────────────

const SKILLS = [
  { hanzi: '记', label: 'Recall',     color: '#d4a030' },
  { hanzi: '读', label: 'Read',       color: '#34d399' },
  { hanzi: '听', label: 'Listen',     color: '#38bdf8' },
  { hanzi: '用', label: 'Use',        color: '#f87171' },
  { hanzi: '发', label: 'Pronounce',  color: '#a78bfa' },
  { hanzi: '写', label: 'Write',      color: '#fb923c' },
];

// ── Fake radar geometry for Screen 3 preview ─────────────────────────────────

const RC = 80; // center
const RR = 56; // radius

function rPolarToXY(angleDeg, r) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: RC + r * Math.cos(rad), y: RC + r * Math.sin(rad) };
}

function rHexPoints(pct) {
  return [0, 1, 2, 3, 4, 5].map(i => {
    const { x, y } = rPolarToXY((360 / 6) * i, RR * pct);
    return `${x},${y}`;
  }).join(' ');
}

// Hardcoded partial skill data for the preview
const FAKE_PROFILE = [0.68, 0.42, 0.75, 0.30, 0.82, 0.55];
const fakePolyStr = FAKE_PROFILE.map((v, i) => {
  const { x, y } = rPolarToXY((360 / 6) * i, RR * v);
  return `${x},${y}`;
}).join(' ');

const FAKE_SKILL_COLORS = ['#d4a030', '#34d399', '#38bdf8', '#f87171', '#a78bfa', '#fb923c'];

// ── Screens ───────────────────────────────────────────────────────────────────

function Screen1({ tt }) {
  return (
    <div style={s.screen}>
      {/* Faint background character */}
      <div style={{
        position: 'absolute',
        fontSize: 'clamp(120px, 30vw, 200px)',
        color: 'rgba(200,160,60,0.04)',
        fontFamily: "'Noto Serif SC', serif",
        userSelect: 'none',
        pointerEvents: 'none',
        zIndex: 0,
      }}>字</div>

      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <h1 style={{
          fontFamily: DISPLAY_FONT,
          fontSize: 'clamp(3rem, 12vw, 5.5rem)',
          color: '#e8c868',
          textShadow: '0 0 32px rgba(200,160,40,0.7), 0 0 64px rgba(200,160,40,0.3)',
          letterSpacing: '0.1em',
          fontWeight: 700,
          margin: 0,
          lineHeight: 1.05,
        }}>汉字侠</h1>

        <p style={{
          marginTop: 20,
          fontSize: 'clamp(16px, 3vw, 20px)',
          color: BODY,
          fontFamily: UI_FONT,
          textAlign: 'center',
          lineHeight: 1.6,
          maxWidth: 320,
          fontWeight: 500,
        }}>
          {tt('Learn Chinese the way your brain actually works.')}
        </p>
      </div>
    </div>
  );
}

function Screen2({ tt }) {
  const topRow = SKILLS.slice(0, 3);
  const bottomRow = SKILLS.slice(3);

  const renderSkillChip = (sk) => (
    <div key={sk.hanzi} style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 5,
      minWidth: 60,
    }}>
      <div style={{
        width: 44,
        height: 44,
        borderRadius: '50%',
        background: `${sk.color}18`,
        border: `1.5px solid ${sk.color}55`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 20,
        fontFamily: "'Noto Serif SC', serif",
        color: sk.color,
      }}>
        {sk.hanzi}
      </div>
      <span style={{
        fontSize: 11,
        color: MUTED,
        fontFamily: UI_FONT,
        fontWeight: 700,
      }}>{sk.label}</span>
    </div>
  );

  return (
    <div style={s.screen}>
      <h2 style={s.headline}>
        {tt('Six skills.')}
        <br />
        {tt('One word at a time.')}
      </h2>

      {/* Skill chips rows */}
      <div style={{
        display: 'grid',
        gap: 14,
        margin: '24px 0',
        maxWidth: 360,
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          gap: 12,
        }}>
          {topRow.map(renderSkillChip)}
        </div>
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          gap: 12,
        }}>
          {bottomRow.map(renderSkillChip)}
        </div>
      </div>

      <p style={s.body}>
        {tt('Every word you learn is trained across recall, read, listen, use, pronounce, and write — your weakest skill always gets priority.')}
      </p>
    </div>
  );
}

function Screen3({ tt }) {
  return (
    <div style={s.screen}>
      <h2 style={s.headline}>{tt('Your progress, visualized.')}</h2>

      {/* Fake radar preview */}
      <div style={{ margin: '20px 0', width: 160, height: 160 }}>
        <svg viewBox="0 0 160 160" width="160" height="160" style={{ overflow: 'visible' }}>
          {/* Grid rings */}
          {[0.33, 0.66, 1].map(pct => (
            <polygon key={pct} points={rHexPoints(pct)}
              fill="none" stroke="rgba(200,160,80,0.1)" strokeWidth={1} />
          ))}

          {/* Axis lines */}
          {[0, 1, 2, 3, 4, 5].map(i => {
            const { x, y } = rPolarToXY((360 / 6) * i, RR);
            return <line key={i} x1={RC} y1={RC} x2={x} y2={y} stroke="rgba(200,160,80,0.08)" strokeWidth={1} />;
          })}

          {/* Data polygon */}
          <polygon points={fakePolyStr}
            fill="rgba(200,160,80,0.14)"
            stroke="rgba(200,160,80,0.55)"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />

          {/* Vertex dots */}
          {FAKE_PROFILE.map((v, i) => {
            const { x, y } = rPolarToXY((360 / 6) * i, RR * v);
            return <circle key={i} cx={x} cy={y} r={2.5} fill={FAKE_SKILL_COLORS[i]} />;
          })}
        </svg>
      </div>

      <p style={s.body}>
        {tt('This map shows how each word is settling into your brain, so you can see what to improve next. Finish your first Smart Session to unlock it.')}
      </p>
    </div>
  );
}

function Screen4({ tt }) {
  return (
    <div style={s.screen}>
      <h2 style={s.headline}>{tt('5 minutes a day.')}</h2>
      <p style={{ ...s.body, marginTop: 16 }}>
        {tt("That's all it takes. You'll land on your home screen next.")}
      </p>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function OnboardingFlow({ onComplete, srsMap = {}, uiLanguage = 'en' }) {
  const [step, setStep] = useState(1);
  const tt = (key, vars) => t(uiLanguage, key, vars);

  const handleComplete = () => {
    try { localStorage.setItem('hanzi_seen_intro', '1'); } catch {}
    try { localStorage.setItem('hanzi_onboarded', 'true'); } catch {}
    onComplete();
  };

  const TOTAL = 4;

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
        {step === 1 && <Screen1 tt={tt} />}
        {step === 2 && <Screen2 tt={tt} />}
        {step === 3 && <Screen3 tt={tt} />}
        {step === 4 && <Screen4 tt={tt} />}
      </div>

      {/* ── Zone 3: Navigation ── */}
      <div style={s.navZone}>
        {/* Back button — hidden on screen 1 */}
        {step > 1 ? (
          <button
            onClick={() => setStep(s => s - 1)}
            style={s.backBtn}
          >
            {uiLanguage === 'spanish' ? '← Volver' : '← Back'}
          </button>
        ) : (
          <div style={{ width: 72 }} />
        )}

        {/* Primary CTA */}
        {step < TOTAL ? (
          <button
            onClick={() => setStep(s => s + 1)}
            style={s.nextBtn}
          >
            {tt('Next →')}
          </button>
        ) : (
          <button
            onClick={handleComplete}
            style={s.ctaBtn}
          >
            {tt('See my study home →')}
          </button>
        )}
      </div>

    </div>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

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

  navZone: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 480,
    padding: '16px 28px',
    paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)',
    flexShrink: 0,
    gap: 12,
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
    fontFamily: DISPLAY_FONT,
    fontSize: 'clamp(18px, 4.5vw, 26px)',
    color: '#e8c868',
    letterSpacing: '0.04em',
    fontWeight: 700,
    margin: 0,
    lineHeight: 1.2,
  },

  body: {
    fontSize: 'clamp(15px, 2.7vw, 17px)',
    color: BODY,
    lineHeight: 1.7,
    maxWidth: 340,
    margin: '0 auto',
    fontFamily: UI_FONT,
    fontWeight: 500,
  },

  backBtn: {
    background: 'transparent',
    border: '1px solid rgba(90,74,58,0.4)',
    borderRadius: 10,
    color: MUTED,
    fontSize: 14,
    padding: '10px 18px',
    cursor: 'pointer',
    letterSpacing: '0.02em',
    minWidth: 72,
    fontFamily: UI_FONT,
    fontWeight: 600,
  },

  nextBtn: {
    background: 'rgba(200,160,60,0.1)',
    border: '1px solid rgba(200,160,60,0.35)',
    borderRadius: 10,
    color: '#c9a227',
    fontSize: 14,
    padding: '12px 28px',
    cursor: 'pointer',
    letterSpacing: '0.05em',
    minWidth: 110,
    fontFamily: UI_FONT,
    transition: 'background 0.15s',
    fontWeight: 700,
  },

  ctaBtn: {
    background: 'linear-gradient(135deg, rgba(200,160,60,0.18) 0%, rgba(200,160,60,0.1) 100%)',
    border: '1px solid rgba(200,160,60,0.55)',
    borderRadius: 12,
    color: '#e8c868',
    fontSize: 'clamp(13px, 3vw, 15px)',
    padding: '14px 28px',
    cursor: 'pointer',
    letterSpacing: '0.05em',
    fontFamily: UI_FONT,
    boxShadow: '0 0 24px rgba(200,160,60,0.15)',
    transition: 'box-shadow 0.2s',
    flex: 1,
    maxWidth: 260,
    fontWeight: 700,
  },
};
