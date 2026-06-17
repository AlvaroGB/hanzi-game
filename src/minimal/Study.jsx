import { useEffect, useMemo, useRef, useState } from 'react';
import vocab from '../hsk-vocabulary.json';
import sentences from '../example-sentences.json';
import { rateWord } from './data.js';
import { speak } from './audio.js';

// Pick a study pool from the user's HSK selection.  Each card carries a
// `mode` deciding which skill it trains.  The mix mirrors the real app's
// Smart Mix concept at minimal scale: 60% recall, 40% listening.
function pickPool(hskLevels, srsMap, count = 12) {
  const levels = new Set(hskLevels && hskLevels.length ? hskLevels : [1]);
  const all = vocab.filter(v => levels.has(v.hsk));
  const studied = all.filter(v => srsMap[v.id]);
  const fresh = all.filter(v => !srsMap[v.id]);
  const base = [
    ...studied.sort(() => Math.random() - 0.5).slice(0, Math.ceil(count * 0.7)),
    ...fresh.sort(() => Math.random() - 0.5).slice(0, Math.floor(count * 0.4)),
  ].sort(() => Math.random() - 0.5).slice(0, count);

  return base.map((w, i) => ({
    word: w,
    // alternate-ish: 60% recall, 40% listening, but never two listenings in a row
    mode: Math.random() < 0.4 ? 'listening' : 'recall',
    _i: i,
  })).map((card, i, arr) => {
    if (card.mode === 'listening' && i > 0 && arr[i - 1].mode === 'listening') {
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
  recall: { eyebrow: 'Recall', tint: 'var(--mn-skill-recall)' },
  listening: { eyebrow: 'Listening', tint: 'var(--mn-skill-listening)' },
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

function Reveal({ word, sample, listening = false }) {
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
      {sample && (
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
  // Auto-play on mount once per card
  const playedRef = useRef(false);
  useEffect(() => {
    if (!playedRef.current) {
      playedRef.current = true;
      // small delay so user can register the new card before audio fires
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

export default function Study({ snapshot, onExit }) {
  const pool = useMemo(() => pickPool(snapshot.hsk, snapshot.srsMap), [snapshot.hsk, snapshot.srsMap]);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => { setRevealed(false); }, [idx]);

  if (!pool.length) {
    return (
      <div className="mn-enter" style={{ padding: 40, textAlign: 'center' }}>
        <div className="mn-title-2" style={{ marginBottom: 8 }}>No words to study yet</div>
        <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 24 }}>
          Pick at least one HSK level to start.
        </div>
        <button className="mn-cta" onClick={onExit}>Back</button>
      </div>
    );
  }

  if (idx >= pool.length) {
    return (
      <div className="mn-enter" style={{ padding: 40, textAlign: 'center' }}>
        <div style={{ fontSize: 56, marginBottom: 12 }}>✓</div>
        <div className="mn-title-1" style={{ marginBottom: 8 }}>Session complete</div>
        <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 24 }}>
          You studied {pool.length} words.
        </div>
        <button className="mn-cta" onClick={onExit}>Done</button>
      </div>
    );
  }

  const card = pool[idx];
  const word = card.word;
  const mode = card.mode;

  const rate = (ratingKey) => {
    const skill = mode === 'listening' ? 'listening' : 'recall';
    try { rateWord(word.id, skill, ratingKey); } catch (e) { console.warn('rate failed', e); }
    setIdx(i => i + 1);
  };

  const modeInfo = MODE_LABEL[mode] || MODE_LABEL.recall;

  return (
    <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', minHeight: '90vh' }}>
      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px' }}>
        <button className="mn-pill" onClick={onExit}>‹ Exit</button>
        <div className="mn-mono mn-caption">{idx + 1} / {pool.length}</div>
        <div className="mn-pill" style={{
          background: `color-mix(in oklab, ${modeInfo.tint} 14%, transparent)`,
          color: modeInfo.tint,
        }}>HSK {word.hsk}</div>
      </div>

      {/* Progress hairline */}
      <div style={{ height: 2, background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)', margin: '0 20px', borderRadius: 999 }}>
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
          {mode === 'listening'
            ? <ListeningCard key={word.id} word={word} revealed={revealed} />
            : <RecallCard key={word.id} word={word} revealed={revealed} />}
        </div>
      </div>

      {/* Action footer */}
      <div style={{ padding: '0 20px 28px' }}>
        {!revealed ? (
          <button className="mn-cta" onClick={() => setRevealed(true)}>Show answer</button>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            {RATINGS.map(r => (
              <button key={r.key} className="mn-cta mn-cta-tonal" onClick={() => rate(r.key)}
                      style={{ flexDirection: 'column', height: 64, '--mn-tint': r.color }}>
                <span style={{ color: r.color, fontSize: 14, fontWeight: 600 }}>{r.label}</span>
                <span className="mn-caption" style={{ marginTop: 2, color: 'var(--mn-text-3)' }}>{r.hint}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
