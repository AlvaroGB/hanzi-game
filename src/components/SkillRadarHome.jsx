import React, { useState, useEffect, useMemo } from 'react';
import { computeSkillProfile } from '../utils/srs.js';

const SKILLS = ['recall', 'recognition', 'listening', 'production', 'phonetics', 'writing'];

const SKILL_HANZI = {
  recall: '记', recognition: '识', listening: '听',
  production: '说', phonetics: '音', writing: '写',
};

// Skills that route to Forge (sentence production drills) rather than Visions
const FORGE_SKILLS = new Set(['production']);

const SKILL_COLORS = {
  recall: '#d4a030', recognition: '#34d399', listening: '#38bdf8',
  production: '#f87171', phonetics: '#a78bfa', writing: '#fb923c',
};

/* ── Radar geometry ───────────────────────────────────────── */
const CENTER = 120;
const RADIUS = 95;
const MIN_R  = RADIUS * 0.05;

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
    const val  = profile[s] || 0;
    const r    = Math.max(val * RADIUS, MIN_R);
    return polarToXY((360 / 6) * i, r);
  });
}

/* ── Component ────────────────────────────────────────────── */
export default function SkillRadarHome({
  srsMap, studiedWords, dueCount, fontReady, streak,
  onSmartTrain, onSkillTrain, onBack, onBrowseVocab,
}) {
  const [mounted,      setMounted]      = useState(false);
  const [hoveredSkill, setHoveredSkill] = useState(null);
  const [isDesktop,    setIsDesktop]    = useState(() => typeof window !== 'undefined' && window.innerWidth >= 768);

  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);

  useEffect(() => {
    const handle = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener('resize', handle);
    return () => window.removeEventListener('resize', handle);
  }, []);

  const profile = useMemo(() => computeSkillProfile(srsMap), [srsMap]);
  const locked  = studiedWords < 15;
  const pts     = dataPoints(locked ? {} : profile);
  const polyStr = pts.map(p => `${p.x},${p.y}`).join(' ');

  // Radar is bigger on desktop
  const radarSize = isDesktop ? 400 : 300;
  // Label radius — a bit further out so hit areas don't crowd the data polygon
  const LABEL_R = RADIUS + 30;

  return (
    <div style={{
      minHeight: '100dvh',
      width: '100%',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      background: 'radial-gradient(ellipse at 50% 20%, #1f1510 0%, #0e0905 60%)',
      color: '#e8c868',
      fontFamily: "'Cinzel', serif",
      padding: isDesktop ? '44px 48px 56px' : '24px 16px 48px',
      boxSizing: 'border-box',
      overflowY: 'auto',
      WebkitOverflowScrolling: 'touch',
    }}>

      {/* ── Hero ── */}
      {fontReady && (
        <h1 style={{
          fontFamily: '"Cinzel", serif',
          fontSize: isDesktop ? 'clamp(3rem, 6vw, 4.8rem)' : 'clamp(2.4rem, 14vw, 3.8rem)',
          lineHeight: 1.05,
          color: '#e8c868',
          textShadow: '0 0 28px rgba(200,160,40,0.8), 0 0 56px rgba(200,160,40,0.35), 0 2px 6px rgba(0,0,0,0.9)',
          letterSpacing: '0.1em',
          fontWeight: 700,
          margin: 0,
          textAlign: 'center',
        }}>汉字侠</h1>
      )}

      <div style={{ width: 120, height: 1, background: 'rgba(200,140,40,0.2)', margin: '6px auto 4px' }} />

      <p style={{
        fontFamily: '"Cinzel", serif',
        fontSize: 'clamp(9px, 2.5vw, 11px)',
        letterSpacing: '0.28em',
        color: '#7a6040',
        textTransform: 'uppercase',
        margin: '0 0 8px',
      }}>Skill Overview</p>

      {/* Streak + Due badges */}
      {((streak?.count > 0) || dueCount > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          {streak?.count > 0 && (
            <span style={{
              background: 'rgba(200,100,30,0.12)', border: '1px solid rgba(200,100,30,0.25)',
              borderRadius: 999, padding: '3px 12px', fontSize: 11,
              color: '#d4884a', letterSpacing: '0.04em',
            }}>🔥 {streak.count} {streak.count === 1 ? 'day' : 'days'}</span>
          )}
          {dueCount > 0 && (
            <span style={{
              background: 'rgba(100,80,180,0.12)', border: '1px solid rgba(100,80,180,0.25)',
              borderRadius: 999, padding: '3px 12px', fontSize: 11,
              color: '#9a88c8', letterSpacing: '0.04em',
            }}>⚡ {dueCount} due</span>
          )}
        </div>
      )}

      {/* ── Main body: radar + CTA, side-by-side on desktop ── */}
      <div style={{
        display: 'flex',
        flexDirection: isDesktop ? 'row' : 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: isDesktop ? 56 : 0,
        width: '100%',
        maxWidth: isDesktop ? 900 : 420,
      }}>

        {/* ── Interactive Radar ── */}
        <div style={{ position: 'relative', width: radarSize, height: radarSize, flexShrink: 0 }}>
          <svg
            viewBox="-45 -45 330 330"
            width={radarSize}
            height={radarSize}
            style={{ overflow: 'visible' }}
          >
            {/* Grid rings */}
            {[0.33, 0.66, 1].map(pct => (
              <polygon key={pct} points={hexPoints(pct)}
                fill="none" stroke="rgba(200,160,80,0.08)" strokeWidth={1} />
            ))}

            {/* Axis lines — brighten on hover */}
            {SKILLS.map((skill, i) => {
              const { x, y } = polarToXY((360 / 6) * i, RADIUS);
              const hov = hoveredSkill === skill;
              return (
                <line key={i} x1={CENTER} y1={CENTER} x2={x} y2={y}
                  stroke={hov ? SKILL_COLORS[skill] : 'rgba(200,160,80,0.07)'}
                  strokeWidth={hov ? 1.5 : 1}
                  style={{ transition: 'stroke 0.15s' }}
                />
              );
            })}

            {/* Data polygon */}
            <polygon points={polyStr}
              fill="rgba(200,160,80,0.15)"
              stroke="rgba(200,160,80,0.5)"
              strokeWidth={1.5}
              strokeLinejoin="round"
              style={{
                transform: mounted ? 'scale(1)' : 'scale(0)',
                transformOrigin: `${CENTER}px ${CENTER}px`,
                transition: 'transform 0.7s cubic-bezier(0.34,1.56,0.64,1)',
              }}
            />

            {/* Vertex dots */}
            {pts.map((p, i) => {
              const skill = SKILLS[i];
              const hov   = hoveredSkill === skill;
              return (
                <circle key={i} cx={p.x} cy={p.y}
                  r={hov ? 5 : 3}
                  fill={hov ? SKILL_COLORS[skill] : '#e8c868'}
                  style={{
                    opacity: mounted ? 1 : 0,
                    transition: `opacity 0.5s ease ${0.5 + i * 0.05}s, fill 0.15s`,
                  }}
                />
              );
            })}

            {/* ── Interactive skill labels ── */}
            {SKILLS.map((skill, i) => {
              const angle   = (360 / 6) * i;
              const { x, y } = polarToXY(angle, LABEL_R);
              const val     = locked ? 0 : Math.round((profile[skill] || 0) * 100);
              const hov     = hoveredSkill === skill;
              const color   = SKILL_COLORS[skill];
              const isForge = FORGE_SKILLS.has(skill);

              return (
                <g key={skill}
                  style={{ cursor: locked ? 'default' : 'pointer' }}
                  onClick={() => !locked && onSkillTrain(skill)}
                  onPointerEnter={() => !locked && setHoveredSkill(skill)}
                  onPointerLeave={() => setHoveredSkill(null)}
                >
                  {/* Large transparent hit area */}
                  <rect
                    x={x - 36} y={y - 22}
                    width={72} height={60}
                    fill="transparent"
                    style={{ pointerEvents: 'all' }}
                  />

                  {/* Hover glow bubble */}
                  {hov && !locked && (
                    <rect x={x - 30} y={y - 18} width={60} height={52}
                      rx={7}
                      fill={`${color}12`}
                      stroke={`${color}50`}
                      strokeWidth={0.8}
                    />
                  )}

                  {/* Hanzi character */}
                  <text x={x} y={y - 5}
                    textAnchor="middle" dominantBaseline="auto"
                    style={{
                      fontFamily: "'Noto Serif SC', serif",
                      fontSize: hov ? 16 : 13,
                      fill: color,
                      opacity: hov ? 1 : 0.75,
                      transition: 'opacity 0.15s',
                      pointerEvents: 'none',
                    }}
                  >{SKILL_HANZI[skill]}</text>

                  {/* Skill name */}
                  <text x={x} y={y + 7}
                    textAnchor="middle" dominantBaseline="auto"
                    style={{
                      fontFamily: "'Cinzel', serif",
                      fontSize: 7,
                      fill: hov ? 'rgba(232,200,104,0.95)' : 'rgba(200,160,80,0.5)',
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      transition: 'fill 0.15s',
                      pointerEvents: 'none',
                    }}
                  >{skill}{isForge ? ' ✦' : ''}</text>

                  {/* Percentage */}
                  <text x={x} y={y + 18}
                    textAnchor="middle" dominantBaseline="auto"
                    style={{
                      fontFamily: "'Cinzel', serif",
                      fontSize: hov ? 9 : 8,
                      fill: hov ? color : 'rgba(232,200,104,0.65)',
                      transition: 'fill 0.15s',
                      pointerEvents: 'none',
                    }}
                  >{val}%</text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* ── CTA panel ── */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: isDesktop ? 'flex-start' : 'center',
          width: isDesktop ? 260 : '100%',
          maxWidth: isDesktop ? 260 : 340,
        }}>
          {/* Locked progress */}
          {locked && (
            <div style={{ width: '100%', textAlign: isDesktop ? 'left' : 'center', marginBottom: 20 }}>
              <p style={{
                fontSize: '0.78rem', color: 'rgba(200,160,80,0.6)',
                margin: '0 0 10px', fontFamily: "'Cinzel', serif",
              }}>
                Study 15 words to unlock skill training
              </p>
              <div style={{
                width: '100%', height: 6, borderRadius: 3,
                background: 'rgba(200,160,80,0.1)', overflow: 'hidden',
              }}>
                <div style={{
                  width: `${Math.min((studiedWords / 15) * 100, 100)}%`,
                  height: '100%', borderRadius: 3,
                  background: 'linear-gradient(90deg, #c8a050, #e8c868)',
                  transition: 'width 0.5s ease',
                }} />
              </div>
              <p style={{
                fontSize: '0.65rem', color: 'rgba(200,160,80,0.4)', margin: '6px 0 0',
              }}>{studiedWords} / 15 words</p>
            </div>
          )}

          {/* Smart Train button */}
          <button
            onClick={locked ? undefined : onSmartTrain}
            disabled={locked}
            style={{
              width: '100%',
              padding: '16px 20px',
              marginBottom: isDesktop ? 12 : 20,
              borderRadius: 12,
              border: locked
                ? '1px solid rgba(200,140,40,0.15)'
                : '1px solid rgba(200,140,40,0.4)',
              background: locked
                ? 'linear-gradient(135deg, #1a1008, #0e0905)'
                : 'linear-gradient(135deg, #2d1a06, #1a0d03)',
              color: locked ? 'rgba(200,160,80,0.3)' : '#e8c868',
              fontFamily: "'Cinzel', serif",
              fontSize: '1rem',
              letterSpacing: '0.08em',
              cursor: locked ? 'not-allowed' : 'pointer',
              textAlign: isDesktop ? 'left' : 'center',
              outline: 'none',
              opacity: locked ? 0.5 : 1,
              transition: 'transform 0.15s, box-shadow 0.15s',
              boxShadow: locked ? 'none' : '0 2px 20px rgba(200,140,40,0.12)',
            }}
            onPointerDown={e => { if (!locked) e.currentTarget.style.transform = 'scale(0.97)'; }}
            onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
            onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
          >
            <span style={{ fontSize: '1.1rem' }}>⚡</span>{' '}
            Smart Train
            {!locked && profile.weakestSkill && (
              <div style={{
                fontSize: '0.65rem', color: 'rgba(200,160,80,0.55)',
                marginTop: 4, letterSpacing: '0.04em',
              }}>
                {FORGE_SKILLS.has(profile.weakestSkill)
                  ? `Focus: ${profile.weakestSkill} · sentence drills`
                  : `Focus: ${profile.weakestSkill} · ${dueCount} card${dueCount !== 1 ? 's' : ''} due`
                }
              </div>
            )}
          </button>

          {/* Desktop hint */}
          {isDesktop && !locked && (
            <p style={{
              fontSize: '0.68rem',
              color: 'rgba(200,160,80,0.3)',
              fontFamily: "'Cinzel', serif",
              letterSpacing: '0.05em',
              margin: '0 0 24px',
              lineHeight: 1.6,
            }}>
              Or tap any skill on the chart<br />to focus on it directly.
            </p>
          )}

          {/* Browse Vocabulary */}
          {onBrowseVocab && (
            <button
              onClick={onBrowseVocab}
              style={{
                background: 'none', border: 'none',
                color: 'rgba(200,160,80,0.4)',
                fontFamily: "'Cinzel', serif",
                fontSize: '0.72rem',
                letterSpacing: '0.1em',
                cursor: 'pointer',
                padding: isDesktop ? '0' : '8px 16px',
                outline: 'none',
                textTransform: 'uppercase',
                transition: 'color 0.2s',
              }}
              onPointerEnter={e => { e.currentTarget.style.color = 'rgba(232,200,104,0.8)'; }}
              onPointerLeave={e => { e.currentTarget.style.color = 'rgba(200,160,80,0.4)'; }}
            >
              Browse Vocabulary
            </button>
          )}
        </div>

      </div>
    </div>
  );
}
