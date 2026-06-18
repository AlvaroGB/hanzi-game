import { useEffect, useMemo, useRef, useState } from 'react';
import vocabAll from '../hsk-vocabulary.json';
const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);
import sentences from '../example-sentences.json';
import { rateWord } from './data.js';
import { speak } from './audio.js';
import { SKILLS } from './data.js';
import { makeMultiTonePair } from './pinyinTone.js';
import { weakIds, getSessionLength } from './data.js';
import WritingCard from './WritingCard.jsx';
import ProductionCard from './ProductionCard.jsx';

// Pool selection mirrors the real app's Smart Mix at minimal scale.
// Priority is overdue cards, then any due, then fresh-but-studied, then new.
// `focusSkill` (optional) forces every card to that mode (skipping words
// where the mode wouldn't render — e.g. phonetics needs a tone pair).
// `weakOnly` (optional) restricts the pool to struggling words (isStruggling).
// `singleWordId` (optional) builds a short multi-skill mini-drill on one word.
function pickPool(hskLevels, srsMap, count = 12, focusSkill = null, weakOnly = false, singleWordId = null) {
  // Single-word focus: drill one word across its lightweight renderable skills
  // (recall always, + reading if it has a sentence, + listening, + phonetics if
  // a tone pair is possible). Heavier Writing/Production are left out to keep
  // the mini-session snappy.
  if (singleWordId) {
    const w = vocab.find(v => v.id === singleWordId);
    if (!w) return [];
    const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
    const modes = ['recall'];
    if (sample) modes.push('reading');
    modes.push('listening');
    if (makeMultiTonePair(w.pinyin)) modes.push('phonetics');
    return modes.map(mode => ({ word: w, mode }));
  }

  const levels = new Set(hskLevels && hskLevels.length ? hskLevels : [1]);
  let all = vocab.filter(v => levels.has(v.hsk));
  if (weakOnly) {
    const weak = new Set(weakIds(srsMap));
    all = all.filter(v => weak.has(v.id));
  }

  function dueScore(w) {
    const card = srsMap[w.id];
    if (!card) return null;
    // Lowest nextReview wins (most overdue first).  Skip skills the user hasn't started.
    let minNext = Infinity;
    for (const s of SKILLS) {
      const sk = card[s.key];
      if (sk && sk.repetitions > 0 && sk.nextReview) {
        if (sk.nextReview < minNext) minNext = sk.nextReview;
      }
    }
    return Number.isFinite(minNext) ? minNext : null;
  }

  const studiedWithDue = all
    .map(w => ({ w, due: dueScore(w) }))
    .filter(x => x.due !== null)
    .sort((a, b) => a.due - b.due); // most overdue first

  const fresh = all
    .filter(w => !srsMap[w.id])
    .sort(() => Math.random() - 0.5);

  // 70% studied (due-first), 30% fresh
  const studyTarget = Math.ceil(count * 0.7);
  const studiedPart = studiedWithDue.slice(0, studyTarget).map(x => x.w);
  const remainingSlots = count - studiedPart.length;
  const freshPart = fresh.slice(0, Math.max(0, remainingSlots));

  const merged = [...studiedPart, ...freshPart].slice(0, count);
  // Light shuffle so we don't always lead with the most overdue
  const shuffled = [...merged].sort(() => Math.random() - 0.5);

  // Assign mode per card with a 30/20/16/14/10/10 split
  // (recall/reading/listening/phonetics/writing/production).
  const assign = () => {
    if (focusSkill) return focusSkill;
    const r = Math.random();
    if (r < 0.30) return 'recall';
    if (r < 0.50) return 'reading';
    if (r < 0.66) return 'listening';
    if (r < 0.80) return 'phonetics';
    if (r < 0.90) return 'writing';
    return 'production';
  };

  // For focused drills, also drop words where the focus mode can't render
  const filteredForFocus = focusSkill
    ? shuffled.filter(w => {
        const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
        if (focusSkill === 'reading' && !sample) return false;
        if (focusSkill === 'phonetics' && !makeMultiTonePair(w.pinyin)) return false;
        if (focusSkill === 'writing' && !(w.hanzi && w.hanzi.length > 0)) return false;
        return true;
      })
    : shuffled;

  return filteredForFocus.map((w) => {
    const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
    let mode = assign();
    if (!focusSkill) {
      // In smart-mix, fall back to recall if the picked mode can't render
      if (mode === 'reading' && !sample) mode = 'recall';
      if (mode === 'phonetics' && !makeMultiTonePair(w.pinyin)) mode = 'recall';
      if (mode === 'writing' && !(w.hanzi && w.hanzi.length > 0)) mode = 'recall';
    }
    return { word: w, mode };
  }).map((card, i, arr) => {
    // In focused mode, never collapse to recall — that would break the drill
    if (focusSkill) return card;
    if (i > 0 && arr[i - 1].mode === card.mode && card.mode !== 'recall') {
      return { ...card, mode: 'recall' };
    }
    return card;
  });
}

