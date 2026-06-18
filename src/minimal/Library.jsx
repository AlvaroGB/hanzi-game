import { useEffect, useMemo, useRef, useState } from 'react';
import vocabAll from '../hsk-vocabulary.json';
import sentences from '../example-sentences.json';
import { SKILLS } from './data.js';
import { isStruggling } from '../utils/srs.js';
import { speak } from './audio.js';

// App scope is HSK 1–3 only — drop anything outside that range so it
// doesn't leak into search results / counts.
const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);

const HSK_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 1, label: 'HSK 1' },
  { key: 2, label: 'HSK 2' },
  { key: 3, label: 'HSK 3' },
];

const STATUS_FILTERS = [
  { key: 'all',     label: 'Any' },
  { key: 'studied', label: 'Studied' },
  { key: 'weak',    label: 'Weak' },
];

function isStudied(card) {
  return !!card && SKILLS.some(s => (card[s.key]?.repetitions || 0) > 0);
}

function matches(word, q) {
  if (!q) return true;
  const n = q.toLowerCase();
  return (
    word.hanzi.includes(q) ||
    word.pinyin.toLowerCase().includes(n) ||
    word.english.toLowerCase().includes(n)
  );
}

function masteryFor(card) {
  if (!card) return 0;
  let sum = 0, n = 0;
  for (const s of SKILLS) {
    const sk = card[s.key];
    if (sk) { sum += Math.min(1, (sk.repetitions || 0) / 7); n += 1; }
  }
  return n ? sum / n : 0;
}

