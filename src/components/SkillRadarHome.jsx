import React, { useState, useEffect, useRef, useMemo } from 'react';
import { computeSkillProfile } from '../utils/srs.js';

// Set to true only in dev/staging — hides teacher/student links from public production
const INSTITUTIONAL_ENABLED = false;

const SKILLS = ['recall', 'recognition', 'listening', 'production', 'phonetics', 'writing'];

const SKILL_HANZI = {
  recall: '记', recognition: '识', listening: '听',
  production: '说', phonetics: '音', writing: '写',
};

const FORGE_SKILLS = new Set(['production']);

const SKILL_COLORS = {
  recall: '#d4a030', recognition: '#34d399', listening: '#38bdf8',
  production: '#f87171', phonetics: '#a78bfa', writing: '#fb923c',
};

/* ── Radar geometry ───────────────────────────────────────── */
const CENTER = 120;
const RADIUS = 92;
const MIN_R  = RADIUS * 0.05;
const LABEL_R = RADIUS + 38;

function polarToXY(angleDeg, r) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CENTER + r * Math.cos(rad), y: CENTER + r * Math.sin(rad) };
}

function hexPoints(pct) {
  return SKILLS.map((_, i) => {
    const { x, y } = polarToXY((360 / 6) * i, RADIUS * pct);
    return `${x},${y}`;
  }).join(' ');
}

function dataPoints(profile) {
  return SKILLS.map((s, i) => {
    const r = Math.max((profile[s] || 0) * RADIUS, MIN_R);
    return polarToXY((360 / 6) * i, r);
  });
}

