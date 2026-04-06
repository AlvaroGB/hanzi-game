// ============================================================
// FORGE MODE — Production-focused practice
// Only surfaces words the user has already seen in Visions.
// Three drill types:
//   fillBlank        — see a sentence with one word blanked, pick from 4
//   sentenceBuilder  — tap word tiles in the correct order
//   wordToSentence   — given a word, pick which of 4 sentences uses it
// ============================================================
import React, { useState, useMemo } from 'react';

const BG_CHARS = '龙風雲山水火木金土日月星國字書道學問心力美善真'.split('');

// ── Simple greedy tokenizer using known words ──
function tokenize(sentence, knownByHanzi) {
  const text = sentence.replace(/[。？！，、；：""''（）…—\s]/g, '');
  const tokens = [];
  let i = 0;
  while (i < text.length) {
    let matched = false;
    // Try longest match first (up to 4 chars)
    for (let len = Math.min(4, text.length - i); len >= 1; len--) {
      const chunk = text.slice(i, i + len);
      if (len === 1 || knownByHanzi.has(chunk)) {
        tokens.push({ hanzi: chunk, vocab: knownByHanzi.get(chunk) || null });
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) { i++; } // safety
  }
  return tokens;
}

// ── Fisher-Yates shuffle (returns new array) ──
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── Generate a session of exercises from studied words ──
function generateSession(srsMap, ALL_VOCAB, EXAMPLE_SENTENCES) {
  const knownVocab = ALL_VOCAB.filter(v => srsMap[v.id]?.lastSeen > 0);
  if (knownVocab.length < 5) return [];

  const knownByHanzi = new Map();
  knownVocab.forEach(v => { if (!knownByHanzi.has(v.hanzi)) knownByHanzi.set(v.hanzi, v); });

  // Group by type for distractor selection
  const byType = {};
  knownVocab.forEach(v => {
    const t = v.type || 'other';
    if (!byType[t]) byType[t] = [];
    byType[t].push(v);
  });

  const fillBlanks = [];
  const sentenceBuilders = [];
  const wordToSentences = [];

  const candidates = shuffle(knownVocab);

  for (const word of candidates) {
    const sentences = EXAMPLE_SENTENCES[word.hanzi];
    if (!sentences || sentences.length === 0) continue;
    const sentence = sentences[Math.floor(Math.random() * sentences.length)];

    // ── Fill in the blank ──
    if (fillBlanks.length < 6) {
      // Replace only first occurrence
      const blanked = sentence.zh.replace(word.hanzi, '___');
      if (blanked !== sentence.zh) {
        // Distractors: same type, not appearing in sentence, different hanzi
        const pool = (byType[word.type || 'other'] || knownVocab)
          .filter(v => v.id !== word.id && !sentence.zh.includes(v.hanzi));
        const distractors = shuffle(pool).slice(0, 3);
        if (distractors.length >= 2) {
          const choices = shuffle([word, ...distractors]);
          fillBlanks.push({
            type: 'fillBlank',
            blanked,
            full: sentence.zh,
            pinyin: sentence.py,
            english: sentence.en,
            answer: word,
            choices,
            correctIdx: choices.indexOf(word),
          });
        }
      }
    }

    // ── Sentence builder ──
    if (sentenceBuilders.length < 5) {
      const tokens = tokenize(sentence.zh, knownByHanzi);
      const knownCount = tokens.filter(t => t.vocab).length;
      if (knownCount >= 2 && tokens.length >= 3 && tokens.length <= 8) {
        const scrambled = shuffle(tokens);
        sentenceBuilders.push({
          type: 'sentenceBuilder',
          english: sentence.en,
          pinyin: sentence.py,
          tokens,
          scrambled,
          original: tokens.map(t => t.hanzi).join(''),
        });
      }
    }

    // ── Word to sentence ──
    if (wordToSentences.length < 6) {
      wordToSentences.push({ word, correctSentence: sentence });
    }

    if (fillBlanks.length >= 6 && sentenceBuilders.length >= 5 && wordToSentences.length >= 6) break;
  }

  // Build word-to-sentence exercises
  const w2sFinal = [];
  for (const { word, correctSentence } of wordToSentences.slice(0, 5)) {
    const foils = [];
    for (const other of candidates) {
      if (foils.length >= 3) break;
      if (other.id === word.id) continue;
      const others = EXAMPLE_SENTENCES[other.hanzi];
      if (!others) continue;
      const foil = others.find(s => !s.zh.includes(word.hanzi));
      if (foil) foils.push({ zh: foil.zh, en: foil.en, isCorrect: false });
    }
    if (foils.length >= 2) {
      const options = shuffle([
        { zh: correctSentence.zh, en: correctSentence.en, isCorrect: true },
        ...foils,
      ]);
      w2sFinal.push({
        type: 'wordToSentence',
        word,
        options,
        correctIdx: options.findIndex(o => o.isCorrect),
      });
    }
  }

  // Mix: some fill-blank, some builders, some w2s — interleaved for variety
  const fb = fillBlanks.slice(0, 5);
  const sb = sentenceBuilders.slice(0, 5);
  const ws = w2sFinal.slice(0, 5);
  const maxLen = Math.max(fb.length, sb.length, ws.length);
  const all = [];
  for (let i = 0; i < maxLen; i++) {
    if (fb[i]) all.push(fb[i]);
    if (sb[i]) all.push(sb[i]);
    if (ws[i]) all.push(ws[i]);
  }
  return all;
}

// ── Colour palette — Forge identity: deep steel with warm gold for Chinese ──
const FORGE_BG    = '#0d1117';
const CARD_BG     = 'rgba(255,255,255,0.04)';
const CARD_BORDER = 'rgba(99,140,200,0.18)';
const ACCENT      = '#4e80d0';
const ACCENT_GLOW = 'rgba(78,128,208,0.25)';
const CORRECT_COLOR = '#34d399';
const WRONG_COLOR   = '#f87171';
const HANZI_GOLD    = '#d9a94e';  // warm gold for Chinese character display

export default function ForgeMode({
  srsMap,
  ALL_VOCAB,
  EXAMPLE_SENTENCES,
  setGameState,
  isMobile,
}) {
  const exercises = useMemo(
    () => generateSession(srsMap, ALL_VOCAB, EXAMPLE_SENTENCES),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState(null); // answer index chosen
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState({ correct: 0, wrong: 0 });
  const [done, setDone] = useState(false);

  // Sentence-builder specific
  const [placed, setPlaced] = useState([]); // indices into scrambled[] that have been tapped
  const [sbResult, setSbResult] = useState(null); // 'correct' | 'wrong' | null

  const exercise = exercises[idx];
  const total = exercises.length;

  const resetState = () => {
    setSelected(null);
    setRevealed(false);
    setPlaced([]);
    setSbResult(null);
  };

  const advance = (wasCorrect) => {
    setScore(s => ({ correct: s.correct + (wasCorrect ? 1 : 0), wrong: s.wrong + (wasCorrect ? 0 : 1) }));
    const delay = wasCorrect ? 700 : 1300;
    setTimeout(() => {
      if (idx >= total - 1) {
        setDone(true);
      } else {
        setIdx(i => i + 1);
        resetState();
      }
    }, delay);
  };

  const handleFillBlankSelect = (choiceIdx) => {
    if (revealed) return;
    setSelected(choiceIdx);
    setRevealed(true);
    advance(choiceIdx === exercise.correctIdx);
  };

  const handleW2SSelect = (optIdx) => {
    if (revealed) return;
    setSelected(optIdx);
    setRevealed(true);
    advance(optIdx === exercise.correctIdx);
  };

  const handleSBTap = (scrambledIdx) => {
    if (sbResult) return;
    if (placed.includes(scrambledIdx)) {
      setPlaced(p => p.filter(i => i !== scrambledIdx));
    } else {
      const next = [...placed, scrambledIdx];
      setPlaced(next);
      if (next.length === exercise.scrambled.length) {
        const attempt = next.map(i => exercise.scrambled[i].hanzi).join('');
        const correct = attempt === exercise.original;
        setSbResult(correct ? 'correct' : 'wrong');
        advance(correct);
      }
    }
  };

  // ── Not enough words ──
  if (!exercise || total === 0) {
    return (
      <div className="w-screen h-[100dvh] flex flex-col items-center justify-center gap-4"
        style={{ background: FORGE_BG, color: '#8090a8' }}>
        <div className="text-4xl">⚒️</div>
        <p className="font-bold text-white">Not enough studied words</p>
        <p className="text-sm text-center px-8">Study more words in Visions first, then return to Forge.</p>
        <button onClick={() => setGameState('menu')}
          className="mt-4 px-6 py-3 rounded-xl font-bold text-sm"
          style={{ background: 'rgba(78,128,208,0.15)', color: '#7aabf0', border: '1px solid rgba(78,128,208,0.3)' }}>
          Back to Menu
        </button>
      </div>
    );
  }

  // ── Results screen ──
  if (done) {
    const accuracy = Math.round((score.correct / total) * 100);
    const grade = accuracy >= 90 ? { label: '鍛造完成', sub: 'Master', color: '#f59e0b' }
      : accuracy >= 70 ? { label: '良好', sub: 'Good work', color: '#34d399' }
      : { label: '再試', sub: 'Keep forging', color: '#94a3b8' };
    return (
      <div className="w-screen h-[100dvh] flex flex-col items-center justify-center gap-6 px-6"
        style={{ background: FORGE_BG }}>
        <div className="text-5xl" style={{ fontFamily: "'Noto Serif SC', serif", color: grade.color,
          textShadow: `0 0 20px ${grade.color}80` }}>
          {grade.label}
        </div>
        <p className="text-stone-400 tracking-widest uppercase text-xs" style={{ fontFamily: "'Cinzel', serif" }}>{grade.sub}</p>
        <div className="flex flex-col items-center gap-2 mt-2">
          <span className="text-5xl font-bold text-white">{accuracy}%</span>
          <span className="text-stone-500 text-sm">{score.correct} / {total} correct</span>
        </div>
        <div className="flex gap-6 mt-4">
          <div className="text-center">
            <div className="text-2xl font-bold" style={{ color: CORRECT_COLOR }}>{score.correct}</div>
            <div className="text-xs text-stone-500 mt-1">Correct</div>
          </div>
          <div className="w-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
          <div className="text-center">
            <div className="text-2xl font-bold" style={{ color: WRONG_COLOR }}>{score.wrong}</div>
            <div className="text-xs text-stone-500 mt-1">Missed</div>
          </div>
        </div>
        <div className="flex flex-col gap-3 w-full max-w-xs mt-4">
          <button
            onClick={() => { setIdx(0); setScore({ correct: 0, wrong: 0 }); setDone(false); resetState(); }}
            className="w-full py-3 rounded-xl font-bold text-sm"
            style={{ background: `linear-gradient(135deg, ${ACCENT}, rgba(78,128,208,0.6))`,
              color: '#fff', boxShadow: `0 4px 16px ${ACCENT_GLOW}` }}>
            Forge Again
          </button>
          <button onClick={() => setGameState('menu')}
            className="w-full py-3 rounded-xl text-sm"
            style={{ background: 'rgba(255,255,255,0.04)', color: '#6a7888',
              border: '1px solid rgba(255,255,255,0.06)' }}>
            Back to Menu
          </button>
        </div>
      </div>
    );
  }

  const pct = Math.round((idx / total) * 100);

  const drillMeta = exercise.type === 'fillBlank'
    ? { label: '填空 Fill in the Blank', badge: 'Fill Blank' }
    : exercise.type === 'sentenceBuilder'
    ? { label: '造句 Build the Sentence', badge: 'Build' }
    : { label: '用法 Find the Sentence', badge: 'Usage' };

  return (
    <div className="w-screen h-[100dvh] flex flex-col" style={{ background: FORGE_BG }}>
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-4 pb-2 shrink-0">
        <button onClick={() => setGameState('menu')}
          className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0 text-lg">
          ✕
        </button>
        <div className="flex-1">
          <div className="flex justify-between items-center mb-1">
            {/* Cinzel badge for drill type */}
            <span
              className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
              style={{ fontFamily: "'Cinzel', serif", color: 'rgba(78,128,208,0.80)', background: 'rgba(78,128,208,0.10)', border: '1px solid rgba(78,128,208,0.22)', letterSpacing: '0.1em' }}
            >
              {drillMeta.badge}
            </span>
            <span className="text-[10px] text-stone-500">{idx + 1}/{total}</span>
          </div>
          <div className="h-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.07)' }}>
            <div className="h-full rounded-full transition-all duration-500"
              style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${ACCENT}, #7aaaf8)` }} />
          </div>
        </div>
      </div>

      {/* Exercise area */}
      <div className="flex-1 flex flex-col justify-center px-4 pb-6 overflow-y-auto">
        {exercise.type === 'fillBlank' && (
          <FillBlankExercise
            exercise={exercise}
            selected={selected}
            revealed={revealed}
            onSelect={handleFillBlankSelect}
            isMobile={isMobile}
          />
        )}
        {exercise.type === 'sentenceBuilder' && (
          <SentenceBuilderExercise
            exercise={exercise}
            placed={placed}
            sbResult={sbResult}
            onTap={handleSBTap}
            isMobile={isMobile}
          />
        )}
        {exercise.type === 'wordToSentence' && (
          <WordToSentenceExercise
            exercise={exercise}
            selected={selected}
            revealed={revealed}
            onSelect={handleW2SSelect}
            isMobile={isMobile}
          />
        )}
      </div>
    </div>
  );
}

// ── Fill in the Blank ──────────────────────────────────────────
function FillBlankExercise({ exercise, selected, revealed, onSelect }) {
  const bgChar = useMemo(() => BG_CHARS[Math.floor(Math.random() * BG_CHARS.length)], []);
  return (
    <div className="flex flex-col gap-5 max-w-lg mx-auto w-full relative">
      {/* Decorative background character */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(140px,35vw,220px)', color: 'rgba(78,128,208,0.04)', lineHeight: 1, userSelect: 'none' }}>{bgChar}</span>
      </div>

      {/* Sentence card */}
      <div className="rounded-2xl p-5 text-center relative z-10"
        style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}`, boxShadow: '0 2px 20px rgba(0,0,0,0.3)' }}>
        <p className="text-white text-2xl mb-2 leading-relaxed"
          style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>
          {exercise.blanked}
        </p>
        <p className="text-stone-400 text-sm">{exercise.english}</p>
      </div>

      {/* Choices */}
      <div className="grid grid-cols-2 gap-3 relative z-10">
        {exercise.choices.map((choice, i) => {
          let bg = 'rgba(255,255,255,0.05)';
          let border = 'rgba(255,255,255,0.10)';
          let color = '#c0cce0';
          if (revealed) {
            if (i === exercise.correctIdx) {
              bg = 'rgba(52,211,153,0.12)'; border = 'rgba(52,211,153,0.45)'; color = CORRECT_COLOR;
            } else if (i === selected) {
              bg = 'rgba(248,113,113,0.12)'; border = 'rgba(248,113,113,0.45)'; color = WRONG_COLOR;
            } else {
              color = '#4a5568';
            }
          }
          return (
            <button key={choice.id} onClick={() => onSelect(i)}
              className="py-3 px-4 rounded-xl font-bold text-lg transition-all active:scale-95"
              style={{ background: bg, border: `1px solid ${border}`, color,
                fontFamily: "'Noto Serif SC', serif",
                boxShadow: revealed && i === exercise.correctIdx ? `0 0 14px rgba(52,211,153,0.18)` : 'none' }}>
              {choice.hanzi}
              {revealed && (
                <span className="block text-[10px] font-normal mt-0.5" style={{ fontFamily: 'sans-serif', opacity: 0.8 }}>
                  {choice.pinyin}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {revealed && (
        <div className="text-center text-xs text-stone-500 mt-1 animate-fadeIn relative z-10">
          {exercise.full} · {exercise.pinyin}
        </div>
      )}
    </div>
  );
}

// ── Sentence Builder ───────────────────────────────────────────
function SentenceBuilderExercise({ exercise, placed, sbResult, onTap }) {
  const { scrambled, tokens, english, pinyin } = exercise;
  const bgChar = useMemo(() => BG_CHARS[Math.floor(Math.random() * BG_CHARS.length)], []);

  // Build the answer row from placed tiles
  const placedTokens = placed.map(i => ({ ...scrambled[i], scrambledIdx: i }));
  // Remaining unplaced tiles
  const available = scrambled.map((t, i) => ({ ...t, scrambledIdx: i }))
    .filter(t => !placed.includes(t.scrambledIdx));

  const resultColor = sbResult === 'correct' ? CORRECT_COLOR : sbResult === 'wrong' ? WRONG_COLOR : 'transparent';

  return (
    <div className="flex flex-col gap-5 max-w-lg mx-auto w-full relative">
      {/* Decorative background character */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(140px,35vw,220px)', color: 'rgba(78,128,208,0.04)', lineHeight: 1, userSelect: 'none' }}>{bgChar}</span>
      </div>

      {/* Prompt */}
      <div className="rounded-2xl p-5 text-center relative z-10"
        style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}`, boxShadow: '0 2px 20px rgba(0,0,0,0.3)' }}>
        <p className="text-stone-400 text-[10px] uppercase tracking-widest mb-2" style={{ fontFamily: "'Cinzel', serif" }}>Arrange in order</p>
        <p className="text-white text-base">{english}</p>
      </div>

      {/* Answer slots */}
      <div className="min-h-[52px] rounded-xl p-3 flex flex-wrap gap-2 items-center justify-center transition-all relative z-10"
        style={{ background: 'rgba(255,255,255,0.03)',
          border: `1px solid ${sbResult ? resultColor + '60' : 'rgba(255,255,255,0.08)'}`,
          boxShadow: sbResult ? `0 0 14px ${resultColor}28` : 'none' }}>
        {placedTokens.length === 0 && (
          <span className="text-stone-600 text-sm">Tap words below to build the sentence</span>
        )}
        {placedTokens.map((t, i) => (
          <button key={`placed-${t.scrambledIdx}-${i}`}
            onClick={() => !sbResult && onTap(t.scrambledIdx)}
            className="px-3 py-1.5 rounded-lg font-bold text-lg transition-all active:scale-95"
            style={{ background: 'rgba(78,128,208,0.2)', color: '#a0c0f0',
              border: '1px solid rgba(78,128,208,0.35)',
              fontFamily: "'Noto Serif SC', serif" }}>
            {t.hanzi}
          </button>
        ))}
      </div>

      {/* Result feedback */}
      {sbResult && (
        <div className="text-center text-sm font-bold relative z-10" style={{ color: resultColor, fontFamily: "'Cinzel', serif", letterSpacing: '0.04em' }}>
          {sbResult === 'correct' ? '✓ Correct!' : `✗  ${tokens.map(t => t.hanzi).join('')}`}
          {sbResult === 'correct' && (
            <div className="text-xs font-normal text-stone-400 mt-1" style={{ fontFamily: 'sans-serif' }}>{pinyin}</div>
          )}
        </div>
      )}

      {/* Available tiles */}
      <div className="flex flex-wrap gap-2 justify-center relative z-10">
        {available.map((t) => (
          <button key={`avail-${t.scrambledIdx}`}
            onClick={() => !sbResult && onTap(t.scrambledIdx)}
            className="px-3 py-2 rounded-xl font-bold text-xl transition-all active:scale-95"
            style={{ background: 'rgba(255,255,255,0.07)',
              border: '1px solid rgba(255,255,255,0.12)', color: '#d0ddef',
              fontFamily: "'Noto Serif SC', serif" }}>
            {t.hanzi}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Word → Sentence ────────────────────────────────────────────
function WordToSentenceExercise({ exercise, selected, revealed, onSelect }) {
  const { word, options } = exercise;
  const bgChar = useMemo(() => BG_CHARS[Math.floor(Math.random() * BG_CHARS.length)], []);
  return (
    <div className="flex flex-col gap-5 max-w-lg mx-auto w-full relative">
      {/* Decorative background character */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(140px,35vw,220px)', color: 'rgba(78,128,208,0.04)', lineHeight: 1, userSelect: 'none' }}>{bgChar}</span>
      </div>

      {/* Word prompt */}
      <div className="rounded-2xl p-6 text-center relative z-10"
        style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}`, boxShadow: '0 2px 20px rgba(0,0,0,0.3)' }}>
        <p className="text-stone-400 text-[10px] uppercase tracking-widest mb-3" style={{ fontFamily: "'Cinzel', serif" }}>Which sentence uses this word?</p>
        <p className="text-4xl font-bold mb-1"
          style={{ fontFamily: "'Noto Serif SC', serif", color: HANZI_GOLD, textShadow: `0 0 20px rgba(217,169,78,0.22)` }}>
          {word.hanzi}
        </p>
        <p className="text-stone-400 text-sm">{word.pinyin} · {word.english}</p>
      </div>

      {/* Sentence options */}
      <div className="flex flex-col gap-2.5 relative z-10">
        {options.map((opt, i) => {
          let bg = 'rgba(255,255,255,0.05)';
          let border = 'rgba(255,255,255,0.10)';
          let color = '#c0cce0';
          let icon = '';
          if (revealed) {
            if (i === exercise.correctIdx) {
              bg = 'rgba(52,211,153,0.10)'; border = 'rgba(52,211,153,0.45)'; color = '#d0f0e0'; icon = '✓ ';
            } else if (i === selected) {
              bg = 'rgba(248,113,113,0.10)'; border = 'rgba(248,113,113,0.45)'; color = '#f0c0c0'; icon = '✗ ';
            } else {
              color = '#4a5568';
            }
          }
          return (
            <button key={i} onClick={() => onSelect(i)}
              className="w-full text-left px-4 py-3 rounded-xl transition-all active:scale-[0.98]"
              style={{ background: bg, border: `1px solid ${border}`, color }}>
              <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: '15px' }}>
                {icon}{opt.zh}
              </span>
              {revealed && (
                <span className="block text-xs mt-1" style={{ color: '#6a7888', fontFamily: 'sans-serif' }}>
                  {opt.en}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
