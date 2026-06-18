import { useEffect, useRef, useState, useCallback } from 'react';
import { getRadicalsForChar, RADICAL_DEFS } from '../constants/radicals.js';

// Touch / stylus devices get interactive quiz; mouse-only devices get animated demo only.
const supportsPointer = typeof window !== 'undefined' && (
  'ontouchstart' in window ||
  window.matchMedia('(pointer: coarse)').matches ||
  window.matchMedia('(hover: none)').matches
);

/**
 * WritingCard — stroke-order practice using hanzi-writer.
 *
 * Props:
 *   vocab    — { hanzi, pinyin, english }
 *   onResult — callback: ('obvious' | 'good' | 'barely') => void
 *
 * Flow (all devices):
 *   demo phase → animated stroke order (character visible)
 *   quiz phase → touch: interactive trace / desktop: auto-advance after animation
 *
 * No rating buttons — onResult is called automatically based on performance:
 *   0 mistakes + 0 hints → 'obvious'
 *   ≤1 hint OR ≤2 mistakes → 'good'
 *   otherwise            → 'barely'
 *
 * Multi-char: each character runs demo → quiz in sequence.
 */
// Returns word translation in the active UI language, falling back to English
const getTranslation = (word, lang) => {
  if (!word) return '';
  if (!lang || lang === 'en') return word.english || '';
  return word[lang] || word.english || '';
};

