import { useEffect, useState } from 'react';
import { SKILLS } from './data.js';
import { computeSkillProfile } from '../utils/srs.js';
import { useUiLanguage } from './useUiLanguage.js';

// Colorful hexagonal skill radar — one axis per skill, drawn in that skill's
// accent. Reads computeSkillProfile (the same 0–1 strength metric the live app
// uses, normalised against a 14-day mastery interval), so the shape reflects
// real spaced-repetition strength and visibly grows as the learner studies.
//
// Elevation (#6): the data polygon is a soft skill-tinted gradient (not a flat
// tint), grows in from centre once per mount, and the strongest skill's vertex
// carries a soft radial glow so the shape tells a story at a glance.

const N = SKILLS.length; // 6

// First axis points straight up, then clockwise.
function vertex(i, r, cx, cy) {
  const a = (-90 + (360 / N) * i) * (Math.PI / 180);
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

function ringPoints(frac, R, cx, cy) {
  return SKILLS.map((_, i) => {
    const p = vertex(i, R * frac, cx, cy);
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }).join(' ');
}

// Gentle radius easing so early progress reads as a visible shape rather than a
// near-collapsed dot. We raise each 0–1 score to the 0.7 power:
//
//   easedRadius = score ** 0.7
//
// This is MONOTONIC (never reorders skills) and applied UNIFORMLY to every
// axis, so the *ordering* of the six skills — which is stronger than which —
// stays exactly honest. It is a mild concave lift (milder than a sqrt, which is
// **0.5): a fresh 9%-strength skill draws at ~19% radius instead of 9%, so the
// hexagon has real area early on, while a near-mastered skill still sits near
// the outer ring. The only thing it softens is the *ratio* between two axes at
// the very low end (it compresses gaps slightly), which is the accepted radar
// convention for legibility — it never claims a weak skill is strong. The
// legend below always shows the true raw percentages, so the exact numbers are
// never misrepresented.
function easeRadius(score) {
  return Math.pow(score, 0.7);
}

export default function SkillRadar({ srsMap, size = 240, showLegend = true, onSelectSkill }) {
  const { t } = useUiLanguage();
  const profile = computeSkillProfile(srsMap || {});

  // Unique gradient/filter ids so multiple radars on one page (Home hero + any
  // future placement) don't collide in the shared SVG <defs> namespace.
  const [uid] = useState(() => `r${Math.random().toString(36).slice(2, 8)}`);
  const fillId = `mn-radar-fill-${uid}`;
  const glowId = `mn-radar-glow-${uid}`;

  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.30;
  const labelR = R + size * 0.12;
  const anyStudied = SKILLS.some(s => (profile[s.key] || 0) > 0);
  const strongestKey = profile.strongestSkill;

  // Grow the data shape in on mount for a small moment of delight — but only
  // ONCE per mount, never on every data change (a re-grow on each rep would be
  // distracting). A CSS animation class handles this; we just gate its
  // application to the first paint so React re-renders (new srsMap) don't
  // restart it. prefers-reduced-motion is handled in tokens.css (the class
  // resolves to the final state instantly).
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);

  // Empty / low-data: instead of collapsing the data shape to a dead centre dot
  // (which reads as a bug), draw a calm baseline polygon — a small, evenly
  // filled hexagon sitting at 20% radius with a colour dot on each spoke. It
  // looks like an intentional starting point ("your skills start here") and the
  // six skill colours give it life even before the first rep lands.
  const BASELINE = 0.2;

  // Data vertices — a small floor so a studied-but-weak skill still shows a dot.
  const dataPts = SKILLS.map((s, i) => {
    const score = Math.max(0, Math.min(1, profile[s.key] || 0));
    const eased = anyStudied ? Math.max(easeRadius(score), 0.08) : BASELINE;
    return vertex(i, eased * R, cx, cy);
  });
  const dataStr = dataPts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  // Strongest vertex (already computed for the caption/legend) — anchor for the
  // soft accent glow.
  const strongestIdx = SKILLS.findIndex(s => s.key === strongestKey);
  const strongestColor = strongestIdx >= 0 ? SKILLS[strongestIdx].color : 'var(--mn-tint)';
  const strongestPt = strongestIdx >= 0 ? dataPts[strongestIdx] : null;

  // A soft glow radius scaled to the SVG so it stays proportional at both the
  // Home (~208px) and Stats (~280px) sizes.
  const glowR = size * 0.11;

  return (
    <div className="mn-radar" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--mn-sp-3)', width: '100%', maxWidth: '100%' }}>
      {/* max-width caps the SVG to its card so the intrinsic width (mobile size
          is 252px, wider than the card's inner width at ≤320px) can't bleed past
          the right edge; height:auto keeps it square via the viewBox. Inert on
          desktop, where the card is far wider than `size`. */}
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label="Skill proficiency radar across the six skills"
        style={{ maxWidth: '100%', height: 'auto', display: 'block' }}
      >
        <defs>
          {/* Soft skill-tinted gradient for the data polygon. Blends the six
              skill accents around the shape via a diagonal linear gradient
              sampling four of them, kept at low opacity so the grid stays
              legible beneath. A radial gradient alone would read as one flat
              tint; this makes the fill feel like a jewel that carries the
              skill palette. Colours reference the same --mn-skill-* tokens the
              vertices use, so light/dark both stay correct. */}
          <linearGradient id={fillId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%"   stopColor="var(--mn-skill-recall)"     stopOpacity="0.30" />
            <stop offset="33%"  stopColor="var(--mn-skill-listening)"  stopOpacity="0.24" />
            <stop offset="66%"  stopColor="var(--mn-skill-phonetics)"  stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--mn-skill-production)" stopOpacity="0.28" />
          </linearGradient>
          {/* Radial glow used behind the strongest vertex, in that skill's
              accent, fading to transparent. */}
          <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%"   stopColor={strongestColor} stopOpacity="0.55" />
            <stop offset="45%"  stopColor={strongestColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={strongestColor} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Concentric grid + spokes */}
        {[0.25, 0.5, 0.75, 1].map(f => (
          <polygon
            key={f}
            points={ringPoints(f, R, cx, cy)}
            fill="none"
            style={{ stroke: 'var(--mn-divider)' }}
            strokeWidth="1"
          />
        ))}
        {SKILLS.map((s, i) => {
          const p = vertex(i, R, cx, cy);
          return (
            <line
              key={s.key}
              x1={cx} y1={cy} x2={p.x} y2={p.y}
              style={{ stroke: 'var(--mn-divider)' }}
              strokeWidth="1"
            />
          );
        })}

        {/* Aspirational outer ring — only in the empty state. A dashed polygon at
            full radius signals "your shape grows out to here" so the small
            baseline below doesn't read as the whole story. */}
        {!anyStudied && (
          <polygon
            points={ringPoints(1, R, cx, cy)}
            fill="none"
            style={{ stroke: 'var(--mn-tint)', opacity: 0.45 }}
            strokeWidth="1.5"
            strokeDasharray="3 5"
            strokeLinejoin="round"
          />
        )}

        {/* Data shape — grows in from centre once on mount (CSS class). The
            transform-origin is the SVG centre so it scales from the middle. */}
        <g
          className={mounted ? 'mn-radar-shape' : undefined}
          style={{
            transformOrigin: `${cx}px ${cy}px`,
            // Before the animation class attaches (first synchronous paint),
            // keep the shape invisible so it doesn't flash at full size, then
            // grow in. Reduced-motion resolves the class to the final state.
            opacity: mounted ? undefined : 0,
          }}
        >
          {/* Soft strongest-vertex glow, behind the polygon fill so the vertex
              dot still sits crisply on top. Fades in just after the grow. */}
          {anyStudied && strongestPt && (
            <circle
              className="mn-radar-glow"
              cx={strongestPt.x}
              cy={strongestPt.y}
              r={glowR}
              fill={`url(#${glowId})`}
            />
          )}
          <polygon
            points={dataStr}
            fill={`url(#${fillId})`}
            style={{ stroke: 'var(--mn-tint)', opacity: anyStudied ? 1 : 0.85 }}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Colour dot on every spoke — present even before the first rep so the
              six skills feel alive (and the baseline reads as a designed shape,
              not a collapsed point). The strongest gets a slightly larger dot
              with a soft halo ring to anchor the glow. */}
          {dataPts.map((p, i) => {
            const isStrongest = anyStudied && SKILLS[i].key === strongestKey;
            return (
              <g key={i}>
                {isStrongest && (
                  <circle cx={p.x} cy={p.y} r={5.5} style={{ fill: SKILLS[i].color, opacity: 0.25 }} />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isStrongest ? 4 : (anyStudied ? 3.5 : 4)}
                  style={{ fill: SKILLS[i].color }}
                />
              </g>
            );
          })}
        </g>

        {/* Skill glyph labels at each vertex, in skill colour */}
        {SKILLS.map((s, i) => {
          const p = vertex(i, labelR, cx, cy);
          return (
            <g key={s.key}>
              <circle cx={p.x} cy={p.y} r="13" style={{ fill: s.color, opacity: 0.14 }} />
              <text
                x={p.x}
                y={p.y}
                textAnchor="middle"
                dominantBaseline="central"
                style={{ fill: s.color, fontSize: 14, fontWeight: 500, fontFamily: 'var(--mn-font-hanzi)' }}
              >
                {s.glyph}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Empty-state caption — turns the baseline radar into an invitation
          rather than a wall of zeros. */}
      {!anyStudied && (
        <div className="mn-caption" style={{
          textAlign: 'center', maxWidth: 260, marginTop: 'calc(-1 * var(--mn-sp-2))',
          lineHeight: 1.45,
        }}>
          Your six skills grow as you study. Tap one below to start training it.
        </div>
      )}

      {/* Named, colour-keyed legend. Each row is the skill's glyph + English
          name + current strength; tapping one starts that skill's drill. */}
      {showLegend && (
        <div className="mn-radar-legend" style={{
          // auto-fit + a 165px floor: a row needs ~165px to seat the glyph, the
          // longest label ("Production") and the percentage column without
          // ellipsing. Above that the legend keeps its two columns (desktop, and
          // phones from ~414px up); below it — a 375px phone, where each half was
          // only ~144px and the labels rendered as "Listeni…"/"Produ…"/"Phone…" —
          // it drops to a single full-width column and every name reads in full.
          // auto-fit (not auto-fill) lets the lone column span the full width
          // rather than leaving an empty track beside it.
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
          columnGap: 'var(--mn-sp-2)', rowGap: 'var(--mn-sp-1)',
          width: '100%', maxWidth: 340, boxSizing: 'border-box',
        }}>
          {SKILLS.map(s => {
            const pct = Math.round(Math.max(0, Math.min(1, profile[s.key] || 0)) * 100);
            const isStrongest = anyStudied && s.key === profile.strongestSkill;
            const Tag = onSelectSkill ? 'button' : 'div';
            return (
              <Tag
                key={s.key}
                onClick={onSelectSkill ? () => onSelectSkill(s.key) : undefined}
                className={onSelectSkill ? 'mn-row-tap mn-pressable' : undefined}
                aria-label={onSelectSkill ? t('Practice {skill}', { skill: t(s.label) }) : undefined}
                style={{
                  display: 'flex', alignItems: 'center', gap: 'var(--mn-sp-2)',
                  padding: 'var(--mn-sp-1) var(--mn-sp-2)', borderRadius: 10, width: '100%',
                  textAlign: 'left',
                  // Leave background unset when tappable so .mn-row-tap controls
                  // it (base + :hover highlight). Only the static div needs the
                  // explicit transparent fill.
                  background: onSelectSkill ? undefined : 'transparent',
                  cursor: onSelectSkill ? 'pointer' : 'default',
                }}
              >
                <span className="mn-hanzi" style={{
                  width: 24, height: 24, borderRadius: 7, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 14, fontWeight: 500,
                  background: `color-mix(in oklab, ${s.color} 16%, transparent)`,
                  color: s.color,
                }}>{s.glyph}</span>
                <span style={{
                  flex: 1, minWidth: 0, fontSize: 13,
                  fontWeight: isStrongest ? 600 : 500,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>{t(s.label)}</span>
                {/* Fixed-width, right-aligned tabular column so every percentage
                    sits on the same right edge and reads as a clean column down
                    both halves of the legend. */}
                <span className="mn-mono" style={{
                  flexShrink: 0, width: 34, textAlign: 'right',
                  fontSize: 12, fontWeight: isStrongest ? 600 : 500,
                  color: isStrongest ? s.color : 'var(--mn-text-3)',
                }}>{pct}%</span>
              </Tag>
            );
          })}
        </div>
      )}
    </div>
  );
}
