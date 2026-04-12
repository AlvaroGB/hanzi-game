import { useState, useMemo } from 'react';
import { t, getShortWordTranslation } from '../utils/i18n.js';

const BG_CHARS = '龙風雲山水火木金土日月星國字書道學問心力美善真'.split('');

/**
 * WritingQuizCard — quiz-style sub-drills for the Writing skill session.
 * Personality: Writing — purple / teal ink aesthetic.
 *
 * Sub-types (card._writingSubtype):
 *   charPick       — see pinyin + meaning → tap the correct hanzi from 4 tiles
 *   radicalSpot    — see the hanzi → identify one of its radical components from 4 tiles
 *   componentBuild — see meaning + pinyin → tap component tiles in any order to assemble the word
 *
 * onResult: ('easy' | 'good' | 'barely') => void
 *   easy   → correct on first try (SRS rating 4 = Good)
 *   good   → correct after one wrong attempt (rating 4 = Good)
 *   barely → gave up / revealed (rating 2)
 */
export default function WritingQuizCard({ card, onResult, uiLanguage = 'en' }) {
  const { _writingSubtype: sub } = card;
  if (sub === 'charPick')       return <CharPickDrill       card={card} onResult={onResult} uiLanguage={uiLanguage} />;
  if (sub === 'radicalSpot')    return <RadicalSpotDrill    card={card} onResult={onResult} uiLanguage={uiLanguage} />;
  if (sub === 'componentBuild') return <ComponentBuildDrill card={card} onResult={onResult} uiLanguage={uiLanguage} />;
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared style tokens — Writing palette (purple / teal)
// ─────────────────────────────────────────────────────────────────────────────
const PURPLE     = 'rgba(167,139,250,1)';
const PURPLE_DIM = 'rgba(167,139,250,0.5)';
const TEAL       = '#5eead4';
const STONE_DIM  = 'rgba(240,230,211,0.5)';
const CORRECT_BG = 'rgba(94,234,212,0.12)';
const CORRECT_BD = 'rgba(94,234,212,0.55)';
const CORRECT_FG = TEAL;
const WRONG_BG   = 'rgba(248,113,113,0.12)';
const WRONG_BD   = 'rgba(248,113,113,0.55)';
const WRONG_FG   = '#f87171';
const IDLE_BG    = 'rgba(167,139,250,0.07)';
const IDLE_BD    = 'rgba(167,139,250,0.22)';
const IDLE_FG    = '#f5ede0';
const UI_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

// Badge pill — purple variant matching Writing palette
function BadgeLabel({ text }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        background: 'rgba(167,139,250,0.10)',
        border: '1px solid rgba(167,139,250,0.22)',
        borderRadius: '999px',
        padding: '3px 10px',
        fontFamily: UI_FONT,
        fontSize: '11px',
        color: PURPLE_DIM,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        fontWeight: 700,
        marginBottom: '20px',
      }}
    >
      {text}
    </span>
  );
}

