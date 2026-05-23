import React, { useState, useEffect } from 'react';

// ── Shared tone colors (matching ListeningCard) ──────────────────────────
const TONE_COLORS = {
  1: '#ef4444',
  2: '#f97316',
  3: '#22c55e',
  4: '#3b82f6',
  5: '#a855f7',
  0: '#9ca3af',
};

// Tone contour descriptions for "sound like" hints
const TONE_CONTOURS = {
  1: 'high & flat → ā',
  2: 'rising ↗ → á',
  3: 'low then rising ↘↗ → ǎ (often becomes 2nd in speech)',
  4: 'falling ↘ → à',
  5: 'neutral —轻声',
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

// Strip tone marks from a pinyin syllable
function stripTones(syl) {
  return syl.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// Render a single pinyin syllable with tone-colored display
// Shows the base pinyin in its tone color with a small superscript tone number
function ToneSyllable({ syl }) {
  const tone = getToneNum(syl);
  const base = stripTones(syl);
  const color = TONE_COLORS[tone] || TONE_COLORS[0];
  return (
    <span style={{ color }}>
      {base}
      <sup style={{ fontSize: '0.5em', marginLeft: '0.04em', opacity: 0.75 }}>{tone || ''}</sup>
    </span>
  );
}

// Render full pinyin with each syllable tone-colored
function TonePinyin({ pinyin, className = '' }) {
  if (!pinyin) return null;
  const syls = splitPinyin(pinyin);
  return (
    <span className={className}>
      {syls.map((s, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span style={{ color: 'rgba(240,230,211,0.25)' }}> </span>}
          <ToneSyllable syl={s} />
        </React.Fragment>
      ))}
    </span>
  );
}

// Tone pair visualization: shows a compact inline representation
// of the two tones being contrasted (e.g., "mā ↔ má")
function TonePairDisplay({ pinyinA, pinyinB }) {
  const sylA = splitPinyin(pinyinA)[0] || '';
  const sylB = splitPinyin(pinyinB)[0] || '';
  const baseA = stripTones(sylA);
  const baseB = stripTones(sylB);
  const toneA = getToneNum(sylA);
  const toneB = getToneNum(sylB);
  const colorA = TONE_COLORS[toneA] || TONE_COLORS[0];
  const colorB = TONE_COLORS[toneB] || TONE_COLORS[0];

  // If same base syllable, show a clean contrast: "mā vs má"
  if (baseA === baseB) {
    return (
      <span className="inline-flex items-center gap-1 text-base md:text-lg font-medium">
        <span style={{ color: colorA }}>{baseA}<sup style={{ fontSize: '0.5em' }}>{toneA}</sup></span>
        <span className="text-stone-500 text-xs mx-1">↔</span>
        <span style={{ color: colorB }}>{baseB}<sup style={{ fontSize: '0.5em' }}>{toneB}</sup></span>
      </span>
    );
  }

  // Different syllables — show both full pinyin side by side
  return (
    <span className="inline-flex items-center gap-2">
      <TonePinyin pinyin={pinyinA} />
      <span className="text-stone-500 text-xs">vs</span>
      <TonePinyin pinyin={pinyinB} />
    </span>
  );
}

// Compact tone bar: a horizontal indicator of which tone is active
function ToneBar({ tone, className = '' }) {
  const color = TONE_COLORS[tone] || TONE_COLORS[0];
  const bars = [1, 2, 3, 4, 5];
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`}>
      {bars.map(t => (
        <span
          key={t}
          className="w-1.5 h-2.5 rounded-sm"
          style={{
            background: t === tone ? color : 'rgba(100,90,80,0.2)',
            opacity: t === tone ? 1 : 0.4,
            transition: 'all 0.2s',
          }}
        />
      ))}
    </span>
  );
}

// Sound pattern hint: shows the tone number with a colored dot and description
function ToneHintBadge({ tone }) {
  const color = TONE_COLORS[tone] || TONE_COLORS[0];
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] md:text-xs"
      style={{ background: `${color}18`, border: `1px solid ${color}40` }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      <span style={{ color }}>{tone}</span>
      <span className="text-stone-400">{TONE_CONTOURS[tone]}</span>
    </span>
  );
}

// Shared tip/rule display box
function TipBox({ text }) {
  if (!text) return null;
  return (
    <div
      className="w-full max-w-xs lg:max-w-md rounded-xl px-4 py-3"
      style={{
        background: 'rgba(28,20,10,0.80)',
        border: '1px solid rgba(168,162,158,0.12)',
        borderLeft: '3px solid rgba(217,169,78,0.55)',
      }}
    >
      <p
        className="mb-1.5 tracking-widest uppercase"
        style={{ fontFamily: "'Cinzel', serif", fontSize: '10px', color: 'rgba(217,169,78,0.65)', fontWeight: 600 }}
      >
        💡 Tip
      </p>
      <p
        className="leading-relaxed text-sm"
        style={{ color: 'rgba(240,230,211,0.75)' }}
      >
        {text}
      </p>
    </div>
  );
}

/**
 * PhoneticsDrillCard — renders Formats C, D, E, F
 *
 * Props:
 *   card      — phonetics drill card object
 *   onResult  — (rating: number) => void  [2 = wrong, 5 = correct]
 *   playAudio — (hanzi: string) => void   caller-provided audio lookup
 *
 * Format C: { type: 'toneDiscrim', wordA, wordB, targetId }
 * Format D: { type: 'soundConfusion', typeLabel, tip, wordA, wordB, targetId }
 * Format E: { type: 'sandhiPair', hanzi, english, writtenPinyin, spokenPinyin,
 *              rule, optionA, optionB, correctOption: 'A'|'B' }
 * Format F: { type: 'sandhiRule', ruleChar, combinedHanzi, contextEnglish,
 *              writtenPinyin, spokenPinyin, rule, optionA, optionB, correctOption }
 */
// ── Format E / F: Sandhi card ─────────────────────────────────────────────
function SandhiCard({ card, onResult }) {
  const [selected, setSelected] = useState(null);  // 'A' | 'B' | null
  const answered = selected !== null;
  const correct = selected === card.correctOption;

  const handleTap = (opt) => {
    if (answered) return;
    setSelected(opt);
  };

  const handleNext = () => {
    onResult(correct ? 5 : 2);
  };

  const isSandhiPair = card.type === 'sandhiPair';
  const displayHanzi = card.combinedHanzi || card.hanzi;
  const displayEnglish = isSandhiPair
    ? card.english
    : `${card.ruleChar} + ${card.contextWord} (${card.contextEnglish})`;

  const optionStyle = (opt) => {
    if (!answered) {
      return { background: 'rgba(30,20,10,0.85)', border: '1px solid rgba(168,162,158,0.2)', color: '#f5ede0' };
    }
    const isCorrect = opt === card.correctOption;
    const isSel = opt === selected;
    if (isCorrect)  return { background: 'rgba(74,222,128,0.10)', border: '2px solid rgba(74,222,128,0.7)', color: '#4ade80' };
    if (isSel)      return { background: 'rgba(248,113,113,0.10)', border: '2px solid rgba(248,113,113,0.7)', color: '#f87171' };
    return { background: 'rgba(30,20,10,0.5)', border: '1px solid rgba(100,100,100,0.1)', color: '#44403c' };
  };

  return (
    <div className="w-full flex flex-col items-center gap-4">
      {/* Character display */}
      <div className="flex flex-col items-center gap-1">
        <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(40px, 8vw, 84px)', color: '#faf5eb', lineHeight: 1 }}>
          {displayHanzi}
        </span>
        <p className="text-stone-400 text-xs lg:text-sm text-center">{displayEnglish}</p>
      </div>

      {/* Tone visualization for sandhi — shows written vs spoken contrast */}
      {card.type === 'sandhiPair' || card.type === 'sandhiRule' ? (
        <div className="flex flex-col items-center gap-2 px-4 py-3 rounded-lg" style={{ background: 'rgba(20,15,8,0.6)', border: '1px solid rgba(100,90,70,0.15)' }}>
          <div className="flex flex-col items-center gap-1">
            <p className="text-[10px] text-stone-500 uppercase tracking-widest" style={{ fontFamily: "'Cinzel', serif" }}>Written</p>
            <span className="text-lg md:text-xl" style={{ opacity: 0.5 }}>
              <TonePinyin pinyin={card.optionA} />
            </span>
          </div>
          <span className="text-stone-500 text-xl">↓</span>
          <div className="flex flex-col items-center gap-1">
            <p className="text-[10px] text-stone-500 uppercase tracking-widest" style={{ fontFamily: "'Cinzel', serif" }}>Spoken</p>
            <span className="text-lg md:text-xl font-semibold">
              <TonePinyin pinyin={card.optionB} />
            </span>
          </div>
          {card.rule && (
            <p className="text-[10px] text-amber-400/70 text-center leading-snug max-w-xs">{card.rule}</p>
          )}
        </div>
      ) : null}

      {/* Question */}
      <p className="text-stone-300 text-sm lg:text-base xl:text-lg text-center leading-snug px-2">
        Which pinyin matches how this is{' '}
        <span style={{ color: '#d9a94e', fontWeight: 600 }}>actually spoken</span>?
      </p>

      {/* Two pinyin options */}
      <div className="flex flex-col gap-2.5 w-full max-w-xs lg:max-w-md">
        {(['A', 'B']).map(opt => {
          const py = opt === 'A' ? card.optionA : card.optionB;
          const st = optionStyle(opt);
          return (
            <button
              key={opt}
              onClick={() => handleTap(opt)}
              disabled={answered}
              className="w-full rounded-xl py-3.5 px-4 text-center transition-all duration-300"
              style={{ ...st, fontSize: 'clamp(14px, 2.5vw, 22px)', fontWeight: 500, cursor: answered ? 'default' : 'pointer', letterSpacing: '0.02em' }}
            >
              {py}
            </button>
          );
        })}
      </div>

      {/* Post-answer explanation + Next button */}
      {answered && (
        <div className="flex flex-col items-center gap-3 w-full max-w-xs lg:max-w-md"
          style={{ animation: 'fadeIn 0.4s ease-out 0.1s both' }}>
          <p className="text-sm lg:text-base font-semibold text-center" style={{ color: correct ? '#10b981' : '#f59e0b' }}>
            {correct ? '✓ 正确 · Correct' : '✗ 错了'}
          </p>
          {card.rule && <TipBox text={card.rule} />}
          <button
            onClick={handleNext}
            className="w-full py-3 rounded-xl font-semibold text-sm lg:text-base transition-all hover:brightness-110 active:scale-95"
            style={{ background: 'rgba(217,169,78,0.18)', border: '1px solid rgba(217,169,78,0.5)', color: '#d9a94e' }}
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}

// ── Dispatcher: routes to SandhiCard (E/F) or classic C/D card ────────────
export default function PhoneticsDrillCard({ card, onResult, playAudio }) {
  if (card.type === 'sandhiPair' || card.type === 'sandhiRule') {
    return <SandhiCard card={card} onResult={onResult} />;
  }
  return <ClassicPhoneticsDrillCard card={card} onResult={onResult} playAudio={playAudio} />;
}

// ── Format C + D card ─────────────────────────────────────────────────────
function ClassicPhoneticsDrillCard({ card, onResult, playAudio }) {
  const [selected, setSelected] = useState(null);  // 'wordA' | 'wordB' | null
  const [revealed, setRevealed] = useState(false);

  const targetWord = card[card.targetId];

  // Reset state when card changes
  useEffect(() => {
    setSelected(null);
    setRevealed(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.targetId, targetWord.hanzi]);

  const handlePlayAudio = () => { playAudio?.(targetWord.hanzi); };

  const handleSelect = (choice) => {
    if (revealed) return;
    setSelected(choice);
    setRevealed(true);
  };

  const handleNext = () => {
    const isCorrect = selected === card.targetId;
    onResult(isCorrect ? 5 : 2);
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
      {/* Type label — faint, as context not decoration */}
      {card.typeLabel && (
        <p
          className="text-[10px] uppercase tracking-widest"
          style={{ color: 'rgba(217,169,78,0.45)', letterSpacing: '0.12em' }}
        >
          {card.typeLabel}
        </p>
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
        <p className="text-stone-500 text-[11px] lg:text-sm">Which word did you hear?</p>
      </div>

      {/* Tone pair visualization — shows the two tones being contrasted */}
      {card.type === 'toneDiscrim' && (
        <div className="flex flex-col items-center gap-1.5 px-3 py-2 rounded-lg" style={{ background: 'rgba(20,15,8,0.6)', border: '1px solid rgba(100,90,70,0.15)' }}>
          <p className="text-[10px] text-stone-500 uppercase tracking-widest" style={{ fontFamily: "'Cinzel', serif" }}>Tone pair</p>
          <TonePairDisplay pinyinA={card.wordA?.pinyin} pinyinB={card.wordB?.pinyin} />
          {/* Tone bars for each word */}
          <div className="flex gap-4 mt-1">
            {card.wordA?.pinyin && (
              <ToneBar tone={getToneNum(splitPinyin(card.wordA.pinyin)[0])} />
            )}
            {card.wordB?.pinyin && (
              <ToneBar tone={getToneNum(splitPinyin(card.wordB.pinyin)[0])} />
            )}
          </div>
        </div>
      )}

      {/* Two option cards */}
      <div className="flex gap-3 lg:gap-5 w-full max-w-xs lg:max-w-lg mx-auto">
        {(['wordA', 'wordB']).map((key) => {
          const word = card[key];
          const style = getOptionStyle(key);
          const syl = splitPinyin(word?.pinyin || '')[0] || '';
          const tone = getToneNum(syl);
          return (
            <button
              key={key}
              onClick={() => handleSelect(key)}
              disabled={revealed}
              className="flex-1 py-5 px-2 rounded-xl flex flex-col items-center gap-1 transition-all active:scale-95"
              style={{ ...style, cursor: revealed ? 'default' : 'pointer' }}
            >
              {/* Before answering: hanzi; after answering: english (larger) */}
              {!revealed ? (
                <span
                  className="text-5xl lg:text-7xl xl:text-8xl"
                  style={{
                    fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif",
                    lineHeight: 1,
                    color: '#faf5eb',
                    fontWeight: 700,
                  }}
                >
                  {word.hanzi}
                </span>
              ) : (
                <span className="text-base lg:text-xl" style={{ color: '#faf5eb', fontWeight: 600, lineHeight: 1.3, textAlign: 'center' }}>
                  {word.english?.split(/[,;]/)[0]}
                </span>
              )}
              {/* Pinyin — tone-colored */}
              <span className="text-base lg:text-xl xl:text-2xl" style={{ lineHeight: 1.4 }}>
                <TonePinyin pinyin={word?.pinyin} />
              </span>
              {/* English — only before answering (small, supplementary) */}
              {!revealed && (
                <span className="text-sm lg:text-base xl:text-lg" style={{ color: '#d6d3d1', lineHeight: 1.3, textAlign: 'center' }}>
                  {word.english?.split(/[,;]/)[0]}
                </span>
              )}
              {/* Tone hint badge — shows on unrevealed state */}
              {!revealed && tone > 0 && (
                <div className="mt-0.5">
                  <ToneHintBadge tone={tone} />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Tip for Format D — always visible */}
      {card.type === 'soundConfusion' && card.tip && (
        <div className="w-full max-w-xs lg:max-w-lg mx-auto">
          <TipBox text={card.tip} />
        </div>
      )}

      {/* Next button — appears after reveal */}
      {revealed && (
        <div
          className="w-full max-w-xs lg:max-w-lg mx-auto"
          style={{ animation: 'fadeIn 0.3s ease-out both' }}
        >
          <button
            onClick={handleNext}
            className="w-full py-3 rounded-xl font-semibold text-sm lg:text-base transition-all hover:brightness-110 active:scale-95"
            style={{ background: 'rgba(217,169,78,0.18)', border: '1px solid rgba(217,169,78,0.5)', color: '#d9a94e' }}
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
