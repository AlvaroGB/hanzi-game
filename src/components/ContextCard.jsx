import React, { useState, useMemo } from 'react';

const BG_CHARS = '龙風雲山水火木金土日月星國字書道學問心力美善真'.split('');

// ── Reading in Context card ─────────────────────────────────────────────────
// Personality: Listening = flowing / wave — language washes over you.
// Shows a short sentence with the target word highlighted in gold.
// "What does [word] mean here?" → 3 meaning choices.
// After answer: green/red feedback + full English translation revealed.
// Auto-advances after 1.8s and calls onResult(5 | 1).

export default function ContextCard({ card, onResult }) {
  const [selected, setSelected] = useState(null);
  const bgChar = useMemo(() => BG_CHARS[Math.floor(Math.random() * BG_CHARS.length)], []);
  const answered = selected !== null;

  const { _sentence, _choices, _correctMeaning } = card;

  const isCorrect = (val) => val === _correctMeaning;

  const handleTap = (val) => {
    if (answered) return;
    setSelected(val);
    setTimeout(() => onResult(isCorrect(val) ? 5 : 1), 1800);
  };

  // ── Render sentence with target word highlighted ──────────────────────────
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

  // ── Button styles — aligned with benchmark palette ────────────────────────
  const correctStyle = { border: '2px solid rgba(74,222,128,0.70)',  background: 'rgba(16,185,129,0.10)', color: '#34d399' };
  const wrongStyle   = { border: '2px solid rgba(248,113,113,0.70)', background: 'rgba(239,68,68,0.08)',  color: '#f87171' };
  const dimStyle     = { border: '2px solid rgba(80,80,80,0.18)',    background: 'rgba(15,10,6,0.4)',     color: '#44403c' };
  const defaultStyle = { border: '2px solid rgba(217,169,78,0.22)',  background: 'rgba(15,10,6,0.82)',    color: '#f5ede0' };

  const buttonStyle = (val) => {
    if (!answered) return defaultStyle;
    if (isCorrect(val))   return correctStyle;
    if (val === selected) return wrongStyle;
    return dimStyle;
  };

  return (
    <div className="w-full flex flex-col items-center gap-5 md:gap-6 relative">

      {/* Decorative background character */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(120px,28vw,190px)', color: 'rgba(217,169,78,0.030)', lineHeight: 1, userSelect: 'none' }}>{bgChar}</span>
      </div>

      {/* Zone label */}
      <span
        className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full"
        style={{ background: 'rgba(217,169,78,0.10)', color: 'rgba(217,169,78,0.65)', border: '1px solid rgba(217,169,78,0.22)', fontFamily: "'Cinzel', serif", letterSpacing: '0.1em' }}
      >
        Reading Context · 阅读
      </span>

      {/* Sentence display — flowing gradient fade */}
      <div
        className="w-full rounded-2xl px-5 py-5 md:py-6 text-center relative z-10"
        style={{
          background: 'linear-gradient(180deg, rgba(15,10,6,0.82) 0%, rgba(15,10,6,0.75) 80%, rgba(15,10,6,0.60) 100%)',
          border: '1px solid rgba(217,169,78,0.18)',
          boxShadow: '0 2px 24px rgba(0,0,0,0.30), inset 0 1px 0 rgba(217,169,78,0.06)',
        }}
      >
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
                  color: '#d9a94e',
                  fontWeight: 700,
                  textShadow: '0 0 22px rgba(217,169,78,0.42)',
                  borderBottom: '2px solid rgba(217,169,78,0.45)',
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
          style={{ color: 'rgba(180,140,60,0.55)', letterSpacing: '0.03em' }}
        >
          {_sentence.py}
        </p>

        {/* English — revealed after answer */}
        {answered && (
          <p
            className="text-xs md:text-sm mt-2"
            style={{ color: '#9ca3af', animation: 'fadeIn 0.4s ease-out' }}
          >
            {_sentence.en}
          </p>
        )}
      </div>

      {/* Question */}
      <p className="text-sm md:text-base text-stone-300 text-center relative z-10">
        What does{' '}
        <span
          style={{
            fontFamily: "'Noto Serif SC', serif",
            color: '#d9a94e',
            fontWeight: 700,
            fontSize: '1.15em',
            textShadow: '0 0 12px rgba(217,169,78,0.28)',
          }}
        >
          {card.hanzi}
        </span>
        {' '}mean here?
      </p>

      {/* Choice buttons */}
      <div className="flex flex-col gap-2 w-full max-w-xs md:max-w-sm lg:max-w-lg relative z-10">
        {_choices.map((choice) => {
          const st = buttonStyle(choice);
          return (
            <button
              key={choice}
              onClick={() => handleTap(choice)}
              disabled={answered}
              className="w-full rounded-xl py-3 px-4 text-left transition-all duration-300"
              style={{
                background: st.background,
                border: st.border,
                color: st.color,
                fontSize: 'clamp(12px, 3vw, 14px)',
                fontWeight: 500,
                minHeight: '46px',
                cursor: answered ? 'default' : 'pointer',
              }}
            >
              {choice}
            </button>
          );
        })}
      </div>

      {/* Post-answer note */}
      {answered && (
        <p
          className="text-xs md:text-sm text-center font-semibold relative z-10"
          style={{
            color: isCorrect(selected) ? '#10b981' : '#f59e0b',
            animation: 'fadeIn 0.4s ease-out 0.1s both',
            fontFamily: "'Cinzel', serif",
            letterSpacing: '0.05em',
          }}
        >
          {isCorrect(selected) ? '✓ 正确 · Correct' : `✗  正确答案: ${_correctMeaning}`}
        </p>
      )}
    </div>
  );
}
