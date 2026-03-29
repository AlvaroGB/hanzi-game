import React, { useState, useEffect, useMemo } from 'react';
import { computeSkillProfile } from '../utils/srs.js';

const SKILLS = ['recall', 'recognition', 'listening', 'production', 'phonetics', 'writing'];

const SKILL_HANZI = {
  recall: '记',
  recognition: '识',
  listening: '听',
  production: '说',
  phonetics: '音',
  writing: '写',
};

// Skills that route to Forge (sentence production drills) rather than Visions
const FORGE_SKILLS = new Set(['production']);

const SKILL_COLORS = {
  recall: '#d4a030',
  recognition: '#34d399',
  listening: '#38bdf8',
  production: '#f87171',
  phonetics: '#a78bfa',
  writing: '#fb923c',
};

/* ── Radar geometry helpers ── */
const CENTER = 120;
const RADIUS = 100;
const MIN_R = RADIUS * 0.05;

function polarToXY(angleDeg, r) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CENTER + r * Math.cos(rad), y: CENTER + r * Math.sin(rad) };
}

function hexPoints(pct) {
  const r = RADIUS * pct;
  return SKILLS.map((_, i) => {
    const { x, y } = polarToXY((360 / 6) * i, r);
    return `${x},${y}`;
  }).join(' ');
}

function dataPoints(profile) {
  return SKILLS.map((s, i) => {
    const val = profile[s] || 0;
    const r = Math.max(val * RADIUS, MIN_R);
    return polarToXY((360 / 6) * i, r);
  });
}

