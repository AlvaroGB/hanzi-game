// A small, quiet metadata tag naming the focus word's part of speech (noun,
// verb, measure word…). It sits directly *under* the big focus hanzi in drills
// that centre on a single word, so the learner always knows what kind of word
// it is — without it crowding the drill name up in the heading.
//
// Neutral by default (a muted grey tag that doesn't compete with the character);
// pass `color` to tint it with a skill colour. Renders nothing when there's no
// type, so callers can drop it in unconditionally.
export default function WordTypePill({ type, color }) {
  if (!type) return null;
  const tinted = !!color;
  return (
    <span className="mn-pill" style={{
      height: 22, padding: '0 10px', fontSize: 11, fontWeight: 600,
      letterSpacing: '0.06em', textTransform: 'uppercase',
      color: tinted ? color : 'var(--mn-text-3)',
      background: tinted
        ? `color-mix(in oklab, ${color} 14%, transparent)`
        : 'var(--mn-surface-2)',
    }}>
      {type}
    </span>
  );
}
