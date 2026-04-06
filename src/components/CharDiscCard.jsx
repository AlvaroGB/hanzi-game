import React, { useState, useMemo } from 'react';

const BG_CHARS = '龙風雲山水火木金土日月星國字書道學問心力美善真'.split('');

// ── Character Discrimination Card ──────────────────────────────────────────
// Personality: Recognition = crisp / clear — sharp contrast, authoritative choices.
// Shows two visually similar characters side by side.
// "Which one means [meaning]?" — tap your answer, see instant feedback.
// Auto-advances after 1.4s and calls onResult(5 correct | 0 wrong).

export default function CharDiscCard({ card, onResult }) {
  const [selectedSide, setSelectedSide] = useState(null); // 'left' | 'right' | null
  const bgChar = useMemo(() => BG_CHARS[Math.floor(Math.random() * BG_CHARS.length)], []);
  const answered = selectedSide !== null;

  const targetChar  = card.hanzi;
  const foilChar    = card._foilChar;
  const foilVocab   = card._foilVocab;   // vocab obj or null for non-HSK chars
  const targetOnLeft = card._targetOnLeft;

  const leftChar   = targetOnLeft ? targetChar : foilChar;
  const rightChar  = targetOnLeft ? foilChar   : targetChar;
  const leftVocab  = targetOnLeft ? card       : foilVocab;
  const rightVocab = targetOnLeft ? foilVocab  : card;

  const isTargetSide = (side) => (side === 'left') === targetOnLeft;

  const handleTap = (side) => {
    if (answered) return;
    setSelectedSide(side);
    const isCorrect = isTargetSide(side);
    // Delay so the learner sees the feedback colour before advancing
    setTimeout(() => onResult(isCorrect ? 5 : 0), 1400);
  };

  // ── Per-side visual state ──────────────────────────────────────────────
  const sideStyle = (side) => {
    const isTarget  = isTargetSide(side);
    const selected  = selectedSide === side;

    if (!answered) {
      return {
        border: '2px solid rgba(217,169,78,0.22)',
        background: 'rgba(15,10,6,0.82)',
        boxShadow: 'none',
        charColor: '#f5ede0',
      };
    }
    if (isTarget) {
      return {
        border: '2px solid rgba(74,222,128,0.75)',
        background: 'rgba(16,185,129,0.09)',
        boxShadow: '0 0 28px rgba(16,185,129,0.22), 0 0 60px rgba(16,185,129,0.07)',
        charColor: '#34d399',
      };
    }
    if (selected) {
      return {
        border: '2px solid rgba(248,113,113,0.75)',
        background: 'rgba(239,68,68,0.08)',
        boxShadow: '0 0 22px rgba(239,68,68,0.16)',
        charColor: '#f87171',
      };
    }
    return {
      border: '2px solid rgba(100,100,100,0.15)',
      background: 'rgba(15,10,6,0.5)',
      boxShadow: 'none',
      charColor: '#44403c',
    };
  };

  // Target meaning (first meaning before comma/semicolon)
  const targetMeaning = card.english?.split(/[,;]/)[0].trim() ?? '?';

  return (
    <div className="w-full flex flex-col items-center gap-4 md:gap-5 relative">

      {/* Decorative background character */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(120px,28vw,190px)', color: 'rgba(217,169,78,0.030)', lineHeight: 1, userSelect: 'none' }}>{bgChar}</span>
      </div>

      {/* Zone label */}
      <span
        className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full"
        style={{ background: 'rgba(217,169,78,0.10)', color: 'rgba(217,169,78,0.65)', border: '1px solid rgba(217,169,78,0.22)', fontFamily: "'Cinzel', serif", letterSpacing: '0.1em' }}
      >
        Recognition · 辨认
      </span>

      {/* Question prompt */}
      <p className="text-sm md:text-base lg:text-lg text-stone-300 text-center leading-snug relative z-10">
        Which one means{' '}
        <span style={{ color: '#d9a94e', fontWeight: 700, fontSize: '1.08em' }}>
          "{targetMeaning}"
        </span>
        ?
      </p>

      {/* Two character buttons */}
      <div className="flex gap-4 md:gap-6 w-full max-w-xs md:max-w-sm lg:max-w-lg relative z-10">
        {(['left', 'right']).map((side) => {
          const char  = side === 'left' ? leftChar  : rightChar;
          const vocab = side === 'left' ? leftVocab : rightVocab;
          const st    = sideStyle(side);
          const isTarget = isTargetSide(side);

          return (
            <button
              key={side}
              onClick={() => handleTap(side)}
              disabled={answered}
              className="flex-1 rounded-2xl flex flex-col items-center justify-center py-6 md:py-8 transition-all duration-300"
              style={{
                background: st.background,
                border: st.border,
                boxShadow: st.boxShadow,
                cursor: answered ? 'default' : 'pointer',
              }}
            >
              {/* Main character */}
              <span
                className="font-bold leading-none transition-colors duration-300"
                style={{
                  fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif",
                  fontSize: 'clamp(52px, 13vw, 80px)',
                  color: st.charColor,
                }}
              >
                {char}
              </span>

              {/* Reveal info after answer */}
              {answered && (
                <div
                  className="mt-3 text-center px-2"
                  style={{ animation: 'fadeIn 0.35s ease-out' }}
                >
                  {vocab?.pinyin && (
                    <p className="text-xs md:text-sm" style={{ color: isTarget ? '#5eead4' : '#78716c' }}>
                      {vocab.pinyin}
                    </p>
                  )}
                  {vocab?.english && (
                    <p className="text-[11px] md:text-xs mt-0.5" style={{ color: isTarget ? '#86efac' : '#57534e' }}>
                      {vocab.english.split(/[,;]/)[0].trim()}
                    </p>
                  )}
                  {!vocab && (
                    <p className="text-[10px]" style={{ color: isTarget ? '#86efac' : '#57534e' }}>
                      {isTarget ? '← correct' : 'different char'}
                    </p>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Post-answer teaching note */}
      {answered && (() => {
        const isCorrect = isTargetSide(selectedSide);
        return (
          <div
            className="text-center px-4 relative z-10"
            style={{ animation: 'fadeIn 0.4s ease-out 0.1s both' }}
          >
            <p
              className="text-sm font-semibold mb-1.5"
              style={{ color: isCorrect ? '#10b981' : '#f59e0b', fontFamily: "'Cinzel', serif", letterSpacing: '0.05em' }}
            >
              {isCorrect ? '✓ 正确 · Correct' : '✗ 错了 · Try again'}
            </p>
            <p className="text-[11px] md:text-xs text-stone-500 leading-relaxed">
              <span style={{ color: '#d9a94e', fontFamily: "'Noto Serif SC', serif" }}>{targetChar}</span>
              {' = '}
              <span className="text-stone-300">{targetMeaning}</span>
              {foilVocab ? (
                <>
                  {'  ·  '}
                  <span style={{ color: '#d9a94e', fontFamily: "'Noto Serif SC', serif" }}>{foilChar}</span>
                  {' = '}
                  <span className="text-stone-300">{foilVocab.english.split(/[,;]/)[0].trim()}</span>
                </>
              ) : (
                <>
                  {'  ·  '}
                  <span style={{ color: '#d9a94e', fontFamily: "'Noto Serif SC', serif" }}>{foilChar}</span>
                  {' is a different character'}
                </>
              )}
            </p>
          </div>
        );
      })()}
    </div>
  );
}
