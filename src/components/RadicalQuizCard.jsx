import { useState, useMemo } from 'react';

const BG_CHARS = '龙風雲山水火木金土日月星國字書道學問心力美善真'.split('');

/**
 * RadicalQuizCard — flip-card drill for component (radical) recognition.
 * Personality: Recall = dark / interior — the radical emerges from deep darkness.
 *
 * Front: shows the radical/component + its meaning + a prompt to recall
 *        at least one studied hanzi that contains it.
 * Back:  reveals every studied hanzi that shares the component, sorted by HSK.
 *        User self-rates with 3 buttons.
 *
 * Props:
 *   card      — vocab card with _radicalDef, _studiedWithRadical
 *   onResult  — callback: (rating: number) => void  (5 = easy, 4 = good, 2 = hard)
 */
export default function RadicalQuizCard({ card, onResult }) {
  const [flipped, setFlipped] = useState(false);
  const bgChar = useMemo(() => BG_CHARS[Math.floor(Math.random() * BG_CHARS.length)], []);

  const def      = card._radicalDef || {};
  const radical  = def.form || def.hz || '?';
  const matches  = card._studiedWithRadical || [];

  const ratingOptions = [
    { value: 2, labelZh: '再来', labelEn: 'Again',  color: '#f87171', bg: 'rgba(248,113,113,0.10)', border: 'rgba(248,113,113,0.30)' },
    { value: 4, labelZh: '还行', labelEn: 'Good',   color: '#fbbf24', bg: 'rgba(251,191,36,0.10)',  border: 'rgba(251,191,36,0.30)'  },
    { value: 5, labelZh: '流利', labelEn: 'Easy',   color: '#4ade80', bg: 'rgba(74,222,128,0.10)',  border: 'rgba(74,222,128,0.30)'  },
  ];

  // ── Front ─────────────────────────────────────────────────────────────────
  if (!flipped) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center gap-4 px-6 cursor-pointer select-none relative"
        onClick={() => setFlipped(true)}
      >
        {/* Decorative background character */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true">
          <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(140px,35vw,220px)', color: 'rgba(217,169,78,0.032)', lineHeight: 1, userSelect: 'none' }}>{bgChar}</span>
        </div>

        {/* Zone label */}
        <span
          className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full"
          style={{ background: 'rgba(217,169,78,0.10)', color: 'rgba(217,169,78,0.65)', border: '1px solid rgba(217,169,78,0.22)', fontFamily: "'Cinzel', serif", letterSpacing: '0.1em' }}
        >
          Component Recall · 部首
        </span>

        {/* Radical — emerges from darkness */}
        <p
          className="leading-none"
          style={{
            fontFamily: "'Noto Serif SC', serif",
            fontSize: 'clamp(72px, 15vw, 148px)',
            color: '#d9a94e',
            textShadow: '0 0 48px rgba(217,169,78,0.22), 0 0 100px rgba(217,169,78,0.08)',
          }}
        >
          {radical}
        </p>

        {/* Meaning */}
        <p
          className="text-base md:text-xl lg:text-2xl xl:text-3xl font-medium text-center"
          style={{ color: '#c8a050' }}
        >
          {def.meaning}
        </p>

        {/* Mnemonic / note */}
        {def.mnemonic && (
          <p className="text-xs md:text-sm lg:text-base text-stone-500 text-center italic max-w-xs leading-snug">
            "{def.mnemonic}"
          </p>
        )}

        {/* Prompt */}
        <p className="text-stone-400 text-[13px] md:text-sm lg:text-base text-center leading-relaxed max-w-xs mt-2">
          Think of at least one character you know that uses this component.
        </p>

        <p
          className="text-stone-600 text-[10px] lg:text-xs uppercase tracking-widest mt-3"
          style={{ fontFamily: "'Cinzel', serif", letterSpacing: '0.15em' }}
        >
          Tap to reveal
        </p>
      </div>
    );
  }

  // ── Back ──────────────────────────────────────────────────────────────────
  return (
    <div className="w-full h-full flex flex-col px-4 pt-4 pb-3 overflow-hidden relative">
      {/* Decorative background character */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(140px,35vw,220px)', color: 'rgba(217,169,78,0.028)', lineHeight: 1, userSelect: 'none' }}>{bgChar}</span>
      </div>

      {/* Radical header */}
      <div className="flex items-baseline justify-center gap-3 mb-1 shrink-0 relative z-10">
        <span
          style={{
            fontFamily: "'Noto Serif SC', serif",
            color: '#d9a94e',
            lineHeight: 1,
            fontSize: 'clamp(32px,8vw,48px)',
            textShadow: '0 0 24px rgba(217,169,78,0.22)',
          }}
        >
          {radical}
        </span>
        <span className="text-sm lg:text-lg xl:text-xl font-medium" style={{ color: '#c8a050' }}>{def.meaning}</span>
      </div>
      <p
        className="text-stone-600 text-[9px] uppercase tracking-widest text-center mb-3 shrink-0 relative z-10"
        style={{ fontFamily: "'Cinzel', serif", letterSpacing: '0.12em' }}
      >
        {matches.length} {matches.length === 1 ? 'character' : 'characters'} in your vocab
      </p>

      {/* Hanzi grid — scrollable */}
      <div
        className="flex-1 overflow-y-auto relative z-10"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        <div className="flex flex-wrap justify-center gap-2">
          {matches.map(v => (
            <div
              key={v.id}
              className="flex flex-col items-center rounded-xl px-3 py-2"
              style={{
                background: 'rgba(217,169,78,0.06)',
                border: '1px solid rgba(217,169,78,0.16)',
                minWidth: '60px',
              }}
            >
              <span
                className="font-bold leading-none mb-0.5"
                style={{
                  fontFamily: "'Noto Serif SC', serif",
                  fontSize: v.hanzi.length <= 2 ? 40 : 30,
                  color: '#f5ede0',
                }}
              >
                {v.hanzi}
              </span>
              <span
                className="text-[10px] leading-snug text-center"
                style={{ color: 'rgba(240,230,211,0.50)', maxWidth: 72 }}
              >
                {v.english?.split(/[,;]/)[0]}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Rating buttons */}
      <div className="grid grid-cols-3 gap-2 mt-3 shrink-0 relative z-10">
        {ratingOptions.map(opt => (
          <button
            key={opt.value}
            onClick={() => onResult(opt.value)}
            className="py-2.5 rounded-xl text-center transition-all hover:brightness-110 active:scale-95"
            style={{ background: opt.bg, border: `1px solid ${opt.border}`, color: opt.color }}
          >
            <span className="block text-base lg:text-lg xl:text-xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{opt.labelZh}</span>
            <span className="block text-[9px] opacity-60 uppercase tracking-wide" style={{ fontFamily: "'Cinzel', serif" }}>{opt.labelEn}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
