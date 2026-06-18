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

export default function SkillRadar({ srsMap, size = 240, showCaption = true }) {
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

  // Data vertices — a small floor so a studied-but-weak skill still shows a dot.
  const dataPts = SKILLS.map((s, i) => {
    const score = Math.max(0, Math.min(1, profile[s.key] || 0));
    const r = anyStudied ? Math.max(score, 0.04) * R : 0;
    return vertex(i, r, cx, cy);
  });
  const dataStr = dataPts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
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
            style={{ stroke: 'var(--mn-tint)' }}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {anyStudied && dataPts.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r="3.5" style={{ fill: SKILLS[i].color }} />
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

      {showCaption && (anyStudied ? (
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', justifyContent: 'center' }}>
          {profile.strongestSkill && (
            <RadarCaption label="Strongest" skillKey={profile.strongestSkill} />
          )}
          {profile.weakestSkill && profile.weakestSkill !== profile.strongestSkill && (
            <RadarCaption label="Focus" skillKey={profile.weakestSkill} />
          )}
        </div>
      ) : (
        <div className="mn-caption" style={{ textAlign: 'center' }}>
          Study to light up your six skills
        </div>
      ))}
    </div>
  );
}

function RadarCaption({ label, skillKey }) {
  const s = SKILLS.find(x => x.key === skillKey);
  if (!s) return null;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span className="mn-caption" style={{ fontSize: 11 }}>{label}</span>
      <span className="mn-hanzi" style={{ color: s.color, fontSize: 15, fontWeight: 500 }}>{s.glyph}</span>
      <span style={{ fontSize: 13, fontWeight: 500 }}>{s.label}</span>
    </span>
  );
}
