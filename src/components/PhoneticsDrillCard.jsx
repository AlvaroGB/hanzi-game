import React, { useState, useEffect } from 'react';
import { t, getShortWordTranslation } from '../utils/i18n.js';
import AudioDebugFlagButton from './AudioDebugFlagButton.jsx';

export function getPhoneticsInstruction(card, uiLanguage = 'en') {
  if (!card) return '';
  if (card.type === 'sandhiPair' || card.type === 'sandhiRule') {
    return uiLanguage === 'spanish'
      ? '¿Qué pinyin coincide con cómo se pronuncia realmente?'
      : 'Which pinyin matches how this is actually spoken?';
  }
  return t(uiLanguage, 'Listen and identify the word');
}

function getPhoneticsPairLabel(card, uiLanguage = 'en') {
  if (!card) return '';
  if (card.type === 'soundConfusion' && card.typeLabel) {
    return uiLanguage === 'spanish'
      ? card.typeLabel.replace(/\s+vs\.?\s+/gi, ' y ')
      : card.typeLabel;
  }
  if ((card.type === 'toneDiscrim' || card.type === 'soundConfusion') && card.wordA && card.wordB) {
    const joiner = uiLanguage === 'spanish' ? ' y ' : ' and ';
    return `${card.wordA.pinyin}${joiner}${card.wordB.pinyin}`;
  }
  return '';
}

export function getPhoneticsHeaderLines(card, uiLanguage = 'en') {
  if (!card) return [];
  const pairLabel = getPhoneticsPairLabel(card, uiLanguage);
  if ((card.type === 'soundConfusion' || card.type === 'toneDiscrim') && pairLabel) {
    return [
      t(uiLanguage, 'Learn to distinguish between {pair}.', { pair: pairLabel }),
      t(uiLanguage, 'Listen and identify the word'),
    ];
  }
  return [getPhoneticsInstruction(card, uiLanguage)];
}

function getPhoneticsMeaningLabel(word, uiLanguage = 'en') {
  return getShortWordTranslation(word, uiLanguage).split(/\s*\/\s*/)[0].trim();
}

