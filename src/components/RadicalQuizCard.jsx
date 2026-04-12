import { useState } from 'react';
import { t, getShortWordTranslation } from '../utils/i18n.js';

/**
 * RadicalQuizCard — flip-card drill for component (radical) recognition.
 * Recall (记) drill — memory/interior feel
 * Accent: amber #d4a030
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

const AM = '#d4a030';           // amber recall accent
const AM_DIM = 'rgba(212,160,48,0.55)';
const AM_BG  = 'rgba(212,160,48,0.07)';
const AM_BD  = 'rgba(212,160,48,0.22)';
const UI_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export default function RadicalQuizCard({ card, onResult, uiLanguage = 'en' }) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
  const [flipped, setFlipped] = useState(false);

  const def      = card._radicalDef || {};
  const radical  = def.form || def.hz || '?';
  const matches  = card._studiedWithRadical || [];

  const ratingOptions = [
    { value: 2, labelZh: '再来', labelEn: 'Again',  color: '#f87171', bg: 'rgba(248,113,113,0.10)', border: 'rgba(248,113,113,0.30)' },
    { value: 4, labelZh: '还行', labelEn: 'Good',   color: '#fbbf24', bg: 'rgba(251,191,36,0.10)',  border: 'rgba(251,191,36,0.30)'  },
    { value: 5, labelZh: '流利', labelEn: 'Easy',   color: '#4ade80', bg: 'rgba(74,222,128,0.10)',  border: 'rgba(74,222,128,0.30)'  },
  ];

  // ── Front ──────────────────────────────────────────────────────────────────
  if (!flipped) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center gap-4 px-6 cursor-pointer select-none"
        onClick={() => setFlipped(true)}
      >
        {/* Radical — large, glowing */}
        <p
          className="leading-none"
          style={{
            fontFamily: "'Noto Serif SC', serif",
            fontSize: 'clamp(72px, 15vw, 148px)',
            color: AM,
            textShadow: `0 0 60px ${AM_BG}, 0 0 120px ${AM_BG}`,
          }}
        >
          {radical}
        </p>

        {/* Meaning */}
        <p
          className="text-base md:text-xl lg:text-2xl xl:text-3xl font-medium text-center"
          style={{ color: 'rgba(240,200,110,0.92)' }}
        >
          {def.meaning}
        </p>

        {/* Mnemonic / note */}
        {def.mnemonic && (
          <p
            className="text-xs md:text-sm lg:text-base text-center italic max-w-xs leading-snug"
            style={{ color: 'rgba(240,230,211,0.62)', lineHeight: 1.55 }}
          >
            "{def.mnemonic}"
          </p>
        )}

        {/* Prompt */}
        <p
          className="text-center leading-relaxed max-w-xs mt-2"
          style={{ color: 'rgba(240,230,211,0.8)', fontSize: 'clamp(14px, 2.5vw, 16px)', fontWeight: 500 }}
        >
          {tt('Think of at least one character you know that uses this component.')}
        </p>

        {/* Tap hint */}
        <p
          className="uppercase tracking-widest mt-3"
          style={{ color: 'rgba(240,210,150,0.8)', fontSize: '11px', fontFamily: UI_FONT, letterSpacing: '0.1em', fontWeight: 700 }}
        >
          {tt('Tap to reveal')}
        </p>
      </div>
    );
  }

  // ── Back ───────────────────────────────────────────────────────────────────
  return (
    <div className="w-full h-full flex flex-col px-4 pt-4 pb-3 overflow-hidden">
      {/* Radical header */}
      <div className="flex items-baseline justify-center gap-3 mb-1 shrink-0">
        <span
          style={{
            fontFamily: "'Noto Serif SC', serif",
            fontSize: 'clamp(32px, 8vw, 52px)',
            color: AM,
            lineHeight: 1,
            textShadow: `0 0 30px ${AM_BG}`,
          }}
        >
          {radical}
        </span>
        <span
          className="font-medium"
          style={{ color: 'rgba(240,200,110,0.92)', fontSize: 'clamp(15px, 3vw, 20px)', fontWeight: 600 }}
        >
          {def.meaning}
        </span>
      </div>

      {/* Skill badge */}
      <p className="text-center mb-3 shrink-0">
        <span
          className="text-[9px] uppercase tracking-widest"
          style={{ color: 'rgba(240,210,150,0.8)', fontFamily: UI_FONT, fontSize: '11px', fontWeight: 700 }}
        >
          {matches.length === 1
            ? tt('{count} character in your vocab', { count: matches.length })
            : tt('{count} characters in your vocab', { count: matches.length })}
        </span>
      </p>

      {/* Hanzi grid — scrollable */}
      <div
        className="flex-1 overflow-y-auto"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        <div className="flex flex-wrap justify-center gap-2">
          {matches.map(v => (
            <div
              key={v.id}
              className="flex flex-col items-center rounded-xl px-3 py-2"
              style={{
                background: AM_BG,
                border: `1px solid ${AM_BD}`,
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
                style={{ color: 'rgba(240,230,211,0.78)', maxWidth: 92, lineHeight: 1.3, fontWeight: 500 }}
              >
                {getShortWordTranslation(v, uiLanguage)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Rating buttons */}
      <div className="grid grid-cols-3 gap-2 mt-3 shrink-0">
        {ratingOptions.map(opt => (
          <button
            key={opt.value}
            onClick={() => onResult(opt.value)}
            className="py-2.5 rounded-xl text-center transition-all hover:brightness-110 active:scale-95"
            style={{ background: opt.bg, border: `1px solid ${opt.border}`, color: opt.color }}
          >
            <span className="block text-base lg:text-lg xl:text-xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{opt.labelZh}</span>
            <span className="block text-[10px] uppercase tracking-wide" style={{ fontFamily: UI_FONT, opacity: 0.8, fontWeight: 700 }}>{tt(opt.labelEn)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
