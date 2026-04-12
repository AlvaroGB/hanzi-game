import React, { useState } from 'react';
import { t, getShortWordTranslation } from '../utils/i18n.js';

// ── Character Meaning Card ────────────────────────────────────────────────────
// Reading (读) drill — character recognition
// Accent: emerald #34d399
//
// Shows a single Hanzi character with its breakdown hint.
// "What does this character mean?" — tap to reveal meaning + breakdown.
// Rate yourself: self-assessed recall. Calls onResult(rating 0–5).

const EM = '#34d399';
const EM_DIM = 'rgba(52,211,153,0.5)';
const EM_BG  = 'rgba(52,211,153,0.07)';
const BODY = 'rgba(245,237,224,0.9)';
const MUTED = 'rgba(240,230,211,0.78)';

export default function CharMeaningCard({ card, onResult, uiLanguage = 'en' }) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
  const [revealed, setRevealed] = useState(false);

  const { _breakdown, _targetChar } = card;
  const meaning = getShortWordTranslation(card, uiLanguage) || '?';

  const handleReveal = () => {
    if (!revealed) setRevealed(true);
  };

  return (
    <div className="w-full flex flex-col items-center gap-5 md:gap-6">

      {/* Prompt */}
      <p className="text-sm md:text-base text-center" style={{ color: MUTED, fontWeight: 500, lineHeight: 1.55 }}>
        {tt('What does this character mean?')}
      </p>

      {/* Main character */}
      <button
        onClick={handleReveal}
        className="flex flex-col items-center gap-2 group"
        style={{ cursor: revealed ? 'default' : 'pointer' }}
        disabled={revealed}
      >
        <span
          style={{
            fontFamily: "'Noto Serif SC', serif",
            fontSize: 'clamp(80px, 20vw, 120px)',
            color: revealed ? EM : '#f5ede0',
            textShadow: revealed ? `0 0 40px ${EM_DIM}` : `0 0 30px rgba(245,237,224,0.15)`,
            lineHeight: 1,
            transition: 'color 0.3s, text-shadow 0.3s',
          }}
        >
          {_targetChar?.char ?? card.hanzi}
        </span>
        {!revealed && (
          <span
            className="text-xs uppercase tracking-widest"
            style={{ color: 'rgba(245,237,224,0.45)', letterSpacing: '0.14em', fontWeight: 600 }}
          >
            {tt('Tap to reveal')}
          </span>
        )}
      </button>

      {/* Breakdown hint (before reveal) */}
      {!revealed && _breakdown && (
        <p
          className="text-xs md:text-sm text-center px-4"
          style={{ color: 'rgba(245,237,224,0.5)', fontStyle: 'italic' }}
        >
          {_breakdown.map(b => b.char).join(' + ')}
        </p>
      )}

      {/* Revealed meaning */}
      {revealed && (
        <div
          className="flex flex-col items-center gap-2 text-center px-4"
          style={{ animation: 'fadeIn 0.35s ease-out' }}
        >
          <p
            className="font-semibold"
            style={{ color: BODY, fontSize: 'clamp(18px, 4vw, 24px)' }}
          >
            {meaning}
          </p>
          <p className="text-xs md:text-sm" style={{ color: EM_DIM }}>
            {card.pinyin}
          </p>
          {_breakdown && (
            <div className="flex flex-wrap justify-center gap-2 mt-1">
              {_breakdown.map((b, i) => (
                <span
                  key={i}
                  className="text-xs px-2 py-0.5 rounded-lg"
                  style={{ background: EM_BG, color: 'rgba(52,211,153,0.75)', border: '1px solid rgba(52,211,153,0.18)' }}
                >
                  {b.char}{b.meaning ? ` · ${b.meaning}` : ''}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Rating buttons — shown after reveal */}
      {revealed && (
        <div
          className="flex gap-2 md:gap-3 w-full max-w-xs md:max-w-sm"
          style={{ animation: 'fadeIn 0.4s ease-out 0.1s both' }}
        >
          {[
            { label: tt('Forgot'), rating: 0, color: '#78716c', bg: 'rgba(120,113,108,0.12)' },
            { label: tt('Hard'),   rating: 2, color: '#f59e0b', bg: 'rgba(245,158,11,0.10)' },
            { label: tt('Good'),   rating: 4, color: EM,        bg: EM_BG },
          ].map(({ label, rating, color, bg }) => (
            <button
              key={label}
              onClick={() => onResult(rating)}
              className="flex-1 rounded-xl py-2.5 md:py-3 text-sm font-semibold transition-all active:scale-95"
              style={{ background: bg, color, border: `1px solid ${color}40` }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
