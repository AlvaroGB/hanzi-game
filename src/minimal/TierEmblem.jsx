// ============================================================
// DAILY TIER EMBLEMS — crafted two-tone crests for the ascent ladder
// ------------------------------------------------------------
// One confident little creature per tier (snake → alligator → panda →
// monk → dragon), drawn as a family: shared stroke weight, similar
// interior detail, each roughly filling the 0 0 48 48 frame.
//
// Each crest is built from at most three flat tones so it stays clean:
//   1. the tier's own `color` — a saturated mid-tone that reads on both
//      the light (#fff) and dark (#1c1c1e) card surface;
//   2. `darker(color)` — a color-mix shadow tone for depth (manes,
//      ear/eye patches, back ridges, robe folds);
//   3. `SURF` (var(--mn-surface)) — interior "knockouts" (eyes, mouths,
//      hands) that punch through to the card colour so they stay correct
//      in BOTH themes.
// No translucent fills, no pale discs — those were the wash-out culprits.
// ============================================================

import { DAILY_TIERS } from './dailyTiers.js';

// id → tier colour (a CSS var or hex, both valid as SVG fills).
const TIER_COLOR = Object.fromEntries(DAILY_TIERS.map(t => [t.id, t.color]));
const LOCKED_COLOR = 'var(--mn-text-2)';
// The card surface — used to knock interior details out of a silhouette.
const SURF = 'var(--mn-surface)';
// A darker shade of the tier colour for two-tone markings (panda).
const darker = (c) => `color-mix(in oklab, ${c} 52%, #0c0c0c)`;

/**
 * <TierEmblem id="dragon" size={48} />
 * `id` matches a DAILY_TIERS id. Unknown ids render the locked crest so
 * the hero card never goes blank.
 *
 * Props:
 *  - `active` — the ambient shimmer (used on the dragon crest today).
 *  - `grand`  — dressed-for-the-moment treatment for the rank-up celebration:
 *    a faint tier-coloured under-halo behind the silhouette so the crest
 *    reads as enthroned rather than floating. It is SIZE-GATED (only applies
 *    at large sizes) and defaults off, so every existing call site — the Home
 *    hero chip, the Results chip, the ladder — is byte-for-byte unchanged.
 */
export default function TierEmblem({ id, size = 48, active = false, grand = false, style }) {
  const Crest = CRESTS[id] || CRESTS._locked;
  const color = TIER_COLOR[id] || LOCKED_COLOR;
  // Only dress the crest when it's big enough to carry it — the celebration
  // renders it at ~84–92px, while every other call site (Home hero 46, Results
  // chip 40, Settings 30) stays well under this gate and byte-for-byte clean.
  const dressed = grand && size >= 80;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role="img"
      aria-hidden="true"
      style={{ display: 'block', overflow: 'visible', ...style }}
    >
      {dressed && (
        <>
          {/* A soft tier-coloured under-halo — the crest's own aura, kept faint
              so the silhouette still punches. Purely additive; no layout. */}
          <circle cx="24" cy="24" r="21" fill={color} opacity="0.1" />
          <circle cx="24" cy="24" r="21" fill="none" stroke={color}
                  strokeWidth="0.75" opacity="0.3" />
        </>
      )}
      <Crest color={color} active={active} />
    </svg>
  );
}

