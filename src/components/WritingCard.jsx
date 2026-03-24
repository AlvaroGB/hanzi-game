import { useEffect, useRef, useState, useCallback } from 'react';

// Allow drawing on both touch and pointer (mouse/stylus) devices.
// Quiz mode is interactive on all; non-pointer fallback animates only.
const supportsPointer = typeof window !== 'undefined' && (
  'ontouchstart' in window || window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(hover: none)').matches
);

/**
 * WritingCard — stroke-order practice using hanzi-writer.
 *
 * Props:
 *   vocab     — { hanzi, pinyin, english }
 *   onResult  — callback: ('easy' | 'good' | 'hard') => void
 *
 * Touch / stylus: interactive stroke quiz.
 * Mouse (desktop): animated stroke demo + self-rating.
 */
export default function WritingCard({ vocab, onResult }) {
  const containerRef = useRef(null);
  const writerRef    = useRef(null);
  const onResultRef  = useRef(onResult);
  onResultRef.current = onResult;

  const chars = [...(vocab?.hanzi || '')];

  const [charIndex,     setCharIndex]     = useState(0);
  const [totalMistakes, setTotalMistakes] = useState(0);
  const [hintsUsed,     setHintsUsed]     = useState(0);
  const [allDone,       setAllDone]       = useState(false);

  // Desktop (non-pointer) gets a larger canvas; check for lg screens
  const isDesktopLg = typeof window !== 'undefined' && window.innerWidth >= 1024;
  const CANVAS = supportsPointer ? 256 : (isDesktopLg ? 320 : 220);

  // ── Interactive quiz (touch / stylus) ─────────────────────────────────────
  useEffect(() => {
    if (!supportsPointer || allDone || chars.length === 0 || !containerRef.current) return;
    let cancelled = false;
    containerRef.current.innerHTML = '';

    import('hanzi-writer').then(({ default: HanziWriter }) => {
      if (cancelled) return;
      const writer = HanziWriter.create(containerRef.current, chars[charIndex], {
        width:  CANVAS,
        height: CANVAS,
        padding: 10,
        showOutline:        true,
        showCharacter:      false,
        outlineColor:       'rgba(200,160,80,0.12)',
        strokeColor:        '#a78bfa',
        drawingColor:       '#f5ede0',
        drawingWidth:       4,
        highlightOnComplete: true,
        highlightColor:     '#5eead4',
        strokeAnimationSpeed: 1,
        delayBetweenStrokes:  120,
      });
      writerRef.current = writer;

      writer.quiz({
        onMistake:     () => { if (!cancelled) setTotalMistakes(m => m + 1); },
        onCorrectStroke: () => {},
        onComplete: () => {
          if (cancelled) return;
          if (charIndex < chars.length - 1) {
            setTimeout(() => { if (!cancelled) setCharIndex(ci => ci + 1); }, 650);
          } else {
            setTimeout(() => { if (!cancelled) setAllDone(true); }, 650);
          }
        },
      });
    });

    return () => {
      cancelled = true;
      try { writerRef.current?.cancelQuiz?.(); } catch (_) {}
      writerRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charIndex, allDone]);

  // ── Desktop: animated demo ─────────────────────────────────────────────────
  const [demoPlaying, setDemoPlaying] = useState(false);
  useEffect(() => {
    if (supportsPointer || chars.length === 0 || !containerRef.current) return;
    let cancelled = false;
    setDemoPlaying(true);
    containerRef.current.innerHTML = '';

    import('hanzi-writer').then(({ default: HanziWriter }) => {
      if (cancelled) return;
      const writer = HanziWriter.create(containerRef.current, chars[0], {
        width:  CANVAS,
        height: CANVAS,
        padding: 10,
        showOutline:          true,
        outlineColor:         'rgba(200,160,80,0.12)',
        strokeColor:          '#a78bfa',
        strokeAnimationSpeed: 0.75,
        delayBetweenStrokes:  180,
      });
      writerRef.current = writer;
      writer.animateCharacter({
        onComplete: () => { if (!cancelled) setDemoPlaying(false); },
      });
    });

    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleHint = useCallback(() => {
    writerRef.current?.showHint();
    setHintsUsed(h => h + 1);
  }, []);

  // Auto-suggested rating based on performance
  const autoRating = (hintsUsed === 0 && totalMistakes === 0) ? 'easy'
    : (hintsUsed <= 2 && totalMistakes <= 3)                  ? 'good'
    :                                                            'hard';

  const ratingOptions = [
    { value: 'hard', labelZh: '再来', labelEn: 'Again',  color: '#f87171', bg: 'rgba(248,113,113,0.10)', border: 'rgba(248,113,113,0.30)' },
    { value: 'good', labelZh: '还行', labelEn: 'Good',   color: '#fbbf24', bg: 'rgba(251,191,36,0.10)',  border: 'rgba(251,191,36,0.30)'  },
    { value: 'easy', labelZh: '流利', labelEn: 'Easy',   color: '#4ade80', bg: 'rgba(74,222,128,0.10)',  border: 'rgba(74,222,128,0.30)'  },
  ];

  // ── Shared: grid overlay SVG (田-style cross) ─────────────────────────────
  const GridOverlay = () => (
    <svg
      viewBox={`0 0 ${CANVAS} ${CANVAS}`}
      width={CANVAS} height={CANVAS}
      className="absolute inset-0 pointer-events-none"
      style={{ opacity: 0.09 }}
    >
      <line x1={CANVAS / 2} y1="0"      x2={CANVAS / 2} y2={CANVAS}  stroke="#c8a050" strokeWidth="1" strokeDasharray="4 4" />
      <line x1="0"          y1={CANVAS / 2} x2={CANVAS}  y2={CANVAS / 2} stroke="#c8a050" strokeWidth="1" strokeDasharray="4 4" />
    </svg>
  );

  // ── Completion / results ──────────────────────────────────────────────────
  if (allDone || (!supportsPointer && !demoPlaying)) {
    return (
      <div className="flex flex-col items-center justify-between w-full h-full px-5 py-4">
        {/* Hanzi + stats */}
        <div className="flex flex-col items-center gap-1 mt-2">
          <p className="font-bold" style={{ fontSize: chars.length <= 2 ? 64 : 48, fontFamily: "'Noto Serif SC', serif", color: '#f5ede0', lineHeight: 1 }}>
            {vocab.hanzi}
          </p>
          <p className="text-base font-medium mt-1" style={{ color: '#5eead4' }}>{vocab.pinyin}</p>
          <p className="text-sm" style={{ color: 'rgba(240,230,211,0.6)' }}>{vocab.english?.split(/[,;]/)[0]}</p>
          {supportsPointer && (
            <div className="flex gap-5 mt-3 text-xs" style={{ color: 'rgba(168,162,158,0.5)' }}>
              <span>Mistakes <span style={{ color: totalMistakes > 0 ? '#f87171' : '#4ade80' }}>{totalMistakes}</span></span>
              <span>Hints <span style={{ color: hintsUsed > 0 ? '#fbbf24' : '#4ade80' }}>{hintsUsed}</span></span>
            </div>
          )}
        </div>

        {/* Self-rating buttons */}
        <div className="w-full mt-auto">
          {!supportsPointer && (
            <p className="text-center text-stone-600 text-[10px] uppercase tracking-widest mb-3">How well do you know it?</p>
          )}
          <div className="grid grid-cols-3 gap-2">
            {ratingOptions.map(opt => (
              <button
                key={opt.value}
                onClick={() => onResultRef.current(opt.value)}
                className="py-3 rounded-xl text-center transition-all hover:brightness-110 active:scale-95"
                style={{
                  background: opt.bg,
                  border:     `1px solid ${opt.value === autoRating ? opt.color : opt.border}`,
                  color:      opt.color,
                  boxShadow:  opt.value === autoRating ? `0 0 12px ${opt.bg}` : 'none',
                }}
              >
                <span className="block text-lg font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{opt.labelZh}</span>
                <span className="block text-[9px] opacity-60 tracking-wide uppercase">{opt.labelEn}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── Practice state ────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col items-center w-full h-full px-4 pt-3 pb-2">
      {/* Pinyin + meaning */}
      <div className="text-center mb-3">
        <p className="text-base font-medium" style={{ color: '#5eead4' }}>{vocab.pinyin}</p>
        <p className="text-sm" style={{ color: 'rgba(240,230,211,0.55)' }}>{vocab.english?.split(/[,;]/)[0]}</p>
      </div>

      {/* Multi-character dots */}
      {chars.length > 1 && !allDone && (
        <div className="flex gap-1.5 mb-2">
          {chars.map((ch, i) => (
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
        width:     CANVAS,
        height:    CANVAS,
        background: 'rgba(15,10,6,0.6)',
        border:    '1px solid rgba(200,160,80,0.12)',
        boxShadow: '0 0 40px rgba(167,139,250,0.06)',
      }}>
        <GridOverlay />
        <div ref={containerRef} className="touch-none select-none" />
      </div>

      {/* Hint + instruction */}
      <div className="flex flex-col items-center gap-1.5 mt-3">
        {supportsPointer && (
          <button
            onClick={handleHint}
            className="px-5 py-1.5 rounded-lg text-xs font-medium transition-all hover:brightness-110 active:scale-95"
            style={{ background: 'rgba(167,139,250,0.08)', color: '#c4b5fd', border: '1px solid rgba(167,139,250,0.2)' }}
          >
            提示{hintsUsed > 0 ? ` (${hintsUsed})` : ''}
          </button>
        )}
        {demoPlaying && (
          <p className="text-stone-700 text-[10px] tracking-wide animate-pulse">Stroke order…</p>
        )}
      </div>
    </div>
  );
}
