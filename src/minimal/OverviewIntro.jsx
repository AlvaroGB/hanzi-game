import { useState } from 'react';

export default function OverviewIntro({ onDone, onSkip }) {
  const [idx, setIdx] = useState(0);

  const screens = [
    {
      eyebrow: 'Why DuōMiàn',
      title: 'Six skills — one path',
      body: 'Reading, listening, speaking, characters, meanings, and grammar work together. DuōMiàn trains all six so real Chinese sticks — not just flashcards.',
      glyph: '多',
    },
    {
      eyebrow: 'Your daily path',
      title: 'A calm plan, picked for you',
      body: 'Today guides what to do next — a handful of focused drills tuned to your current level. Short, steady sessions beat marathons.',
      glyph: '日',
    },
    {
      eyebrow: 'How it feels',
      title: 'Small wins that add up',
      body: 'Each card teaches or refreshes one idea. You’ll hear real audio, practice meanings and characters, and revisit just enough to remember.',
      glyph: '进',
    },
  ];

  const last = idx === screens.length - 1;
  const s = screens[idx];

  return (
    <div
      className="mn-root"
      style={{ minHeight: '100vh' }}
    >
      <div className="mn-app">
        <div
          role="dialog"
          aria-modal="true"
          className="mn-enter"
          style={{
            maxWidth: 460, margin: '0 auto',
            padding: '24px 20px',
            minHeight: '70vh',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            textAlign: 'center',
          }}
        >
          <div
            aria-hidden="true"
            style={{
              width: 84, height: 84, borderRadius: '50%', marginBottom: 16,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 40, fontFamily: 'var(--mn-font-hanzi, serif)',
              background: 'color-mix(in oklab, var(--mn-tint) 12%, transparent)',
              color: 'var(--mn-tint)',
            }}
          >
            {s.glyph}
          </div>
          <div className="mn-caption" style={{ fontSize: 13, marginBottom: 6, color: 'var(--mn-text-3)' }}>
            {s.eyebrow}
          </div>
          <div className="mn-title-1" style={{ marginBottom: 10 }}>{s.title}</div>
          <p className="mn-body" style={{ color: 'var(--mn-text-2)', maxWidth: 420, marginBottom: 18, lineHeight: 1.6 }}>
            {s.body}
          </p>

          <div style={{ display: 'flex', gap: 6, marginBottom: 16 }} aria-hidden="true">
            {screens.map((_, i) => (
              <span
                key={i}
                style={{
                  width: 7, height: 7, borderRadius: 999,
                  background: i === idx ? 'var(--mn-tint)' : 'color-mix(in oklab, var(--mn-text) 14%, transparent)',
                }}
              />
            ))}
          </div>

          <div style={{ display: 'flex', gap: 10, width: '100%', maxWidth: 320, justifyContent: 'center' }}>
            <button
              type="button"
              className="mn-ghost"
              onClick={onSkip || onDone}
              aria-label="Skip"
            >
              Skip
            </button>
            {!last ? (
              <button
                type="button"
                className="mn-cta"
                onClick={() => setIdx((i) => Math.min(i + 1, screens.length - 1))}
                aria-label="Next"
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                className="mn-cta"
                onClick={onDone}
                aria-label="Done"
              >
                Done
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