export default function WritingCard({ vocab, onResult, uiLanguage = 'en' }) {
  const containerRef = useRef(null);
  const writerRef    = useRef(null);
  const onResultRef  = useRef(onResult);
  onResultRef.current = onResult;

  const chars = [...(vocab?.hanzi || '')];
  const CANVAS = supportsPointer ? 256 : 300;

  const [charIndex,     setCharIndex]     = useState(0);
  const [phase,         setPhase]         = useState('demo'); // 'demo' | 'quiz'
  const [demoComplete,  setDemoComplete]  = useState(false);  // animation finished, show proceed button
  const [replayKey,     setReplayKey]     = useState(0);      // increment to re-trigger animation
  const [totalMistakes, setTotalMistakes] = useState(0);
  const [hintsUsed,     setHintsUsed]     = useState(0);
  const [loadFailed,    setLoadFailed]    = useState(false);
  const [radicalHintIndex, setRadicalHintIndex] = useState(0); // which radical to show next as hint
  const [showStructure, setShowStructure] = useState(false);  // show radical decomposition during demo
  const [showStrokeHint, setShowStrokeHint] = useState(false); // after mistake, briefly show correct stroke order

  // Auto rating based on accumulated performance across all chars
  const autoRating = (totalMistakes === 0 && hintsUsed === 0) ? 'easy'
    : (hintsUsed <= 1 || totalMistakes <= 2)                  ? 'good'
    :                                                            'barely';

  const currentChar = chars[charIndex] || '';
  const radicalKeys = getRadicalsForChar(currentChar);
  const charRadicals = radicalKeys.map(k => RADICAL_DEFS[k]).filter(Boolean);

  const finishCard = useCallback((rating) => {
    setTimeout(() => onResultRef.current(rating), 800);
  }, []);

  // Reset per-character state when character changes
  useEffect(() => {
    setShowStructure(false);
    setRadicalHintIndex(0);
    setShowStrokeHint(false);
  }, [charIndex]);
  useEffect(() => {
    if (phase !== 'demo' || chars.length === 0 || !containerRef.current) return;
    let cancelled = false;
    setDemoComplete(false);
    containerRef.current.innerHTML = '';

    import('hanzi-writer')
      .then(({ default: HanziWriter }) => {
        if (cancelled) return;
        try {
          const writer = HanziWriter.create(containerRef.current, chars[charIndex], {
            width:  CANVAS,
            height: CANVAS,
            padding: 10,
            showOutline:          true,
            showCharacter:        true,
            outlineColor:         'rgba(200,160,80,0.12)',
            strokeColor:          '#a78bfa',
            strokeAnimationSpeed: 0.75,
            delayBetweenStrokes:  180,
          });
          writerRef.current = writer;
          writer.animateCharacter({
            onComplete: () => {
              if (cancelled) return;
              // Both mobile and desktop show a proceed button after the animation completes
              setDemoComplete(true);
            },
          });
        } catch (_) {
          if (!cancelled) setLoadFailed(true);
        }
      })
      .catch(() => { if (!cancelled) setLoadFailed(true); });

    return () => {
      cancelled = true;
      writerRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charIndex, phase, replayKey]);

  // ── Quiz phase: interactive trace (mobile / touch only) ───────────────────
  useEffect(() => {
    if (phase !== 'quiz' || !supportsPointer || chars.length === 0 || !containerRef.current) return;
    let cancelled = false;
    containerRef.current.innerHTML = '';

    import('hanzi-writer')
      .then(({ default: HanziWriter }) => {
        if (cancelled) return;
        try {
          const writer = HanziWriter.create(containerRef.current, chars[charIndex], {
            width:  CANVAS,
            height: CANVAS,
            padding: 10,
            showOutline:          true,
            showCharacter:        false,
            outlineColor:         'rgba(200,160,80,0.12)',
            strokeColor:          '#a78bfa',
            drawingColor:         '#f5ede0',
            drawingWidth:         4,
            highlightOnComplete:  true,
            highlightColor:       '#5eead4',
            strokeAnimationSpeed: 1,
            delayBetweenStrokes:  120,
          });
          writerRef.current = writer;

          writer.quiz({
            onMistake: () => {
              if (!cancelled) {
                setTotalMistakes(m => m + 1);
                // After a mistake, briefly show stroke order as guidance
                setShowStrokeHint(true);
                setTimeout(() => { if (!cancelled) setShowStrokeHint(false); }, 1200);
              }
            },
            onCorrectStroke: () => {},
            onComplete: () => {
              if (cancelled) return;
              if (charIndex < chars.length - 1) {
                // Advance to next char's demo phase (brief pause lets user see highlight)
                setTimeout(() => {
                  if (!cancelled) {
                    setCharIndex(ci => ci + 1);
                    setPhase('demo');
                    setDemoComplete(false);
                  }
                }, 650);
              } else {
                // Last char done — auto-rate and finish
                finishCard(autoRating);
              }
            },
          });
        } catch (_) {
          if (!cancelled) setLoadFailed(true);
        }
      })
      .catch(() => { if (!cancelled) setLoadFailed(true); });

    return () => {
      cancelled = true;
      try { writerRef.current?.cancelQuiz?.(); } catch (_) {}
      writerRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charIndex, phase]);

  // Fallback: if hanzi-writer fails, call onResult after brief delay
  useEffect(() => {
    if (!loadFailed) return;
    const t = setTimeout(() => onResultRef.current('barely'), 1500);
    return () => clearTimeout(t);
  }, [loadFailed]);

  const handleProceed = useCallback(() => {
    setShowStructure(false);
    setRadicalHintIndex(0);
    setPhase('quiz');
  }, []);

  const handleShowStructure = useCallback(() => {
    setShowStructure(s => !s);
  }, []);

  const handleHint = useCallback(() => {
    // Show one radical at a time in sequence (cycles through known radicals)
    if (charRadicals.length > 0) {
      setRadicalHintIndex(i => (i + 1) % (charRadicals.length + 1));
    }
    writerRef.current?.showHint?.();
    setHintsUsed(h => h + 1);
  }, [charRadicals]);

  // ── Shared: 田-style grid overlay ─────────────────────────────────────────
  const GridOverlay = () => (
    <svg
      viewBox={`0 0 ${CANVAS} ${CANVAS}`}
      width={CANVAS} height={CANVAS}
      className="absolute inset-0 pointer-events-none"
      style={{ opacity: 0.09 }}
    >
      <line x1={CANVAS / 2} y1="0"          x2={CANVAS / 2} y2={CANVAS}     stroke="#c8a050" strokeWidth="1" strokeDasharray="4 4" />
      <line x1="0"          y1={CANVAS / 2} x2={CANVAS}     y2={CANVAS / 2} stroke="#c8a050" strokeWidth="1" strokeDasharray="4 4" />
    </svg>
  );

  // ── Fallback: hanzi-writer failed ────────────────────────────────────────
  if (loadFailed) {
    return (
      <div className="flex flex-col items-center justify-center w-full h-full px-5 gap-3">
        <p className="font-bold" style={{ fontSize: chars.length <= 2 ? 72 : 52, fontFamily: "'Noto Serif SC', serif", color: '#f5ede0', lineHeight: 1 }}>
          {vocab.hanzi}
        </p>
        <p className="text-base font-medium" style={{ color: '#5eead4' }}>{vocab.pinyin}</p>
        <p className="text-sm" style={{ color: 'rgba(240,230,211,0.6)' }}>{getTranslation(vocab, uiLanguage)?.split(/[,;]/)[0]}</p>
      </div>
    );
  }

  // ── Practice screen (demo or quiz) ───────────────────────────────────────
  return (
    <div className="flex flex-col items-center w-full px-4 py-6 md:py-8">

      {/* Phase label */}
      <p className="text-xs lg:text-sm font-medium mb-3 tracking-widest uppercase" style={{ color: phase === 'demo' ? 'rgba(180,155,255,0.72)' : 'rgba(240,230,211,0.62)', letterSpacing: '0.12em' }}>
        {phase === 'demo' ? 'Watch the stroke order' : 'Now you try'}
      </p>

      {/* Pinyin + meaning */}
      <div className="text-center mb-4">
        <p className="text-xl lg:text-3xl font-medium mb-1" style={{ color: '#5eead4' }}>{vocab.pinyin}</p>
        <p className="text-sm lg:text-lg" style={{ color: 'rgba(240,230,211,0.5)' }}>{getTranslation(vocab, uiLanguage)?.split(/[,;]/)[0]}</p>
      </div>

      {/* Radical decomposition hint (shown during demo phase before animation starts) */}
      {phase === 'demo' && charRadicals.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 mb-3 px-3 py-2 rounded-xl" style={{ background: 'rgba(167,139,250,0.06)', border: '1px solid rgba(167,139,250,0.1)' }}>
          <span className="text-stone-300 text-xs tracking-wider font-semibold">Components:</span>
          {charRadicals.map((rad, i) => (
            <span key={i} className="flex items-center gap-1">
              <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 18, color: '#a78bfa' }}>{rad.form || rad.hz}</span>
              <span className="text-stone-400 text-[11px]">{rad.meaning}</span>
              {i < charRadicals.length - 1 && <span className="text-stone-600 text-xs ml-0.5">·</span>}
            </span>
          ))}
        </div>
      )}

      {/* Multi-character progress dots */}
      {chars.length > 1 && (
        <div className="flex gap-1.5 mb-2">
          {chars.map((_, i) => (
            <div
              key={i}
              className="rounded-full transition-all duration-300"
              style={{
                width:      i === charIndex ? 20 : 6,
                height:     6,
                background: i < charIndex ? '#5eead4' : i === charIndex ? '#a78bfa' : 'rgba(120,113,108,0.35)',
              }}
            />
          ))}
        </div>
      )}

      {/* Canvas */}
      <div className="relative rounded-2xl overflow-hidden" style={{
        width:      CANVAS,
        height:     CANVAS,
        background: 'rgba(12,9,6,0.8)',
        border:     '1px solid rgba(167,139,250,0.15)',
        boxShadow:  '0 0 60px rgba(167,139,250,0.12), 0 0 0 1px rgba(167,139,250,0.05)',
      }}>
        <GridOverlay />
        <div ref={containerRef} className="touch-none select-none" />
        {/* Stroke hint overlay: briefly shows full character after a mistake */}
        {showStrokeHint && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ background: 'rgba(12,9,6,0.6)' }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: CANVAS * 0.55, color: 'rgba(167,139,250,0.7)', lineHeight: 1 }}>
              {currentChar}
            </span>
          </div>
        )}
      </div>

      {/* Below-canvas controls */}
      <div className="flex flex-col items-center gap-2 mt-5">
        {phase === 'demo' && supportsPointer && (
          <>
            <button
              onClick={handleShowStructure}
              className="px-4 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-all hover:brightness-110 active:scale-95"
              style={{ background: 'rgba(167,139,250,0.06)', color: '#a78bfa', border: '1px solid rgba(167,139,250,0.15)' }}
            >
              {showStructure ? 'Hide structure' : 'Show structure'} 部首
            </button>
            <button
              onClick={handleProceed}
              disabled={!demoComplete}
              className="px-5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-all hover:brightness-110 active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
              style={{ background: 'rgba(167,139,250,0.12)', color: '#c4b5fd', border: '1px solid rgba(167,139,250,0.25)' }}
            >
              I got it → Practice
            </button>
          </>
        )}
        {phase === 'demo' && !supportsPointer && demoComplete && (
          <div className="flex gap-2.5">
            <button
              onClick={() => { setDemoComplete(false); setReplayKey(k => k + 1); }}
              className="px-5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-all hover:brightness-110 active:scale-95"
              style={{ background: 'rgba(167,139,250,0.08)', color: '#c4b5fd', border: '1px solid rgba(167,139,250,0.2)' }}
            >
              ↺ Replay
            </button>
            <button
              onClick={() => {
                if (charIndex < chars.length - 1) {
                  setCharIndex(ci => ci + 1);
                  setPhase('demo');
                  setDemoComplete(false);
                } else {
                  finishCard(autoRating);
                }
              }}
              className="px-5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-all hover:brightness-110 active:scale-95"
              style={{ background: 'rgba(167,139,250,0.15)', color: '#c4b5fd', border: '1px solid rgba(167,139,250,0.3)' }}
            >
              {charIndex < chars.length - 1 ? 'Next →' : 'Done →'}
            </button>
          </div>
        )}
        {phase === 'quiz' && supportsPointer && (
          <>
            <button
              onClick={handleHint}
              className="px-5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-all hover:brightness-110 active:scale-95"
              style={{ background: 'rgba(167,139,250,0.08)', color: '#c4b5fd', border: '1px solid rgba(167,139,250,0.2)' }}
            >
              Show hint 提示{hintsUsed > 0 ? ` (${hintsUsed})` : ''}
            </button>
            {charRadicals.length > 0 && radicalHintIndex > 0 && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg" style={{ background: 'rgba(167,139,250,0.06)', border: '1px solid rgba(167,139,250,0.1)' }}>
                <span className="text-stone-300 text-xs font-semibold">Hint:</span>
                <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 20, color: '#a78bfa' }}>
                  {charRadicals[radicalHintIndex - 1]?.form || charRadicals[radicalHintIndex - 1]?.hz}
                </span>
                <span className="text-stone-300 text-xs">{charRadicals[radicalHintIndex - 1]?.meaning}</span>
              </div>
            )}
            <p className="text-stone-300 text-xs tracking-wide">Trace each stroke in order ✍️</p>
          </>
        )}
      </div>
    </div>
  );
}
