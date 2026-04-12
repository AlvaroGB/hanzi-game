import React, { useState } from 'react';
import { t, getSentenceTranslation, getShortWordTranslation } from '../utils/i18n.js';

// ── Reading in Context card ──────────────────────────────────────────────────
// Reading (读) drill — reading & contextual comprehension
// Accent: sky blue #38bdf8 (reading/comprehension feel)
//
// Shows a short sentence with the target word highlighted.
// "What does [word] mean here?" → 3 meaning choices.
// After answer: green/red feedback + full English translation revealed.
// Auto-advances after 1.8s and calls onResult(5 | 1).

const SB = '#38bdf8';           // sky blue — reading/context feel
const SB_DIM = 'rgba(56,189,248,0.55)';
const SB_BG  = 'rgba(56,189,248,0.07)';
const SB_BD  = 'rgba(56,189,248,0.22)';
const BODY = 'rgba(245,237,224,0.9)';
const MUTED = 'rgba(240,230,211,0.8)';

export default function ContextCard({ card, onResult, uiLanguage = 'en' }) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
  const [selected, setSelected] = useState(null);
  const answered = selected !== null;

  const { _sentence, _choices, _correctMeaning, _choiceVocabs } = card;
  const choiceItems = _choiceVocabs || _choices || [];

  const getChoiceLabel = (choice) => typeof choice === 'string' ? choice : getShortWordTranslation(choice, uiLanguage);
  const isCorrect = (val) => (_choiceVocabs ? val?.id === card.id : val === _correctMeaning);

  const handleTap = (val) => {
    if (answered) return;
    setSelected(val);
    setTimeout(() => onResult(isCorrect(val) ? 5 : 1), 1800);
  };

  // ── Render sentence with target word highlighted ────────────────────────
  const renderHighlighted = (zh, hanzi) => {
    const parts = [];
    let remaining = zh;
    let idx = remaining.indexOf(hanzi);
    while (idx !== -1) {
      if (idx > 0) parts.push({ text: remaining.slice(0, idx), highlight: false });
      parts.push({ text: hanzi, highlight: true });
      remaining = remaining.slice(idx + hanzi.length);
      idx = remaining.indexOf(hanzi);
    }
    if (remaining) parts.push({ text: remaining, highlight: false });
    return parts;
  };

  const sentenceParts = renderHighlighted(_sentence.zh, card.hanzi);

  // ── Button styles ────────────────────────────────────────────────────────
  const correctStyle = { border: '2px solid #10b981', background: 'rgba(16,185,129,0.10)', color: '#34d399' };
  const wrongStyle   = { border: '2px solid #ef4444', background: 'rgba(239,68,68,0.08)',  color: '#f87171' };
  const dimStyle     = { border: '2px solid rgba(80,80,80,0.18)', background: 'rgba(15,10,6,0.4)', color: '#44403c' };
  const defaultStyle = { border: `2px solid ${SB_BD}`, background: SB_BG, color: '#f5ede0' };

  const buttonStyle = (val) => {
    if (!answered) return defaultStyle;
    if (isCorrect(val))   return correctStyle;
    if (val === selected) return wrongStyle;
    return dimStyle;
  };

  return (
    <div className="w-full flex flex-col items-center gap-5 md:gap-6">

      {/* Sentence display */}
      <div className="w-full px-2 py-2 text-center">
        {/* Chinese sentence */}
        <p
          className="leading-snug mb-2"
          style={{
            fontFamily: "'Noto Serif SC', serif",
            fontSize: 'clamp(22px, 6vw, 32px)',
            letterSpacing: '0.05em',
          }}
        >
          {sentenceParts.map((part, i) =>
            part.highlight ? (
              <span
                key={i}
                style={{
                  color: SB,
                  fontWeight: 700,
                  textShadow: `0 0 18px ${SB_BG}`,
                  borderBottom: `2px solid ${SB_DIM}`,
                }}
              >
                {part.text}
              </span>
            ) : (
              <span key={i} style={{ color: '#e5d5b0' }}>
                {part.text}
              </span>
            )
          )}
        </p>

        {/* Pinyin */}
        <p
          className="text-xs md:text-sm"
          style={{ color: SB_DIM, letterSpacing: '0.03em' }}
        >
          {_sentence.py}
        </p>

        {/* English — revealed after answer */}
        {answered && (
          <p
            className="text-xs md:text-sm mt-2"
            style={{ color: MUTED, animation: 'fadeIn 0.4s ease-out', lineHeight: 1.55, fontWeight: 500 }}
          >
            {getSentenceTranslation(_sentence, uiLanguage, card)}
          </p>
        )}
      </div>

      {/* Question */}
      <p className="text-sm md:text-base text-center" style={{ color: MUTED, fontWeight: 500, lineHeight: 1.55, maxWidth: 560 }}>
        {uiLanguage === 'spanish' ? '¿Qué significa ' : 'What does '}
        <span
          style={{
            fontFamily: "'Noto Serif SC', serif",
            color: SB,
            fontWeight: 700,
            fontSize: '1.15em',
          }}
        >
          {card.hanzi}
        </span>
        {uiLanguage === 'spanish' ? ' aquí?' : ' mean here?'}
      </p>

      {/* Choice buttons */}
      <div className="flex flex-col gap-2 w-full max-w-xs md:max-w-sm lg:max-w-lg">
        {choiceItems.map((choice) => {
          const st = buttonStyle(choice);
          return (
            <button
              key={typeof choice === 'string' ? choice : choice.id}
              onClick={() => handleTap(choice)}
              disabled={answered}
              className="w-full rounded-xl py-3 lg:py-3.5 px-4 text-left transition-all duration-200 active:scale-95"
              style={{
                background: st.background,
                border: st.border,
                color: st.color === '#44403c' ? '#8b8175' : BODY,
                fontSize: 'clamp(13px, 3vw, 15px)',
                fontWeight: 600,
                minHeight: '46px',
                cursor: answered ? 'default' : 'pointer',
                lineHeight: 1.45,
              }}
            >
              {getChoiceLabel(choice)}
            </button>
          );
        })}
      </div>

      {/* Post-answer note */}
      {answered && (
        <p
          className="text-xs md:text-sm text-center font-semibold"
          style={{
            color: isCorrect(selected) ? '#10b981' : '#f59e0b',
            animation: 'fadeIn 0.4s ease-out 0.1s both',
          }}
        >
          {isCorrect(selected) ? `✓ 正确 · ${tt('Correct')}` : `✗  正确答案: ${_choiceVocabs ? getShortWordTranslation(card, uiLanguage) : _correctMeaning}`}
        </p>
      )}
    </div>
  );
}
