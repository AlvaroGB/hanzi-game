import { useEffect, useState } from 'react';
import { SKILLS } from './data.js';
import { computeSkillProfile } from '../utils/srs.js';

// Colorful hexagonal skill radar — one axis per skill, drawn in that skill's
// accent. Reads computeSkillProfile (the same 0–1 strength metric the live app
// uses, normalised against a 14-day mastery interval), so the shape reflects
// real spaced-repetition strength and visibly grows as the learner studies.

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

export default function SkillRadar({ srsMap, size = 240, showLegend = true, onSelectSkill }) {
  const profile = computeSkillProfile(srsMap || {});

  // Grow the data shape in on mount for a small moment of delight.
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(t);
  }, []);

  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.30;
  const labelR = R + size * 0.12;
  const anyStudied = SKILLS.some(s => (profile[s.key] || 0) > 0);

  // Empty / low-data: instead of collapsing the data shape to a dead centre dot
  // (which reads as a bug), draw a calm baseline polygon — a small, evenly
  // filled hexagon sitting at 20% radius with a colour dot on each spoke. It
  // looks like an intentional starting point ("your skills start here") and the
  // six skill colours give it life even before the first rep lands.
  const BASELINE = 0.2;

  // Data vertices — a small floor so a studied-but-weak skill still shows a dot.
  const dataPts = SKILLS.map((s, i) => {
    const score = Math.max(0, Math.min(1, profile[s.key] || 0));
    const r = (anyStudied ? Math.max(score, 0.06) : BASELINE) * R;
    return vertex(i, r, cx, cy);
  });
  const dataStr = dataPts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--mn-sp-3)' }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label="Skill proficiency radar across the six skills"
      >
        <defs>
          <radialGradient id="mn-radar-fill" cx="50%" cy="50%" r="50%">
            <stop offset="0%" style={{ stopColor: 'var(--mn-tint)', stopOpacity: 0.32 }} />
            <stop offset="100%" style={{ stopColor: 'var(--mn-tint)', stopOpacity: 0.06 }} />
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

        {/* Data shape — scales in on mount */}
        <g
          style={{
            transformOrigin: `${cx}px ${cy}px`,
            transform: grown ? 'scale(1)' : 'scale(0.4)',
            opacity: grown ? 1 : 0,
            transition: 'transform 620ms cubic-bezier(.2,.7,.2,1), opacity 380ms ease',
          }}
        >
          <polygon
            points={dataStr}
            fill="url(#mn-radar-fill)"
            style={{ stroke: 'var(--mn-tint)', opacity: anyStudied ? 1 : 0.85 }}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Colour dot on every spoke — present even before the first rep so the
              six skills feel alive (and the baseline reads as a designed shape,
              not a collapsed point). */}
          {dataPts.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={anyStudied ? 3.5 : 4} style={{ fill: SKILLS[i].color }} />
          ))}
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
        <div style={{
          display: 'grid', gridTemplateColumns: '1fr 1fr',
          columnGap: 'var(--mn-sp-2)', rowGap: 'var(--mn-sp-1)',
          width: '100%', maxWidth: 340,
        }}>
          {SKILLS.map(s => {
            const pct = Math.round(Math.max(0, Math.min(1, profile[s.key] || 0)) * 100);
            const isStrongest = anyStudied && s.key === profile.strongestSkill;
            const Tag = onSelectSkill ? 'button' : 'div';
            return (
              <Tag
                key={s.key}
                onClick={onSelectSkill ? () => onSelectSkill(s.key) : undefined}
                className={onSelectSkill ? 'mn-row-tap' : undefined}
                aria-label={onSelectSkill ? `Practice ${s.label}` : undefined}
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
                }}>{s.label}</span>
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
