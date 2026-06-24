import { useEffect, useMemo, useRef, useState } from 'react';
import { speak } from './audio.js';
import DrillHeading from './DrillHeading.jsx';
import WordMeta from './WordMeta.jsx';

// Minimal stroke-order Writing card.  Uses hanzi-writer for the actual
// character animation / interactive quiz.  Auto-plays demo on mount; user
// can re-play, optionally quiz themselves (touch only), then self-rate.

const SUPPORTS_TOUCH =
  typeof window !== 'undefined' && (
    'ontouchstart' in window ||
    window.matchMedia('(pointer: coarse)').matches
  );

export default function WritingCard({ word, revealed, related }) {
  // For multi-char words, just demo the first character — keeps the card light.
  const char = (word.hanzi || '')[0];
  const isMultiChar = (word.hanzi || '').length > 1;

  // "Appears in" panel: every word the learner has met that contains the traced
  // glyph (passed in from Study). We cap the display at a 2×3 grid; when more than
  // six have been discovered we keep the word being studied and randomise the
  // rest, so over time the learner sees the glyph across its whole word family.
  // Keyed to word.id so the random pick is stable for the life of the card (it
  // won't reshuffle on reveal/replay re-renders).
  const relatedKey = (related || []).map(w => w.id).join(',');
  const shown = useMemo(() => {
    const list = (related && related.length) ? related : [word];
    if (list.length <= 6) return list;
    const focus = list.find(w => w.id === word.id);
    const rest = list.filter(w => w.id !== word.id);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return focus ? [focus, ...rest.slice(0, 5)] : rest.slice(0, 6);
  }, [word.id, relatedKey]); // eslint-disable-line -- relatedKey captures `related` identity

  const containerRef = useRef(null);
  const writerRef = useRef(null);
  const [phase, setPhase] = useState('demo'); // 'demo' | 'quiz' | 'done'
  const [replay, setReplay] = useState(0);
  const [failed, setFailed] = useState(false);

  // Run / re-run the stroke animation — but only once the answer is revealed.
  // Before reveal the card shows the complete static character as the prompt;
  // the stroke-order demo is the "answer". Tied to phase + replay so we re-init
  // the writer whenever the user switches phase or asks for a replay.
  useEffect(() => {
    if (!revealed) return;
    if (!containerRef.current || !char) return;
    let cancelled = false;
    containerRef.current.innerHTML = '';

    import('hanzi-writer').then(({ default: HanziWriter }) => {
      if (cancelled) return;
      try {
        const isQuiz = phase === 'quiz';
        const writer = HanziWriter.create(containerRef.current, char, {
          width: 220,
          height: 220,
          padding: 12,
          showOutline: true,
          showCharacter: !isQuiz,
          outlineColor: 'rgba(255, 100, 130, 0.18)',  // writing skill tint
          strokeColor: '#ff6482',
          drawingColor: '#ff6482',
          drawingWidth: 5,
          highlightOnComplete: true,
          highlightColor: '#34c759',
          strokeAnimationSpeed: 0.9,
          delayBetweenStrokes: 160,
        });
        writerRef.current = writer;
        if (isQuiz) {
          writer.quiz({
            onComplete: () => { if (!cancelled) setPhase('done'); },
          });
        } else {
          writer.animateCharacter();
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    }).catch(() => { if (!cancelled) setFailed(true); });

    return () => { cancelled = true; writerRef.current = null; };
  }, [char, phase, replay, revealed]);

  if (!char) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      <DrillHeading
        label={`Writing${word.hanzi.length > 1 ? ` · ${char}` : ''}`}
        color="var(--mn-skill-writing)"
        note="Recall the stroke order, then reveal to check"
      />

      {/* Before reveal: the complete character, sitting still — the prompt.
          After reveal: the live stroke-order canvas (hanzi-writer mounts here). */}
      <div
        style={{
          width: 220, height: 220,
          background: 'color-mix(in oklab, var(--mn-skill-writing) 6%, transparent)',
          borderRadius: 18,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        {revealed ? (
          <div
            ref={containerRef}
            style={{ width: 220, height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          />
        ) : (
          <span className="mn-hanzi" style={{ fontSize: 150, lineHeight: 1, color: 'var(--mn-text)' }}>
            {char}
          </span>
        )}
      </div>

      <WordMeta word={word} showType={!isMultiChar} />

      {revealed && failed && (
        <div className="mn-caption" style={{ color: 'var(--mn-text-2)' }}>
          Couldn't load stroke data — rate the character anyway.
        </div>
      )}

      {/* Below-canvas controls.  Showing different control sets per phase. */}
      {revealed && phase === 'demo' && !failed && (
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => setReplay(r => r + 1)}
            className="mn-pill"
            style={{
              background: 'color-mix(in oklab, var(--mn-skill-writing) 12%, transparent)',
              color: 'var(--mn-skill-writing)',
            }}
          >
            ↻ Replay
          </button>
          {SUPPORTS_TOUCH && (
            <button
              onClick={() => setPhase('quiz')}
              className="mn-pill"
              style={{
                background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)',
                color: 'var(--mn-tint)',
              }}
            >
              Try yourself
            </button>
          )}
        </div>
      )}

      {revealed && phase === 'quiz' && (
        <div className="mn-caption" style={{ color: 'var(--mn-text-2)', textAlign: 'center' }}>
          Trace the strokes in order
        </div>
      )}

      {/* "Appears in" — every word the learner has met that contains the traced
          glyph, so the character is anchored in the words it actually builds. The
          traced glyph is tinted in each word. Tap a word to hear it. Capped to a
          2×3 grid (see `shown`). */}
      <div style={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, marginTop: 2 }}>
        <div className="mn-title-3" style={{ color: 'var(--mn-text-2)' }}>Appears in</div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: shown.length === 1 ? '1fr' : 'repeat(2, minmax(0, 1fr))',
            gap: 8,
            width: '100%',
          }}
        >
          {shown.map((w) => (
            <button
              key={w.id}
              onClick={() => speak(w.hanzi)}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 3,
                padding: '10px 12px', borderRadius: 12, textAlign: 'left',
                background: 'var(--mn-surface-2)',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 22, lineHeight: 1.1 }}>
                {[...w.hanzi].map((c, i) => (
                  <span key={i} style={c === char ? { color: 'var(--mn-skill-writing)' } : undefined}>{c}</span>
                ))}
              </span>
              <span className="mn-mono" style={{ fontSize: 14, color: 'var(--mn-text-2)' }}>{w.pinyin}</span>
              <span
                style={{
                  fontSize: 14, color: 'var(--mn-text-2)', lineHeight: 1.3,
                  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                }}
              >
                {w.english}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
