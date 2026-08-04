// ============================================================
// DAILY TIER EMBLEMS — flag disc + white animal icon
// ------------------------------------------------------------
// ONE circular mark: the PRC flag as the ground (inline SVG — crisp at any
// size, no asset), a white icon for the tier animal floated on top with a
// margin of red left showing all around it. Replaces a previous set of
// hand-drawn primitive silhouettes with real per-tier artwork (see
// rankArt.js), recoloured to white via CSS mask so it always sits on the
// flag as one flat-colour mark rather than a sticker in its own colours.
// ============================================================

import { CHINA_RED, STAR_GOLD, FLAG_BIG_STAR, FLAG_SMALL_STARS, RANK_ICON_SRC } from './rankArt.js';

// How much of the disc the icon fills — the rest stays red so the flag
// (and its stars, where the icon doesn't cover them) is still legible.
const ICON_SCALE = 0.66;
// "White with high opacity" rather than flat solid white: a whisper of the
// red disc still comes through, so the icon reads as sitting ON the flag
// rather than a decal stuck over it.
const ICON_OPACITY = 0.92;

// The tier icon: a `background: #fff` rect stencilled by the PNG's own alpha
// channel (mask-image), so the flat black-on-transparent source art comes out
// as a solid white mark — cutout details (the panda's eye patches, the monk's
// third-eye square) stay genuinely transparent because the source PNG's
// "holes" are alpha:0, not opaque white (verified when the assets were added).
function TierIcon({ id, size }) {
  const src = RANK_ICON_SRC[id];
  if (!src) return null;
  const iconSize = Math.round(size * ICON_SCALE);
  return (
    <span
      style={{
        position: 'absolute',
        top: '50%', left: '50%',
        width: iconSize, height: iconSize,
        transform: 'translate(-50%, -50%)',
        background: '#fff',
        opacity: ICON_OPACITY,
        WebkitMaskImage: `url(${src})`,
        maskImage: `url(${src})`,
        WebkitMaskSize: 'contain',
        maskSize: 'contain',
        WebkitMaskRepeat: 'no-repeat',
        maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center',
        maskPosition: 'center',
      }}
    />
  );
}

/**
 * <TierEmblem id="dragon" size={48} />
 * `id` matches a DAILY_TIERS id. Unknown / null ids render the bare flag disc —
 * the "no rank yet" state.
 *
 * Props:
 *  - `active` — soft pulse ring for apex (dragon) when callers pass it
 *  - `grand`  — larger drop shadow for the rank-up celebration (≥80px)
 */
export default function TierEmblem({ id, size = 48, active = false, grand = false, style }) {
  const dressed = grand && size >= 80;
  const showPulse = active && id === 'dragon';

  return (
    <span
      style={{
        position: 'relative',
        display: 'inline-flex',
        width: size,
        height: size,
        flexShrink: 0,
        ...style,
      }}
      aria-hidden="true"
    >
      {showPulse && (
        <span
          style={{
            position: 'absolute',
            inset: -4,
            // Round, not rounded-rect: the emblem is a disc, so its ring must be
            // one too or the two shapes fight.
            borderRadius: '50%',
            border: '2px solid color-mix(in oklab, var(--mn-gold) 55%, transparent)',
            animation: 'mn-rank-pulse 2.6s ease-in-out infinite',
            pointerEvents: 'none',
          }}
        />
      )}
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        style={{
          display: 'block',
          borderRadius: '50%',
          // A hairline rim seats the red disc on light and dark surfaces alike.
          boxShadow: dressed
            ? '0 0 0 1px color-mix(in oklab, var(--mn-gold) 30%, transparent), 0 8px 24px color-mix(in oklab, var(--mn-text) 18%, transparent)'
            : 'inset 0 0 0 1px color-mix(in oklab, var(--mn-text) 14%, transparent)',
        }}
      >
        <circle cx="32" cy="32" r="32" fill={CHINA_RED} />
        <polygon points={FLAG_BIG_STAR} fill={STAR_GOLD} />
        {FLAG_SMALL_STARS.map((p, i) => <polygon key={i} points={p} fill={STAR_GOLD} />)}
      </svg>
      <TierIcon id={id} size={size} />
    </span>
  );
}
