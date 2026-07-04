// ============================================================
// DAILY TIER EMBLEMS — bold animal profiles for the ascent ladder
// ------------------------------------------------------------
// One simple, high-contrast profile per tier (snake → alligator →
// panda → monk → dragon). Each is a SOLID silhouette filled in the
// tier's own colour — a saturated mid-tone that reads clearly on both
// the light (#fff) and dark (#1c1c1e) card surface. Interior details
// (eyes, mouths) are "knocked out" in var(--mn-surface) so they punch
// through to the card colour and stay correct in either theme. No
// translucent fills, no pale discs — those were the wash-out culprits.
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

// ── 蛇 Snake — a slithering S with raised head + forked tongue ─
function SnakeCrest({ color }) {
  return (
    <g>
      <path d="M30 11c-6-1-10 3.4-8 8 2 4.6 9 3.4 8 8.6-1 5-9 6-14 2.4"
            fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      {/* head */}
      <circle cx="30.4" cy="11.4" r="3.6" fill={color} />
      {/* forked tongue */}
      <path d="M33.4 9.6l4-2.2m0 0l1.8.1m-1.8-.1l.7 1.7"
            stroke={color} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {/* eye (knockout) */}
      <circle cx="31.4" cy="10.4" r="1" fill={SURF} />
    </g>
  );
}

// ── 鳄鱼 Alligator — long side profile, snout to the right ─────
function AlligatorCrest({ color }) {
  return (
    <g>
      {/* tail (left) → body → long snout (right) */}
      <path d="M5 27c3-2 6-1.6 8 0 2 .4 5 .4 8-.2 3 .4 7 .2 11-1.4l8-2.6c1.2-.4 1.8.8.8 1.4l-7 3.4c-1.4.9-3 1.4-5 1.7-3 .5-6 .5-8.6-.1-2.8.6-5.6.6-8.2-.2-1.8 1-4 .9-5.6-.3-1.4-1-1.4-3.4 0-3.4z"
            fill={color} />
      {/* back ridges */}
      <path d="M14 25.6l2-2.2 2 2.1M20.5 25.1l2-2.2 2 2.1M27 24.2l2-2.1 2 2" fill={color} />
      {/* legs */}
      <path d="M13 29l-1.6 3.6 3.4-.1zM22.5 29.4l-1.4 3.6 3.4-.2z" fill={color} />
      {/* eye (knockout) */}
      <circle cx="33" cy="23.6" r="1.3" fill={SURF} />
      {/* mouth line (knockout) */}
      <path d="M28 25.4c3.4-.2 6.6-1 9.4-2.3" stroke={SURF} strokeWidth="1" strokeLinecap="round" fill="none" />
    </g>
  );
}

// ── 熊猫 Panda — two-tone bear face, unmistakable ─────────────
function PandaCrest({ color }) {
  const dark = darker(color);
  return (
    <g>
      {/* ears */}
      <circle cx="14.5" cy="14" r="4.6" style={{ fill: dark }} />
      <circle cx="33.5" cy="14" r="4.6" style={{ fill: dark }} />
      {/* face */}
      <circle cx="24" cy="25" r="12" fill={color} />
      {/* eye patches */}
      <ellipse cx="18.4" cy="23" rx="3.3" ry="4.4" style={{ fill: dark }} transform="rotate(-20 18.4 23)" />
      <ellipse cx="29.6" cy="23" rx="3.3" ry="4.4" style={{ fill: dark }} transform="rotate(20 29.6 23)" />
      {/* eyes (knockout) */}
      <circle cx="18.8" cy="23.6" r="1.2" fill={SURF} />
      <circle cx="29.2" cy="23.6" r="1.2" fill={SURF} />
      {/* nose + mouth */}
      <path d="M24 27.6c1.3 0 2.1.7 2.1 1.5 0 .8-.9 1.3-2.1 1.3s-2.1-.5-2.1-1.3c0-.8.8-1.5 2.1-1.5z" style={{ fill: dark }} />
      <path d="M24 30.4v1.3M24 31.4c-1 1.2-2.7 1-3.5 0M24 31.4c1 1.2 2.7 1 3.5 0"
            stroke={dark} strokeWidth="1.2" strokeLinecap="round" fill="none" />
    </g>
  );
}

// ── 和尚 Monk — seated in meditation, with a halo ─────────────
function MonkCrest({ color }) {
  return (
    <g>
      {/* enlightenment halo */}
      <circle cx="24" cy="15.5" r="7" fill="none" stroke={color} strokeWidth="2" />
      {/* head */}
      <circle cx="24" cy="15.5" r="5" fill={color} />
      {/* robed body, seated — a calm bell */}
      <path d="M11 37c0-7.2 5.8-13 13-13s13 5.8 13 13z" fill={color} />
      {/* crossed-leg fold + joined hands (knockout) */}
      <path d="M14.5 34c5-3 14-3 19 0" stroke={SURF} strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <path d="M24 27.5v6" stroke={SURF} strokeWidth="1.6" strokeLinecap="round" />
    </g>
  );
}

// ── 龙 Dragon — Eastern dragon head profile, the apex ─────────
function DragonCrest({ color, active }) {
  return (
    <g>
      {active && (
        <circle cx="22" cy="24" r="20" fill="none" stroke={color} strokeWidth="1.5">
          <animate attributeName="r" values="19;22;19" dur="2.6s" repeatCount="indefinite" />
          <animate attributeName="stroke-opacity" values="0.55;0.05;0.55" dur="2.6s" repeatCount="indefinite" />
        </circle>
      )}
      {/* horn */}
      <path d="M27 12.5l1.6-4.5 1.7 4.6z" fill={color} />
      {/* head profile: snout to the left, jaw open */}
      <path d="M9 24.5c0-2.2 1.7-3.8 4-3.8 1-2.9 3.9-4.8 7.4-4.8 5 0 8.7 3.3 9.3 7.7-2.3.4-3.9-.4-4.8-1.9-.6 2.7-3.1 4.4-6.2 4.4-1.7 0-3.1-.4-4.2-1.3l-1 3.6-1.7-3c-1.7-.4-3.5-1.7-4.2-2.7z"
            fill={color} />
      {/* mane spikes */}
      <path d="M28 17.5l3.2-1.7-1 3.2M29.6 22l3.2-.9-1.7 2.8" fill={color} />
      {/* whisker */}
      <path d="M10.5 27c-2 .9-3.6 2.5-4.3 4.6" stroke={color} strokeWidth="1.7" strokeLinecap="round" />
      {/* eye + nostril (knockout) */}
      <circle cx="18" cy="21.6" r="1.6" fill={SURF} />
      <circle cx="12.4" cy="23.6" r="1" fill={SURF} />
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
