import React, { useState, useEffect, useRef, useMemo } from 'react';
import { computeSkillProfile } from '../utils/srs.js';

// Set to true only in dev/staging — hides teacher/student links from public production
const INSTITUTIONAL_ENABLED = true;

const SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

const SKILL_HANZI = {
  recall: '记', reading: '读', listening: '听',
  production: '说', phonetics: '音', writing: '写',
};


const SKILL_COLORS = {
  recall: '#d4a030', reading: '#34d399', listening: '#38bdf8',
  production: '#f87171', phonetics: '#a78bfa', writing: '#fb923c',
};

/* ── Radar geometry ───────────────────────────────────────── */
const CENTER = 120;
const RADIUS = 92;
const MIN_R  = RADIUS * 0.05;
const LABEL_R = RADIUS + 32;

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
  // ── Daily word goal ──
  dailyWordGoal = 20,
  setDailyWordGoal = null,
  dailyWordProgress = null, // { date, count }
  catchUpWords = 0,
  userRole, onTeacherDashboard, onJoinClass,
  devUser = false,
  // ── Weak words ──
  weakWordCount = 0,
  strugglingWordCount = 0,
  onWeakWords = null,
  // ── Quick Revise ──
  onQuickRevise = null,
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
  const pts      = dataPoints(locked ? {} : profile);
  const polyStr = pts.map(p => `${p.x},${p.y}`).join(' ');

  // Always pick the 2 weakest skills for the Smart Train focus label
  const focusSkills = useMemo(() => {
    if (locked) return [];
    return SKILLS.slice().sort((a, b) => (profile[a] || 0) - (profile[b] || 0)).slice(0, 2);
  }, [profile, locked]);

  return (
    <div style={{
      minHeight: '100dvh',
      width: '100%',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'radial-gradient(ellipse at 50% 20%, #1f1510 0%, #0e0905 60%)',
      color: '#e8c868',
      fontFamily: "'Cinzel', serif",
      paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)',
      paddingRight: 'clamp(16px, 4vw, 64px)',
      paddingBottom: 'clamp(16px, 3vw, 48px)',
      paddingLeft: 'clamp(16px, 4vw, 64px)',
      boxSizing: 'border-box',
      overflowY: 'auto',
      WebkitOverflowScrolling: 'touch',
    }}>

      {/* ── Hero ── */}
      {fontReady && (
        <h1 style={{
          fontFamily: '"Noto Serif SC", "Cinzel", serif',
          fontSize: 'clamp(2.2rem, 6vw, 4.8rem)',
          lineHeight: 1.05,
          color: '#f5d455',
          textShadow: '0 0 20px rgba(245,212,85,0.6), 0 0 40px rgba(245,212,85,0.3), 0 2px 6px rgba(0,0,0,0.9)',
          letterSpacing: '0.1em',
          fontWeight: 700,
          margin: 0,
          textAlign: 'center',
        }}>汉字侠</h1>
      )}

      <div style={{ width: 'clamp(80px, 12vw, 140px)', height: 1, background: 'rgba(200,140,40,0.2)', margin: '4px auto 4px' }} />


      {/* Daily minutes progress */}
      {(() => {
        const GOAL = goalMinutes;
        const mins = dailyProgress?.minutes || 0;
        const pct = Math.min(mins / GOAL, 1);
        const done = mins >= GOAL;
        return (
          <div style={{ marginBottom: 'clamp(6px, 1.5vw, 24px)', width: 'clamp(180px, 28vw, 280px)', textAlign: 'center' }}>
            <div style={{ fontSize: 'clamp(13px, 1.4vw, 16px)', color: done ? '#7dd87d' : 'rgba(245,220,160,0.92)', fontFamily: "'Cinzel', serif", fontWeight: 400, letterSpacing: '0.06em', marginBottom: 5 }}>
              {done ? `✓ Today's goal reached` : `Your daily training awaits.`}
            </div>
            <div style={{ height: 3, borderRadius: 99, background: 'rgba(200,160,80,0.1)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${pct * 100}%`, background: done ? '#4ade80' : 'rgba(200,160,80,0.55)', borderRadius: 99, transition: 'width 0.6s ease' }} />
            </div>
          </div>
        );
      })()}

      {/* Daily word goal progress */}
      {(() => {
        const GOAL = dailyWordGoal;
        const count = dailyWordProgress?.count || 0;
        const pct = Math.min(count / GOAL, 1);
        const done = count >= GOAL;
        return (
          <div style={{ marginBottom: 'clamp(6px, 1.5vw, 12px)', width: 'clamp(180px, 28vw, 280px)', textAlign: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 4 }}>
              <span style={{ fontSize: 'clamp(11px, 1.2vw, 13px)', color: done ? '#4ade80' : 'rgba(245,220,160,0.75)', fontFamily: "'Cinzel', serif", letterSpacing: '0.05em' }}>
                {done ? '🎯 Daily goal reached!' : `Daily: ${count}/${GOAL} words`}
              </span>
            </div>
            <div style={{ height: 3, borderRadius: 99, background: 'rgba(200,160,80,0.1)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${pct * 100}%`, background: done ? '#4ade80' : 'rgba(200,160,80,0.55)', borderRadius: 99, transition: 'width 0.6s ease' }} />
            </div>
            {/* Catch-up indicator */}
            {catchUpWords > 0 && (
              <div style={{ marginTop: 4, fontSize: 'clamp(9px, 1vw, 11px)', color: 'rgba(255,140,100,0.90)', fontFamily: "'Cinzel', serif", letterSpacing: '0.04em' }}>
                Catch up: {catchUpWords} words behind yesterday
              </div>
            )}
          </div>
        );
      })()}

      {/* Streak flame */}
      {streak?.count > 0 && (
        <div style={{ marginBottom: 'clamp(6px, 1.5vw, 12px)', width: 'clamp(180px, 28vw, 280px)', textAlign: 'center' }}>
          <div style={{ fontSize: 'clamp(14px, 1.8vw, 20px)', fontFamily: "'Cinzel', serif", letterSpacing: '0.06em', color: streak.count >= 7 ? '#f97316' : 'rgba(245,200,120,0.85)' }}>
            🔥 {streak.count}-day streak
          </div>
        </div>
      )}

      {/* ── Main body — flex-wrap gives free two-column at wide viewports ── */}
      {/* No JS breakpoint: row wraps to column automatically when viewport narrows */}
      <div style={{
        display: 'flex',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'clamp(0px, 4vw, 72px)',
        width: '100%',
        maxWidth: 1080,
      }}>

        {/* ── Interactive Radar (or placeholder if < 10 words) ── */}
        {/* clamp width: fills narrow viewports, caps at 560px on wide */}
        <div style={{
          position: 'relative',
          width: 'clamp(220px, min(72vw, 48vh), 560px)',
          flexShrink: 0,
        }}>
          {studiedWords < 10 ? (
            /* ── Placeholder: faint hex + unlock hint ── */
            <svg
              viewBox="-45 -45 330 330"
              width="100%"
              height="100%"
              style={{ overflow: 'visible', display: 'block' }}
            >
              {/* Faint hex outline */}
              <polygon points={hexPoints(1)}
                fill="none"
                stroke="rgba(200,160,80,0.15)"
                strokeWidth={1.5}
              />
              {/* Lock emoji */}
              <text x={CENTER} y={CENTER - 14}
                textAnchor="middle" dominantBaseline="middle"
                fontSize={34}
                style={{ pointerEvents: 'none' }}
              >🔓</text>
              {/* Unlock hint */}
              <text x={CENTER} y={CENTER + 24}
                textAnchor="middle" dominantBaseline="auto"
                style={{ fontFamily: "'IM Fell English', serif", fontSize: 11, fontWeight: 'bold', fill: 'rgba(245,220,160,0.90)', pointerEvents: 'none' }}
              >
                <tspan x={CENTER} dy="0">Discover 10 words</tspan>
                <tspan x={CENTER} dy="17">to reveal your skill map</tspan>
              </text>
            </svg>
          ) : (
            /* ── Full interactive radar ── */
            <svg
              viewBox="-45 -45 330 330"
              width="100%"
              height="100%"
              style={{ overflow: 'visible', display: 'block' }}
            >
              {/* Grid rings */}
              {[0.33, 0.66, 1].map(pct => (
                <polygon key={pct} points={hexPoints(pct)}
                  fill="none" stroke="rgba(200,160,80,0.08)" strokeWidth={1} />
              ))}

              {/* Axis lines */}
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
                    r={hov ? 3.5 : 1.5}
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
                    <text x={x} y={y - 5}
                      textAnchor="middle" dominantBaseline="auto"
                      style={{
                        fontFamily: "'Noto Serif SC', serif",
                        fontSize: hov ? 18 : 16,
                        fill: color,
                        opacity: locked ? 0.35 : (hov ? 1 : 0.78),
                        transition: 'opacity 0.15s',
                        pointerEvents: 'none',
                      }}
                    >{SKILL_HANZI[skill]}</text>

                    {/* Skill name */}
                    <text x={x} y={y + 8}
                      textAnchor="middle" dominantBaseline="auto"
                      style={{
                        fontFamily: "'Cinzel', serif",
                        fontSize: 9.5,
                        fill: hov ? 'rgba(245,220,160,1)' : 'rgba(245,220,160,0.88)',
                        opacity: locked ? 0.5 : 1,
                        fontWeight: 'bold',
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        transition: 'fill 0.15s',
                        pointerEvents: 'none',
                      }}
                    >{skill}</text>

                    {/* Percentage — show lock icon when no words */}
                    <text x={x} y={y + 19}
                      textAnchor="middle" dominantBaseline="auto"
                      style={{
                        fontFamily: "'Cinzel', serif",
                        fontSize: hov ? 11 : 10,
                        fill: locked ? 'rgba(140,110,60,0.5)' : (hov ? color : 'rgba(245,220,160,0.88)'),
                        fontVariantNumeric: 'tabular-nums',
                        transition: 'fill 0.15s',
                        pointerEvents: 'none',
                      }}
                    >{locked ? '—' : `${val}%`}</text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        {/* ── CTA panel ── */}
        {/* Centres when stacked (single-col), left-aligned feels right either way */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          width: 'clamp(260px, 30vw, 400px)',
          paddingTop: 2,
        }}>
          {/* Smart Train / Discover Words button — always enabled */}
          <button
            onClick={onSmartTrain}
            style={{
              width: '100%',
              padding: 'clamp(10px, 1.4vw, 22px) clamp(14px, 2vw, 28px)',
              marginBottom: 'clamp(6px, 1.2vw, 18px)',
              borderRadius: 12,
              border: '1px solid rgba(200,140,40,0.4)',
              background: 'linear-gradient(135deg, #2d1a06, #1a0d03)',
              color: '#e8c868',
              fontFamily: "'Cinzel', serif",
              fontSize: 'clamp(15px, 1.6vw, 22px)',
              letterSpacing: '0.07em',
              cursor: 'pointer',
              textAlign: 'center',
              outline: 'none',
              transition: 'transform 0.15s, box-shadow 0.15s',
              boxShadow: '0 2px 20px rgba(200,140,40,0.12)',
            }}
            onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.97)'; }}
            onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
            onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
          >
            {noWords ? (
              <>
                <span style={{ fontSize: '1.15em' }}>🔍</span>{' '}
                Discover Words
                <div style={{ fontSize: 'clamp(11px, 1.1vw, 14px)', color: 'rgba(245,220,160,0.90)', fontWeight: 400, marginTop: 5, letterSpacing: '0.04em', fontFamily: "'Cinzel', serif" }}>
                  Start here — learn your first words
                </div>
              </>
            ) : (
              <>
                <span style={{ fontSize: '1.15em' }}>⚡</span>{' '}
                Smart Train
                {focusSkills.length === 2 && (
                  <div style={{ fontSize: 'clamp(11px, 1.1vw, 14px)', color: 'rgba(245,220,160,0.90)', fontWeight: 400, marginTop: 5, letterSpacing: '0.04em', fontFamily: "'Cinzel', serif" }}>
                    {`Focus: ${focusSkills[0][0].toUpperCase() + focusSkills[0].slice(1)} · ${focusSkills[1][0].toUpperCase() + focusSkills[1].slice(1)}`}
                  </div>
                )}
              </>
            )}
          </button>

          {/* Radar hint */}
          {!locked && (
            <p style={{
              fontSize: 'clamp(10px, 1vw, 12px)',
              color: 'rgba(245,220,160,0.88)',
              fontFamily: "'Cinzel', serif",
              fontWeight: 400,
              letterSpacing: '0.04em',
              margin: '0 0 clamp(6px, 1vw, 18px)',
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
                border: '1px solid rgba(200,140,40,0.28)',
                background: 'rgba(200,140,40,0.07)',
                color: 'rgba(245,220,160,0.92)',
                fontFamily: "'Cinzel', serif",
                fontSize: 'clamp(12px, 1.2vw, 15px)',
                letterSpacing: '0.1em',
                cursor: 'pointer',
                outline: 'none',
                textTransform: 'uppercase',
                transition: 'background 0.18s, border-color 0.18s, color 0.18s',
              }}
              onPointerEnter={e => {
                e.currentTarget.style.background = 'rgba(200,140,40,0.14)';
                e.currentTarget.style.borderColor = 'rgba(200,140,40,0.5)';
                e.currentTarget.style.color = 'rgba(245,220,160,1)';
              }}
              onPointerLeave={e => {
                e.currentTarget.style.background = 'rgba(200,140,40,0.07)';
                e.currentTarget.style.borderColor = 'rgba(200,140,40,0.28)';
                e.currentTarget.style.color = 'rgba(245,220,160,0.92)';
              }}
            >
              📖 Browse Vocabulary
            </button>
          )}


          {/* Streak Counter — below Browse Vocabulary */}
          {streak?.count > 0 && (
            <div style={{ marginTop: 'clamp(8px, 1vw, 14px)', textAlign: 'center' }}>
              <span style={{ fontSize: 'clamp(10px, 1vw, 12px)', color: 'rgba(245,220,160,0.88)', fontFamily: "'Cinzel', serif", fontWeight: 400, letterSpacing: '0.04em' }}>
                Streak:{' '}
              </span>
              <span style={{ fontSize: 'clamp(10px, 1vw, 12px)', color: 'rgba(240,150,70,0.92)', fontFamily: "'Cinzel', serif", fontWeight: 500, letterSpacing: '0.04em' }}>
                🔥 {streak.count} {streak.count === 1 ? 'day' : 'days'}
              </span>
            </div>
          )}

          {/* Weak Words quick-access button — shown when >= 5 weak words */}
          {onWeakWords && weakWordCount >= 5 && (
            <button
              onClick={onWeakWords}
              style={{
                width: '100%',
                marginTop: 'clamp(8px, 1vw, 14px)',
                padding: 'clamp(9px, 1.1vw, 14px) clamp(12px, 1.6vw, 20px)',
                borderRadius: 10,
                border: '1px solid rgba(200,80,60,0.35)',
                background: 'rgba(200,80,60,0.08)',
                color: 'rgba(255,180,140,0.95)',
                fontFamily: "'Cinzel', serif",
                fontSize: 'clamp(11px, 1.1vw, 13px)',
                letterSpacing: '0.07em',
                cursor: 'pointer',
                outline: 'none',
                transition: 'background 0.18s, border-color 0.18s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
              onPointerEnter={e => {
                e.currentTarget.style.background = 'rgba(200,80,60,0.18)';
                e.currentTarget.style.borderColor = 'rgba(200,80,60,0.6)';
              }}
              onPointerLeave={e => {
                e.currentTarget.style.background = 'rgba(200,80,60,0.08)';
                e.currentTarget.style.borderColor = 'rgba(200,80,60,0.35)';
              }}
            >
              <span style={{ fontSize: '0.95em' }}>⚠️</span>
              {' '}Weak Words ({weakWordCount})
            </button>
          )}

          {/* Struggling Words indicator — shown when > 0 struggling words */}
          {strugglingWordCount > 0 && (
            <div style={{
              marginTop: 'clamp(6px, 0.8vw, 10px)',
              textAlign: 'center',
              fontSize: 'clamp(10px, 0.9vw, 12px)',
              color: 'rgba(255,140,100,0.75)',
              fontFamily: "'Cinzel', serif",
              letterSpacing: '0.04em',
            }}>
              ⚠ {strugglingWordCount} struggling
            </div>
          )}

          {/* Quick Revise — rapid 5-card overdue review, no scoring */}
          {onQuickRevise && studiedWords >= 1 && (
            <button
              onClick={onQuickRevise}
              style={{
                width: '100%',
                marginTop: 'clamp(8px, 1vw, 14px)',
                padding: 'clamp(9px, 1.1vw, 14px) clamp(12px, 1.6vw, 20px)',
                borderRadius: 10,
                border: '1px solid rgba(80,180,120,0.30)',
                background: 'rgba(80,180,120,0.07)',
                color: 'rgba(140,240,170,0.90)',
                fontFamily: "'Cinzel', serif",
                fontSize: 'clamp(11px, 1.1vw, 13px)',
                letterSpacing: '0.07em',
                cursor: 'pointer',
                outline: 'none',
                transition: 'background 0.18s, border-color 0.18s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
              onPointerEnter={e => {
                e.currentTarget.style.background = 'rgba(80,180,120,0.16)';
                e.currentTarget.style.borderColor = 'rgba(80,180,120,0.55)';
              }}
              onPointerLeave={e => {
                e.currentTarget.style.background = 'rgba(80,180,120,0.07)';
                e.currentTarget.style.borderColor = 'rgba(80,180,120,0.30)';
              }}
            >
              <span style={{ fontSize: '0.95em' }}>🔄</span>
              {' '}Quick Revise
            </button>
          )}
        </div>

      </div>
    </div>
  );
}