// ── 蛇 Snake — a hooded cobra rising from its coils ───────────
function SnakeCrest({ color }) {
  const dark = darker(color);
  return (
    <g>
      {/* coiled base */}
      <rect x="9" y="33" width="30" height="9" rx="4.5" fill={color} />
      <path d="M14 37.5h20" strokeWidth="2" strokeLinecap="round" fill="none" style={{ stroke: dark }} />
      {/* neck rising from the coils */}
      <path d="M24 34C20 26 20 22 24 18" stroke={color} strokeWidth="6" fill="none" strokeLinecap="round" />
      {/* flared hood + head */}
      <path d="M17 18C17 11 31 11 31 18 31 23 27 25 24 25 21 25 17 23 17 18Z" fill={color} />
      {/* hood markings framing the eyes */}
      <path d="M20.5 16a2 2 0 0 0-1.5 3.5M27.5 16a2 2 0 0 1 1.5 3.5"
            strokeWidth="1.4" fill="none" strokeLinecap="round" style={{ stroke: dark }} />
      {/* eyes (knockout) */}
      <circle cx="20.5" cy="17.5" r="1.3" fill={SURF} />
      <circle cx="27.5" cy="17.5" r="1.3" fill={SURF} />
    </g>
  );
}

// ── 鳄鱼 Alligator — long side profile, snout to the right ─────
function AlligatorCrest({ color }) {
  const dark = darker(color);
  return (
    <g>
      {/* tail (left) → body → long snout (right) */}
      <path d="M4 30C7 29 9 29.5 11 31L13 28C18 27 24 27 30 28L42 24C44 23.4 44.4 25 43 25.8L33 30C30 31.6 26 32 22 31.6 18 32 14 31.6 12 30.5 9 32 6 32 4 30Z"
            fill={color} />
      {/* back ridges (shadow tone) */}
      <path d="M14 27.6l2-2.4 2 2.2M20 27.2l2-2.4 2 2.2M26 27.2l2-2.4 2 2.2" style={{ fill: dark }} />
      {/* stubby legs */}
      <path d="M13 31l-1.6 4 3.6-.2ZM23 31.6l-1.4 4 3.6-.2Z" fill={color} />
      {/* toothy grin (knockout) */}
      <path d="M33 29.6l1-1.2 1 1.2 1-1.2 1 1.2 1-1.2 1 1.2" fill="none" stroke={SURF} strokeWidth="0.9" strokeLinejoin="round" />
      {/* raised eye + pupil (knockout) */}
      <circle cx="31" cy="24.4" r="2.4" fill={color} />
      <circle cx="31" cy="24.2" r="1.2" fill={SURF} />
    </g>
  );
}

// ── 熊猫 Panda — two-tone bear face, unmistakable ─────────────
function PandaCrest({ color }) {
  const dark = darker(color);
  return (
    <g>
      {/* ears */}
      <circle cx="14" cy="14" r="5" style={{ fill: dark }} />
      <circle cx="34" cy="14" r="5" style={{ fill: dark }} />
      {/* face */}
      <circle cx="24" cy="25" r="13" fill={color} />
      {/* eye patches */}
      <ellipse cx="18" cy="23" rx="3.6" ry="4.8" style={{ fill: dark }} transform="rotate(-18 18 23)" />
      <ellipse cx="30" cy="23" rx="3.6" ry="4.8" style={{ fill: dark }} transform="rotate(18 30 23)" />
      {/* eyes (knockout) */}
      <circle cx="18.6" cy="23.4" r="1.4" fill={SURF} />
      <circle cx="29.4" cy="23.4" r="1.4" fill={SURF} />
      {/* nose + mouth */}
      <path d="M24 28c1.6 0 2.4.8 2.4 1.6 0 .9-1 1.5-2.4 1.5s-2.4-.6-2.4-1.5c0-.8.8-1.6 2.4-1.6z" style={{ fill: dark }} />
      <path d="M24 31v1.4M24 32.4c-1.1 1.4-3 1.1-3.8 0M24 32.4c1.1 1.4 3 1.1 3.8 0"
            strokeWidth="1.3" strokeLinecap="round" fill="none" style={{ stroke: dark }} />
    </g>
  );
}

