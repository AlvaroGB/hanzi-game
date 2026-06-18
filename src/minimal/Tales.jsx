import { useMemo, useState } from 'react';
import stories from '../stories.json';
import { speak } from './audio.js';
import HelpTip from './HelpTip.jsx';

// Tales — short Chinese dialogues read sentence-by-sentence.  Two views:
//   - List of all 15 stories (filter by HSK)
//   - Reader for one story with pinyin toggle and per-line audio.
// Self-contained: doesn't write to SRS.  Read-progress is a small local
// flag set keyed in localStorage — purely a "have I finished this" marker.

const HSK_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 1, label: 'HSK 1' },
  { key: 2, label: 'HSK 2' },
  { key: 3, label: 'HSK 3' },
];

const READ_KEY = 'hanzi_tales_read';

function loadRead() {
  try {
    const arr = JSON.parse(localStorage.getItem(READ_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch { return new Set(); }
}
function saveRead(set) {
  try { localStorage.setItem(READ_KEY, JSON.stringify([...set])); } catch {}
}

export default function Tales({ isDesktop, highlightIds = [] }) {
  const [hsk, setHsk] = useState('all');
  const [story, setStory] = useState(null);
  const [read, setRead] = useState(loadRead);
  // Tales flagged "New" by the unlock notification the learner just tapped.
  // Held in local state so opening one clears its badge in-place — the answer
  // to "where do I go" stays visible until each new tale has been visited.
  const [newIds, setNewIds] = useState(() => new Set(highlightIds));

  const openStory = (s) => {
    if (newIds.has(s.id)) {
      setNewIds(prev => { const next = new Set(prev); next.delete(s.id); return next; });
    }
    setStory(s);
  };

  const toggleRead = (id) => {
    setRead(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      saveRead(next);
      return next;
    });
  };

  const filtered = useMemo(() => {
    const list = stories.filter(s => hsk === 'all' || s.hsk === hsk);
    // Float newly-unlocked tales to the top so they're the first thing seen.
    return [...list].sort((a, b) => (newIds.has(b.id) ? 1 : 0) - (newIds.has(a.id) ? 1 : 0));
  }, [hsk, newIds]);

  const newCount = filtered.reduce((n, s) => n + (newIds.has(s.id) ? 1 : 0), 0);

  if (story) {
    return (
      <Reader
        story={story}
        onClose={() => setStory(null)}
        isDesktop={isDesktop}
        isRead={read.has(story.id)}
        onToggleRead={() => toggleRead(story.id)}
      />
    );
  }

  const readCount = stories.reduce((n, s) => n + (read.has(s.id) ? 1 : 0), 0);

  return (
    <div className="mn-enter">
      <div style={{ padding: isDesktop ? '4px 0 4px' : '12px 20px 4px' }}>
        <div className="mn-display" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          Tales
          <HelpTip title="Tales" size={17}>
            Short stories written entirely from HSK 1–3 words, so you read real Chinese — not flashcards — without constantly hitting unknown characters. Reading in context is how words stop being isolated facts and start feeling natural. Tap any sentence to hear it; new tales unlock as you study.
          </HelpTip>
        </div>
        <div className="mn-caption" style={{ marginTop: 4 }}>
          {newCount > 0
            ? `${newCount} newly unlocked · marked below`
            : readCount > 0
            ? `${readCount} of ${stories.length} read`
            : `${stories.length} short stories · read at your level`}
        </div>
      </div>

      {/* HSK filter */}
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: isDesktop ? '12px 0 4px' : '12px 20px 4px' }} className="scrollbar-hide">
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
      </div>

      {/* Story grid */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: 12 }}>
        <div className="mn-section-head">{filtered.length} {filtered.length === 1 ? 'story' : 'stories'}</div>
        <div style={{
          display: 'grid',
          gridTemplateColumns: isDesktop ? 'repeat(auto-fill, minmax(260px, 1fr))' : '1fr',
          gap: 12,
        }}>
          {filtered.map(s => (
            <button
              key={s.id}
              onClick={() => openStory(s)}
              className="mn-card"
              style={{
                textAlign: 'left',
                padding: 16,
                display: 'flex', flexDirection: 'column', gap: 6,
                cursor: 'pointer',
                ...(newIds.has(s.id) ? {
                  borderColor: 'var(--mn-tint)',
                  boxShadow: '0 0 0 1px var(--mn-tint)',
                } : {}),
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <span className="mn-hanzi" style={{ fontSize: 22, fontWeight: 400 }}>{s.title}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  {newIds.has(s.id) && (
                    <span className="mn-pill" style={{
                      fontSize: 11, padding: '0 8px', height: 22,
                      background: 'var(--mn-tint)', color: '#fff', fontWeight: 600,
                    }}>New</span>
                  )}
                  {read.has(s.id) && <ReadCheck />}
                  <span className="mn-pill" style={{ fontSize: 11, padding: '0 8px', height: 22 }}>HSK {s.hsk}</span>
                </span>
              </div>
              <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>{s.titleEn}</div>
              <div style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center' }}>
                <span className="mn-caption" style={{ fontSize: 11 }}>
                  {s.sentences?.length || 0} lines · {s.topic}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Reader({ story, onClose, isDesktop, isRead, onToggleRead }) {
  const [pinyin, setPinyin] = useState(true);
  const [revealEn, setRevealEn] = useState({}); // per-sentence reveal

  const toggleEn = (i) => setRevealEn(s => ({ ...s, [i]: !s[i] }));

  // Group sentences by consecutive speaker
  // (kept flat for now; speaker label shows on each line)

  return (
    // Cap the reading column on desktop — full-width lines (~1080px) are a poor
    // measure for prose; ~680px keeps a comfortable line length, matching the
    // Study card's capped width.
    <div className="mn-enter" style={isDesktop ? { maxWidth: 680, margin: '0 auto' } : undefined}>
      <div style={{ padding: isDesktop ? '4px 0 12px' : '12px 20px 4px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
        <div>
          <button onClick={onClose} className="mn-pill" style={{ marginBottom: 8 }}>‹ All tales</button>
          <div className="mn-display mn-hanzi" style={{ fontWeight: 400 }}>{story.title}</div>
          <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginTop: 2 }}>{story.titleEn}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <span className="mn-pill">HSK {story.hsk}</span>
            <span className="mn-pill">{story.topic}</span>
          </div>
        </div>
        <button
          onClick={() => setPinyin(p => !p)}
          className="mn-pill"
          style={pinyin
            ? { background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)', color: 'var(--mn-tint)' }
            : {}}
          aria-pressed={pinyin}
        >
          Pinyin {pinyin ? 'on' : 'off'}
        </button>
      </div>

      {/* Sentences */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {(story.sentences || []).map((s, i) => (
            <div
              key={i}
              className="mn-card"
              style={{ padding: 16, display: 'flex', gap: 12, alignItems: 'flex-start' }}
            >
              {s.speaker && (
                <div className="mn-hanzi" style={{
                  fontSize: 13, fontWeight: 500,
                  color: 'var(--mn-text-2)',
                  minWidth: 56, textAlign: 'right',
                }}>{s.speaker}</div>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <button
                  onClick={() => speak(s.zh)}
                  className="mn-hanzi"
                  style={{
                    fontSize: 19, lineHeight: 1.4,
                    background: 'transparent', textAlign: 'left',
                    display: 'block', width: '100%',
                  }}
                >
                  {s.zh}
                </button>
                {pinyin && (
                  <div className="mn-mono mn-caption" style={{ marginTop: 4, fontSize: 12 }}>
                    {s.py}
                  </div>
                )}
                {revealEn[i] ? (
                  // Tappable so a learner can re-hide it and self-test the line again.
                  <button
                    onClick={() => toggleEn(i)}
                    className="mn-body"
                    title="Tap to hide"
                    style={{ color: 'var(--mn-text-2)', marginTop: 6, background: 'transparent',
                             textAlign: 'left', display: 'block', width: '100%', cursor: 'pointer' }}
                  >
                    {s.en}
                  </button>
                ) : (
                  <button
                    onClick={() => toggleEn(i)}
                    className="mn-caption"
                    style={{ marginTop: 6, color: 'var(--mn-tint)', background: 'transparent', fontSize: 12 }}
                  >
                    Tap for translation
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* New words footer */}
      {Array.isArray(story.newWords) && story.newWords.length > 0 && (
        <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginBottom: 32 }}>
          <div className="mn-section-head">New words</div>
          <div className="mn-list">
            {story.newWords.map((w, i) => (
              <div key={i} className="mn-row">
                <span className="mn-hanzi" style={{ fontSize: 22, minWidth: 56 }}>{w.zh || w.hanzi}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="mn-mono mn-caption">{w.py || w.pinyin}</div>
                  <div style={{ fontSize: 14 }}>{w.en || w.english}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mark-as-read */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginBottom: 32 }}>
        <button
          onClick={onToggleRead}
          className="mn-cta"
          aria-pressed={isRead}
          style={isRead
            ? { background: 'color-mix(in oklab, var(--mn-success) 16%, transparent)', color: 'var(--mn-success)', boxShadow: 'none', gap: 8 }
            : { gap: 8 }}
        >
          {isRead ? <><ReadCheck /> Read</> : 'Mark as read'}
        </button>
      </div>
    </div>
  );
}

function ReadCheck() {
  return (
    <span style={{
      width: 18, height: 18, borderRadius: 999, flexShrink: 0,
      background: 'var(--mn-success)',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    }} aria-label="Read">
      <svg width="11" height="11" viewBox="0 0 14 14" fill="none">
        <path d="M3 7l3 3 5-6" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