const RATINGS = [
  { key: 'again', label: 'Again',  color: 'var(--mn-danger)',  hint: 'In ~1 min' },
  { key: 'hard',  label: 'Hard',   color: 'var(--mn-warn)',    hint: '6 min' },
  { key: 'good',  label: 'Good',   color: 'var(--mn-success)', hint: '1 day' },
  { key: 'easy',  label: 'Easy',   color: 'var(--mn-tint)',    hint: '4 days' },
];

const MODE_LABEL = {
  recall:     { eyebrow: 'Recall',     tint: 'var(--mn-skill-recall)' },
  listening:  { eyebrow: 'Listening',  tint: 'var(--mn-skill-listening)' },
  reading:    { eyebrow: 'Reading',    tint: 'var(--mn-skill-reading)' },
  phonetics:  { eyebrow: 'Phonetics',  tint: 'var(--mn-skill-phonetics)' },
  writing:    { eyebrow: 'Writing',    tint: 'var(--mn-skill-writing)' },
  production: { eyebrow: 'Production', tint: 'var(--mn-skill-production)' },
};

function SpeakerGlyph({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
      <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6"
        stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function Reveal({ word, sample, listening = false, hideSample = false }) {
  return (
    <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      {listening && (
        <button onClick={() => speak(word.hanzi)} className="mn-hanzi"
                style={{ fontSize: 88, fontWeight: 300, lineHeight: 1, background: 'transparent' }}>
          {word.hanzi}
        </button>
      )}
      <button
        onClick={() => speak(word.hanzi)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6,
          color: 'var(--mn-text-2)', fontSize: 18, fontWeight: 500 }}
        className="mn-mono"
      >
        <SpeakerGlyph />
        {word.pinyin}
      </button>
      <div className="mn-title-2">{word.english}</div>
      {sample && !hideSample && (
        <div style={{ marginTop: 18, padding: '14px 16px', borderRadius: 12,
          background: 'var(--mn-surface-2)', width: '100%', textAlign: 'left' }}>
          <div className="mn-hanzi" style={{ fontSize: 18, marginBottom: 4 }}>{sample.zh}</div>
          <div className="mn-mono mn-caption" style={{ marginBottom: 4 }}>{sample.py}</div>
          <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>{sample.en}</div>
        </div>
      )}
    </div>
  );
}

function RecallCard({ word, revealed }) {
  const sample = (sentences[word.id] || sentences[word.hanzi] || [])[0];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <div className="mn-eyebrow" style={{ color: 'var(--mn-skill-recall)' }}>Recall · {word.type || 'word'}</div>
      <button
        className={`mn-hanzi-hero mn-hanzi-hero-${Math.min(5, word.hanzi.length)}`}
        onClick={() => speak(word.hanzi)}
        aria-label={`Play pronunciation of ${word.hanzi}`}
        style={{ background: 'transparent' }}
      >
        {word.hanzi}
      </button>
      {revealed && <Reveal word={word} sample={sample} />}
    </div>
  );
}

