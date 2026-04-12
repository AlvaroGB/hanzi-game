import React, { useState } from 'react';
import { t, getSentenceTranslation, getShortWordTranslation } from '../utils/i18n.js';

// ── Collocation Card ─────────────────────────────────────────────────────────
// Production (说) drill — expressive output, using words in sentences
// Accent: coral #f87171
//
// Shows a sentence with the target word blanked out.
// "Which word completes this sentence?" — 2-3 synonym options.
// After answering: highlights the correct word back in the sentence.
// Auto-advances 1.8s after tap. Calls onResult(5 correct | 1 wrong).

const PR = '#f87171';          // production coral
const PR_DIM = 'rgba(248,113,113,0.55)';
const PR_BG  = 'rgba(248,113,113,0.08)';
const PR_BD  = 'rgba(248,113,113,0.25)';
const BODY = 'rgba(245,237,224,0.9)';
const MUTED = 'rgba(240,230,211,0.78)';

export default function CollocationCard({ card, onResult, uiLanguage = 'en' }) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
  const [selected, setSelected] = useState(null);
  const answered = selected !== null;

  const correct = (opt) => opt.hanzi === card._correctHanzi;
  const isCorrect = answered && correct({ hanzi: selected });

  const handleTap = (hanzi) => {
    if (answered) return;
    setSelected(hanzi);
    setTimeout(() => onResult(hanzi === card._correctHanzi ? 5 : 1), 1800);
  };

  // Render the blank sentence with highlighted slot
  const renderSentence = (zh) => {
    const parts = zh.split('＿＿');
    if (parts.length < 2) return <span style={{ color: '#e5d5b0' }}>{zh}</span>;
    return (
      <>
        <span style={{ color: '#e5d5b0' }}>{parts[0]}</span>
        <span
          style={{
            color: answered ? PR : '#6b7280',
            fontWeight: 700,
            borderBottom: answered ? `2px solid ${PR_DIM}` : '2px solid rgba(107,114,128,0.4)',
            padding: '0 2px',
            textShadow: answered ? `0 0 18px ${PR_BG}` : 'none',
          }}
        >
          {answered ? card._correctHanzi : '＿＿'}
        </span>
        <span style={{ color: '#e5d5b0' }}>{parts[1]}</span>
      </>
    );
  };

  // Button styles per state
  const optStyle = (hanzi) => {
    if (!answered) {
      return { border: `2px solid ${PR_BD}`, background: PR_BG, color: '#f5ede0' };
    }
    if (hanzi === card._correctHanzi) {
      return { border: '2px solid #10b981', background: 'rgba(16,185,129,0.10)', color: '#34d399' };
    }
    if (hanzi === selected) {
      return { border: '2px solid #ef4444', background: 'rgba(239,68,68,0.08)', color: '#f87171' };
    }
    return { border: '2px solid rgba(80,80,80,0.18)', background: 'rgba(15,10,6,0.4)', color: '#44403c' };
  };

  return (
    <div className="w-full flex flex-col items-center gap-4 md:gap-5">

      {/* Sentence display */}
      <div className="w-full px-2 py-2 text-center">
        <p
          style={{
            fontFamily: "'Noto Serif SC', serif",
            fontSize: 'clamp(22px, 6vw, 30px)',
            letterSpacing: '0.05em',
            lineHeight: 1.4,
          }}
        >
          {renderSentence(card._blankSentence)}
        </p>

        {/* Pinyin */}
        <p className="text-xs md:text-sm mt-2" style={{ color: `${PR_DIM}` }}>
          {card._sentence.py}
        </p>

        {/* English — revealed after answer */}
        {answered && (
          <p
            className="text-xs md:text-sm mt-1"
            style={{ color: MUTED, animation: 'fadeIn 0.4s ease-out', lineHeight: 1.55, fontWeight: 500 }}
          >
            {getSentenceTranslation(card._sentence, uiLanguage, card)}
          </p>
        )}
      </div>

      {/* Question */}
      <p className="text-sm md:text-base text-center" style={{ color: MUTED, fontWeight: 500, lineHeight: 1.55, maxWidth: 520 }}>
        {tt('Which word completes this sentence?')}
      </p>

      {/* Option buttons */}
      <div className="flex flex-col gap-2 w-full max-w-xs md:max-w-sm lg:max-w-lg">
        {card._options.map((opt) => {
          const st = optStyle(opt.hanzi);
          return (
            <button
              key={opt.hanzi}
              onClick={() => handleTap(opt.hanzi)}
              disabled={answered}
              className="w-full rounded-xl py-3 lg:py-3.5 px-4 flex items-center gap-3 transition-all duration-200 active:scale-95"
              style={{ ...st, cursor: answered ? 'default' : 'pointer' }}
            >
              <span
                style={{
                  fontFamily: "'Noto Serif SC', serif",
                  fontSize: 'clamp(18px, 5vw, 24px)',
                  lineHeight: 1,
                  minWidth: '2ch',
                  fontWeight: 600,
                }}
              >
                {opt.hanzi}
              </span>
              <span style={{ fontSize: 'clamp(13px, 2.8vw, 15px)', opacity: 0.92, color: st.color === '#44403c' ? '#8b8175' : BODY, fontWeight: 500 }}>
                {getShortWordTranslation(opt, uiLanguage)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Post-answer note */}
      {answered && (
        <div
          className="text-center px-4"
          style={{ animation: 'fadeIn 0.4s ease-out 0.1s both' }}
        >
          <p
            className="text-xs md:text-sm font-semibold mb-1"
            style={{ color: isCorrect ? '#10b981' : '#f59e0b' }}
          >
            {isCorrect
              ? `✓ 正确 · ${tt('{hanzi} fits perfectly', { hanzi: card._correctHanzi })}`
              : `✗ ${tt('The correct word is {hanzi} ({meaning})', { hanzi: card._correctHanzi, meaning: getShortWordTranslation(card, uiLanguage) })}`}
          </p>
          {card._note && (
            <p className="text-[11px] md:text-sm leading-relaxed italic" style={{ color: 'rgba(240,230,211,0.72)' }}>
              {card._note}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
