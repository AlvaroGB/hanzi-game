import { useEffect, useRef, useState } from 'react';
import { speak } from './audio.js';
import DrillHeading from './DrillHeading.jsx';
import WordTypePill from './WordTypePill.jsx';

// Minimal stroke-order Writing card.  Uses hanzi-writer for the actual
// character animation / interactive quiz.  Auto-plays demo on mount; user
// can re-play, optionally quiz themselves (touch only), then self-rate.

const SUPPORTS_TOUCH =
  typeof window !== 'undefined' && (
    'ontouchstart' in window ||
    window.matchMedia('(pointer: coarse)').matches
  );

export default function WritingCard({ word, revealed }) {
  // For multi-char words, just demo the first character — keeps the card light.
  const char = (word.hanzi || '')[0];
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

      <WordTypePill type={word.type} />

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

      {/* Reveal context — pinyin + meaning + audio button always shown */}
      <button
        onClick={() => speak(word.hanzi)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6,
          color: 'var(--mn-text-2)', fontSize: 16, fontWeight: 500 }}
        className="mn-mono"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
          <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
          <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
        </svg>
        {word.pinyin}
      </button>
      <div className="mn-title-3" style={{ marginTop: -8 }}>{word.english}</div>
    </div>
  );
}