function ListeningCard({ word, revealed }) {
  const sample = (sentences[word.id] || sentences[word.hanzi] || [])[0];
  const playedRef = useRef(false);
  useEffect(() => {
    if (!playedRef.current) {
      playedRef.current = true;
      const t = setTimeout(() => speak(word.hanzi), 220);
      return () => clearTimeout(t);
    }
  }, [word.hanzi]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <div className="mn-eyebrow" style={{ color: 'var(--mn-skill-listening)' }}>Listening</div>
      <button
        onClick={() => speak(word.hanzi)}
        aria-label="Play audio"
        style={{
          width: 132, height: 132, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
          color: 'var(--mn-skill-listening)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={56} />
      </button>
      {!revealed ? (
        <>
          <button
            onClick={() => speak(word.hanzi, { rate: 0.6 })}
            className="mn-pill"
            style={{ background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
                     color: 'var(--mn-skill-listening)' }}
          >
            Slow ½×
          </button>
          <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginTop: 4 }}>
            What does this mean?
          </div>
        </>
      ) : (
        <Reveal word={word} sample={sample} listening />
      )}
    </div>
  );
}

// Highlight the target hanzi inside a sample sentence so the learner sees
// the word in real context.  Falls back to bold weight if substring not found.
function highlight(zh, target) {
  const i = zh.indexOf(target);
  if (i < 0) return [{ text: zh }];
  return [
    { text: zh.slice(0, i) },
    { text: target, hit: true },
    { text: zh.slice(i + target.length) },
  ];
}

function ReadingCard({ word, revealed }) {
  const sample = (sentences[word.id] || sentences[word.hanzi] || [])[0];
  // No sample fallback handled by mode reassignment, but be defensive
  if (!sample) return <RecallCard word={word} revealed={revealed} />;
  const parts = highlight(sample.zh, word.hanzi);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <div className="mn-eyebrow" style={{ color: 'var(--mn-skill-reading)' }}>Reading</div>
      <div className="mn-hanzi" style={{
        fontSize: 26, lineHeight: 1.5, fontWeight: 400,
        textAlign: 'center', maxWidth: 380, padding: '8px 0',
      }}>
        {parts.map((p, i) => p.hit ? (
          <span
            key={i}
            style={{
              color: 'var(--mn-skill-reading)',
              background: 'color-mix(in oklab, var(--mn-skill-reading) 12%, transparent)',
              borderRadius: 6, padding: '0 6px',
            }}
          >{p.text}</span>
        ) : <span key={i}>{p.text}</span>)}
      </div>
      <button
        onClick={() => speak(sample.zh)}
        className="mn-pill"
        style={{ background: 'color-mix(in oklab, var(--mn-skill-reading) 12%, transparent)',
                 color: 'var(--mn-skill-reading)' }}
      >
        <SpeakerGlyph /> Play sentence
      </button>
      {!revealed ? (
        <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginTop: 4, textAlign: 'center' }}>
          What does the highlighted word mean?
        </div>
      ) : (
        <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 6 }}>
          <button
            onClick={() => speak(word.hanzi)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6,
              color: 'var(--mn-text-2)', fontSize: 18, fontWeight: 500 }}
            className="mn-mono"
          >
            <SpeakerGlyph />
            {word.pinyin}
          </button>
          <div className="mn-title-2">{word.english}</div>
          <div className="mn-mono mn-caption" style={{ marginTop: 12 }}>{sample.py}</div>
          <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>{sample.en}</div>
        </div>
      )}
    </div>
  );
}

