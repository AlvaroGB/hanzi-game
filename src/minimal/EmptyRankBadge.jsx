// ============================================================
// EMPTY RANK BADGE — the unfilled daily-rank seal
// ------------------------------------------------------------
// Shown before the first rank of the day is earned. Same outer size as the
// language flag / rank icon so the hero layout stays balanced. Inside:
//   • dashed seal ring (slot waiting to be filled)
//   • faint ghost of the *next* creature (蛇 when still empty)
//   • progress arc toward that first rank
// Reads as invitation, not reward — the solid crest only appears once earned.
// ============================================================

import { FIRST_TIER } from './dailyTiers.js';
import { RANK_ICON_SRC } from './rankArt.js';

/**
 * @param {number} size — diameter (matches hero badge)
 * @param {number} [progress=0] — 0..1 toward the first rank (蛇)
 * @param {string} [nextTierId] — ghost silhouette id (default snake)
 */
export default function EmptyRankBadge({
  size = 60,
  progress = 0,
  nextTierId = FIRST_TIER.id,
}) {
  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  const src = RANK_ICON_SRC[nextTierId] || RANK_ICON_SRC.snake;
  const iconSize = Math.round(size * 0.5);
  // SVG ring geometry
  const r = (size / 2) - 3;
  const c = 2 * Math.PI * r;
  const dash = c * p;
  const gap = c - dash;

  return (
    <span
      className="mn-hero-rank-empty"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {/* Soft disc + dashed outer seal */}
      <span className="mn-hero-rank-empty-disc" />
      {/* Progress toward first rank */}
      <svg
        className="mn-hero-rank-empty-ring"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="color-mix(in oklab, var(--mn-text) 12%, transparent)"
          strokeWidth="2"
          strokeDasharray="3 4"
          strokeLinecap="round"
        />
        {p > 0.01 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--mn-rank-snake, var(--mn-warn))"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${gap}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: 'stroke-dasharray 500ms cubic-bezier(.2,.7,.2,1)' }}
          />
        )}
      </svg>
      {/* Ghost of the creature waiting to appear */}
      <span
        className="mn-hero-rank-empty-ghost"
        style={{
          width: iconSize,
          height: iconSize,
          background: 'color-mix(in oklab, var(--mn-text) 28%, transparent)',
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
    </span>
  );
}
