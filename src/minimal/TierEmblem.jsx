// ============================================================
// DAILY TIER EMBLEMS — flag disc + tier animal
// ------------------------------------------------------------
// Variants:
//  - combined (default): PRC flag disc + white tier animal (celebration / stats)
//  - flag:               language mark only (Today hero; future multi-language)
//  - icon:               hero rank stamp — full natural silhouette centered in an
//                        open progress ring (never circular-cropped; that cut the
//                        snout/horns and read as “derpy”)
// ============================================================

import { CHINA_RED, STAR_GOLD, FLAG_BIG_STAR, FLAG_SMALL_STARS, RANK_ICON_SRC } from './rankArt.js';

// On the flag, leave a red margin so stars still read around the animal.
const ICON_SCALE_ON_FLAG = 0.66;
// Inside the open ring: large enough to read, small enough that no part is clipped.
const ICON_SCALE_SEAL = 0.62;
const ICON_OPACITY_ON_FLAG = 0.92;
const ICON_OPACITY_SEAL = 1;

function sealStroke(size) {
  return Math.max(3, Math.round(size * 0.085));
}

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
        top: '50%',
        left: '50%',
        width: iconSize,
        height: iconSize,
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
 * Open progress ring (0..1 toward the next daily rank). No filled disc —
 * the animal sits in free space so its silhouette stays intact.
 */
function ProgressRing({ size, progress = 0, color = 'var(--mn-tint)' }) {
  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  const stroke = sealStroke(size);
  const r = (size / 2) - stroke / 2;
  const c = 2 * Math.PI * r;
  const dash = c * p;
  const gap = Math.max(0, c - dash);
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{
        position: 'absolute',
        inset: 0,
        display: 'block',
        pointerEvents: 'none',
        overflow: 'visible',
      }}
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="color-mix(in oklab, var(--mn-text) 14%, transparent)"
        strokeWidth={stroke}
      />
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
 *
 * Props:
 *  - `variant`  — "combined" | "flag" | "icon" (default combined)
 *  - `active`   — soft pulse for apex (dragon)
 *  - `grand`    — larger shadow on rank-up celebration
 *  - `progress` — 0..1 ring on the icon seal (1 at apex)
 *  - `progressColor` / `iconColor`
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
  // Seal: white silhouette (readable on paper). Flag overlay: always white.
  const resolvedIconColor = iconColor || '#fff';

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
        // Do NOT clip — the animal must keep its full silhouette.
        overflow: 'visible',
        ...style,
      }}
      aria-hidden="true"
    >
      {showPulse && (
        <span
          style={{
            position: 'absolute',
            inset: -6,
            borderRadius: '50%',
            border: '1.5px solid color-mix(in oklab, var(--mn-gold) 45%, transparent)',
            animation: 'mn-rank-pulse 2.6s ease-in-out infinite',
            pointerEvents: 'none',
          }}
        />
      )}
      {showFlag && <FlagDisc size={size} dressed={dressed} />}

      {isSeal && (
        <>
          {/* Soft wash only — not a hard crop mask. */}
          <span
            style={{
              position: 'absolute',
              inset: '12%',
              borderRadius: '50%',
              background: 'radial-gradient(circle, color-mix(in oklab, var(--mn-text) 7%, transparent) 0%, transparent 72%)',
              pointerEvents: 'none',
            }}
          />
          {showProgress && (
            <ProgressRing size={size} progress={progress} color={ringColor} />
          )}
          {showIcon && (
            <TierIcon
              id={id}
              size={size}
              scale={ICON_SCALE_SEAL}
              opacity={ICON_OPACITY_SEAL}
              color={resolvedIconColor}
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
