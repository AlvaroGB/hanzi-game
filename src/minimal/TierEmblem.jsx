// ============================================================
// DAILY TIER EMBLEMS — sourced crests for the ascent ladder
// ------------------------------------------------------------
// One silhouette per tier (snake → alligator → panda → monk →
// dragon), sourced from game-icons.net (CC BY 3.0) rather than
// drawn in-house — professional, consistent iconography that reads
// crisply from 30px (Settings ladder) up to ~92px (rank-up
// celebration). Path data + per-icon attribution live in
// tierEmblemPaths.js; the README carries the license credit.
//
// Each crest is a single flat silhouette tinted with the tier's own
// `color` token, so it stays correct on both the light (#fff) and
// dark (#1c1c1e) card surfaces with no knockout tricks needed.
// ============================================================

import { DAILY_TIERS } from './dailyTiers.js';
import {
  SNAKE_PATH,
  ALLIGATOR_PATH,
  PANDA_PATH,
  MONK_PATH,
  DRAGON_PATH,
  LOCKED_PATH,
} from './tierEmblemPaths.js';

// id → tier colour (a CSS var or hex, both valid as SVG fills).
const TIER_COLOR = Object.fromEntries(DAILY_TIERS.map(t => [t.id, t.color]));
const LOCKED_COLOR = 'var(--mn-text-2)';

// id → sourced silhouette path (512×512 frame).
const PATHS = {
  snake: SNAKE_PATH,
  alligator: ALLIGATOR_PATH,
  panda: PANDA_PATH,
  monk: MONK_PATH,
  dragon: DRAGON_PATH,
};

/**
 * <TierEmblem id="dragon" size={48} />
 * `id` matches a DAILY_TIERS id. Unknown ids render the neutral
 * yin-yang "not started" crest so the hero card never goes blank.
 *
 * Props:
 *  - `active` — the ambient shimmer; only the dragon crest carries it
 *    (call sites pass it unconditionally, matching prior behavior).
 *  - `grand`  — dressed-for-the-moment treatment for the rank-up
 *    celebration: a faint tier-coloured under-halo behind the
 *    silhouette. SIZE-GATED (only applies at ≥80px) so every other
 *    call site — Home hero 46, Study chip 40, Settings 30 — renders
 *    the plain crest.
 */
export default function TierEmblem({ id, size = 48, active = false, grand = false, style }) {
  const path = PATHS[id];
  const color = path ? (TIER_COLOR[id] || LOCKED_COLOR) : LOCKED_COLOR;
  const dressed = grand && size >= 80;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      role="img"
      aria-hidden="true"
      style={{ display: 'block', overflow: 'visible', ...style }}
    >
      {dressed && (
        <>
          {/* A soft tier-coloured under-halo — the crest's own aura, kept
              faint so the silhouette still punches. Purely additive. */}
          <circle cx="256" cy="256" r="248" fill={color} opacity="0.1" />
          <circle cx="256" cy="256" r="248" fill="none" stroke={color}
                  strokeWidth="8" opacity="0.3" />
        </>
      )}
      {active && id === 'dragon' && (
        <circle cx="256" cy="256" r="240" fill="none" stroke={color} strokeWidth="16">
          <animate attributeName="r" values="228;260;228" dur="2.6s" repeatCount="indefinite" />
          <animate attributeName="stroke-opacity" values="0.55;0.05;0.55" dur="2.6s" repeatCount="indefinite" />
        </circle>
      )}
      <path d={path || LOCKED_PATH} fill={color} fillOpacity={path ? 1 : 0.55} />
    </svg>
  );
}
