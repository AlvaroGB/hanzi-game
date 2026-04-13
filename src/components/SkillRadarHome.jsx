import React, { useState, useEffect, useRef, useMemo } from 'react';
import { computeSkillProfile } from '../utils/srs.js';
import { t, getSkillLabel } from '../utils/i18n.js';

// Set to true only in dev/staging — hides teacher/student links from public production
const INSTITUTIONAL_ENABLED = true;

const SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

const SKILL_HANZI = {
  recall: '记', reading: '读', listening: '听',
  production: '用', phonetics: '发', writing: '写',
};

const SKILL_LABELS = {
  recall: 'Recall',
  reading: 'Read',
  listening: 'Listen',
  production: 'Use',
  phonetics: 'Pronounce',
  writing: 'Write',
};


const SKILL_COLORS = {
  recall: '#d4a030', reading: '#34d399', listening: '#38bdf8',
  production: '#f87171', phonetics: '#a78bfa', writing: '#fb923c',
};
const UI_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const DISPLAY_FONT = '"Cinzel", serif';
const BODY = '#eadfc4';
const MUTED = '#ceb992';
const SOFT = '#b99d73';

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
  userRole, onTeacherDashboard, onJoinClass,
  accessLabel = 'Free',
  hasPaidAccess = false,
  hasTeacherAccess = false,
  smartTrainingGate = null,
  onOpenPricing = null,
  devUser = false,
  uiLanguage = 'en',
}) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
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
  const dailySessionsLeft = Number.isFinite(smartTrainingGate?.remaining) ? smartTrainingGate.remaining : null;
  const pricingTitle = tt('Upgrade');
  const pricingBody = hasPaidAccess
    ? null
    : dailySessionsLeft === 0
      ? tt('Your free daily session is spent. Upgrade to keep training today.')
      : tt('Free includes 1 Smart Training a day. Radar free practice is part of Pro.');
  const pricingButtonLabel = tt('See Plans');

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
      fontFamily: UI_FONT,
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
        const headline = noWords
          ? tt('Start with your first 10 words')
          : done
            ? tt("Today's goal reached")
            : tt('Your study awaits');
        return (
          <div style={{ marginBottom: 'clamp(6px, 1.5vw, 24px)', width: 'clamp(180px, 28vw, 280px)', textAlign: 'center' }}>
            <div style={{ fontSize: 'clamp(14px, 1.4vw, 17px)', color: done ? '#8ae38a' : BODY, fontFamily: UI_FONT, fontWeight: 600, letterSpacing: '0.01em', marginBottom: 6 }}>
              {headline}
            </div>
            <div style={{ height: 3, borderRadius: 99, background: 'rgba(200,160,80,0.1)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${pct * 100}%`, background: done ? '#4ade80' : 'rgba(200,160,80,0.55)', borderRadius: 99, transition: 'width 0.6s ease' }} />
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
                <tspan x={CENTER} dy="0">{tt('Study 10 words')}</tspan>
                <tspan x={CENTER} dy="17">{tt('to unlock your skill map')}</tspan>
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
                        onSmartTrain(); // routes to first session when noWords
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
                        style={{ fontFamily: UI_FONT, fontSize: 9, fill: MUTED, pointerEvents: 'none', fontWeight: 600 }}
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
                        fontFamily: UI_FONT,
                        fontSize: 11,
                        fill: hov ? '#fff2d2' : BODY,
                        opacity: locked ? 0.5 : 1,
                        fontWeight: 700,
                        transition: 'fill 0.15s',
                        pointerEvents: 'none',
                      }}
                    >{getSkillLabel(skill, uiLanguage)}</text>

                    {/* Percentage — show lock icon when no words */}
                    <text x={x} y={y + 19}
                      textAnchor="middle" dominantBaseline="auto"
                      style={{
                        fontFamily: UI_FONT,
                        fontSize: hov ? 12 : 11,
                        fill: locked ? SOFT : (hov ? color : MUTED),
                        fontVariantNumeric: 'tabular-nums',
                        fontWeight: 600,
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
              fontFamily: DISPLAY_FONT,
              fontSize: 'clamp(15px, 1.6vw, 22px)',
              letterSpacing: '0.04em',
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
                <span style={{ fontSize: '1.15em' }}>⚡</span>{' '}
                Begin Training
                <div style={{ fontSize: 'clamp(12px, 1.1vw, 14px)', color: BODY, fontWeight: 500, marginTop: 6, fontFamily: UI_FONT, letterSpacing: '0.01em' }}>
                  {tt('Start with a short guided session')}
                </div>
              </>
            ) : (
              <>
                <span style={{ fontSize: '1.15em' }}>⚡</span>{' '}
                {tt('Smart Study')}
                {focusSkills.length === 2 && (
                  <div style={{ fontSize: 'clamp(12px, 1.1vw, 14px)', color: BODY, fontWeight: 500, marginTop: 6, fontFamily: UI_FONT, letterSpacing: '0.01em' }}>
                    {tt('Focus: {a} · {b}', { a: getSkillLabel(focusSkills[0], uiLanguage), b: getSkillLabel(focusSkills[1], uiLanguage) })}
                  </div>
                )}
              </>
            )}
          </button>

          {/* Radar hint */}
          {!locked && (
            <p style={{
              fontSize: 'clamp(12px, 1vw, 13px)',
              color: MUTED,
              fontFamily: UI_FONT,
              fontWeight: 500,
              margin: '0 0 clamp(6px, 1vw, 18px)',
              textAlign: 'center',
              lineHeight: 1.5,
            }}>
              {tt('or tap a skill on the chart to focus there')}
            </p>
          )}

          {noWords && (
            <p style={{
              fontSize: 'clamp(12px, 1vw, 13px)',
              color: MUTED,
              fontFamily: UI_FONT,
              fontWeight: 500,
              margin: '0 0 clamp(10px, 1vw, 18px)',
              textAlign: 'center',
              lineHeight: 1.5,
              maxWidth: 280,
            }}>
              {tt('You will meet a few core HSK 1 words first, then the rest of the app opens up naturally.')}
            </p>
          )}

          {/* Browse Mind Map */}
          {onBrowseVocab && (
            <button
              onClick={onBrowseVocab}
              style={{
                width: '100%',
                padding: 'clamp(10px, 1.2vw, 16px) clamp(14px, 1.8vw, 22px)',
                borderRadius: 10,
                border: '1px solid rgba(200,140,40,0.28)',
                background: 'rgba(200,140,40,0.07)',
                color: BODY,
                fontFamily: DISPLAY_FONT,
                fontSize: 'clamp(14px, 1.35vw, 18px)',
                letterSpacing: '0.04em',
                cursor: 'pointer',
                outline: 'none',
                transition: 'background 0.18s, border-color 0.18s, color 0.18s',
                fontWeight: 700,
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
              {`🧠 ${tt('Browse Mind Map')}`}
            </button>
          )}

          {userRole === 'teacher' && hasTeacherAccess && onTeacherDashboard && (
            <button
              onClick={onTeacherDashboard}
              style={{
                width: '100%',
                marginTop: 'clamp(8px, 1vw, 12px)',
                padding: 'clamp(10px, 1.2vw, 16px) clamp(14px, 1.8vw, 22px)',
                borderRadius: 10,
                border: '1px solid rgba(232,200,104,0.30)',
                background: 'rgba(232,200,104,0.08)',
                color: '#f3dfb4',
                fontFamily: DISPLAY_FONT,
                fontSize: 'clamp(14px, 1.35vw, 18px)',
                letterSpacing: '0.04em',
                cursor: 'pointer',
                outline: 'none',
                transition: 'background 0.18s, border-color 0.18s, color 0.18s',
                fontWeight: 700,
              }}
              onPointerEnter={e => {
                e.currentTarget.style.background = 'rgba(232,200,104,0.14)';
                e.currentTarget.style.borderColor = 'rgba(232,200,104,0.50)';
                e.currentTarget.style.color = '#fff4d6';
              }}
              onPointerLeave={e => {
                e.currentTarget.style.background = 'rgba(232,200,104,0.08)';
                e.currentTarget.style.borderColor = 'rgba(232,200,104,0.30)';
                e.currentTarget.style.color = '#f3dfb4';
              }}
            >
              {`🏫 ${tt('Teacher Dashboard')}`}
            </button>
          )}

          {onOpenPricing && (
            <div
              style={{
                width: '100%',
                marginTop: 'clamp(10px, 1.2vw, 18px)',
                marginBottom: 'clamp(10px, 1.2vw, 18px)',
                borderRadius: 18,
                padding: '16px 16px 14px',
                background: hasPaidAccess
                  ? 'linear-gradient(145deg, rgba(47,33,16,0.92) 0%, rgba(26,16,8,0.96) 100%)'
                  : 'linear-gradient(145deg, rgba(126,86,28,0.24) 0%, rgba(29,18,7,0.96) 100%)',
                border: hasPaidAccess
                  ? '1px solid rgba(232,200,104,0.22)'
                  : '1px solid rgba(232,200,104,0.34)',
                boxShadow: hasPaidAccess
                  ? '0 16px 36px rgba(0,0,0,0.22)'
                  : '0 18px 40px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,227,170,0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: pricingBody || (!hasPaidAccess && dailySessionsLeft !== null) ? 10 : 0 }}>
                <div>
                  <div style={{ fontFamily: DISPLAY_FONT, fontSize: 'clamp(18px, 2vw, 24px)', color: '#fff1cb', lineHeight: 1.05 }}>
                    {pricingTitle}
                  </div>
                </div>
                <div
                  style={{
                    borderRadius: 999,
                    padding: '5px 10px',
                    border: '1px solid rgba(232,200,104,0.2)',
                    color: '#f6dfaa',
                    background: 'rgba(0,0,0,0.18)',
                    fontSize: 12,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {accessLabel}
                </div>
              </div>

              {pricingBody && (
                <p
                  style={{
                    margin: 0,
                    color: BODY,
                    fontSize: 'clamp(12px, 1.1vw, 14px)',
                    lineHeight: 1.55,
                    fontWeight: 500,
                  }}
                >
                  {pricingBody}
                </p>
              )}

              {!hasPaidAccess && dailySessionsLeft !== null && (
                <div style={{ marginTop: pricingBody ? 10 : 0, color: '#f5d455', fontSize: 12, fontWeight: 700 }}>
                  {dailySessionsLeft > 0
                    ? tt('{count} free session left today', { count: dailySessionsLeft })
                    : tt('No free sessions left today')}
                </div>
              )}

              <button
                onClick={onOpenPricing}
                style={{
                  width: '100%',
                  marginTop: pricingBody || (!hasPaidAccess && dailySessionsLeft !== null) ? 12 : 10,
                  padding: '12px 14px',
                  borderRadius: 12,
                  border: hasPaidAccess
                    ? '1px solid rgba(232,200,104,0.2)'
                    : '1px solid rgba(255,227,170,0.24)',
                  background: hasPaidAccess
                    ? 'rgba(200,140,40,0.08)'
                    : 'linear-gradient(135deg, #c59a3d 0%, #8b6420 100%)',
                  color: hasPaidAccess ? '#f7dfa6' : '#1a1109',
                  fontFamily: hasPaidAccess ? UI_FONT : DISPLAY_FONT,
                  fontSize: hasPaidAccess ? '14px' : '16px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  letterSpacing: hasPaidAccess ? '0.02em' : '0.04em',
                  boxShadow: hasPaidAccess ? 'none' : '0 12px 24px rgba(197,154,61,0.22)',
                }}
              >
                {pricingButtonLabel}
              </button>
            </div>
          )}

          {/* Streak Counter — below Browse Mind Map */}
          {streak?.count > 0 && (
            <div style={{ marginTop: 'clamp(8px, 1vw, 14px)', textAlign: 'center' }}>
              <span style={{ fontSize: 'clamp(12px, 1vw, 13px)', color: MUTED, fontFamily: UI_FONT, fontWeight: 500 }}>
                Streak:{' '}
              </span>
              <span style={{ fontSize: 'clamp(12px, 1vw, 13px)', color: '#ffb25f', fontFamily: UI_FONT, fontWeight: 700 }}>
                🔥 {streak.count} {streak.count === 1 ? 'day' : 'days'}
              </span>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
