import React from 'react';
import { getEnabledHskLevels } from '../utils/srs.js';
import { saveGame } from '../utils/saveLoad.js';
import AudioSystem from '../systems/AudioSystem.js';

export default function SkillPanel({ stageSkills, flippedCards, setFlippedCards, isEndless, stageNum, hskLevels, isMobile, isPortrait, canvasRef, srsMap, setGameState, initState }) {
  const isLgDesktop = !isMobile && typeof window !== 'undefined' && window.innerWidth >= 1024;
  const allFlipped = flippedCards.slice(0, stageSkills.length).every(Boolean);
  const handleFlip = (i) => {
    if (!flippedCards[i]) {
      const next = [...flippedCards];
      next[i] = true;
      setFlippedCards(next);
      // Play word audio on first flip
      if (stageSkills[i]?.vocab?.hanzi) AudioSystem.speak(stageSkills[i].vocab.hanzi, stageSkills[i].vocab.id);
    }
  };
  return (
    <div className="w-screen h-[100dvh] flex flex-col items-center justify-center select-none overflow-hidden"
      style={{
        background: 'radial-gradient(ellipse at 50% 30%, #1a2744 0%, #0f172a 50%, #0a0e1a 100%)',
        padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)',
      }}>
      {/* Header */}
      <div className="text-center mb-4" style={{ animation: 'fadeInUp 0.8s ease-out' }}>
        <h1 className="text-xl md:text-2xl lg:text-3xl font-bold text-amber-400/90 mb-1" style={{ fontFamily: '"Noto Serif SC", serif', letterSpacing: '0.05em' }}>
          {isEndless ? '∞ 無盡模式' : `第 ${stageNum} 關`}
        </h1>
        <span className="text-[10px] md:text-xs px-3 py-0.5 bg-amber-900/40 text-amber-300/80 rounded-full font-medium border border-amber-700/30">
          {isEndless ? 'Review' : (() => { const e = getEnabledHskLevels(stageNum, hskLevels); return e.size === 3 ? 'HSK 1-3' : `HSK ${[...e].sort().join('+')}`; })()}
        </span>
        {!isEndless && stageNum >= 8 && stageNum % 4 === 0 && (
          <span className="text-[10px] md:text-xs px-2 py-0.5 bg-purple-900/40 text-purple-300/80 rounded-full font-medium border border-purple-700/30 ml-1">⟲ Reverse</span>
        )}
      </div>

      {/* Instruction */}
      <p className="text-stone-500 text-[11px] md:text-xs mb-4 tracking-wide" style={{ animation: 'fadeInUp 1s ease-out 0.2s both' }}>
        {allFlipped ? 'Ready for battle' : 'Tap each card to study your skills'}
      </p>

      {/* Skill cards — 3D flip */}
      <div className="flex flex-row flex-wrap items-center justify-center gap-3 md:gap-4 px-3 mb-6">
        {stageSkills.map((skill, i) => {
          const isFlipped = flippedCards[i];
          const cardW = isMobile ? 100 : (isLgDesktop ? 160 : 130);
          const cardH = isMobile ? 140 : (isLgDesktop ? 210 : 170);
          return (
            <div
              key={i}
              onClick={() => {
                if (flippedCards[i]) {
                  // Re-tap: replay audio
                  if (stageSkills[i]?.vocab?.hanzi) AudioSystem.speak(stageSkills[i].vocab.hanzi, stageSkills[i].vocab.id);
                } else {
                  handleFlip(i);
                }
              }}
              style={{
                width: `${cardW}px`, height: `${cardH}px`,
                perspective: '600px',
                cursor: 'pointer',
                animation: `fadeInUp 0.6s ease-out ${0.15 * i + 0.3}s both`,
              }}
            >
              <div style={{
                width: '100%', height: '100%',
                position: 'relative',
                transformStyle: 'preserve-3d',
                transition: 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
                transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
              }}>
                {/* FRONT — hanzi only */}
                <div style={{
                  position: 'absolute', inset: 0,
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                  background: 'linear-gradient(145deg, #1e293b 0%, #0f172a 100%)',
                  border: `2px solid ${skill.element.color}55`,
                  borderRadius: '12px',
                  display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center',
                  boxShadow: `0 4px 24px ${skill.element.color}22, inset 0 1px 0 rgba(255,255,255,0.05)`,
                }}>
                  {/* Element badge */}
                  <div style={{
                    position: 'absolute', top: '8px', left: '8px',
                    width: '22px', height: '22px', borderRadius: '50%',
                    background: `${skill.element.color}cc`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '12px', color: 'white',
                    fontFamily: '"Noto Serif SC", serif',
                    boxShadow: `0 2px 6px ${skill.element.color}44`,
                  }}>
                    {skill.element.name}
                  </div>
                  {/* Key number */}
                  <div style={{
                    position: 'absolute', top: '8px', right: '8px',
                    fontSize: '11px', color: 'rgba(255,255,255,0.25)',
                    fontWeight: 'bold',
                  }}>
                    {skill.key}
                  </div>
                  {/* Front text — hanzi (normal) or English (reverse) */}
                  {(() => {
                    const isReverse = !isEndless && stageNum >= 8 && stageNum % 4 === 0;
                    if (isReverse) {
                      // Show English on front for reverse stages
                      let eng = skill.vocab.english.split(/[,;]/)[0].replace(/^to /, '').trim();
                      if (eng.length > 14) eng = eng.slice(0, 12) + '…';
                      const fs = eng.length <= 5 ? (isMobile ? 18 : (isLgDesktop ? 28 : 22)) : eng.length <= 10 ? (isMobile ? 14 : (isLgDesktop ? 22 : 17)) : (isMobile ? 11 : (isLgDesktop ? 17 : 13));
                      return (
                        <div style={{
                          fontSize: `${fs}px`,
                          fontFamily: 'sans-serif',
                          fontWeight: 'bold',
                          color: '#e2e8f0',
                          textShadow: `0 0 20px ${skill.element.color}44`,
                          lineHeight: 1.3,
                          textAlign: 'center',
                          padding: '0 6px',
                        }}>
                          {eng}
                        </div>
                      );
                    }
                    const len = skill.vocab.hanzi.length;
                    const base = isMobile ? 36 : (isLgDesktop ? 54 : 44);
                    const fs = len <= 1 ? base : len === 2 ? base * 0.85 : len === 3 ? base * 0.6 : base * 0.48;
                    return (
                      <div style={{
                        fontSize: `${fs}px`,
                        fontFamily: '"Noto Serif SC", serif',
                        color: '#e2e8f0',
                        textShadow: `0 0 20px ${skill.element.color}44`,
                        lineHeight: 1.2,
                        letterSpacing: len >= 3 ? '0.05em' : '0',
                        textAlign: 'center',
                      }}>
                        {skill.vocab.hanzi}
                      </div>
                    );
                  })()}
                  {/* Subtle tap hint */}
                  <div style={{
                    position: 'absolute', bottom: '10px',
                    fontSize: '9px', color: 'rgba(255,255,255,0.2)',
                    letterSpacing: '0.1em',
                  }}>
                    TAP
                  </div>
                </div>

                {/* BACK — full info revealed */}
                <div style={{
                  position: 'absolute', inset: 0,
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                  transform: 'rotateY(180deg)',
                  background: `linear-gradient(145deg, #f8f6f0 0%, #ede8dc 100%)`,
                  border: `2px solid ${skill.element.color}`,
                  borderRadius: '12px',
                  display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center',
                  padding: '8px 6px',
                  boxShadow: `0 4px 24px ${skill.element.color}33, inset 0 1px 0 rgba(255,255,255,0.8)`,
                }}>
                  {/* Element badge */}
                  <div style={{
                    position: 'absolute', top: '8px', left: '8px',
                    width: '22px', height: '22px', borderRadius: '50%',
                    background: skill.element.color,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '12px', color: 'white',
                    fontFamily: '"Noto Serif SC", serif',
                    boxShadow: `0 2px 6px ${skill.element.color}66`,
                  }}>
                    {skill.element.name}
                  </div>
                  {/* Key number */}
                  <div style={{
                    position: 'absolute', top: '8px', right: '8px',
                    fontSize: '11px', fontWeight: 'bold',
                    color: skill.element.color,
                  }}>
                    {skill.key}
                  </div>
                  {/* Back content — reveal */}
                  {(() => {
                    const isReverse = !isEndless && stageNum >= 8 && stageNum % 4 === 0;
                    const len = skill.vocab.hanzi.length;
                    const base = isReverse ? (isMobile ? 32 : (isLgDesktop ? 48 : 38)) : (isMobile ? 28 : (isLgDesktop ? 44 : 34));
                    const fs = len <= 1 ? base : len === 2 ? base * 0.85 : len === 3 ? base * 0.6 : base * 0.48;
                    return (
                      <>
                        <div style={{
                          fontSize: `${fs}px`,
                          fontFamily: '"Noto Serif SC", serif',
                          color: isReverse ? skill.element.color : '#1e293b',
                          lineHeight: 1.2,
                          letterSpacing: len >= 3 ? '0.05em' : '0',
                          textAlign: 'center',
                          textShadow: isReverse ? `0 0 8px ${skill.element.color}44` : 'none',
                        }}>
                          {skill.vocab.hanzi}
                        </div>
                        <div style={{
                          fontSize: isMobile ? '13px' : (isLgDesktop ? '18px' : '15px'),
                          fontWeight: 'bold', color: isReverse ? '#1e293b' : skill.element.color,
                          marginTop: '4px',
                        }}>
                          {skill.vocab.pinyin}
                        </div>
                        {!isReverse && (
                          <div style={{
                            fontSize: isMobile ? '10px' : (isLgDesktop ? '13px' : '11px'),
                            color: '#64748b', marginTop: '2px',
                          }}>
                            {skill.vocab.english}
                          </div>
                        )}
                      </>
                    );
                  })()}
                  {/* Speaker hint */}
                  <div style={{
                    position: 'absolute', bottom: '6px', right: '8px',
                    fontSize: '10px', color: '#94a3b8', opacity: 0.5,
                  }}><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-2.5 h-2.5"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Begin button — only active when all flipped */}
      <div className="flex flex-col items-center gap-2" style={{ animation: 'fadeInUp 0.6s ease-out 0.9s both' }}>
        <button
          onClick={() => {
            if (!allFlipped) return;
            AudioSystem.init();
            if (!isEndless) saveGame(stageNum, srsMap);
            initState(stageSkills);
            setGameState('playing');
            setTimeout(() => canvasRef.current?.focus(), 100);
          }}
          style={{
            padding: isLgDesktop ? '14px 56px' : '12px 44px',
            background: allFlipped ? 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)' : '#374151',
            color: allFlipped ? 'white' : '#6b7280',
            fontSize: isLgDesktop ? '20px' : '17px', fontWeight: 'bold',
            borderRadius: '10px', border: 'none',
            cursor: allFlipped ? 'pointer' : 'not-allowed',
            boxShadow: allFlipped ? '0 4px 20px rgba(220,38,38,0.5)' : 'none',
            transition: 'all 0.4s ease',
            fontFamily: '"Noto Serif SC", serif',
            letterSpacing: '0.05em',
          }}
        >
          {allFlipped ? 'Start' : `Study ${flippedCards.filter(Boolean).length}/${stageSkills.length}`}
        </button>
      </div>
    </div>
  );
}
