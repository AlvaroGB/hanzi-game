import { useEffect, useMemo, useRef, useState } from 'react';
import { speak, SLOW_RATE } from './audio.js';
import { useViewport } from './useViewport.js';
import DrillHeading from './DrillHeading.jsx';
import WordMeta from './WordMeta.jsx';
import { useCardAudio } from './Study.jsx';

// Pure picker for the "Appears in" panel. Keeps the focus word first (so the
// traced glyph is always anchored in the word being studied) and randomises the
// rest, capping the total shown to `cap`. Extracted + exported so the mobile
// item-cap (2) and desktop cap (6) share one tested code path.
export function pickAppearsIn(list, focusId, cap) {
  if (!list || list.length === 0) return [];
  if (list.length <= cap) return list;
  const focus = list.find(w => w.id === focusId);
  const rest = list.filter(w => w.id !== focusId);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return focus ? [focus, ...rest.slice(0, cap - 1)] : rest.slice(0, cap);
}

// Minimal stroke-order Writing card.  Uses hanzi-writer for the actual
// character animation / interactive quiz.  Auto-plays demo on mount; user
// can re-play, optionally quiz themselves (touch only), then self-rate.

const SUPPORTS_TOUCH =
  typeof window !== 'undefined' && (
    'ontouchstart' in window ||
    window.matchMedia('(pointer: coarse)').matches
  );

export default function WritingCard({ word, revealed, related }) {
  const { isDesktop } = useViewport();
  // For multi-char words, just demo the first character — keeps the card light.
  const char = (word.hanzi || '')[0];
  const isMultiChar = (word.hanzi || '').length > 1;
  // Voice the traced glyph only — never the host word (学生 must not play for 学).
  const audio = useCardAudio({
    word: char ? () => speak(char, { wait: true }) : null,
    sentence: null,
    slow: char ? () => speak(char, { rate: SLOW_RATE, wait: true }) : null,
    slowTarget: 'word',
  });

  // "Appears in" panel: every word the learner has met that contains the traced
  // glyph (passed in from Study). Desktop shows a 2×3 grid (cap 6); MOBILE shows
  // just 2 (a single row) so the reveal state fits the viewport without scrolling
  // — the focus word is always kept first, the rest randomised, so over time the
  // learner still sees the glyph across its whole word family. Keyed to word.id +
  // the cap so the random pick is stable for the life of the card (it won't
  // reshuffle on reveal/replay re-renders) but re-picks if the breakpoint flips.
  const cap = isDesktop ? 6 : 2;
  const relatedKey = (related || []).map(w => w.id).join(',');
  const shown = useMemo(() => {
    const list = (related && related.length) ? related : [word];
    return pickAppearsIn(list, word.id, cap);
  }, [word.id, relatedKey, cap]); // eslint-disable-line -- relatedKey captures `related` identity

  const containerRef = useRef(null);
  const writerRef = useRef(null);
  const [phase, setPhase] = useState('demo'); // 'demo' | 'quiz' | 'done'
  const [replay, setReplay] = useState(0);
  const [failed, setFailed] = useState(false);

  // The tracing canvas is the tallest fixed element on the card; on mobile it's
  // shrunk so the whole card (canvas + Appears-in) clears the viewport. Still a
  // comfortable touch-trace target at 176px.
  const box = isDesktop ? 220 : 176;
  const promptSize = Math.round(box * 0.68);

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
          width: box,
          height: box,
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
  }, [char, phase, replay, revealed, box]);

  if (!char) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: isDesktop ? 14 : 10 }}>
      <DrillHeading
        label={`Writing${word.hanzi.length > 1 ? ` · ${char}` : ''}`}
        color="var(--mn-skill-writing)"
        note="Recall the stroke order, then reveal to check"
      />

      {/* Before reveal: the complete character, sitting still — the prompt.
          After reveal: the live stroke-order canvas (hanzi-writer mounts here). */}
      <div
        style={{
          width: box, height: box,
          background: 'color-mix(in oklab, var(--mn-skill-writing) 6%, transparent)',
          borderRadius: 18,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        {revealed ? (
          <div
            ref={containerRef}
            style={{ width: box, height: box, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          />
        ) : (
          <button
            type="button"
            onClick={audio.playWord}
            aria-label={`Play ${char}`}
            className={`mn-hanzi${audio.playing === 'word' ? ' mn-speaking' : ''}`}
            style={{
              fontSize: promptSize, lineHeight: 1, color: 'var(--mn-text)',
              background: 'transparent', border: 0, padding: 0, cursor: 'pointer',
            }}
          >
            {char}
          </button>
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
      <div style={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: isDesktop ? 12 : 8, marginTop: 2 }}>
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
              type="button"
              data-appears-in={w.id}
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
