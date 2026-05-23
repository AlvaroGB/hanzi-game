import React, { useState } from 'react';
import { getLearnedPairs } from '../systems/ErrorPatternEngine.js';

// ── Character Discrimination Card ─────────────────────────────────────────────
// Reading (读) drill — visual identification
// Accent: emerald #34d399
//
// Shows two visually similar characters side by side.
// "Which one means [meaning]?" — tap your answer, see instant feedback.
// Auto-advances after 1.4s and calls onResult(5 correct | 0 wrong).

const EM = '#34d399';        // emerald accent
const EM_DIM = 'rgba(52,211,153,0.5)';
const EM_BG  = 'rgba(52,211,153,0.07)';
const EM_BD  = 'rgba(52,211,153,0.22)';

export default function CharDiscCard({ card, onResult, onErrorPairRecorded }) {
  const [selectedSide, setSelectedSide] = useState(null); // 'left' | 'right' | null
  const [showPairTracked, setShowPairTracked] = useState(false);
  const answered = selectedSide !== null;

  const targetChar  = card.hanzi;
  const foilChar    = card._foilChar;
  const foilVocab   = card._foilVocab;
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
    // Notify parent when a wrong answer is given on a learned confusable pair
    if (!isCorrect && isLearnedFoil && onErrorPairRecorded) {
      onErrorPairRecorded();
      setShowPairTracked(true);
    }
    setTimeout(() => onResult(isCorrect ? 5 : 0), 1400);
  };

  // ── Per-side visual state ────────────────────────────────────────────────
  const sideStyle = (side) => {
    const isTarget  = isTargetSide(side);
    const selected  = selectedSide === side;

    if (!answered) {
      return {
        border: `2px solid ${EM_BD}`,
        background: EM_BG,
        boxShadow: 'none',
        charColor: '#f5ede0',
      };
    }
    if (isTarget) {
      return {
        border: '2px solid #10b981',
        background: 'rgba(16,185,129,0.09)',
        boxShadow: '0 0 22px rgba(16,185,129,0.28)',
        charColor: '#34d399',
      };
    }
    if (selected) {
      return {
        border: '2px solid #ef4444',
        background: 'rgba(239,68,68,0.08)',
        boxShadow: '0 0 18px rgba(239,68,68,0.2)',
        charColor: '#f87171',
      };
    }
    return {
      border: '2px solid rgba(100,100,100,0.2)',
      background: 'rgba(15,10,6,0.5)',
      boxShadow: 'none',
      charColor: '#44403c',
    };
  };

  const targetMeaning = card.english?.split(/[,;]/)[0].trim() ?? '?';

  // Check if this foil is part of a learned error pair (≥2 past confusions)
  const isLearnedFoil = (() => {
    if (!foilVocab) return false;
    const pairs = getLearnedPairs();
    return pairs.some(p =>
      (p.wordIdA === card.id && p.wordIdB === foilVocab.id) ||
      (p.wordIdB === card.id && p.wordIdA === foilVocab.id)
    );
  })();

  return (
    <div className="w-full flex flex-col items-center gap-4 md:gap-5">

      {/* Question prompt */}
      <p className="text-sm md:text-base lg:text-lg text-center leading-snug px-2" style={{ color: 'rgba(240,230,211,0.75)' }}>
        Which one means{' '}
        <span style={{ color: EM, fontWeight: 600 }}>
          "{targetMeaning}"
        </span>
        ?
      </p>

      {/* Two character buttons */}
      <div className="flex gap-4 md:gap-6 w-full max-w-xs md:max-w-sm lg:max-w-lg">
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
              className="flex-1 rounded-2xl flex flex-col items-center justify-center py-6 md:py-8 lg:py-10 transition-all duration-300"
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
                  fontSize: 'clamp(52px, 13vw, 84px)',
                  color: st.charColor,
                  textShadow: !answered ? `0 0 30px ${EM_DIM}` : 'none',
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
                    <p className="text-xs md:text-sm font-medium" style={{ color: isTarget ? EM : '#78716c' }}>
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
        const foilMeaning = foilVocab?.english?.split(/[,;]/)[0].trim();
        return (
          <div
            className="text-center px-4"
            style={{ animation: 'fadeIn 0.4s ease-out 0.1s both' }}
          >
            <p
              className="text-sm font-semibold mb-1.5"
              style={{ color: isCorrect ? '#10b981' : '#f59e0b' }}
            >
              {isCorrect ? '✓ 正确 · Correct' : '✗ 错了 · Wrong Answer'}
            </p>

            {/* Confusion reminder — shown when wrong AND this pair is learned */}
            {!isCorrect && isLearnedFoil && (
              <p className="text-[11px] md:text-xs mb-2 px-3 py-1.5 rounded-lg" style={{ background: 'rgba(245,158,11,0.12)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.25)' }}>
                ⚠ You&apos;ve confused these before — watch out!
              </p>
            )}

            {/* Char meaning comparison */}
            <p className="text-[11px] md:text-xs text-stone-500 leading-relaxed">
              <span style={{ color: EM, fontFamily: "'Noto Serif SC', serif" }}>{targetChar}</span>
              {' = '}
              <span className="text-stone-300">{targetMeaning}</span>
              {foilVocab ? (
                <>
                  {'  ·  '}
                  <span style={{ color: 'rgba(52,211,153,0.55)', fontFamily: "'Noto Serif SC', serif" }}>{foilChar}</span>
                  {' = '}
                  <span className="text-stone-400">{foilMeaning}</span>
                </>
              ) : (
                <>
                  {'  ·  '}
                  <span style={{ color: 'rgba(52,211,153,0.55)', fontFamily: "'Noto Serif SC', serif" }}>{foilChar}</span>
                  {' is a different character'}
                </>
              )}
            </p>
          </div>
        );
      })()}

      {/* Confusion pair tracked indicator */}
      {showPairTracked && (
        <div
          className="text-center"
          style={{ animation: 'fadeIn 0.3s ease-out', marginTop: '-4px' }}
        >
          <span className="text-[10px] md:text-[11px] px-2.5 py-1 rounded-full" style={{ background: 'rgba(52,211,153,0.10)', color: 'rgba(52,211,153,0.7)' }}>
            pair tracked for review
          </span>
        </div>
      )}
    </div>
  );
}
