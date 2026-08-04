// ============================================================
// RANK ART — the PRC flag disc + white animal icon on top
// ------------------------------------------------------------
// One circular emblem per daily tier: the flag as the ground, a white
// icon (masked from a PNG's alpha channel, so any solid colour works)
// floated over it with room around the edges for the flag to still read.
// The flag geometry (disc + stars) stays inline SVG for crispness; the
// per-tier artwork lives in public/icons/ranks/<id>.png — flat black-on-
// transparent icons, recoloured via CSS mask rather than drawn as <img>
// so they take the flag's white treatment without a second asset per tier.
// ============================================================

export const CHINA_RED = '#DE2910';
export const STAR_GOLD = '#FFDE00';

// ── Flag canton ──────────────────────────────────────────────────────────────
// Points for one 5-pointed star. At rot 0 the first outer point aims straight up.
function starPoints(cx, cy, rO, rot = 0) {
  const rI = rO * 0.382; // regular 5-point star inner/outer ratio
  const pts = [];
  for (let i = 0; i < 5; i++) {
    const aO = ((rot + i * 72 - 90) * Math.PI) / 180;
    const aI = aO + (36 * Math.PI) / 180;
    pts.push(`${(cx + rO * Math.cos(aO)).toFixed(2)},${(cy + rO * Math.sin(aO)).toFixed(2)}`);
    pts.push(`${(cx + rI * Math.cos(aI)).toFixed(2)},${(cy + rI * Math.sin(aI)).toFixed(2)}`);
  }
  return pts.join(' ');
}

// Canton pushed into the upper-left of the 64 disc, smaller than a true flag's
// so a centred silhouette doesn't bury it. One big star + four arced small ones,
// each small star aiming a point at the big star exactly as on the flag.
const BIG = { cx: 17, cy: 17, r: 7.5 };
const SMALL = [
  { cx: 29.5, cy: 9.5, r: 2.6 },
  { cx: 34.5, cy: 14.5, r: 2.6 },
  { cx: 34.5, cy: 21.5, r: 2.6 },
  { cx: 29.5, cy: 26.5, r: 2.6 },
];
const aimAtBig = (s) => (Math.atan2(BIG.cy - s.cy, BIG.cx - s.cx) * 180) / Math.PI + 90;

export const FLAG_BIG_STAR = starPoints(BIG.cx, BIG.cy, BIG.r, 0);
export const FLAG_SMALL_STARS = SMALL.map((s) => starPoints(s.cx, s.cy, s.r, aimAtBig(s)));

// ── Icon art ─────────────────────────────────────────────────────────────────
// public/icons/ranks/<id>.png — flat black silhouette on a transparent
// background (including transparent "cutout" detail like the panda's eye
// patches, not opaque white), which is what makes them mask-safe: an
// element's `mask-image` uses the PNG's alpha channel as a stencil, so
// `background: #fff` through that stencil reproduces the icon in solid white
// with every internal cutout intact, at whatever opacity the caller wants.
/** @type {Record<string, string>} */
export const RANK_ICON_SRC = {
  snake: '/icons/ranks/snake.png',
  alligator: '/icons/ranks/alligator.png',
  panda: '/icons/ranks/panda.png',
  monk: '/icons/ranks/monk.png',
  dragon: '/icons/ranks/dragon.png',
};

/** Tier ids that have an icon, in ladder order. */
export const RANK_IDS = ['snake', 'alligator', 'panda', 'monk', 'dragon'];