export default function Library({ snapshot, isDesktop, preselect, onConsumePreselect, onStudyWord }) {
  const [q, setQ] = useState('');
  const [hsk, setHsk] = useState('all');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState(null);
  const listRef = useRef(null);

  // When a word is pushed in from the command palette, select it then consume.
  // Clear every filter so the incoming word is guaranteed visible.
  useEffect(() => {
    if (preselect) {
      setSelected(preselect);
      setHsk('all');
      setStatus('all');
      setQ('');
      onConsumePreselect?.();
    }
  }, [preselect, onConsumePreselect]);

  const srsMap = snapshot.srsMap || {};
  const LIST_CAP = 400;
  const allMatches = useMemo(() => {
    return vocab.filter(w => {
      if (hsk !== 'all' && w.hsk !== hsk) return false;
      if (status === 'studied' && !isStudied(srsMap[w.id])) return false;
      if (status === 'weak' && !isStruggling(srsMap[w.id])) return false;
      return matches(w, q);
    });
  }, [q, hsk, status, srsMap]);
  // Cap the rendered rows for perf, but surface the true match count in the
  // header so it never contradicts the "2,482 words" subtitle above.
  const filtered = useMemo(() => allMatches.slice(0, LIST_CAP), [allMatches]);
  const truncated = allMatches.length > filtered.length;

  // On desktop, default-select the first row so the right pane isn't empty
  const detailWord = isDesktop ? (selected || filtered[0] || null) : selected;

  // Arrow-key navigation (desktop). Skips events that originate from inputs.
  useEffect(() => {
    if (!isDesktop) return;
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      if (filtered.length === 0) return;
      e.preventDefault();
      const curIdx = Math.max(0, filtered.findIndex(w => w.id === detailWord?.id));
      let next = curIdx;
      if (e.key === 'ArrowDown') next = Math.min(filtered.length - 1, curIdx + 1);
      else if (e.key === 'ArrowUp') next = Math.max(0, curIdx - 1);
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = filtered.length - 1;
      setSelected(filtered[next]);
      // Scroll the newly selected row into view
      requestAnimationFrame(() => {
        const el = listRef.current?.querySelector(`[data-row-id="${filtered[next].id.replace(/"/g, '\\"')}"]`);
        el?.scrollIntoView({ block: 'nearest' });
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDesktop, filtered, detailWord]);

  return (
    <div className="mn-enter">
      <div style={{ padding: isDesktop ? '4px 0 4px' : '12px 20px 4px' }}>
        <div className="mn-display">Library</div>
        <div className="mn-caption" style={{ marginTop: 4 }}>
          {vocab.length.toLocaleString()} words across HSK 1–3
        </div>
      </div>

      {/* Search */}
      <div style={{ padding: isDesktop ? '12px 0 0' : '12px 20px 0' }}>
        <div className="mn-search" style={isDesktop ? { maxWidth: 460 } : undefined}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ color: 'var(--mn-text-3)' }}>
            <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
            <path d="M9.5 9.5L13 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Hanzi, pinyin, or English"
            style={{ flex: 1, height: 36 }}
            autoFocus={isDesktop}
          />
          {q && (
            <button onClick={() => setQ('')} style={{ color: 'var(--mn-text-3)', fontSize: 14 }}>✕</button>
          )}
        </div>
      </div>

      {/* Filters: HSK level + SRS status, on one scrollable row with a divider */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', overflowX: 'auto', padding: isDesktop ? '12px 0 4px' : '12px 20px 4px' }} className="scrollbar-hide">
        {HSK_FILTERS.map(f => (
          <button
            key={f.key}
            onClick={() => setHsk(f.key)}
            className="mn-pill"
            style={hsk === f.key ? {
              background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
              color: 'var(--mn-tint)',
            } : {}}
          >
            {f.label}
          </button>
        ))}
        <span style={{ width: 1, alignSelf: 'stretch', margin: '2px 4px',
          background: 'var(--mn-divider)', flexShrink: 0 }} aria-hidden="true" />
        {STATUS_FILTERS.map(f => {
          const on = status === f.key;
          const accent = f.key === 'weak' ? 'var(--mn-danger)' : 'var(--mn-tint)';
          return (
            <button
              key={f.key}
              onClick={() => setStatus(f.key)}
              className="mn-pill"
              style={on ? {
                background: `color-mix(in oklab, ${accent} 16%, transparent)`,
                color: accent,
              } : {}}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Split-pane on desktop, single column on mobile */}
      <div className={isDesktop ? 'mn-lib-split' : ''} style={{ marginTop: 12 }}>
        {/* List pane */}
        <div className={isDesktop ? 'mn-lib-list' : ''} ref={listRef}>
          <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: 0 }}>
            <div className="mn-section-head">
              {allMatches.length.toLocaleString()} {allMatches.length === 1 ? 'word' : 'words'}
              {truncated && (
                <span className="mn-caption" style={{ marginLeft: 8, fontSize: 11, color: 'var(--mn-text-3)' }}>
                  · showing first {LIST_CAP}, search to narrow
                </span>
              )}
              {isDesktop && filtered.length > 0 && !truncated && (
                <span className="mn-caption" style={{ marginLeft: 8, fontSize: 11, color: 'var(--mn-text-3)' }}>
                  · ↑↓ to navigate
                </span>
              )}
            </div>
            <div className="mn-list">
              {filtered.map(w => {
                const card = snapshot.srsMap[w.id];
                const m = masteryFor(card);
                const isSelected = isDesktop && detailWord?.id === w.id;
                return (
                  <button
                    key={w.id}
                    data-row-id={w.id}
                    className="mn-row mn-row-tap"
                    style={{
                      width: '100%', textAlign: 'left',
                      background: isSelected ? 'color-mix(in oklab, var(--mn-tint) 10%, transparent)' : undefined,
                    }}
                    onClick={() => setSelected(w)}
                  >
                    <div className="mn-hanzi" style={{ fontSize: 28, minWidth: 56, lineHeight: 1 }}>{w.hanzi}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                        <span className="mn-mono" style={{ fontSize: 13, color: 'var(--mn-text-2)' }}>{w.pinyin}</span>
                        <span className="mn-caption" style={{ fontSize: 11 }}>HSK {w.hsk}</span>
                      </div>
                      <div style={{ fontSize: 14, color: 'var(--mn-text)', marginTop: 2,
                                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {w.english}
                      </div>
                    </div>
                    <MasteryDot value={m} />
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--mn-text-2)' }}>
                  {q
                    ? `No matches for “${q}”`
                    : status === 'studied'
                      ? 'No studied words yet — words you practice will appear here'
                      : status === 'weak'
                        ? 'Nothing needs review — nice work'
                        : 'No matches'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Detail pane (desktop only — mobile uses bottom sheet) */}
        {isDesktop && detailWord && (
          <div className="mn-lib-detail">
            <div className="mn-card-lg" style={{ padding: '20px 24px 24px' }}>
              <WordDetail word={detailWord} srsMap={snapshot.srsMap} onStudyWord={onStudyWord} />
            </div>
          </div>
        )}
      </div>

      {/* Mobile bottom sheet */}
      {!isDesktop && selected && (
        <WordSheet
          word={selected}
          srsMap={snapshot.srsMap}
          onClose={() => setSelected(null)}
          onStudyWord={onStudyWord}
        />
      )}
    </div>
  );
}

function MasteryDot({ value }) {
  const color = value < 0.05 ? 'var(--mn-text-3)'
              : value < 0.3  ? 'var(--mn-warn)'
              : value < 0.7  ? 'var(--mn-tint)'
              :                'var(--mn-success)';
  return (
    <div style={{
      width: 18, height: 18, borderRadius: 999,
      border: `2px solid ${color}`,
      background: `conic-gradient(${color} ${value * 360}deg, transparent 0)`,
      opacity: value === 0 ? 0.25 : 1,
    }} />
  );
}

function fmtNext(ts) {
  if (!ts) return null;
  const now = Date.now();
  const diff = ts - now;
  const min = 60 * 1000, hr = 60 * min, day = 24 * hr;
  if (diff <= 0) return 'Due now';
  if (diff < hr) return `In ${Math.round(diff / min)} min`;
  if (diff < day) return `In ${Math.round(diff / hr)} h`;
  return `In ${Math.round(diff / day)} d`;
}

function MasteryBar({ value, color }) {
  return (
    <div className="mn-skillbar" style={{ width: 60 }}>
      <span style={{ width: `${value * 100}%`, background: color }} />
    </div>
  );
}

// Shared content — used in both bottom sheet (mobile) and right pane (desktop).
function WordDetail({ word, srsMap, onStudyWord }) {
  const samples = sentences[word.id] || sentences[word.hanzi] || [];
  const card = srsMap?.[word.id];
  const studied = !!card;
  return (
    <>
      <div style={{ textAlign: 'center', padding: '8px 0 16px' }}>
        <button
          onClick={() => speak(word.hanzi)}
          aria-label={`Play ${word.hanzi}`}
          className="mn-hanzi"
          style={{ fontSize: 80, lineHeight: 1, fontWeight: 300, background: 'transparent' }}
        >
          {word.hanzi}
        </button>
        <button
          onClick={() => speak(word.hanzi)}
          className="mn-mono"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            fontSize: 18, color: 'var(--mn-text-2)', marginTop: 8,
          }}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
            <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          </svg>
          {word.pinyin}
        </button>
        <div className="mn-title-3" style={{ marginTop: 4 }}>{word.english}</div>
      </div>

      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 18 }}>
        <span className="mn-pill">HSK {word.hsk}</span>
        {word.type && <span className="mn-pill">{word.type}</span>}
        {word.topics?.slice(0, 2).map(t => (
          <span key={t} className="mn-pill">{t}</span>
        ))}
      </div>

      {onStudyWord && (
        <button className="mn-cta" style={{ marginBottom: 18 }} onClick={() => onStudyWord(word)}>
          Study this word
        </button>
      )}

      {studied && (
        <>
          <div className="mn-section-head" style={{ padding: '0 4px' }}>Your progress</div>
          <div className="mn-list" style={{ marginBottom: 18 }}>
            {SKILLS.map(s => {
              const sk = card[s.key];
              const reps = sk?.repetitions || 0;
              const mastery = Math.min(1, reps / 7);
              const next = sk?.nextReview ? fmtNext(sk.nextReview) : null;
              return (
                <div key={s.key} className="mn-row" style={{ padding: '10px 16px' }}>
                  <span style={{ fontSize: 14, fontWeight: 500, flex: 1 }}>{s.label}</span>
                  <MasteryBar value={mastery} color={s.color} />
                  <span className="mn-caption mn-mono" style={{ minWidth: 72, textAlign: 'right' }}>
                    {reps === 0 ? '—' : next}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}

      {samples.length > 0 && (
        <>
          <div className="mn-section-head" style={{ padding: '0 4px' }}>Examples</div>
          <div className="mn-list">
            {samples.slice(0, 5).map((s, i) => (
              <div key={i} className="mn-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                <div className="mn-hanzi" style={{ fontSize: 17 }}>{s.zh}</div>
                <div className="mn-mono mn-caption">{s.py}</div>
                <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>{s.en}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function WordSheet({ word, srsMap, onClose, onStudyWord }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.32)',
        backdropFilter: 'blur(2px)',
        display: 'flex', alignItems: 'flex-end', zIndex: 20,
        animation: 'mn-fade-up 200ms ease-out',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="mn-card-lg"
        style={{
          background: 'var(--mn-surface)',
          width: '100%', maxWidth: 640, margin: '0 auto',
          borderTopLeftRadius: 28, borderTopRightRadius: 28,
          borderBottomLeftRadius: 0, borderBottomRightRadius: 0,
          padding: '12px 20px 32px',
          maxHeight: '88vh', overflowY: 'auto',
          animation: 'mn-fade-up 280ms cubic-bezier(.2,.7,.2,1)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
          <div style={{ width: 36, height: 5, borderRadius: 3,
            background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)' }} />
        </div>
        <WordDetail
          word={word}
          srsMap={srsMap}
          onStudyWord={onStudyWord ? (w) => { onClose?.(); onStudyWord(w); } : undefined}
        />
      </div>
    </div>
  );
}
