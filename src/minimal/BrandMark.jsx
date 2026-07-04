// BrandMark — the Hanzi Samurai signature 字 mark.
//
// Roadmap item #4 ("a real logo mark"). One reusable, asset-free wordmark:
// the 字 glyph set in the hanzi serif stack with a thin same-colour stroke for
// brushed weight, floating over a soft, slightly-irregular ink-splash disc
// (drawn in CSS via .mn-brand-mark::before), plus a faint ink drip. Colour is
// inherited from `currentColor` on .mn-brand-mark (defaults to --mn-tint), so
// it themes correctly in light and dark with no per-surface work.
//
// `size` sets the --brand-size CSS var; the glyph and splash scale from it, so
// the same component serves the 28px sidebar chip and the 96px onboarding hero.
//
// `animated` (opt-in, default off) plays the one-shot "brushed on" entrance used
// on the first onboarding screen: the ink-splash blooms, the glyph strokes in,
// and the drip lands last (~1050ms total, once). Every existing call site omits
// the prop, so the static mark is byte-for-byte unchanged. Under
// prefers-reduced-motion the mark composes instantly (see tokens.css).
export default function BrandMark({ size = 28, style, animated = false }) {
  return (
    <span
      className={`mn-brand-mark${animated ? ' is-animated' : ''}`}
      style={{ '--brand-size': `${size}px`, ...style }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" role="presentation">
        <text
          x="50"
          y="52"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="76"
          fontWeight="500"
        >
          字
        </text>
        {/* ink drip off the lower-right — the one intentional imperfection */}
        <circle cx="83" cy="86" r="4.5" />
      </svg>
    </span>
  );
}
