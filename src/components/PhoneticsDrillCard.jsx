import React, { useState, useEffect, useRef } from 'react';

/**
 * PhoneticsDrillCard — renders Format C (toneDiscrim) and Format D (soundConfusion)
 *
 * Props:
 *   card      — phonetics drill card object (see shape below)
 *   onResult  — (rating: number) => void  [2 = wrong, 5 = correct]
 *   playAudio — (hanzi: string) => void   caller-provided audio lookup
 *
 * Card shape (Format C):
 *   { type: 'toneDiscrim', wordA, wordB, targetId: 'wordA'|'wordB' }
 *
 * Card shape (Format D):
 *   { type: 'soundConfusion', typeLabel, tip, wordA, wordB, targetId: 'wordA'|'wordB' }
 *
 * Each word: { id, hanzi, pinyin, english, hsk? }
 */
export default function PhoneticsDrillCard({ card, onResult, playAudio }) {
  const [selected, setSelected] = useState(null);  // 'wordA' | 'wordB' | null
  const [revealed, setRevealed] = useState(false);
  const autoAdvanceRef = useRef(null);

  const targetWord = card[card.targetId];

  // Reset state when card changes (no auto-play — browsers block HTMLMediaElement.play()
  // without a direct user gesture; the speaker button handles playback explicitly)
  useEffect(() => {
    setSelected(null);
    setRevealed(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.targetId, targetWord.hanzi]);

  // Auto-advance after 1.2 s when correct answer is selected
  useEffect(() => {
    if (!revealed || !selected) return;
    const isCorrect = selected === card.targetId;
    if (isCorrect) {
      autoAdvanceRef.current = setTimeout(() => { onResult(5); }, 1200);
    }
    return () => { if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealed, selected]);

  const handlePlayAudio = () => { playAudio?.(targetWord.hanzi); };

  const handleSelect = (choice) => {
    if (revealed) return;
    setSelected(choice);
    setRevealed(true);
  };

  const handleRate = (rating) => {
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    onResult(rating);
  };

  const getOptionStyle = (key) => {
    if (!revealed) {
      return { background: 'rgba(30,20,10,0.85)', border: '1px solid rgba(168,162,158,0.2)' };
    }
    const isSelected = selected === key;
    const isCorrect = key === card.targetId;
    if (isSelected && isCorrect)  return { background: 'rgba(74,222,128,0.1)',  border: '2px solid rgba(74,222,128,0.7)' };
    if (isSelected && !isCorrect) return { background: 'rgba(248,113,113,0.1)', border: '2px solid rgba(248,113,113,0.7)' };
    if (!isSelected && isCorrect) return { background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.4)' };
    return { background: 'rgba(30,20,10,0.85)', border: '1px solid rgba(168,162,158,0.1)' };
  };

  return (
    <div className="w-full flex flex-col items-center gap-4">
      {/* Skill label */}
      <p
        className="text-amber-200/50 text-[11px] tracking-widest uppercase font-bold"
        style={{ fontFamily: "'Cinzel', serif" }}
      >
        PHONETICS · 语音
      </p>

      {/* Type label — shown for both toneDiscrim and soundConfusion */}
      {card.typeLabel && (
        <span
          className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full"
          style={{ background: 'rgba(217,169,78,0.12)', color: '#d9a94e', border: '1px solid rgba(217,169,78,0.25)' }}
        >
          {card.typeLabel}
        </span>
      )}

      {/* Play button */}
      <div className="flex flex-col items-center gap-1.5">
        <button
          onClick={handlePlayAudio}
          className="w-14 h-14 rounded-full flex items-center justify-center transition-all hover:brightness-125 active:scale-95"
          style={{ background: 'rgba(217,169,78,0.15)', border: '1px solid rgba(217,169,78,0.4)', color: '#d9a94e' }}
          aria-label="Play audio"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
            <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" />
            <path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" />
          </svg>
        </button>
        <p className="text-stone-500 text-[11px]">Which word did you hear?</p>
      </div>

      {/* Two option cards — hanzi + pinyin + english always visible */}
      <div className="flex gap-3 w-full">
        {(['wordA', 'wordB']).map((key) => {
          const word = card[key];
          const style = getOptionStyle(key);
          return (
            <button
              key={key}
              onClick={() => handleSelect(key)}
              className="flex-1 py-5 px-2 rounded-xl flex flex-col items-center gap-1 transition-all active:scale-95"
              style={style}
            >
              {/* Hanzi — 48px, Noto Serif SC, warm white */}
              <span
                style={{
                  fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif",
                  fontSize: '3rem',
                  lineHeight: 1,
                  color: '#faf5eb',
                  fontWeight: 700,
                }}
              >
                {word.hanzi}
              </span>
              {/* Pinyin — 16px, amber */}
              <span style={{ fontSize: '16px', color: '#d9a94e', fontWeight: 500, lineHeight: 1.4 }}>
                {word.pinyin}
              </span>
              {/* English — 13px, stone-300 */}
              <span style={{ fontSize: '13px', color: '#d6d3d1', lineHeight: 1.3, textAlign: 'center' }}>
                {word.english?.split(/[,;]/)[0]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tip for Format D — always visible */}
      {card.type === 'soundConfusion' && card.tip && (
        <p className="text-amber-400/60 text-xs text-center max-w-xs leading-relaxed">
          {card.tip}
        </p>
      )}

      {/* Rating buttons — appear after reveal */}
      <div
        className="flex gap-3 w-full transition-all duration-200"
        style={{ opacity: revealed ? 1 : 0, pointerEvents: revealed ? 'auto' : 'none', transform: revealed ? 'translateY(0)' : 'translateY(8px)' }}
      >
        <button
          onClick={() => handleRate(2)}
          className="flex-1 py-3 rounded-xl font-bold text-sm transition-all hover:brightness-110 active:scale-95"
          style={{ background: 'rgba(248,113,113,0.15)', border: '1px solid rgba(248,113,113,0.4)', color: '#f87171' }}
        >
          <span style={{ fontFamily: "'Ma Shan Zheng', cursive" }}>不对</span>
        </button>
        <button
          onClick={() => handleRate(5)}
          className="flex-1 py-3 rounded-xl font-bold text-sm transition-all hover:brightness-110 active:scale-95"
          style={{ background: 'rgba(74,222,128,0.15)', border: '1px solid rgba(74,222,128,0.4)', color: '#4ade80' }}
        >
          <span style={{ fontFamily: "'Ma Shan Zheng', cursive" }}>对了</span>
        </button>
      </div>
    </div>
  );
}