/* ── Component ── */
export default function SkillRadarHome({
  srsMap,
  studiedWords,
  dueCount,
  fontReady,
  streak,
  onSmartTrain,
  onSkillTrain,
  onBack,
  onBrowseVocab,
}) {
  const [mounted, setMounted] = useState(false);
  const [hoveredSkill, setHoveredSkill] = useState(null);

  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);

  const profile = useMemo(() => computeSkillProfile(srsMap), [srsMap]);
  const locked = studiedWords < 15;
  const pts = dataPoints(locked ? {} : profile);
  const polyStr = pts.map(p => `${p.x},${p.y}`).join(' ');

  return (
    <div
      style={{
        minHeight: '100dvh',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        background: 'radial-gradient(ellipse at 50% 20%, #1f1510 0%, #0e0905 60%)',
        color: '#e8c868',
        fontFamily: "'Cinzel', serif",
        padding: '24px 16px 48px',
        boxSizing: 'border-box',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
      }}
    >
      {/* ── Hero Title ── */}
      {fontReady && (
        <h1 style={{
          fontFamily: '"Cinzel", serif',
          fontSize: 'clamp(2.4rem, 14vw, 3.8rem)',
          lineHeight: 1.05,
          color: '#e8c868',
          textShadow: '0 0 28px rgba(200,160,40,0.8), 0 0 56px rgba(200,160,40,0.35), 0 2px 6px rgba(0,0,0,0.9)',
          letterSpacing: '0.1em',
          fontWeight: 700,
          margin: 0,
          textAlign: 'center',
        }}>汉字侠</h1>
      )}
      <div style={{ width: '120px', height: '1px', background: 'rgba(200,140,40,0.2)', margin: '6px auto 4px' }} />
      <p style={{
        fontFamily: '"Cinzel", serif',
        fontSize: 'clamp(9px, 2.5vw, 11px)',
        letterSpacing: '0.28em',
        color: '#7a6040',
        textTransform: 'uppercase',
        margin: '0 0 6px',
      }}>Skill Overview</p>

      {/* Streak + Due badges */}
      {((streak?.count > 0) || dueCount > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
          {streak?.count > 0 && (
            <span style={{
              background: 'rgba(200,100,30,0.12)',
              border: '1px solid rgba(200,100,30,0.25)',
              borderRadius: '999px',
              padding: '3px 12px',
              fontSize: '11px',
              color: '#d4884a',
              letterSpacing: '0.04em',
            }}>🔥 {streak.count} {streak.count === 1 ? 'day' : 'days'}</span>
          )}
          {dueCount > 0 && (
            <span style={{
              background: 'rgba(100,80,180,0.12)',
              border: '1px solid rgba(100,80,180,0.25)',
              borderRadius: '999px',
              padding: '3px 12px',
              fontSize: '11px',
              color: '#9a88c8',
              letterSpacing: '0.04em',
            }}>⚡ {dueCount} due</span>
          )}
        </div>
      )}

      {/* ── Radar Chart ── */}
      <div
        style={{
          width: 260,
          height: 260,
          position: 'relative',
          marginBottom: 24,
          marginTop: 8,
        }}
      >
        <svg
          viewBox="-20 -20 280 280"
          width={260}
          height={260}
          style={{ overflow: 'visible' }}
        >
          {/* Grid hexagons */}
          {[0.33, 0.66, 1].map(pct => (
            <polygon
              key={pct}
              points={hexPoints(pct)}
              fill="none"
              stroke="rgba(200,160,80,0.08)"
              strokeWidth={1}
            />
          ))}

          {/* Axis lines */}
          {SKILLS.map((_, i) => {
            const { x, y } = polarToXY((360 / 6) * i, RADIUS);
            return (
              <line
                key={i}
                x1={CENTER}
                y1={CENTER}
                x2={x}
                y2={y}
                stroke="rgba(200,160,80,0.06)"
                strokeWidth={1}
              />
            );
          })}

          {/* Data polygon */}
          <polygon
            points={polyStr}
            fill="rgba(200,160,80,0.2)"
            stroke="rgba(200,160,80,0.6)"
            strokeWidth={1.5}
            strokeLinejoin="round"
            style={{
              transform: mounted ? 'scale(1)' : 'scale(0)',
              transformOrigin: `${CENTER}px ${CENTER}px`,
              transition: 'transform 0.7s cubic-bezier(0.34,1.56,0.64,1)',
            }}
          />

          {/* Vertex dots */}
          {pts.map((p, i) => (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={3}
              fill="#e8c868"
              style={{
                opacity: mounted ? 1 : 0,
                transition: `opacity 0.5s ease ${0.5 + i * 0.05}s`,
              }}
            />
          ))}

          {/* Labels */}
          {SKILLS.map((skill, i) => {
            const angle = (360 / 6) * i;
            const labelR = RADIUS + 24;
            const { x, y } = polarToXY(angle, labelR);
            const val = locked ? 0 : Math.round((profile[skill] || 0) * 100);
            return (
              <g key={skill}>
                {/* Hanzi character */}
                <text
                  x={x}
                  y={y - 6}
                  textAnchor="middle"
                  dominantBaseline="auto"
                  style={{
                    fontFamily: "'Noto Serif SC', serif",
                    fontSize: '13px',
                    fill: SKILL_COLORS[skill],
                    opacity: 0.8,
                  }}
                >
                  {SKILL_HANZI[skill]}
                </text>
                {/* Skill name */}
                <text
                  x={x}
                  y={y + 6}
                  textAnchor="middle"
                  dominantBaseline="auto"
                  style={{
                    fontFamily: "'Cinzel', serif",
                    fontSize: '7px',
                    fill: 'rgba(200,160,80,0.55)',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}
                >
                  {skill}
                </text>
                {/* Percentage */}
                <text
                  x={x}
                  y={y + 16}
                  textAnchor="middle"
                  dominantBaseline="auto"
                  style={{
                    fontFamily: "'Cinzel', serif",
                    fontSize: '8px',
                    fill: 'rgba(232,200,104,0.7)',
                  }}
                >
                  {val}%
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* ── Locked state message ── */}
      {locked && (
        <div
          style={{
            width: '100%',
            maxWidth: 340,
            textAlign: 'center',
            marginBottom: 16,
          }}
        >
          <p
            style={{
              fontSize: '0.78rem',
              color: 'rgba(200,160,80,0.6)',
              margin: '0 0 10px',
              fontFamily: "'Cinzel', serif",
            }}
          >
            Study 15 words to unlock skill training
          </p>
          <div
            style={{
              width: '100%',
              height: 6,
              borderRadius: 3,
              background: 'rgba(200,160,80,0.1)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${Math.min((studiedWords / 15) * 100, 100)}%`,
                height: '100%',
                borderRadius: 3,
                background: 'linear-gradient(90deg, #c8a050, #e8c868)',
                transition: 'width 0.5s ease',
              }}
            />
          </div>
          <p
            style={{
              fontSize: '0.65rem',
              color: 'rgba(200,160,80,0.4)',
              margin: '6px 0 0',
            }}
          >
            {studiedWords} / 15 words
          </p>
        </div>
      )}

      {/* ── Smart Train Button ── */}
      <button
        onClick={locked ? undefined : onSmartTrain}
        disabled={locked}
        style={{
          width: '100%',
          maxWidth: 340,
          padding: '14px 20px',
          marginBottom: 20,
          borderRadius: 12,
          border: locked
            ? '1px solid rgba(200,140,40,0.15)'
            : '1px solid rgba(200,140,40,0.4)',
          background: locked
            ? 'linear-gradient(135deg, #1a1008 0%, #0e0905 100%)'
            : 'linear-gradient(135deg, #2d1a06 0%, #1a0d03 100%)',
          color: locked ? 'rgba(200,160,80,0.3)' : '#e8c868',
          fontFamily: "'Cinzel', serif",
          fontSize: '1rem',
          letterSpacing: '0.08em',
          cursor: locked ? 'not-allowed' : 'pointer',
          textAlign: 'center',
          outline: 'none',
          opacity: locked ? 0.5 : 1,
          transition: 'transform 0.15s, box-shadow 0.15s',
          boxShadow: locked ? 'none' : '0 2px 20px rgba(200,140,40,0.12)',
        }}
        onPointerDown={e => {
          if (!locked) e.currentTarget.style.transform = 'scale(0.97)';
        }}
        onPointerUp={e => {
          e.currentTarget.style.transform = 'scale(1)';
        }}
        onPointerLeave={e => {
          e.currentTarget.style.transform = 'scale(1)';
        }}
      >
        <span style={{ fontSize: '1.1rem' }}>&#9889;</span>{' '}
        Smart Train
        {!locked && profile.weakestSkill && (
          <div
            style={{
              fontSize: '0.65rem',
              color: 'rgba(200,160,80,0.55)',
              marginTop: 4,
              letterSpacing: '0.04em',
            }}
          >
            {FORGE_SKILLS.has(profile.weakestSkill)
              ? `Focus: ${profile.weakestSkill} · sentence drills`
              : `Focus: ${profile.weakestSkill} · ${dueCount} card${dueCount !== 1 ? 's' : ''} due`
            }
          </div>
        )}
      </button>

      {/* ── Skill Buttons Grid ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: 10,
          width: '100%',
          maxWidth: 340,
          marginBottom: 24,
        }}
      >
        {SKILLS.map(skill => {
          const color = SKILL_COLORS[skill];
          const val = locked ? 0 : Math.round((profile[skill] || 0) * 100);
          const isHovered = hoveredSkill === skill;
          return (
            <button
              key={skill}
              onClick={() => !locked && onSkillTrain(skill)}
              disabled={locked}
              onPointerEnter={() => setHoveredSkill(skill)}
              onPointerLeave={() => setHoveredSkill(null)}
              style={{
                position: 'relative',
                overflow: 'hidden',
                background: '#110c08',
                border: `1px solid ${isHovered && !locked ? color : 'rgba(200,160,80,0.15)'}`,
                borderRadius: 10,
                padding: '16px 12px 12px',
                textAlign: 'left',
                cursor: locked ? 'not-allowed' : 'pointer',
                outline: 'none',
                opacity: locked ? 0.45 : 1,
                transition: 'border-color 0.2s, transform 0.15s',
                transform: isHovered && !locked ? 'scale(1.02)' : 'scale(1)',
              }}
            >
              {/* Decorative hanzi */}
              <span
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 8,
                  fontFamily: "'Noto Serif SC', serif",
                  fontSize: '2.2rem',
                  color: color,
                  opacity: 0.08,
                  lineHeight: 1,
                  pointerEvents: 'none',
                  userSelect: 'none',
                }}
              >
                {SKILL_HANZI[skill]}
              </span>

              {/* Skill name + Forge badge */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 2 }}>
                <div
                  style={{
                    fontFamily: "'Cinzel', serif",
                    fontSize: '0.78rem',
                    color: '#e8c868',
                    letterSpacing: '0.06em',
                    textTransform: 'capitalize',
                  }}
                >
                  {skill}
                </div>
                {FORGE_SKILLS.has(skill) && (
                  <span style={{
                    fontSize: '0.55rem',
                    letterSpacing: '0.06em',
                    color: color,
                    background: `${color}18`,
                    border: `1px solid ${color}40`,
                    borderRadius: 3,
                    padding: '1px 4px',
                    fontFamily: "'Cinzel', serif",
                    lineHeight: 1.4,
                  }}>FORGE</span>
                )}
              </div>

              {/* Percentage */}
              <div
                style={{
                  fontFamily: "'Cinzel', serif",
                  fontSize: '1.1rem',
                  color: color,
                  fontWeight: 700,
                  marginBottom: 8,
                }}
              >
                {val}%
              </div>

              {/* Progress bar */}
              <div
                style={{
                  width: '100%',
                  height: 3,
                  borderRadius: 2,
                  background: 'rgba(200,160,80,0.08)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${val}%`,
                    height: '100%',
                    borderRadius: 2,
                    background: color,
                    opacity: 0.7,
                    transition: 'width 0.6s ease',
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Browse Vocabulary link ── */}
      {onBrowseVocab && (
        <button
          onClick={onBrowseVocab}
          style={{
            background: 'none',
            border: 'none',
            color: 'rgba(200,160,80,0.45)',
            fontFamily: "'Cinzel', serif",
            fontSize: '0.72rem',
            letterSpacing: '0.1em',
            cursor: 'pointer',
            padding: '8px 16px',
            outline: 'none',
            textTransform: 'uppercase',
            transition: 'color 0.2s',
          }}
          onPointerEnter={e => {
            e.currentTarget.style.color = 'rgba(232,200,104,0.8)';
          }}
          onPointerLeave={e => {
            e.currentTarget.style.color = 'rgba(200,160,80,0.45)';
          }}
        >
          Browse Vocabulary
        </button>
      )}
    </div>
  );
}