// Phonetics card has its OWN grading model — tap-to-pick instead of show-then-rate.
// `onDone(correct)` advances; the parent maps correct→"good", wrong→"again" so
// the SRS path stays unified.
function PhoneticsCard({ word, onDone }) {
  const pair = useMemo(() => makeMultiTonePair(word.pinyin), [word.pinyin]);
  const [picked, setPicked] = useState(null); // 'correct' | 'wrong' | null
  // Randomise option order once per mount (the card is keyed by word id, so it
  // remounts per word). A lazy useState initializer is the purity-safe place
  // for the coin flip — keeping Math.random out of render.
  const [options] = useState(() => {
    if (!pair) return [];
    return Math.random() < 0.5
      ? [{ key: 'correct', text: pair.correct }, { key: 'wrong', text: pair.wrong }]
      : [{ key: 'wrong', text: pair.wrong }, { key: 'correct', text: pair.correct }];
  });

  // Auto-play once
  const playedRef = useRef(false);
  useEffect(() => {
    if (!playedRef.current) {
      playedRef.current = true;
      const t = setTimeout(() => speak(word.hanzi), 220);
      return () => clearTimeout(t);
    }
  }, [word.hanzi]);

  if (!pair) return null; // shouldn't happen — pool filtering guarantees this

  const pick = (key) => {
    if (picked) return; // already answered
    setPicked(key);
    // Hold the feedback for a beat so the user sees the right vs wrong colour
    setTimeout(() => onDone(key === 'correct'), 900);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <div className="mn-eyebrow" style={{ color: 'var(--mn-skill-phonetics)' }}>Phonetics</div>
      <button
        onClick={() => speak(word.hanzi)}
        aria-label="Play audio"
        style={{
          width: 108, height: 108, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-phonetics) 14%, transparent)',
          color: 'var(--mn-skill-phonetics)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={44} />
      </button>
      <div className="mn-body" style={{ color: 'var(--mn-text-2)', textAlign: 'center' }}>
        Which one did you hear?
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {options.map(opt => {
          // Determine border / background depending on picked state
          const showCorrect = picked && opt.key === 'correct';
          const showWrong = picked === 'wrong' && opt.key === 'wrong';
          const border = showCorrect ? 'var(--mn-success)'
                       : showWrong ? 'var(--mn-danger)'
                       : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.key + opt.text}
              onClick={() => pick(opt.key)}
              disabled={!!picked}
              className="mn-mono"
              style={{
                padding: '18px 16px',
                borderRadius: 14,
                background: bg,
                border: `2px solid ${border}`,
                fontSize: 22,
                fontWeight: 600,
                color: 'var(--mn-text)',
                textAlign: 'center',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked ? 'default' : 'pointer',
              }}
            >
              {opt.text}
            </button>
          );
        })}
      </div>
      {picked && (
        <div className="mn-enter mn-body" style={{ marginTop: 4, color: 'var(--mn-text-2)' }}>
          {word.hanzi} · {word.english}
        </div>
      )}
    </div>
  );
}

function Results({ stats, onExit }) {
  const total = stats.recall + stats.reading + stats.listening + (stats.phonetics || 0) + (stats.writing || 0) + (stats.production || 0);
  const correct = stats.correct;
  return (
    <div className="mn-enter" style={{ padding: 32, textAlign: 'center', minHeight: '80vh',
      display: 'flex', flexDirection: 'column', justifyContent: 'center', maxWidth: 480, margin: '0 auto' }}>
      <div style={{ fontSize: 64, lineHeight: 1, marginBottom: 12 }}>✓</div>
      <div className="mn-display" style={{ marginBottom: 6 }}>Nice session</div>
      <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 28 }}>
        {correct}/{total} cards · {Math.round((correct / Math.max(1, total)) * 100)}% on the first try
      </div>

      <div className="mn-card-lg" style={{ padding: 20, marginBottom: 18 }}>
        <div className="mn-eyebrow">By skill</div>
        <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 14, flexWrap: 'wrap', gap: 12 }}>
          {[
            { label: 'Recall',    n: stats.recall,    color: 'var(--mn-skill-recall)' },
            { label: 'Reading',   n: stats.reading,   color: 'var(--mn-skill-reading)' },
            { label: 'Listening', n: stats.listening, color: 'var(--mn-skill-listening)' },
            { label: 'Phonetics', n: stats.phonetics || 0, color: 'var(--mn-skill-phonetics)' },
            { label: 'Writing',    n: stats.writing    || 0, color: 'var(--mn-skill-writing)' },
            { label: 'Production', n: stats.production || 0, color: 'var(--mn-skill-production)' },
          ].filter(b => b.n > 0).map(b => (
            <div key={b.label} style={{ textAlign: 'center' }}>
              <div className="mn-mono" style={{ fontSize: 24, fontWeight: 700, color: b.color }}>{b.n}</div>
              <div className="mn-caption" style={{ fontSize: 11 }}>{b.label}</div>
            </div>
          ))}
        </div>
      </div>

      <button className="mn-cta" onClick={onExit}>Done</button>
    </div>
  );
}

