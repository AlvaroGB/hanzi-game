import React, { useState, useEffect, useRef } from 'react';

// ── Listening drill card ──────────────────────────────────────────
// Shows audio prompt with tone-color-coded pinyin on answer reveal.
// Features:
//   - Auto-plays audio on mount
//   - Slow playback button (slower TTS rate)
//   - Tone-colored pinyin display (tone 1=red, 2=orange, 3=green, 4=blue, 5=purple)
//   - Rich feedback with correct answer + tone coloring
//
// Tone color scheme:
//   1 → #ef4444 (red)
//   2 → #f97316 (orange)
//   3 → #22c55e (green)
//   4 → #3b82f6 (blue)
//   5 → #a855f7 (purple)
//   0 (neutral) → #6b7280 (gray)

const TONE_COLORS = {
  1: '#ef4444',
  2: '#f97316',
  3: '#22c55e',
  4: '#3b82f6',
  5: '#a855f7',
  0: '#9ca3af',
};

const TONE_BG = {
  1: 'rgba(239,68,68,0.12)',
  2: 'rgba(249,115,22,0.12)',
  3: 'rgba(34,197,94,0.12)',
  4: 'rgba(59,130,246,0.12)',
  5: 'rgba(168,85,247,0.12)',
};

// Extract tone number from a pinyin syllable using combining marks
function getToneNum(syl) {
  const nfd = syl.normalize('NFD');
  if (nfd.includes('\u0304')) return 1;
  if (nfd.includes('\u0301')) return 2;
  if (nfd.includes('\u030C')) return 3;
  if (nfd.includes('\u0300')) return 4;
  return 0;
}

// Split pinyin into syllables
function splitPinyin(py) {
  return py.trim().split(/\s+/).filter(Boolean);
}

// Render pinyin with tone number colored
function PinyinWithToneColors({ pinyin, className = '' }) {
  if (!pinyin) return null;
  const syls = splitPinyin(pinyin);
  return (
    <span className={className}>
      {syls.map((syl, i) => {
        const tone = getToneNum(syl);
        const stripped = syl.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const color = TONE_COLORS[tone] || TONE_COLORS[0];
        return (
          <React.Fragment key={i}>
            {i > 0 && <span style={{ color: 'rgba(240,230,211,0.3)' }}> </span>}
            <span style={{ color }}>
              {stripped}
              <sup style={{ fontSize: '0.55em', marginLeft: '0.05em', opacity: 0.85 }}>{tone || ''}</sup>
            </span>
          </React.Fragment>
        );
      })}
    </span>
  );
}

// Small helper to extract tone number for inline superscript
function getToneNumber(pinyinSyllable) {
  return getToneNum(pinyinSyllable);
}

