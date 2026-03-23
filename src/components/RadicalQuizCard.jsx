import React, { useState } from 'react';

// ── Radical Quiz Card ───────────────────────────────────────────────────────
// Two question types:
//
//  'meaning'  — Show the radical form (e.g. 氵). "What does this component mean?"
//               Four meaning choices as text buttons.
//
//  'identify' — Show the radical form + its meaning. "Which character contains [form]?"
//               Three large character buttons; tap the one that has the radical.
//
// Auto-advances after 1.4s and calls onResult(5 correct | 0 wrong).

export default function RadicalQuizCard({ card, onResult }) {
  const [selected, setSelected] = useState(null);  // chosen value (string)
  const answered = selected !== null;

  const def  = card._radicalDef;
  const type = card._questionType;
  const radical = def.form || def.hz;

  // ── Answer check ──────────────────────────────────────────────────────────
  const isCorrect = (val) =>
    type === 'meaning'
      ? val === card._correctMeaning
      : val === card._targetChar;

  const handleTap = (val) => {
    if (answered) return;
    setSelected(val);
    const correct = isCorrect(val);
    setTimeout(() => onResult(correct ? 5 : 0), 1400);
  };

  // ── Shared colors ─────────────────────────────────────────────────────────
  const correctStyle   = { border: '2px solid #10b981', background: 'rgba(16,185,129,0.10)', color: '#34d399' };
  const wrongStyle     = { border: '2px solid #ef4444', background: 'rgba(239,68,68,0.08)',  color: '#f87171' };
  const dimStyle       = { border: '2px solid rgba(100,100,100,0.18)', background: 'rgba(15,10,6,0.5)', color: '#44403c' };
  const defaultStyle   = { border: '2px solid rgba(217,169,78,0.22)', background: 'rgba(15,10,6,0.82)', color: '#f5ede0' };

  const buttonStyle = (val) => {
    if (!answered) return defaultStyle;
    if (isCorrect(val))  return correctStyle;
    if (val === selected) return wrongStyle;
    return dimStyle;
  };

  // ── Shared radical display ────────────────────────────────────────────────
  const RadicalSymbol = ({ size = 64 }) => (
    <span
      style={{
        fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif",
        fontSize: size,
        color: '#d9a94e',
        lineHeight: 1,
        display: 'block',
        textAlign: 'center',
      }}
    >
      {radical}
    </span>
  );

  // ═════════════════════════════════════════════════════════════════════════
  // MEANING TYPE — tap the correct English gloss
  // ═════════════════════════════════════════════════════════════════════════
  if (type === 'meaning') {
    return (
      <div className="w-full flex flex-col items-center gap-4 md:gap-5">

        {/* Radical display */}
        <div className="flex flex-col items-center gap-1">
          <RadicalSymbol size={72} />
          <p className="text-xs text-stone-500">
            {def.hz !== def.form && def.form
              ? `${def.hz} · ${def.form}`
              : def.hz}
          </p>
        </div>

        {/* Question */}
        <p className="text-sm md:text-base text-stone-300 text-center leading-snug">
          What does this{' '}
          <span style={{ color: '#c8a050', fontWeight: 600 }}>component</span>
          {' '}mean?
        </p>

        {/* Choice buttons — 2×2 grid */}
        <div className="grid grid-cols-2 gap-2 md:gap-3 w-full max-w-xs md:max-w-sm">
          {card._choices.map((choice) => {
            const st = buttonStyle(choice);
            return (
              <button
                key={choice}
                onClick={() => handleTap(choice)}
                disabled={answered}
                className="rounded-xl py-3 px-2 text-center transition-all duration-300"
                style={{
                  background: st.background,
                  border: st.border,
                  color: st.color,
                  fontSize: 'clamp(11px, 2.8vw, 14px)',
                  fontWeight: 500,
                  minHeight: '48px',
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
          <div
            className="text-center px-4"
            style={{ animation: 'fadeIn 0.4s ease-out 0.1s both' }}
          >
            <p
              className="text-sm font-semibold mb-1"
              style={{ color: isCorrect(selected) ? '#10b981' : '#f59e0b' }}
            >
              {isCorrect(selected) ? '✓ 正确 · Correct' : '✗ 错了 · Try again'}
            </p>
            <p className="text-[10px] md:text-xs text-stone-500 leading-relaxed">
              <span style={{ color: '#d9a94e', fontFamily: "'Noto Serif SC', serif" }}>{radical}</span>
              {' = '}
              <span className="text-stone-300">{def.meaning}</span>
              <br />
              <span className="text-stone-600 italic">{def.mnemonic}</span>
            </p>
          </div>
        )}
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════
  // IDENTIFY TYPE — tap the character that contains the radical
  // ═════════════════════════════════════════════════════════════════════════
  return (
    <div className="w-full flex flex-col items-center gap-4 md:gap-5">

      {/* Radical display with meaning */}
      <div className="flex flex-col items-center gap-0.5">
        <RadicalSymbol size={64} />
        <p className="text-xs md:text-sm font-semibold" style={{ color: '#c8a050' }}>
          {def.meaning}
        </p>
      </div>

      {/* Question */}
      <p className="text-sm md:text-base text-stone-300 text-center leading-snug">
        Which character contains{' '}
        <span
          style={{
            fontFamily: "'Noto Serif SC', serif",
            color: '#d9a94e',
            fontWeight: 600,
            fontSize: '1.1em',
          }}
        >
          {radical}
        </span>
        ?
      </p>

      {/* Three character buttons */}
      <div className="flex gap-3 md:gap-4 w-full max-w-xs md:max-w-sm justify-center">
        {card._options.map((ch) => {
          const st = buttonStyle(ch);
          const correct = isCorrect(ch);
          const sel = ch === selected;
          return (
            <button
              key={ch}
              onClick={() => handleTap(ch)}
              disabled={answered}
              className="flex-1 rounded-2xl flex flex-col items-center justify-center py-5 md:py-7 transition-all duration-300"
              style={{
                background: st.background,
                border: st.border,
                boxShadow: answered && correct ? '0 0 22px rgba(16,185,129,0.28)' : answered && sel ? '0 0 18px rgba(239,68,68,0.2)' : 'none',
                minHeight: '120px',
                cursor: answered ? 'default' : 'pointer',
              }}
            >
              <span
                className="font-bold leading-none transition-colors duration-300"
                style={{
                  fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif",
                  fontSize: 'clamp(44px, 11vw, 68px)',
                  color: st.color,
                }}
              >
                {ch}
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
            className="text-sm font-semibold mb-1"
            style={{ color: isCorrect(selected) ? '#10b981' : '#f59e0b' }}
          >
            {isCorrect(selected) ? '✓ 正确 · Correct' : '✗ 错了 · Try again'}
          </p>
          <p className="text-[11px] md:text-xs text-stone-500 leading-relaxed">
            <span style={{ color: '#d9a94e', fontFamily: "'Noto Serif SC', serif" }}>{card._targetChar}</span>
            {' contains '}
            <span style={{ color: '#d9a94e', fontFamily: "'Noto Serif SC', serif" }}>{radical}</span>
            {' · '}
            <span className="text-stone-300">{def.meaning}</span>
          </p>
        </div>
      )}
    </div>
  );
}
