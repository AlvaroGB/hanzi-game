// The opening of every drill card: the drill's name, with one plain line of
// instruction directly beneath it. The learner should always be able to read
// the name and instantly know what the drill is asking — no jargon, no hunting.
//
// `label` is the coloured drill name (shown large). `note` is the single
// instruction line — keep it short, concrete and plain-spoken ("Trace the
// character stroke by stroke", not "Reproduce the glyph's stroke sequence").
// `type` is an optional word-type tag (noun, verb…) shown as its own small pill
// below the heading, so it never crowds the title.
export default function DrillHeading({ label, color, note, type }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <div className="mn-title-1" style={{ color, textAlign: 'center' }}>{label}</div>
      {note && (
        <div className="mn-caption" style={{ color: 'var(--mn-text-3)', textAlign: 'center' }}>
          {note}
        </div>
      )}
      {type && (
        <span className="mn-pill" style={{
          marginTop: 2, height: 22, fontSize: 11, fontWeight: 600,
          letterSpacing: '0.04em', textTransform: 'uppercase',
          color, background: `color-mix(in oklab, ${color} 14%, transparent)`,
        }}>
          {type}
        </span>
      )}
    </div>
  );
}