// Decorative background character — purple tint
function DrillBg({ char }) {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden"
      aria-hidden="true"
    >
      <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(120px,28vw,190px)', color: 'rgba(167,139,250,0.025)', lineHeight: 1, userSelect: 'none' }}>{char}</span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. charPick: meaning + pinyin → pick correct hanzi
// ─────────────────────────────────────────────────────────────────────────────
function CharPickDrill({ card, onResult, uiLanguage = 'en' }) {
  // Lock the shuffle to avoid re-shuffling on re-render
  const options = useMemo(() => [
    { ...card, _correct: true },
    ...card._distractors.map(d => ({ ...d, _correct: false })),
  ].sort(() => Math.random() - 0.5), []); // eslint-disable-line react-hooks/exhaustive-deps

  const [feedback, setFeedback] = useState(null); // { idx, correct }
  const [hadError, setHadError]  = useState(false);
  const bgChar = useMemo(() => BG_CHARS[Math.floor(Math.random() * BG_CHARS.length)], []);

  const handlePick = (opt, idx) => {
    if (feedback) return;
    if (opt._correct) {
      setFeedback({ idx, correct: true });
      setTimeout(() => onResult(hadError ? 'good' : 'easy'), 650);
    } else {
      setFeedback({ idx, correct: false });
      setHadError(true);
      setTimeout(() => setFeedback(null), 850);
    }
  };

  return (
    <div className="flex flex-col items-center w-full px-4 py-6 md:py-8 relative">
      <DrillBg char={bgChar} />
      <BadgeLabel text={t(uiLanguage, 'Which character?')} />

      <p style={{ color: TEAL, fontSize: 'clamp(20px, 3vw, 30px)', fontWeight: 500, marginBottom: 4, position: 'relative', zIndex: 10 }}>
        {card.pinyin}
      </p>
      <p style={{ color: 'rgba(240,230,211,0.82)', fontSize: 'clamp(15px, 1.8vw, 19px)', marginBottom: 36, position: 'relative', zIndex: 10, fontWeight: 500, lineHeight: 1.55 }}>
        {getShortWordTranslation(card, uiLanguage)}
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, width: '100%', maxWidth: 320, position: 'relative', zIndex: 10 }}>
        {options.map((opt, i) => {
          const isSel = feedback?.idx === i;
          const isOk  = isSel && feedback?.correct;
          const isBad = isSel && !feedback?.correct;
          return (
            <button
              key={i}
              onClick={() => handlePick(opt, i)}
              style={{
                height: 84,
                fontSize: 40,
                fontFamily: "'Noto Serif SC', serif",
                borderRadius: 16,
                border: `${isOk || isBad ? 2 : 1}px solid ${isOk ? CORRECT_BD : isBad ? WRONG_BD : IDLE_BD}`,
                background: isOk ? CORRECT_BG : isBad ? WRONG_BG : IDLE_BG,
                color: isOk ? CORRECT_FG : isBad ? WRONG_FG : IDLE_FG,
                cursor: 'pointer',
                transition: 'transform 0.15s, border-color 0.15s, background-color 0.15s, color 0.15s, box-shadow 0.15s',
                transform: isBad ? 'scale(0.94)' : 'scale(1)',
                boxShadow: isOk ? `0 0 24px rgba(94,234,212,0.18)` : 'none',
              }}
            >
              {opt.hanzi}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. radicalSpot: see hanzi → pick its radical component
// ─────────────────────────────────────────────────────────────────────────────
function RadicalSpotDrill({ card, onResult, uiLanguage = 'en' }) {
  const [feedback, setFeedback] = useState(null);
  const [hadError, setHadError]  = useState(false);
  const bgChar = useMemo(() => BG_CHARS[Math.floor(Math.random() * BG_CHARS.length)], []);

  const handlePick = (opt, idx) => {
    if (feedback) return;
    if (opt._isCorrect) {
      setFeedback({ idx, correct: true });
      setTimeout(() => onResult(hadError ? 'good' : 'easy'), 650);
    } else {
      setFeedback({ idx, correct: false });
      setHadError(true);
      setTimeout(() => setFeedback(null), 850);
    }
  };

  return (
    <div className="flex flex-col items-center w-full px-4 py-6 md:py-8 relative">
      <DrillBg char={bgChar} />
      <BadgeLabel text={t(uiLanguage, 'Spot the Component')} />

      {/* Target hanzi — large */}
      <p style={{
        fontSize: 'clamp(64px, 12vw, 96px)',
        fontFamily: "'Noto Serif SC', serif",
        color: '#f5ede0',
        lineHeight: 1,
        marginBottom: 36,
        textShadow: `0 0 40px ${PURPLE_DIM}`,
        position: 'relative',
        zIndex: 10,
      }}>
        {card.hanzi[0]}
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%', maxWidth: 340, position: 'relative', zIndex: 10 }}>
        {card._radicalOptions.map((opt, i) => {
          const isSel = feedback?.idx === i;
          const isOk  = isSel && feedback?.correct;
          const isBad = isSel && !feedback?.correct;
          return (
            <button
              key={i}
              onClick={() => handlePick(opt, i)}
              style={{
                padding: '14px 8px',
                borderRadius: 14,
                border: `${isOk || isBad ? 2 : 1}px solid ${isOk ? CORRECT_BD : isBad ? WRONG_BD : IDLE_BD}`,
                background: isOk ? CORRECT_BG : isBad ? WRONG_BG : IDLE_BG,
                cursor: 'pointer',
                transition: 'all 0.15s',
                transform: isBad ? 'scale(0.94)' : 'scale(1)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
                boxShadow: isOk ? `0 0 18px rgba(94,234,212,0.15)` : 'none',
              }}
            >
              <span style={{ fontSize: 30, fontFamily: "'Noto Serif SC', serif", color: isOk ? CORRECT_FG : isBad ? WRONG_FG : '#e8c868' }}>
                {opt.form || opt.hz}
              </span>
              <span style={{ fontSize: 12, color: isOk ? CORRECT_FG : isBad ? WRONG_FG : 'rgba(240,230,211,0.75)', lineHeight: 1.3, textAlign: 'center', fontWeight: 500 }}>
                {opt.meaning?.split('/')[0].trim().slice(0, 18)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. componentBuild: tap tiles to assemble the word
// ─────────────────────────────────────────────────────────────────────────────
function ComponentBuildDrill({ card, onResult, uiLanguage = 'en' }) {
  const [placed, setPlaced]     = useState([]); // ordered indices of correct taps
  const [failed, setFailed]     = useState(null);
  const [done, setDone]         = useState(false);
  const [hadError, setHadError] = useState(false);
  const bgChar = useMemo(() => BG_CHARS[Math.floor(Math.random() * BG_CHARS.length)], []);

  const options   = card._componentOptions;  // shuffled array with _isCorrect flag
  const needed    = card._components.length;

  const getChar = (opt) => opt.char || opt.form || opt.hz || '?';

  const handleTap = (opt, idx) => {
    if (done || placed.includes(idx)) return;
    if (opt._isCorrect) {
      const next = [...placed, idx];
      setPlaced(next);
      if (next.length >= needed) {
        setDone(true);
        setTimeout(() => onResult(hadError ? 'good' : 'easy'), 900);
      }
    } else {
      setFailed(idx);
      setHadError(true);
      setTimeout(() => setFailed(null), 700);
    }
  };

  return (
    <div className="flex flex-col items-center w-full px-4 py-6 md:py-8 relative">
      <DrillBg char={bgChar} />
      <BadgeLabel text={t(uiLanguage, 'Build the Character')} />

      <p style={{ color: TEAL, fontSize: 'clamp(20px, 3vw, 30px)', fontWeight: 500, marginBottom: 4, position: 'relative', zIndex: 10 }}>
        {card.pinyin}
      </p>
      <p style={{ color: 'rgba(240,230,211,0.82)', fontSize: 'clamp(15px, 1.8vw, 19px)', marginBottom: 28, position: 'relative', zIndex: 10, fontWeight: 500, lineHeight: 1.55 }}>
        {getShortWordTranslation(card, uiLanguage)}
      </p>

      {/* Assembly tray — slots fill left-to-right as user taps */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 28, minHeight: 64, position: 'relative', zIndex: 10 }}>
        {card._components.map((_, i) => {
          const tile = placed[i] !== undefined ? options[placed[i]] : null;
          return (
            <div
              key={i}
              style={{
                width: 58, height: 58,
                borderRadius: 12,
                border: tile
                  ? `1px solid ${CORRECT_BD}`
                  : '1px dashed rgba(167,139,250,0.28)',
                background: tile ? CORRECT_BG : 'rgba(167,139,250,0.04)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 28,
                fontFamily: "'Noto Serif SC', serif",
                color: CORRECT_FG,
                transition: 'all 0.25s',
                boxShadow: tile ? `0 0 16px rgba(94,234,212,0.12)` : 'none',
              }}
            >
              {tile ? getChar(tile) : ''}
            </div>
          );
        })}

        {/* Reveal: assembled character appears when complete */}
        {done && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingLeft: 6, animation: 'fadeInUp 0.35s ease-out' }}>
            <span style={{ color: PURPLE_DIM, fontSize: 20 }}>→</span>
            <span style={{ fontSize: 44, fontFamily: "'Noto Serif SC', serif", color: TEAL, textShadow: `0 0 28px rgba(94,234,212,0.32)` }}>
              {card.hanzi}
            </span>
          </div>
        )}
      </div>

      {/* Component tile grid */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', maxWidth: 380, position: 'relative', zIndex: 10 }}>
        {options.map((opt, i) => {
          const isPlaced = placed.includes(i);
          const isFailed = failed === i;
          return (
            <button
              key={i}
              onClick={() => handleTap(opt, i)}
              disabled={isPlaced}
              style={{
                width: 76, height: 76,
                borderRadius: 14,
                border: `${isFailed ? 2 : 1}px solid ${isFailed ? WRONG_BD : isPlaced ? 'rgba(94,234,212,0.35)' : IDLE_BD}`,
                background: isFailed ? WRONG_BG : isPlaced ? 'rgba(94,234,212,0.08)' : IDLE_BG,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
                cursor: isPlaced ? 'default' : 'pointer',
                opacity: isPlaced ? 0.35 : 1,
                transition: 'transform 0.15s, border-color 0.15s, background-color 0.15s, color 0.15s, box-shadow 0.15s',
                transform: isFailed ? 'scale(0.93)' : 'scale(1)',
                boxShadow: isFailed ? `0 0 14px rgba(248,113,113,0.12)` : 'none',
              }}
            >
              <span style={{ fontSize: 30, fontFamily: "'Noto Serif SC', serif", color: isFailed ? WRONG_FG : isPlaced ? CORRECT_FG : IDLE_FG }}>
                {getChar(opt)}
              </span>
              <span style={{ fontSize: 11, color: 'rgba(240,230,211,0.72)', lineHeight: 1.2, textAlign: 'center', maxWidth: 80, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }}>
                {(opt.meaning || '').split('/')[0].trim().slice(0, 12)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
