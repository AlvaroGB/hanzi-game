// ============================================================
// TODAY'S-RANK MEDALLION — the flag under the ascent
// ------------------------------------------------------------
// Fills the daily-rank ring. An empty day (no cards yet) shows a
// circular crop of the PRC flag alone, at full colour — the day's
// blank slate. Once the first card earns the 蛇 snake, the tier
// creature overlays the flag and the flag dims back so the animal
// reads as the hero while the flag stays as a quiet backdrop that
// deepens in colour rung by rung of the climb.
//
// The flag is a purpose-built circular emblem (red disc + the five
// gold stars framed in the canton), not a cropped rectangle — the
// round framing keeps the constellation intact at any size.
// ============================================================

import TierEmblem from './TierEmblem.jsx';

const CHINA_RED = '#DE2910';
const STAR_GOLD = '#FFDE00';

// Points for one 5-pointed star. At rot 0 the first outer point aims straight
// up; a small star aims that point at the big star by rotating toward it.
function starPoints(cx, cy, rO, rot = 0) {
  const rI = rO * 0.382; // regular 5-point star inner/outer ratio
  const pts = [];
  for (let i = 0; i < 5; i++) {
    const aO = ((rot + i * 72 - 90) * Math.PI) / 180;
    const aI = aO + (36 * Math.PI) / 180;
    pts.push(`${(cx + rO * Math.cos(aO)).toFixed(1)},${(cy + rO * Math.sin(aO)).toFixed(1)}`);
    pts.push(`${(cx + rI * Math.cos(aI)).toFixed(1)},${(cy + rI * Math.sin(aI)).toFixed(1)}`);
  }
  return pts.join(' ');
}

// Canton geometry in a 512 viewBox: one big star, four small ones arced to its
// right, each small star pointing at the big star's centre (as on the flag).
const BIG = { cx: 165, cy: 180, r: 66 };
const SMALL = [
  { cx: 275, cy: 114, r: 22 },
  { cx: 319, cy: 158, r: 22 },
  { cx: 319, cy: 224, r: 22 },
  { cx: 275, cy: 268, r: 22 },
];
const aimAtBig = (s) => (Math.atan2(BIG.cy - s.cy, BIG.cx - s.cx) * 180) / Math.PI + 90;
const BIG_STAR = starPoints(BIG.cx, BIG.cy, BIG.r, 0);
const SMALL_STARS = SMALL.map((s) => starPoints(s.cx, s.cy, s.r, aimAtBig(s)));

function ChinaFlagDisc({ size, dim }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      aria-hidden="true"
      style={{
        display: 'block', borderRadius: '50%',
        opacity: dim ? 0.28 : 1,
        transition: 'opacity 320ms ease',
        boxShadow: 'inset 0 0 0 1px color-mix(in oklab, var(--mn-text) 16%, transparent)',
      }}
    >
      <circle cx="256" cy="256" r="256" fill={CHINA_RED} />
      <polygon points={BIG_STAR} fill={STAR_GOLD} />
      {SMALL_STARS.map((p, i) => <polygon key={i} points={p} fill={STAR_GOLD} />)}
    </svg>
  );
}

/**
 * <RankMedallion disc={110} emblemSize={82} tierId="snake" active={false} />
 *  - disc:       diameter of the flag circle (sized to fit inside the ring)
 *  - emblemSize: size of the overlaid tier creature
 *  - tierId:     the achieved tier's id, or null for an empty (not-started) day
 *  - active:     passthrough to TierEmblem (apex shimmer at 龙 dragon)
 */
export default function RankMedallion({ disc, emblemSize, tierId, active = false }) {
  const hasRank = !!tierId;
  return (
    <div style={{ position: 'relative', width: disc, height: disc, lineHeight: 0 }}>
      <ChinaFlagDisc size={disc} dim={hasRank} />
      {hasRank && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <TierEmblem id={tierId} size={emblemSize} active={active} />
        </div>
      )}
    </div>
  );
}