// ── 和尚 Monk — seated in serene meditation, with a halo ──────
function MonkCrest({ color }) {
  const dark = darker(color);
  return (
    <g>
      {/* enlightenment halo */}
      <circle cx="24" cy="14" r="7.5" fill="none" stroke={color} strokeWidth="2" />
      {/* head */}
      <circle cx="24" cy="14" r="5.2" fill={color} />
      {/* closed, serene eyes (knockout) */}
      <path d="M21.4 14a1.4 1.4 0 0 0 2 0M24.6 14a1.4 1.4 0 0 0 2 0"
            stroke={SURF} strokeWidth="1" fill="none" strokeLinecap="round" />
      {/* robed body, seated */}
      <path d="M10 39C10 30 16 24 24 24 32 24 38 30 38 39Z" fill={color} />
      {/* robe folds (shadow tone) */}
      <path d="M24 24C20 30 20 35 21 39M24 24C28 30 28 35 27 39" strokeWidth="1.4" fill="none" style={{ stroke: dark }} />
      {/* joined hands resting in the lap (knockout) */}
      <path d="M15 34C19 31 29 31 33 34 29 37 19 37 15 34Z" fill={SURF} />
    </g>
  );
}

// ── 龙 Dragon — Eastern dragon head, maned + horned, the apex ─
function DragonCrest({ color, active }) {
  const dark = darker(color);
  return (
    <g>
      {active && (
        <circle cx="22" cy="24" r="20" fill="none" stroke={color} strokeWidth="1.5">
          <animate attributeName="r" values="19;22;19" dur="2.6s" repeatCount="indefinite" />
          <animate attributeName="stroke-opacity" values="0.55;0.05;0.55" dur="2.6s" repeatCount="indefinite" />
        </circle>
      )}
      {/* mane: a flame ribbon trailing off the back (shadow tone) */}
      <path d="M27 17 34 15 30.5 21 36 19.5 31.5 26 35.5 26 29.5 32 31 26 26.5 22Z" style={{ fill: dark }} />
      {/* backswept antler horns */}
      <path d="M21.5 15C20.5 9.5 23 6.5 27.5 5.5 27 8 27 9.5 28.5 8.5 27.5 11 26 12.5 25 15Z" fill={color} />
      <path d="M25 16C26 11.5 28.5 9.5 32 9 30.5 11.5 30.5 14 29.5 16.5Z" style={{ fill: dark }} />
      {/* head + snout (facing left, strong brow) */}
      <path d="M6 27C5.4 24 7.6 22 10.6 22 11.6 18 15 15.4 19.6 16 25 16.6 29.6 20 29.6 25 29.6 29 26 31.6 21.4 31 17.4 30.6 14.4 29 12.4 27 10 28 7.8 28.6 6 27Z"
            fill={color} />
      {/* brow ridge (shadow tone) */}
      <path d="M13.5 20.5C16 18.6 20 18.6 22.5 20.5" strokeWidth="1.8" fill="none" strokeLinecap="round" style={{ stroke: dark }} />
      {/* curling whisker */}
      <path d="M7 27C3.5 28.5 2 31.5 3 34.5 3.6 36.4 5.6 36.8 7 35.6" stroke={color} strokeWidth="1.7" fill="none" strokeLinecap="round" />
      {/* chin barbel */}
      <path d="M13 28.5 11.5 32.5 15 31Z" fill={color} />
      {/* eye (big) + nostril (knockout) */}
      <circle cx="17.5" cy="23" r="2.2" fill={SURF} />
      <circle cx="9.2" cy="24.6" r="1.1" fill={SURF} />
    </g>
  );
}

// ── Not started — a dim neutral marker ────────────────────────
function LockedCrest({ color }) {
  return (
    <g>
      <circle cx="24" cy="24" r="13" fill="none" stroke={color} strokeWidth="2.4" strokeOpacity="0.6" />
      <circle cx="24" cy="24" r="3" fill={color} fillOpacity="0.6" />
    </g>
  );
}

const CRESTS = {
  snake: SnakeCrest,
  alligator: AlligatorCrest,
  panda: PandaCrest,
  monk: MonkCrest,
  dragon: DragonCrest,
  _locked: LockedCrest,
};
