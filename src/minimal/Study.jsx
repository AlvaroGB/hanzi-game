import { useEffect, useMemo, useState } from 'react';
import vocab from '../hsk-vocabulary.json';
import sentences from '../example-sentences.json';
import { rateWord } from './data.js';
import { speak } from './audio.js';

// Lightweight study prototype — picks a small random pool from the user's
// chosen HSK levels and walks through a reveal-card UX.  Not wired to SRS
// yet — that's the next iteration.

function pickPool(hskLevels, srsMap, count = 12) {
  const levels = new Set(hskLevels && hskLevels.length ? hskLevels : [1]);
  const pool = vocab.filter(v => levels.has(v.hsk));
  // Prefer words already studied; fall back to fresh
  const studied = pool.filter(v => srsMap[v.id]);
  const fresh = pool.filter(v => !srsMap[v.id]);
  const mix = [...studied.sort(() => Math.random() - 0.5).slice(0, Math.ceil(count * 0.7)),
               ...fresh.sort(() => Math.random() - 0.5).slice(0, Math.floor(count * 0.4))];
  return mix.sort(() => Math.random() - 0.5).slice(0, count);
}

function SpeakerIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
      <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

const RATINGS = [
  { key: 'again', label: 'Again',  color: 'var(--mn-danger)',  hint: 'In ~1 min' },
  { key: 'hard',  label: 'Hard',   color: 'var(--mn-warn)',    hint: '6 min' },
  { key: 'good',  label: 'Good',   color: 'var(--mn-success)', hint: '1 day' },
  { key: 'easy',  label: 'Easy',   color: 'var(--mn-tint)',    hint: '4 days' },
];

export default function Study({ snapshot, onExit }) {
  const pool = useMemo(() => pickPool(snapshot.hsk, snapshot.srsMap), [snapshot.hsk, snapshot.srsMap]);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);

  // Reset reveal when card changes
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

  const word = pool[idx];
  const sample = (sentences[word.id] || sentences[word.hanzi] || [])[0];

  const rate = (ratingKey) => {
    try { rateWord(word.id, 'recall', ratingKey); } catch (e) { console.warn('rate failed', e); }
    setIdx(i => i + 1);
  };

  return (
    <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', minHeight: '90vh' }}>
      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px' }}>
        <button className="mn-pill" onClick={onExit}>‹ Exit</button>
        <div className="mn-mono mn-caption">{idx + 1} / {pool.length}</div>
        <div className="mn-pill">HSK {word.hsk}</div>
      </div>

      {/* Progress hairline */}
      <div style={{ height: 2, background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)', margin: '0 20px', borderRadius: 999 }}>
        <div style={{
          height: 2, background: 'var(--mn-tint)',
          width: `${((idx) / pool.length) * 100}%`,
          borderRadius: 999, transition: 'width 320ms cubic-bezier(.2,.7,.2,1)',
        }} />
      </div>

      {/* Card */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 20px' }}>
        <div className="mn-card-lg" style={{
          padding: '40px 24px 28px', width: '100%', maxWidth: 480, textAlign: 'center',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18,
        }}>
          <div className="mn-eyebrow">{word.type || 'word'}</div>
          <button
            className="mn-hanzi-hero"
            onClick={() => speak(word.hanzi)}
            aria-label={`Play pronunciation of ${word.hanzi}`}
            style={{ background: 'transparent' }}
          >
            {word.hanzi}
          </button>

          {revealed && (
            <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <button
                onClick={() => speak(word.hanzi)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6,
                  color: 'var(--mn-text-2)', fontSize: 18, fontWeight: 500 }}
                className="mn-mono"
              >
                <SpeakerIcon />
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
          )}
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
