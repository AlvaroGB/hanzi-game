// The opening of every drill card: the drill's name, with one plain line of
// instruction directly beneath it. The learner should always be able to read
// the name and instantly know what the drill is asking — no jargon, no hunting.
//
// `label` is the coloured drill name (shown large). `note` is the single
// instruction line — keep it short, concrete and plain-spoken ("Trace the
// character stroke by stroke", not "Reproduce the glyph's stroke sequence").
//
// The word-type tag (noun, verb…) is NOT shown here — it lives in <WordTypePill>
// directly under the focus word, where it reads as a property of the word rather
// than of the drill.
export default function DrillHeading({ label, color, note }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <div className="mn-title-1" style={{ color, textAlign: 'center' }}>{label}</div>
      {note && (
        <div className="mn-body" style={{ fontSize: 16, color: 'var(--mn-text-2)', textAlign: 'center', maxWidth: 340, lineHeight: 1.4 }}>
          {note}
        </div>
      )}
    </div>
  );
}
