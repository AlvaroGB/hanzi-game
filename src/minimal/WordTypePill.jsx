// A small, quiet metadata tag naming the focus word's part of speech (noun,
// verb, measure word…). It sits directly *under* the big focus hanzi in drills
// that centre on a single word, so the learner always knows what kind of word
// it is — without it crowding the drill name up in the heading.
//
// Coloured by part of speech using the app's canonical per-type accent map
// (noun=blue, verb=red, adjective=green…) so the same type always wears the same
// colour — consistent with how types are tinted everywhere else, and mirroring
// the way <HskPill> colours by level. An explicit `color` prop still overrides;
// an unknown type falls back to a neutral grey tag.
//
// Renders nothing when there's no type, so callers can drop it in unconditionally.
import TYPE_STYLES from '../constants/typeStyles.js';

export default function WordTypePill({ type, color }) {
  if (!type) return null;
  const accent = color || TYPE_STYLES[type]?.accent;
  return (
    <span className="mn-pill" style={{
      height: 24, padding: '0 10px', fontSize: 12, fontWeight: 600,
      letterSpacing: '0.06em', textTransform: 'uppercase',
      color: accent || 'var(--mn-text-3)',
      background: accent
        ? `color-mix(in oklab, ${accent} 14%, transparent)`
        : 'var(--mn-surface-2)',
    }}>
      {type}
    </span>
  );
}