/* ── Component ────────────────────────────────────────────── */
export default function SkillRadarHome({
  srsMap, studiedWords, fontReady, streak, dailyProgress,
  onSmartTrain, onSkillTrain, onBack, onBrowseVocab,
  noWords, goalMinutes = 10,
  userRole, onTeacherDashboard, onJoinClass,
  devUser = false,
}) {
  const [mounted,      setMounted]      = useState(false);
  const [hoveredSkill, setHoveredSkill] = useState(null);
  const [lockedMsg,    setLockedMsg]    = useState(null); // skill name that was tapped while locked
  const lockedMsgTimer                  = useRef(null);

  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);

  // Clear stale lock-tap message on unmount
  useEffect(() => () => clearTimeout(lockedMsgTimer.current), []);

  const showLockedFeedback = (skill) => {
    setLockedMsg(skill);
    clearTimeout(lockedMsgTimer.current);
    lockedMsgTimer.current = setTimeout(() => setLockedMsg(null), 2200);
  };

  const profile  = useMemo(() => computeSkillProfile(srsMap), [srsMap]);
  const locked   = studiedWords < 1;  // unlocks with first word
  const radarReady = studiedWords >= 10; // radar visualization unlocks at 10 words
  const canForge = studiedWords >= 50;
  const pts      = dataPoints(locked ? {} : profile);
  const polyStr = pts.map(p => `${p.x},${p.y}`).join(' ');

  // Always pick the 2 weakest skills for the Smart Train focus label
  const focusSkills = useMemo(() => {
    if (locked) return [];
    return SKILLS.slice().sort((a, b) => (profile[a] || 0) - (profile[b] || 0)).slice(0, 2);
  }, [profile, locked]);

  return (
    <div style={{
      height: '100dvh',
      width: '100%',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'flex-start',
      background: 'radial-gradient(ellipse at 50% 20%, #2a1e10 0%, #18100a 60%)',
      color: '#e8c868',
      fontFamily: "'Cinzel', serif",
      paddingTop: 'calc(env(safe-area-inset-top, 0px) + 24px)',
      paddingBottom: 'clamp(56px, 8vh, 90px)',
      paddingLeft: 'clamp(12px, 3vw, 64px)',
      paddingRight: 'clamp(12px, 3vw, 64px)',
      boxSizing: 'border-box',
      overflow: 'hidden',
    }}>

      {/* ── Hero ── */}
      {fontReady && (
        <h1 style={{
          fontFamily: '"Cinzel", serif',
          fontSize: 'clamp(2.8rem, 7vw, 6.5rem)',
          lineHeight: 1.05,
          color: '#f5d455',
          textShadow: '0 0 24px rgba(240,190,40,1.0), 0 0 52px rgba(240,190,40,0.55), 0 2px 6px rgba(0,0,0,0.9)',
          letterSpacing: '0.1em',
          fontWeight: 700,
          margin: 0,
          textAlign: 'center',
        }}>汉字侠</h1>
      )}

      <div style={{ width: 'clamp(80px, 12vw, 140px)', height: 1, background: 'rgba(220,175,60,0.45)', margin: '4px auto 4px' }} />


      {/* Daily minutes progress */}
      {(() => {
        const GOAL = goalMinutes;
        const mins = dailyProgress?.minutes || 0;
        const pct = Math.min(mins / GOAL, 1);
        const done = mins >= GOAL;
        return (
          <div style={{ marginBottom: 'clamp(6px, 1.5vw, 16px)', width: 'clamp(180px, 28vw, 280px)', textAlign: 'center' }}>
            <div style={{ fontSize: 'clamp(11px, 1.1vw, 13px)', color: done ? '#7dd87d' : 'rgba(230,195,110,0.88)', fontFamily: "'Cinzel', serif", letterSpacing: '0.05em', marginBottom: 5 }}>
              {done ? `✓ Today's goal reached` : `Your daily training awaits.`}
            </div>
            <div style={{ height: 3, borderRadius: 99, background: 'rgba(200,160,80,0.18)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${pct * 100}%`, background: done ? '#4ade80' : 'rgba(230,185,60,0.90)', borderRadius: 99, transition: 'width 0.6s ease' }} />
            </div>
          </div>
        );
      })()}

      {/* ── Main body — flex-wrap gives free two-column at wide viewports ── */}
      {/* No JS breakpoint: row wraps to column automatically when viewport narrows */}
      <div style={{
        display: 'flex',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'clamp(0px, 5vw, 112px)',
        width: '100%',
        maxWidth: 1400,
      }}>

        {/* ── Radar or Placeholder ── */}
        {/* clamp width: fills narrow viewports, grows to 700px on wide */}
        <div style={{
          position: 'relative',
          width: 'clamp(260px, min(84vw, 62vh), 700px)',
          flexShrink: 0,
        }}>
          {radarReady ? (
            /* ── Interactive Radar (10+ words) ── */
            <svg
              viewBox="-45 -45 330 330"
              width="100%"
              height="100%"
              style={{ overflow: 'visible', display: 'block' }}
            >
              {/* Grid rings */}
              {[0.33, 0.66, 1].map(pct => (
                <polygon key={pct} points={hexPoints(pct)}
                  fill="none" stroke="rgba(200,160,80,0.30)" strokeWidth={1} />
              ))}

              {/* Axis lines */}
              {SKILLS.map((skill, i) => {
                const { x, y } = polarToXY((360 / 6) * i, RADIUS);
                const hov = hoveredSkill === skill;
                return (
                  <line key={i} x1={CENTER} y1={CENTER} x2={x} y2={y}
                    stroke={hov ? SKILL_COLORS[skill] : 'rgba(200,160,80,0.28)'}
                    strokeWidth={hov ? 2 : 1}
                    style={{ transition: 'stroke 0.15s' }}
                  />
                );
              })}

              {/* Data polygon */}
              <polygon points={polyStr}
                fill="rgba(200,160,80,0.22)"
                stroke="rgba(200,160,80,1.0)"
                strokeWidth={2}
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
                    r={hov ? 4 : 2.5}
                    fill={hov ? SKILL_COLORS[skill] : '#f5d060'}
                    style={{
                      opacity: mounted ? 1 : 0,
                      transition: `opacity 0.5s ease ${0.5 + i * 0.05}s, fill 0.15s`,
                    }}
                  />
                );
              })}

              {/* ── Interactive skill labels ── */}
              {SKILLS.map((skill, i) => {
                const angle    = (360 / 6) * i;
                const { x, y } = polarToXY(angle, LABEL_R);
                const val      = locked ? 0 : Math.round((profile[skill] || 0) * 100);
                const hov      = hoveredSkill === skill;
                const color    = SKILL_COLORS[skill];
                const isLockedMsg = lockedMsg === skill;

                return (
                  <g key={skill}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      if (locked) {
                        showLockedFeedback(skill);
                        onSmartTrain(); // routes to discovery when noWords
                      } else {
                        onSkillTrain(skill);
                      }
                    }}
                    onPointerEnter={() => !locked && setHoveredSkill(skill)}
                    onPointerLeave={() => setHoveredSkill(null)}
                  >
                    {/* Hit area — wider to accommodate full skill names */}
                    <rect x={x - 46} y={y - 22} width={92} height={60}
                      fill="transparent" style={{ pointerEvents: 'all' }} />

                    {/* Locked-tap feedback bubble */}
                    {isLockedMsg && (
                      <rect x={x - 52} y={y - 26} width={104} height={22}
                        rx={5}
                        fill="rgba(40,25,10,0.9)"
                        stroke="rgba(200,160,80,0.3)"
                        strokeWidth={0.7}
                      />
                    )}
                    {isLockedMsg && (
                      <text x={x} y={y - 18}
                        textAnchor="middle" dominantBaseline="auto"
                        style={{ fontFamily: "'Cinzel', serif", fontSize: 8, fill: 'rgba(200,160,80,0.75)', pointerEvents: 'none', letterSpacing: '0.03em' }}
                      >Add words first</text>
                    )}

                    {/* Hover highlight */}
                    {hov && !locked && (
                      <rect x={x - 46} y={y - 28} width={92} height={56}
                        rx={7}
                        fill={`${color}12`}
                        stroke={`${color}50`}
                        strokeWidth={0.8}
                      />
                    )}

                    {/* Hanzi */}
                    <text x={x} y={y - 4}
                      textAnchor="middle" dominantBaseline="auto"
                      style={{
                        fontFamily: "'Noto Serif SC', serif",
                        fontSize: hov ? 18 : 15,
                        fill: hov ? '#fff' : color,
                        opacity: locked ? 0.35 : (hov ? 1 : 0.95),
                        transition: 'opacity 0.15s, fill 0.15s',
                        pointerEvents: 'none',
                      }}
                    >{SKILL_HANZI[skill]}</text>

                    {/* Skill name */}
                    <text x={x} y={y + 9}
                      textAnchor="middle" dominantBaseline="auto"
                      style={{
                        fontFamily: "'Cinzel', serif",
                        fontSize: 8.5,
                        fill: hov ? 'rgba(232,200,104,1.0)' : 'rgba(200,160,80,0.85)',
                        opacity: locked ? 0.65 : 1,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        transition: 'fill 0.15s',
                        pointerEvents: 'none',
                      }}
                    >{skill}</text>

                    {/* Percentage */}
                    <text x={x} y={y + 19}
                      textAnchor="middle" dominantBaseline="auto"
                      style={{
                        fontFamily: "'Cinzel', serif",
                        fontSize: hov ? 10 : 9,
                        fill: locked ? 'rgba(140,110,60,0.35)' : (hov ? color : 'rgba(232,200,104,0.90)'),
                        transition: 'fill 0.15s',
                        pointerEvents: 'none',
                      }}
                    >{locked ? '—' : `${val}%`}</text>
                  </g>
                );
              })}
            </svg>
          ) : (
            /* ── Locked Placeholder (< 10 words) ── */
            <svg
              viewBox="-45 -45 330 330"
              width="100%"
              height="100%"
              style={{ overflow: 'visible', display: 'block' }}
            >
              {/* Faint dashed grid rings */}
              {[0.33, 0.66, 1].map(pct => (
                <polygon key={pct} points={hexPoints(pct)}
                  fill="none"
                  stroke="rgba(200,160,80,0.09)"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                />
              ))}

              {/* Faint axis lines */}
              {SKILLS.map((_, i) => {
                const { x, y } = polarToXY((360 / 6) * i, RADIUS);
                return (
                  <line key={i} x1={CENTER} y1={CENTER} x2={x} y2={y}
                    stroke="rgba(200,160,80,0.05)" strokeWidth={1} />
                );
              })}

              {/* Lock icon */}
              <text
                x={CENTER} y={CENTER - 10}
                textAnchor="middle"
                dominantBaseline="auto"
                style={{ fontSize: 24, fill: 'rgba(200,160,80,0.5)' }}
              >🔓</text>

              {/* Unlock message */}
              <text x={CENTER} y={CENTER + 18}
                textAnchor="middle" dominantBaseline="auto"
                style={{ fontFamily: "'Cinzel', serif", fontSize: 10.5, fill: 'rgba(200,160,80,0.6)', letterSpacing: '0.04em' }}
              >Your skill map unlocks</text>
              <text x={CENTER} y={CENTER + 33}
                textAnchor="middle" dominantBaseline="auto"
                style={{ fontFamily: "'Cinzel', serif", fontSize: 10.5, fill: 'rgba(200,160,80,0.6)', letterSpacing: '0.04em' }}
              >at 10 words</text>

              {/* Progress counter when 1–9 words studied */}
              {studiedWords > 0 && (
                <text x={CENTER} y={CENTER + 52}
                  textAnchor="middle" dominantBaseline="auto"
                  style={{ fontFamily: "'Cinzel', serif", fontSize: 9, fill: 'rgba(200,160,80,0.38)', letterSpacing: '0.06em' }}
                >{studiedWords} / 10</text>
              )}
            </svg>
          )}
        </div>

        {/* ── CTA panel ── */}
        {/* Centres when stacked (single-col), left-aligned feels right either way */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          width: 'clamp(260px, 34vw, 520px)',
          paddingTop: 8,
        }}>
          {/* Smart Train / Discover Words / Continue Exploring button — always enabled */}
          <button
            onClick={onSmartTrain}
            style={{
              width: '100%',
              padding: 'clamp(14px, 1.6vw, 22px) clamp(18px, 2.2vw, 28px)',
              marginBottom: 'clamp(10px, 1.5vw, 18px)',
              borderRadius: 12,
              border: '1.5px solid rgba(230,175,50,0.70)',
              background: 'linear-gradient(135deg, #3d2408, #261508)',
              color: '#f5d455',
              fontFamily: "'Cinzel', serif",
              fontSize: 'clamp(15px, 1.8vw, 28px)',
              letterSpacing: '0.07em',
              cursor: 'pointer',
              textAlign: 'center',
              outline: 'none',
              transition: 'transform 0.15s, box-shadow 0.15s',
              boxShadow: '0 2px 28px rgba(230,175,40,0.28), 0 0 0 1px rgba(200,140,30,0.15)',
            }}
            onPointerEnter={e => {
              e.currentTarget.style.background = 'linear-gradient(135deg, #4e2e0a, #311c08)';
              e.currentTarget.style.borderColor = 'rgba(240,190,60,0.90)';
              e.currentTarget.style.boxShadow = '0 4px 36px rgba(230,175,40,0.40), 0 0 0 1px rgba(210,155,40,0.22)';
              e.currentTarget.style.color = '#fde97a';
            }}
            onPointerLeave={e => {
              e.currentTarget.style.background = 'linear-gradient(135deg, #3d2408, #261508)';
              e.currentTarget.style.borderColor = 'rgba(230,175,50,0.70)';
              e.currentTarget.style.boxShadow = '0 2px 28px rgba(230,175,40,0.28), 0 0 0 1px rgba(200,140,30,0.15)';
              e.currentTarget.style.color = '#f5d455';
              e.currentTarget.style.transform = 'scale(1)';
            }}
            onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.97)'; }}
            onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
          >
            {noWords ? (
              <>
                <span style={{ fontSize: '1.15em' }}>🔍</span>{' '}
                {locked ? 'Discover Words' : 'Continue Exploring'}
                <div style={{ fontSize: 'clamp(11px, 1.1vw, 14px)', color: 'rgba(230,195,110,0.82)', marginTop: 5, letterSpacing: '0.03em', fontFamily: "'Cinzel', serif" }}>
                  {locked ? 'Start here — learn your first words' : `${studiedWords} word${studiedWords === 1 ? '' : 's'} so far — discover more`}
                </div>
              </>
            ) : (
              <>
                <span style={{ fontSize: '1.15em' }}>⚡</span>{' '}
                Smart Train
                {focusSkills.length === 2 && (
                  <div style={{ fontSize: 'clamp(11px, 1.1vw, 14px)', color: 'rgba(230,195,110,0.82)', marginTop: 5, letterSpacing: '0.03em', fontFamily: "'Cinzel', serif" }}>
                    {`Focus: ${focusSkills[0][0].toUpperCase() + focusSkills[0].slice(1)} · ${focusSkills[1][0].toUpperCase() + focusSkills[1].slice(1)}`}
                  </div>
                )}
              </>
            )}
          </button>

          {/* Next milestone — only shown when radar is active */}
          {!locked && !canForge && radarReady && (
            <p style={{
              fontSize: 'clamp(11px, 1.05vw, 13px)',
              color: 'rgba(220,185,100,0.75)',
              fontFamily: "'Cinzel', serif",
              letterSpacing: '0.03em',
              margin: '0 0 clamp(10px, 1.4vw, 18px)',
              lineHeight: 1.5,
              textAlign: 'center',
            }}>
              {50 - studiedWords} more word{50 - studiedWords === 1 ? '' : 's'} to unlock sentence drills
            </p>
          )}


          {/* Radar hint — only shown when radar is active */}
          {!locked && radarReady && (
            <p style={{
              fontSize: 'clamp(10px, 1vw, 12px)',
              color: 'rgba(220,185,100,0.65)',
              fontFamily: "'Cinzel', serif",
              letterSpacing: '0.04em',
              margin: '0 0 clamp(10px, 1.4vw, 18px)',
              textAlign: 'center',
              lineHeight: 1.5,
            }}>
              or tap a skill on the chart to focus there
            </p>
          )}

          {/* Browse Vocabulary */}
          {onBrowseVocab && (
            <button
              onClick={onBrowseVocab}
              style={{
                width: '100%',
                padding: 'clamp(10px, 1.2vw, 16px) clamp(14px, 1.8vw, 22px)',
                borderRadius: 10,
                border: '1px solid rgba(210,155,50,0.55)',
                background: 'rgba(200,140,40,0.12)',
                color: 'rgba(240,210,110,0.95)',
                fontFamily: "'Cinzel', serif",
                fontSize: 'clamp(12px, 1.3vw, 18px)',
                letterSpacing: '0.1em',
                cursor: 'pointer',
                outline: 'none',
                textTransform: 'uppercase',
                transition: 'background 0.18s, border-color 0.18s, color 0.18s',
              }}
              onPointerEnter={e => {
                e.currentTarget.style.background = 'rgba(200,140,40,0.22)';
                e.currentTarget.style.borderColor = 'rgba(230,175,60,0.80)';
                e.currentTarget.style.color = '#fff';
              }}
              onPointerLeave={e => {
                e.currentTarget.style.background = 'rgba(200,140,40,0.12)';
                e.currentTarget.style.borderColor = 'rgba(210,155,50,0.55)';
                e.currentTarget.style.color = 'rgba(240,210,110,0.95)';
              }}
            >
              📖 Browse Vocabulary
            </button>
          )}

          {/* ── Role-gated institutional links ── */}
          {(INSTITUTIONAL_ENABLED || devUser) && userRole === 'student' && onJoinClass && (
            <button
              onClick={onJoinClass}
              style={{
                marginTop: 'clamp(10px, 1.2vw, 16px)',
                background: 'none',
                border: 'none',
                color: 'rgba(200,160,80,0.38)',
                fontFamily: "'Cinzel', serif",
                fontSize: 'clamp(10px, 1vw, 12px)',
                letterSpacing: '0.08em',
                cursor: 'pointer',
                padding: '4px 0',
                transition: 'color 0.15s',
              }}
              onPointerEnter={e => { e.currentTarget.style.color = 'rgba(200,160,80,0.7)'; }}
              onPointerLeave={e => { e.currentTarget.style.color = 'rgba(200,160,80,0.38)'; }}
            >
              {userRole === 'student' ? 'My Class' : 'Join a Class'}
            </button>
          )}

          {/* Streak Counter — below Browse Vocabulary */}
          {streak?.count > 0 && (
            <div style={{ marginTop: 'clamp(8px, 1vw, 14px)', textAlign: 'center' }}>
              <span style={{ fontSize: 'clamp(11px, 1.05vw, 13px)', color: 'rgba(220,185,100,0.90)', fontFamily: "'Cinzel', serif", letterSpacing: '0.04em' }}>
                Streak:{' '}
              </span>
              <span style={{ fontSize: 'clamp(11px, 1.05vw, 13px)', color: 'rgba(255,160,60,1.0)', fontFamily: "'Cinzel', serif", letterSpacing: '0.04em' }}>
                🔥 {streak.count} {streak.count === 1 ? 'day' : 'days'}
              </span>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