// ── Shared tip/rule display box ────────────────────────────────────────────
function TipBox({ text, uiLanguage = 'en' }) {
  if (!text) return null;
  return (
    <div
      className="w-full rounded-xl px-4 py-3.5"
      style={{
        background: 'rgba(28,20,10,0.80)',
        border: '1px solid rgba(168,162,158,0.12)',
        borderLeft: '3px solid rgba(217,169,78,0.55)',
        minHeight: 92,
      }}
    >
      <p
        className="mb-1.5 tracking-widest uppercase"
        style={{ fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', fontSize: '11px', color: 'rgba(240,210,150,0.8)', fontWeight: 700, letterSpacing: '0.08em' }}
      >
        {`💡 ${t(uiLanguage, 'Tip')}`}
      </p>
      <p
        className="leading-relaxed text-sm"
        style={{ color: 'rgba(240,230,211,0.88)', lineHeight: 1.6 }}
      >
        {t(uiLanguage, text)}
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
function SandhiCard({ card, onResult, uiLanguage = 'en', showPrompt = true }) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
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
    ? (uiLanguage === 'spanish' ? card.spanish || card.english : card.english)
    : `${card.ruleChar} + ${card.contextWord} (${uiLanguage === 'spanish' ? card.contextSpanish || card.contextEnglish : card.contextEnglish})`;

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
      {showPrompt && (
        <p className="text-sm lg:text-base xl:text-lg text-center leading-snug px-2" style={{ color: 'rgba(240,230,211,0.9)', fontWeight: 500, maxWidth: 560 }}>
          {getPhoneticsInstruction(card, uiLanguage)}
        </p>
      )}
      <div
        className="w-full max-w-3xl rounded-[30px] border overflow-hidden relative px-5 py-6 md:px-8 md:py-8"
        style={{
          background: 'linear-gradient(180deg, rgba(33,22,12,0.96), rgba(18,11,6,0.98))',
          borderColor: 'rgba(217,169,78,0.24)',
          boxShadow: '0 22px 55px rgba(0,0,0,0.28)',
        }}
      >
        <div
          className="absolute inset-0 pointer-events-none"
          aria-hidden="true"
          style={{
            background: 'linear-gradient(135deg, rgba(217,169,78,0.05) 0%, transparent 38%, transparent 62%, rgba(217,169,78,0.04) 100%)',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none opacity-[0.18]"
          aria-hidden="true"
          style={{
            backgroundImage: 'repeating-linear-gradient(135deg, rgba(217,169,78,0.08) 0, rgba(217,169,78,0.08) 1px, transparent 1px, transparent 10px)',
          }}
        />
        <div className="relative z-10 flex flex-col items-center gap-5 md:gap-6">
          <div className="flex flex-col items-center gap-2">
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(40px, 8vw, 84px)', color: '#faf5eb', lineHeight: 1 }}>
              {displayHanzi}
            </span>
            <p className="text-xs lg:text-sm text-center" style={{ color: 'rgba(240,230,211,0.78)', fontWeight: 500, lineHeight: 1.55 }}>{displayEnglish}</p>
          </div>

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

          {answered && card.rule && (
            <div className="w-full max-w-xs lg:max-w-md">
              <TipBox text={card.rule} uiLanguage={uiLanguage} />
            </div>
          )}
        </div>
      </div>

      {answered && (
        <div className="flex flex-col items-center gap-3 w-full max-w-xs lg:max-w-md"
          style={{ animation: 'fadeIn 0.4s ease-out 0.1s both' }}>
          <p className="text-sm lg:text-base font-semibold text-center" style={{ color: correct ? '#10b981' : '#f59e0b' }}>
            {correct ? `✓ 正确 · ${tt('Correct')}` : '✗ 错了'}
          </p>
          <button
            onClick={handleNext}
            className="w-full py-3 rounded-xl font-semibold text-sm lg:text-base transition-all hover:brightness-110 active:scale-95"
            style={{ background: 'rgba(217,169,78,0.18)', border: '1px solid rgba(217,169,78,0.5)', color: '#d9a94e' }}
          >
            {tt('Next →')}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Dispatcher: routes to SandhiCard (E/F) or classic C/D card ────────────
export default function PhoneticsDrillCard({
  card,
  onResult,
  playAudio,
  uiLanguage = 'en',
  showPrompt = true,
  audioDebugVisible = false,
  buildWordAudioDebugPayload = null,
}) {
  if (card.type === 'sandhiPair' || card.type === 'sandhiRule') {
    return <SandhiCard card={card} onResult={onResult} uiLanguage={uiLanguage} showPrompt={showPrompt} />;
  }
  return (
    <ClassicPhoneticsDrillCard
      card={card}
      onResult={onResult}
      playAudio={playAudio}
      uiLanguage={uiLanguage}
      showPrompt={showPrompt}
      audioDebugVisible={audioDebugVisible}
      buildWordAudioDebugPayload={buildWordAudioDebugPayload}
    />
  );
}

// ── Format C + D card ─────────────────────────────────────────────────────
function ClassicPhoneticsDrillCard({
  card,
  onResult,
  playAudio,
  uiLanguage = 'en',
  showPrompt = true,
  audioDebugVisible = false,
  buildWordAudioDebugPayload = null,
}) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
  const [selected, setSelected] = useState(null);  // 'wordA' | 'wordB' | null
  const [revealed, setRevealed] = useState(false);

  const targetWord = card[card.targetId];

  // Reset state when card changes
  useEffect(() => {
    setSelected(null);
    setRevealed(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.targetId, targetWord.hanzi]);

  const handlePlayAudio = () => { playAudio?.(targetWord.hanzi, targetWord.id); };

  const handleSelect = (choice) => {
    if (revealed) return;
    setSelected(choice);
    setRevealed(true);
  };

  const handleNext = () => {
    const isCorrect = selected === card.targetId;
    onResult(isCorrect ? 5 : 2);
  };

  const handleReplayOption = (word, event) => {
    event?.stopPropagation?.();
    playAudio?.(word.hanzi, word.id);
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
      {showPrompt && (
        <div className="flex flex-col items-center gap-1">
          {getPhoneticsHeaderLines(card, uiLanguage).map((line, index) => (
            <p
              key={`${line}-${index}`}
              className={index === 0 ? 'text-sm lg:text-base' : 'text-[12px] lg:text-sm'}
              style={{ color: index === 0 ? 'rgba(240,230,211,0.92)' : 'rgba(240,230,211,0.8)', fontWeight: index === 0 ? 600 : 500 }}
            >
              {line}
            </p>
          ))}
        </div>
      )}
      <div
        className="w-full max-w-4xl rounded-[30px] border overflow-hidden relative px-5 py-6 md:px-8 md:py-8"
        style={{
          background: 'linear-gradient(180deg, rgba(33,22,12,0.96), rgba(18,11,6,0.98))',
          borderColor: 'rgba(217,169,78,0.24)',
          boxShadow: '0 22px 55px rgba(0,0,0,0.28)',
        }}
      >
        <div
          className="absolute inset-0 pointer-events-none"
          aria-hidden="true"
          style={{
            background: 'radial-gradient(circle at 50% 0%, rgba(217,169,78,0.08), transparent 52%)',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none opacity-[0.18]"
          aria-hidden="true"
          style={{
            backgroundImage: 'repeating-linear-gradient(135deg, rgba(217,169,78,0.08) 0, rgba(217,169,78,0.08) 1px, transparent 1px, transparent 10px)',
          }}
        />
        <div className="relative z-10 flex flex-col items-center gap-5 md:gap-6">
          <div className="flex items-start justify-center gap-1.5">
            <button
              onClick={handlePlayAudio}
              className="w-14 h-14 rounded-full flex items-center justify-center transition-all hover:brightness-125 active:scale-95"
              style={{ background: 'rgba(217,169,78,0.15)', border: '1px solid rgba(217,169,78,0.4)', color: '#d9a94e' }}
              aria-label={tt('Play audio')}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" />
                <path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" />
              </svg>
            </button>
            <AudioDebugFlagButton
              visible={audioDebugVisible}
              payload={buildWordAudioDebugPayload?.(targetWord, 'phonetics-drill')}
              style={{ marginTop: '2px' }}
            />
          </div>

          <div className="flex gap-3 lg:gap-5 w-full max-w-xs lg:max-w-lg mx-auto">
            {(['wordA', 'wordB']).map((key) => {
              const word = card[key];
              const style = getOptionStyle(key);
              const isCorrect = key === card.targetId;
              const isSelected = key === selected;
              return (
                <div
                  key={key}
                  role="button"
                  tabIndex={revealed ? -1 : 0}
                  onClick={() => handleSelect(key)}
                  onKeyDown={(e) => {
                    if (revealed) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelect(key);
                    }
                  }}
                  className="flex-1 min-h-[230px] lg:min-h-[270px] py-5 px-3 rounded-xl flex flex-col items-center justify-center gap-2.5 transition-all active:scale-95 relative"
                  style={{ ...style, cursor: revealed ? 'default' : 'pointer' }}
                >
                  {revealed && (
                    <div className="absolute top-3 right-3 left-3 flex justify-between items-start pointer-events-none">
                      <span
                        className="text-[10px] uppercase tracking-[0.2em]"
                        style={{
                          color: isCorrect ? '#4ade80' : isSelected ? '#f87171' : 'rgba(214,211,209,0.45)',
                          fontWeight: 700,
                          opacity: isCorrect || isSelected ? 1 : 0,
                        }}
                      >
                        {isCorrect ? tt('Correct') : isSelected ? tt('Your choice') : ''}
                      </span>
                      <div className="flex items-start gap-1 pointer-events-auto">
                        <button
                          type="button"
                          onClick={(e) => handleReplayOption(word, e)}
                          className="w-8 h-8 rounded-full flex items-center justify-center transition-all hover:brightness-125 active:scale-95"
                          style={{ background: 'rgba(217,169,78,0.12)', border: '1px solid rgba(217,169,78,0.30)', color: '#d9a94e' }}
                          aria-label={tt('Play audio')}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
                            <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" />
                            <path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" />
                          </svg>
                        </button>
                        <AudioDebugFlagButton
                          visible={audioDebugVisible}
                          payload={buildWordAudioDebugPayload?.(word, 'phonetics-drill-option')}
                          style={{ marginTop: '1px' }}
                        />
                      </div>
                    </div>
                  )}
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
                  <span className="text-base lg:text-xl xl:text-2xl" style={{ color: '#d9a94e', fontWeight: 500, lineHeight: 1.4 }}>
                    {word.pinyin}
                  </span>
                  <span
                    className={`${revealed ? 'text-base lg:text-lg xl:text-xl' : 'text-sm lg:text-base xl:text-lg'}`}
                    style={{ color: '#d6d3d1', lineHeight: 1.3, textAlign: 'center', fontWeight: revealed ? 600 : 400 }}
                  >
                    {getPhoneticsMeaningLabel(word, uiLanguage)}
                  </span>
                </div>
              );
            })}
          </div>

          {revealed && card.type === 'soundConfusion' && card.tip && (
            <div className="w-full max-w-xs lg:max-w-lg mx-auto">
              <TipBox text={card.tip} uiLanguage={uiLanguage} />
            </div>
          )}
        </div>
      </div>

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
            {tt('Next →')}
          </button>
        </div>
      )}
    </div>
  );
}
