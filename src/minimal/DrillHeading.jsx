// The opening of every drill card: the drill's name, with one plain line of
// instruction directly beneath it. The learner should always be able to read
// the name and instantly know what the drill is asking — no jargon, no hunting.
//
// `label` is the coloured skill/drill name (the eyebrow). `note` is the single
// instruction line. Keep `note` short, concrete and plain-spoken — "Trace the
// character stroke by stroke", not "Reproduce the glyph's stroke sequence".
export default function DrillHeading({ label, color, note }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
      <div className="mn-eyebrow" style={{ color }}>{label}</div>
      {note && (
        <div className="mn-caption" style={{ color: 'var(--mn-text-3)', textAlign: 'center' }}>
          {note}
        </div>
      )}
    </div>
  );
}
