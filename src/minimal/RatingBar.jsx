// THE self-rating bar (question heading + Missed / Tough / Got it / Easy) and the
// phone "dock": every drill's rating bar and Continue button render through here,
// so they share one look and — on phones — one pinned bottom position.
// Guard: src/minimal/ratingBar.guard.test.jsx + e2e/docked-actions.spec.js.
import { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';

// Grade labels are human first (no interval captions — the owner found them noise).
// Keys stay again/hard/good/easy for the scheduler — only the face changes.
export const RATINGS = [
  { key: 'again', label: 'Missed', color: 'var(--mn-danger)' },
  { key: 'hard',  label: 'Tough',  color: 'var(--mn-warn)' },
  // Blue = learning / solid progress; green = trained / easy — matches Characters/Sounds.
  { key: 'good',  label: 'Got it', color: 'var(--mn-tint)' },
  { key: 'easy',  label: 'Easy',   color: 'var(--mn-success)' },
];


// Quiet context line shown directly ABOVE the Again/Hard/Good/Easy row after a
// card is revealed, so the learner always knows WHICH dimension they're rating as
// Smart Mix interleaves drill types (did I recall the MEANING? hear it? get the
// STROKE ORDER?). Keyed by `mode` — the single source of truth for the reveal+rate
// prompt. Only reveal+rate modes need an entry; the self-graded MC modes never
// show this row, and the lookup stays TOTAL via RATING_QUESTION_FALLBACK. Keep
// each line ≤ ~40 chars and in the app's quiet tone.
// Each prompt is stored as segments — {pre, key, post} — so the renderer can BOLD
// the whole line and COLOUR just the assessed dimension (`key`) in the mode's
// tint. `key` is the one word that changes what's being rated (recall / ear /
// stroke order / say …). Keep pre+key+post ≤ ~40 chars and phrased as a plain,
// general-audience self-assessment question (no jargon like "produce").
const RATING_QUESTION_FALLBACK = { pre: 'How well did you ', key: 'know', post: ' it?' };
const MODE_RATING_QUESTION = {
  recall:            { pre: 'How well did you ', key: 'recall', post: ' the meaning?' },
  'recall-produce':  { pre: 'How well did you ', key: 'remember', post: ' the word?' },
  listening:         { pre: 'How well did you understand by ', key: 'ear', post: '?' },
  'listen-sentence': { pre: 'How well did you understand by ', key: 'ear', post: '?' },
  reading:           { pre: 'How well did you ', key: 'read', post: ' it?' },
  'speed-reading':   { pre: 'How well did you ', key: 'read aloud', post: '?' },
  cloze:             { pre: 'How well did you ', key: 'read', post: ' it?' },
  grammar:           { pre: 'How well did you know this ', key: 'pattern', post: '?' },
  writing:           { pre: 'How well did you know the ', key: 'stroke order', post: '?' },
  production:        { pre: 'How well did you ', key: 'say', post: ' it?' },
  'char-meaning':    { pre: 'How well did you know the ', key: 'character', post: '?' },
  'char-discover':   { pre: 'How well did you learn this ', key: 'character', post: '?' },
  'radical-quiz':    { pre: 'How well did you know the ', key: 'radical', post: '?' },
  'sentence-shadow': { pre: 'How close was your ', key: 'pronunciation', post: '?' },
};

// Segments for the reveal+rate context line — falls back for any mode without an
// explicit entry so the row never renders a blank prompt.
export function ratingQuestionParts(mode) {
  return MODE_RATING_QUESTION[mode] || RATING_QUESTION_FALLBACK;
}

// Total lookup — the full prompt string. Kept for callers/tests that want the
// whole line (length + phrasing guarantees live against this).
export function ratingQuestion(mode) {
  const { pre, key, post } = ratingQuestionParts(mode);
  return `${pre}${key}${post}`;
}


/** Phones: the element (`.mn-stage-foot`, pinned to the viewport bottom) that
 *  drill-owned actions portal into. null on desktop / outside Study (render inline). */
export const DockContext = createContext(null);
export function Docked({ children }) {
  const el = useContext(DockContext);
  return el ? createPortal(children, el) : children;
}

/** The one rating bar. Always has its heading question; `tint` colours the key word. */
export function RatingBar({ mode, tint, onRate, isDesktop = false, testId }) {
  const { pre, key, post } = ratingQuestionParts(mode);
  const tail = post.endsWith('?') ? post.slice(0, -1) : post;
  return (
    <div data-rating-bar data-testid={testId} style={{ width: '100%' }}>
      {/* Quiet context line — names the dimension being rated for THIS card. */}
      <div data-rating-question style={{
        textAlign: 'center', color: 'var(--mn-text-2)', fontSize: 14, fontWeight: 600,
        lineHeight: 1.25, margin: '0 0 10px',
      }}>
        {pre}
        <span style={{ color: tint }}>{key}{tail}</span>
        {post.endsWith('?') ? '?' : ''}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: isDesktop ? 10 : 8 }}>
        {RATINGS.map((r) => (
          <button
            key={r.key}
            type="button"
            data-rate={r.key}
            // Press physics come from the shared `.mn-cta:active` rule; height lives
            // in CSS (`.mn-cta.mn-rate-btn`) so short-viewport rules can compress it.
            className="mn-cta mn-cta-tonal mn-rate-btn"
            onClick={() => onRate(r.key)}
            style={{ '--mn-rate': r.color, flexDirection: 'column', gap: 1 }}
          >
            <span style={{ color: r.color, fontSize: 14, fontWeight: 600, lineHeight: 1.15 }}>{r.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