export default function ListeningCard({ card, onResult, playAudio, speakChineseSlow }) {
  const [answered, setAnswered] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [showCorrect, setShowCorrect] = useState(false);
  const audioPlayedRef = useRef(false);

  const { hanzi, pinyin, english, _choices, _correctMeaning } = card;
  const choices = _choices || [];
  const correctMeaning = _correctMeaning || english;

  // Auto-play audio on mount (once per card session)
  useEffect(() => {
    if (!audioPlayedRef.current && playAudio) {
      audioPlayedRef.current = true;
      const timer = setTimeout(() => {
        playAudio(hanzi);
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [hanzi, playAudio]);

  const handlePlayNormal = () => {
    playAudio?.(hanzi);
  };

  const handlePlaySlow = () => {
    speakChineseSlow?.(hanzi);
  };

  const handleAnswer = (meaning) => {
    if (answered) return;
    setSelectedAnswer(meaning);
    setAnswered(true);
    setShowCorrect(true);
    const isCorrect = meaning === correctMeaning;
    setTimeout(() => onResult(isCorrect ? 5 : 1), 2000);
  };

  const buttonStyle = (val) => {
    if (!answered) {
      return {
        border: '2px solid rgba(94,234,212,0.25)',
        background: 'rgba(94,234,212,0.05)',
        color: '#f5ede0',
      };
    }
    if (val === correctMeaning) {
      return {
        border: '2px solid #22c55e',
        background: 'rgba(34,197,94,0.12)',
        color: '#4ade80',
      };
    }
    if (val === selectedAnswer && val !== correctMeaning) {
      return {
        border: '2px solid #ef4444',
        background: 'rgba(239,68,68,0.08)',
        color: '#f87171',
      };
    }
    return {
      border: '2px solid rgba(80,80,80,0.18)',
      background: 'rgba(15,10,6,0.4)',
      color: '#44403c',
    };
  };

  return (
    <div className="w-full flex flex-col items-center gap-5 md:gap-6">

      {/* Prompt */}
      <div className="text-center">
        <p className="text-xs md:text-sm uppercase tracking-widest mb-3" style={{ color: 'rgba(94,234,212,0.6)', fontFamily: "'Cormorant Garamond', serif" }}>
          Listen and identify
        </p>

        {/* Play buttons */}
        <div className="flex items-center justify-center gap-3 mb-4">
          {/* Normal speed */}
          <button
            onClick={handlePlayNormal}
            className="w-12 h-12 md:w-14 md:h-14 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95"
            style={{ background: 'rgba(94,234,212,0.1)', border: '1px solid rgba(94,234,212,0.3)', color: '#5eead4' }}
            title="Play at normal speed"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 md:w-6 md:h-6">
              <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" />
            </svg>
          </button>

          {/* Slow speed */}
          <button
            onClick={handlePlaySlow}
            className="w-12 h-12 md:w-14 md:h-14 rounded-full flex flex-col items-center justify-center transition-all hover:scale-105 active:scale-95"
            style={{ background: 'rgba(168,85,247,0.1)', border: '1px solid rgba(168,85,247,0.3)', color: '#a855f7' }}
            title="Play at slow speed"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 md:w-5 md:h-5 mb-0.5">
              <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" />
            </svg>
            <span className="text-[11px] leading-none font-semibold" style={{ fontFamily: "'Cormorant Garamond', serif" }}>SLOW</span>
          </button>
        </div>

        {/* Decorative hanzi */}
        <p
          className="text-5xl md:text-6xl lg:text-7xl font-bold opacity-20 select-none"
          style={{ fontFamily: "'Noto Serif SC', serif", color: '#5eead4', letterSpacing: '0.05em' }}
          aria-hidden="true"
        >
          听
        </p>
      </div>

      {/* Answer choices */}
      <div className="w-full space-y-2.5 md:space-y-3 max-w-xs">
        {choices.map((choice, i) => (
          <button
            key={i}
            onClick={() => handleAnswer(choice)}
            disabled={answered}
            className="w-full py-3 px-4 rounded-xl text-sm md:text-base font-medium transition-all active:scale-98"
            style={{
              ...buttonStyle(choice),
              transition: 'all 0.15s ease-out',
              fontFamily: "'Noto Sans SC', sans-serif",
            }}
          >
            {choice}
          </button>
        ))}
      </div>

      {/* Feedback — revealed after answering */}
      {showCorrect && (
        <div className="w-full max-w-xs rounded-xl p-4 text-center" style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)' }}>
          <p className="text-xs uppercase tracking-widest mb-2" style={{ color: 'rgba(94,234,212,0.6)', fontFamily: "'Cormorant Garamond', serif" }}>
            Correct answer
          </p>
          <p className="text-2xl md:text-3xl font-bold mb-1" style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>
            {hanzi}
          </p>
          <div className="mb-1">
            <PinyinWithToneColors pinyin={pinyin} className="text-base md:text-lg font-medium" />
          </div>
          <p className="text-sm text-stone-300">{correctMeaning}</p>

          {/* Tone legend */}
          <div className="flex items-center justify-center gap-3 mt-3 flex-wrap">
            {[1, 2, 3, 4, 5].map(tone => (
              <div key={tone} className="flex items-center gap-1">
                <span className="text-xs font-bold" style={{ color: TONE_COLORS[tone] }}>{tone}</span>
                <span className="w-3 h-0.5 rounded-full" style={{ background: TONE_COLORS[tone], opacity: 0.6 }} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tone color legend hint */}
      {!answered && (
        <p className="text-xs text-stone-400 tracking-wider" style={{ fontFamily: "'Cormorant Garamond', serif" }}>
          Tones: 1-红色 2-橙 3-绿 4-蓝 5-紫
        </p>
      )}
    </div>
  );
}