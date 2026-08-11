// ============================================================
// DAILY TIER EMBLEMS — flag disc + white animal icon
// ------------------------------------------------------------
// Variants:
//  - combined (default): PRC flag disc + white tier animal (celebration / stats)
//  - flag:               language mark only (Today hero; future multi-language)
//  - icon:               circular seal — white animal clipped to a disc, with an
//                        optional thick progress ring toward the next rank
//                        (Today hero rank stamp)
// ============================================================

import { CHINA_RED, STAR_GOLD, FLAG_BIG_STAR, FLAG_SMALL_STARS, RANK_ICON_SRC } from './rankArt.js';

// On the flag, leave a red margin so stars still read around the animal.
const ICON_SCALE_ON_FLAG = 0.66;
// Inside the hero seal disc (room for a thick progress stroke).
const ICON_SCALE_SEAL = 0.52;
// On-flag: slight transparency so red peeks through. Seal: solid white.
const ICON_OPACITY_ON_FLAG = 0.92;
const ICON_OPACITY_SEAL = 1;

// Stencil from the PNG alpha channel (black-on-transparent source art).
function TierIcon({
  id,
  size,
  scale = ICON_SCALE_ON_FLAG,
  opacity = ICON_OPACITY_ON_FLAG,
  color = '#fff',
}) {
  const src = RANK_ICON_SRC[id];
  if (!src) return null;
  const iconSize = Math.round(size * scale);
  return (
    <span
      style={{
        position: 'absolute',
        top: '50%', left: '50%',
        width: iconSize, height: iconSize,
        transform: 'translate(-50%, -50%)',
        background: color,
        opacity,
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

function FlagDisc({ size, dressed = false }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      style={{
        display: 'block',
        borderRadius: '50%',
        boxShadow: dressed
          ? '0 0 0 1px color-mix(in oklab, var(--mn-gold) 30%, transparent), 0 8px 24px color-mix(in oklab, var(--mn-text) 18%, transparent)'
          : 'inset 0 0 0 1px color-mix(in oklab, var(--mn-text) 14%, transparent)',
      }}
    >
      <circle cx="32" cy="32" r="32" fill={CHINA_RED} />
      <polygon points={FLAG_BIG_STAR} fill={STAR_GOLD} />
      {FLAG_SMALL_STARS.map((p, i) => <polygon key={i} points={p} fill={STAR_GOLD} />)}
    </svg>
  );
}

/**
 * Thick progress arc around the seal (0..1 toward the next daily rank).
 * At apex, callers pass progress=1 for a complete ring.
 */
function ProgressRing({ size, progress = 0, color = 'var(--mn-tint)' }) {
  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  const stroke = Math.max(3.5, Math.round(size * 0.08));
  const r = (size / 2) - stroke / 2;
  const c = 2 * Math.PI * r;
  const dash = c * p;
  const gap = Math.max(0, c - dash);
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ position: 'absolute', inset: 0, display: 'block', pointerEvents: 'none' }}
      aria-hidden="true"
    >
      {/* Track */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="color-mix(in oklab, var(--mn-text) 14%, transparent)"
        strokeWidth={stroke}
      />
      {/* Progress */}
      {p > 0.005 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${gap}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray 500ms cubic-bezier(.2,.7,.2,1)' }}
        />
      )}
    </svg>
  );
}

/**
 * <TierEmblem id="dragon" size={48} />
 * `id` matches a DAILY_TIERS id.
 *
 * Props:
 *  - `variant`  — "combined" | "flag" | "icon" (default combined)
 *  - `active`   — soft pulse ring for apex (dragon) when callers pass it
 *  - `grand`    — larger drop shadow for the rank-up celebration (≥80px)
 *  - `progress` — 0..1 ring fill on the icon seal (toward next rank; 1 at apex)
 *  - `progressColor` — stroke for that ring (defaults to tint)
 *  - `iconColor` — animal fill on icon seal (defaults to white)
 */
export default function TierEmblem({
  id,
  size = 48,
  active = false,
  grand = false,
  variant = 'combined',
  iconColor = null,
  progress = null,
  progressColor = null,
  style,
}) {
  const dressed = grand && size >= 80;
  const showPulse = active && id === 'dragon' && variant !== 'flag';
  const showFlag = variant === 'combined' || variant === 'flag';
  const showIcon = (variant === 'combined' || variant === 'icon') && !!id;
  const isSeal = variant === 'icon';
  // Hero seal: white animal on a clipped disc. Flag overlay stays white.
  // Callers may still override iconColor if needed.
  const resolvedIconColor = isSeal
    ? (iconColor || '#fff')
    : (iconColor || '#fff');

  const showProgress = isSeal && progress != null && Number.isFinite(Number(progress));
  const ringColor = progressColor
    || (id === 'dragon' ? 'var(--mn-gold)' : 'var(--mn-tint)');

  return (
    <span
      className={isSeal ? 'mn-tier-seal' : undefined}
      style={{
        position: 'relative',
        display: 'inline-flex',
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: isSeal ? '50%' : undefined,
        ...style,
      }}
      aria-hidden="true"
    >
      {showPulse && (
        <span
          style={{
            position: 'absolute',
            inset: -5,
            borderRadius: '50%',
            border: '2px solid color-mix(in oklab, var(--mn-gold) 55%, transparent)',
            animation: 'mn-rank-pulse 2.6s ease-in-out infinite',
            pointerEvents: 'none',
          }}
        />
      )}
      {showFlag && <FlagDisc size={size} dressed={dressed} />}
      {isSeal && (
        <>
          {/* Soft disc — crops everything to a circle via parent border-radius + overflow */}
          <span
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              overflow: 'hidden',
              background: 'color-mix(in oklab, var(--mn-text) 8%, var(--mn-surface-2))',
              boxShadow: 'inset 0 0 0 1px color-mix(in oklab, var(--mn-text) 10%, transparent)',
            }}
          >
            {showIcon && (
              <TierIcon
                id={id}
                size={size}
                scale={ICON_SCALE_SEAL}
                opacity={ICON_OPACITY_SEAL}
                color={resolvedIconColor}
              />
            )}
          </span>
          {showProgress && (
            <ProgressRing
              size={size}
              progress={progress}
              color={ringColor}
            />
          )}
        </>
      )}
      {!isSeal && showIcon && (
        <TierIcon
          id={id}
          size={size}
          scale={ICON_SCALE_ON_FLAG}
          opacity={ICON_OPACITY_ON_FLAG}
          color={resolvedIconColor}
        />
      )}
    </span>
  );
}
