// A small, quiet tag naming which HSK level the *studied meaning* belongs to.
// It sits in the metadata row directly under the focus word (beside the
// <WordTypePill>), so the learner can see at a glance how advanced the word is —
// reading as a property of the word, not of the drill.
//
// Unlike the word-type tag (neutral grey), this one is coloured *by level* on a
// fixed, deterministic ramp — easy → harder — so the same level always wears the
// same colour. That consistency is the point: the hue reinforces the number.
// HSK 1 = green (success), HSK 2 = amber (warn), HSK 3 = blue (tint).
//
// Renders nothing when there's no level, so callers can drop it in unconditionally.
const LEVEL_COLOR = {
  1: 'var(--mn-success)',
  2: 'var(--mn-warn)',
  3: 'var(--mn-tint)',
};

export default function HskPill({ level }) {
  if (level == null || level === '') return null;
  const extra = Number(level) === 0;
  const color = extra ? 'var(--mn-text-3)' : (LEVEL_COLOR[level] || 'var(--mn-text-3)');
  return (
    <span className="mn-pill" style={{
      height: 24, padding: '0 10px', fontSize: 12, fontWeight: 600,
      letterSpacing: '0.06em', textTransform: 'uppercase',
      color,
      background: `color-mix(in oklab, ${color} 14%, transparent)`,
    }}>
      {extra ? 'Extra' : `HSK ${level}`}
    </span>
  );
}