export default function Study({ snapshot, onExit, isDesktop, focusSkill, weakOnly = false, wordId = null }) {
  const pool = useMemo(
    () => pickPool(snapshot.hsk, snapshot.srsMap, getSessionLength(), focusSkill, weakOnly, wordId),
    [snapshot.hsk, snapshot.srsMap, focusSkill, weakOnly, wordId]
  );
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const statsRef = useRef({ recall: 0, reading: 0, listening: 0, phonetics: 0, writing: 0, production: 0, correct: 0 });

  useEffect(() => { setRevealed(false); }, [idx]);

  // Desktop keyboard shortcuts. Space → reveal; 1-4 → rate; R → replay audio; Esc → exit.
  useEffect(() => {
    if (!isDesktop) return;
    const onKey = (e) => {
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
      if (e.key === 'Escape') { e.preventDefault(); onExit?.(); return; }
      if (idx >= pool.length) return;
      const card = pool[idx];
      const mode = card?.mode;
      if (e.key === 'r' || e.key === 'R') { e.preventDefault(); speak(card.word.hanzi); return; }
      // Phonetics card has its own grading — keyboard handled below by index
      if (mode === 'phonetics') return;
      if (e.key === ' ') {
        if (!revealed) { e.preventDefault(); setRevealed(true); }
        return;
      }
      if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        const key = RATINGS[parseInt(e.key, 10) - 1]?.key;
        if (key) {
          // mirror the in-component `rate` — we redeclare it below as a callable
          const skill = mode === 'listening' ? 'listening'
                      : mode === 'reading'   ? 'reading'
                      : mode === 'phonetics' ? 'phonetics'
                      :                        'recall';
          try { rateWord(card.word.id, skill, key); } catch { /* non-fatal: keep advancing */ }
          statsRef.current[skill] = (statsRef.current[skill] || 0) + 1;
          if (key === 'good' || key === 'easy') statsRef.current.correct += 1;
          setIdx(i => i + 1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDesktop, idx, revealed, pool, onExit]);

  if (!pool.length) {
    return (
      <div className="mn-enter" style={{ padding: 40, textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>{weakOnly ? '✓' : '字'}</div>
        <div className="mn-title-2" style={{ marginBottom: 8 }}>
          {weakOnly ? 'No words need work' : 'No words to study yet'}
        </div>
        <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 24 }}>
          {weakOnly
            ? 'Nothing is struggling right now — keep it up.'
            : 'Pick at least one HSK level to start.'}
        </div>
        <button className="mn-cta" onClick={onExit}>Back</button>
      </div>
    );
  }

  if (idx >= pool.length) {
    return <Results stats={statsRef.current} onExit={onExit} />;
  }

  const card = pool[idx];
  const word = card.word;
  const mode = card.mode;

  const rate = (ratingKey) => {
    const skill = mode === 'listening'  ? 'listening'
                : mode === 'reading'    ? 'reading'
                : mode === 'phonetics'  ? 'phonetics'
                : mode === 'writing'    ? 'writing'
                : mode === 'production' ? 'production'
                :                         'recall';
    try { rateWord(word.id, skill, ratingKey); } catch (e) { console.warn('rate failed', e); }
    statsRef.current[skill] = (statsRef.current[skill] || 0) + 1;
    if (ratingKey === 'good' || ratingKey === 'easy') statsRef.current.correct += 1;
    setIdx(i => i + 1);
  };

  const modeInfo = MODE_LABEL[mode] || MODE_LABEL.recall;

  let cardBody;
  if (mode === 'listening')       cardBody = <ListeningCard  key={word.id} word={word} revealed={revealed} />;
  else if (mode === 'reading')    cardBody = <ReadingCard    key={word.id} word={word} revealed={revealed} />;
  else if (mode === 'phonetics')  cardBody = <PhoneticsCard  key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'writing')    cardBody = <WritingCard    key={word.id} word={word} revealed={revealed} />;
  else if (mode === 'production') cardBody = <ProductionCard key={word.id} word={word} revealed={revealed} onAutoGrade={rate} />;
  else                             cardBody = <RecallCard     key={word.id} word={word} revealed={revealed} />;

  return (
    <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', minHeight: '90vh' }}>
      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', maxWidth: 720, width: '100%', margin: '0 auto' }}>
        <button className="mn-pill" onClick={onExit}>‹ Exit</button>
        <div className="mn-mono mn-caption">{idx + 1} / {pool.length}</div>
        <div className="mn-pill" style={{
          background: `color-mix(in oklab, ${modeInfo.tint} 14%, transparent)`,
          color: modeInfo.tint,
        }}>HSK {word.hsk}</div>
      </div>

      {/* Progress hairline */}
      <div style={{ height: 2, background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)', margin: '0 auto', maxWidth: 720, width: 'calc(100% - 40px)', borderRadius: 999 }}>
        <div style={{
          height: 2, background: modeInfo.tint,
          width: `${(idx / pool.length) * 100}%`,
          borderRadius: 999, transition: 'width 320ms cubic-bezier(.2,.7,.2,1), background 320ms ease',
        }} />
      </div>

      {/* Card */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 20px' }}>
        <div className="mn-card-lg" style={{
          padding: '40px 24px 28px', width: '100%', maxWidth: 480, textAlign: 'center',
        }}>
          {cardBody}
        </div>
      </div>

      {/* Action footer — phonetics grades itself via tap */}
      <div style={{ padding: '0 20px 28px', minHeight: 64, maxWidth: 560, width: '100%', margin: '0 auto' }}>
        {mode === 'phonetics' ? null : !revealed ? (
          <button className="mn-cta" onClick={() => setRevealed(true)}>Show answer</button>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            {RATINGS.map(r => (
              <button
                key={r.key}
                className="mn-cta mn-cta-tonal"
                onClick={() => rate(r.key)}
                style={{ flexDirection: 'column', height: 64, '--mn-rate': r.color, transition: 'transform 100ms ease' }}
                onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
                onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
              >
                <span style={{ color: r.color, fontSize: 14, fontWeight: 600 }}>{r.label}</span>
                <span className="mn-caption" style={{ marginTop: 2, color: 'var(--mn-text-3)' }}>{r.hint}</span>
              </button>
            ))}
          </div>
        )}
        {isDesktop && (
          <div className="mn-caption" style={{
            display: 'flex', justifyContent: 'center', gap: 18, marginTop: 12,
            fontSize: 11, color: 'var(--mn-text-3)',
          }}>
            <span><Kbd>Space</Kbd> reveal</span>
            <span><Kbd>1</Kbd><Kbd>2</Kbd><Kbd>3</Kbd><Kbd>4</Kbd> rate</span>
            <span><Kbd>R</Kbd> replay</span>
            <span><Kbd>Esc</Kbd> exit</span>
          </div>
        )}
      </div>
    </div>
  );
}

function Kbd({ children }) {
  return (
    <kbd style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      minWidth: 16, height: 16, padding: '0 4px', marginRight: 4,
      borderRadius: 4,
      background: 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
      fontFamily: 'var(--mn-font-mono)', fontSize: 10, color: 'var(--mn-text-2)',
    }}>{children}</kbd>
  );
}
