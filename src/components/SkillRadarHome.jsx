import React, { useState, useEffect, useRef, useMemo } from 'react';
import { computeSkillProfile, getDisplayMastery } from '../utils/srs.js';
import { ALL_VOCAB } from '../constants/vocabData.js';
import { t, getSkillLabel } from '../utils/i18n.js';
import SlotCounter from './SlotCounter.jsx';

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
const HSK_1_TOTAL = ALL_VOCAB.filter((word) => word.hsk === 1).length;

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
  onSmartTrain, onSkillTrain, onBack, onBrowseVocab, onOpenProgress,
  noWords, goalMinutes = 10,
  userRole, onTeacherDashboard, onJoinClass,
  accessCapabilities = null,
  accessLabel = 'Free',
  hasPaidAccess = false,
  hasGiftAccess = false,
  hasTeacherAccess = false,
  firstSmartTrainingCompleted = false,
  smartTrainingGate = null,
  onOpenPricing = null,
  onSupportDeveloper = null,
  devUser = false,
  uiLanguage = 'en',
}) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
  const isTeacherHome = userRole === 'teacher';
  const resolvedAccess = accessCapabilities || {
    accessLabel,
    hasPaidAccess,
    hasGiftAccess,
    hasTeacherAccess,
    smartTrainingGate,
    skillMapUnlocked: firstSmartTrainingCompleted || isTeacherHome,
    showSupportDeveloper: studiedWords >= 10 && hasGiftAccess,
  };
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
  const unlockedMeaningCount = Number.isFinite(studiedWords)
    ? studiedWords
    : Object.values(srsMap || {}).filter((entry) => (entry?.lastSeen || 0) > 0).length;
  const masteredMeaningCount = useMemo(() => (
    Object.values(srsMap || {}).reduce((count, entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry) || (entry.lastSeen || 0) <= 0) return count;
      return count + (getDisplayMastery(entry) >= 4 ? 1 : 0);
    }, 0)
  ), [srsMap]);
  const hsk1UnlockedCount = useMemo(() => (
    ALL_VOCAB.reduce((count, word) => count + (word.hsk === 1 && (srsMap[word.id]?.lastSeen || 0) > 0 ? 1 : 0), 0)
  ), [srsMap]);
  const hsk1RemainingCount = Math.max(HSK_1_TOTAL - hsk1UnlockedCount, 0);
  const isMobileViewport = typeof window !== 'undefined' ? window.innerWidth < 640 : false;
  const radarLabelRadius = isMobileViewport ? LABEL_R + 2 : LABEL_R;
  const displayedProfile = useMemo(
    () => (isTeacherHome ? Object.fromEntries(SKILLS.map((skill) => [skill, 1])) : profile),
    [isTeacherHome, profile]
  );
  const skillMapUnlocked = resolvedAccess.skillMapUnlocked;
  const locked   = !skillMapUnlocked;  // unlocks after the first completed training session
  const pts      = dataPoints(locked ? {} : displayedProfile);
  const polyStr = pts.map(p => `${p.x},${p.y}`).join(' ');

  // Always pick the 2 weakest skills for the Smart Train focus label
  const focusSkills = useMemo(() => {
    if (locked) return [];
    return SKILLS.slice().sort((a, b) => (displayedProfile[a] || 0) - (displayedProfile[b] || 0)).slice(0, 2);
  }, [displayedProfile, locked]);
  const dailySessionsLeft = Number.isFinite(resolvedAccess.smartTrainingGate?.remaining) ? resolvedAccess.smartTrainingGate.remaining : null;
  const smartTrainLocked = !noWords && !resolvedAccess.hasPaidAccess && dailySessionsLeft === 0;
  const smartTrainBlocked = !isTeacherHome && smartTrainLocked;
  const pricingTitle = tt('Upgrade');
  const pricingBody = resolvedAccess.hasPaidAccess
    ? null
    : dailySessionsLeft === 0
      ? tt('Your free Smart Session is spent. Upgrade to keep going today.')
      : tt('Free includes 1 Smart Session a day. Radar free practice is part of Pro.');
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
        if (isTeacherHome) {
          return (
            <div style={{ marginBottom: 'clamp(6px, 1.5vw, 24px)', width: 'clamp(220px, 30vw, 340px)', textAlign: 'center' }}>
              <div style={{ fontSize: 'clamp(14px, 1.4vw, 17px)', color: BODY, fontFamily: UI_FONT, fontWeight: 600, letterSpacing: '0.01em', marginBottom: 6 }}>
                {tt('Class progress at a glance')}
              </div>
              <div style={{ height: 3, borderRadius: 99, background: 'rgba(200,160,80,0.1)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: '100%', background: 'rgba(200,160,80,0.55)', borderRadius: 99 }} />
              </div>
              <div style={{ fontSize: 'clamp(12px, 1vw, 13px)', color: MUTED, fontFamily: UI_FONT, fontWeight: 500, marginTop: 8, lineHeight: 1.45 }}>
                {tt('Open the dashboard to review activity, weak skills, and class trends.')}
              </div>
            </div>
          );
        }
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

      {!isTeacherHome && unlockedMeaningCount > 0 && (
        <div
          style={{
            width: 'min(100%, 560px)',
            marginBottom: 'clamp(14px, 2vw, 26px)',
            padding: '14px 16px',
            borderRadius: 18,
            background: 'linear-gradient(145deg, rgba(46,30,18,0.92) 0%, rgba(20,13,9,0.96) 100%)',
            border: '1px solid rgba(200,160,80,0.18)',
            boxShadow: '0 12px 32px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,227,170,0.04)',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
            }}
          >
            <div style={{ minWidth: 154 }}>
              <div
                style={{
                  fontSize: '11px',
                  color: 'rgba(220,190,130,0.72)',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  marginBottom: 6,
                }}
              >
                {tt('Meanings unlocked')}
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 8,
                  color: '#f6dfaa',
                  textShadow: '0 0 18px rgba(245,212,85,0.18)',
                }}
              >
                <span style={{ fontFamily: DISPLAY_FONT, fontSize: 'clamp(26px, 4vw, 38px)', lineHeight: 1 }}>
                  <SlotCounter target={unlockedMeaningCount} duration={1450} />
                </span>
              </div>
            </div>

            <p
              style={{
                flex: '1 1 240px',
                margin: 0,
                color: 'rgba(234,223,196,0.82)',
                fontSize: 'clamp(12px, 1.05vw, 13px)',
                lineHeight: 1.55,
                fontWeight: 500,
              }}
            >
              {tt('The radar tracks your balance inside these unlocked meanings, not your overall Chinese progress.')}
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              marginTop: 12,
            }}
          >
            <div
              style={{
                borderRadius: 999,
                padding: '7px 11px',
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(200,160,80,0.12)',
                color: '#d8c29f',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              {hsk1RemainingCount > 0
                ? tt('{count} left to finish HSK 1', { count: hsk1RemainingCount })
                : tt('HSK 1 complete')}
            </div>

            {masteredMeaningCount >= 20 && (
              <div
                style={{
                  borderRadius: 999,
                  padding: '7px 11px',
                  background: 'rgba(96,165,250,0.08)',
                  border: '1px solid rgba(96,165,250,0.18)',
                  color: '#dbeafe',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {tt('Mastered')} · {masteredMeaningCount}
              </div>
            )}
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
          {locked ? (
            /* ── Locked preview: show the radar shape in a muted state ── */
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
              <svg
                viewBox="-45 -45 330 330"
                width="100%"
                height="100%"
                style={{ overflow: 'visible', display: 'block' }}
              >
                {[0.33, 0.66, 1].map(pct => (
                  <polygon
                    key={pct}
                    points={hexPoints(pct)}
                    fill="none"
                    stroke="rgba(200,160,80,0.08)"
                    strokeWidth={1}
                  />
                ))}

                {SKILLS.map((skill, i) => {
                  const { x, y } = polarToXY((360 / 6) * i, RADIUS);
                  return (
                    <line
                      key={skill}
                      x1={CENTER}
                      y1={CENTER}
                      x2={x}
                      y2={y}
                      stroke="rgba(200,160,80,0.07)"
                      strokeWidth={1}
                    />
                  );
                })}

                <polygon
                  points={hexPoints(0.46)}
                  fill="rgba(200,160,80,0.08)"
                  stroke="rgba(200,160,80,0.20)"
                  strokeWidth={1.2}
                  strokeLinejoin="round"
                />

                {SKILLS.map((skill, i) => {
                  const angle = (360 / 6) * i;
                  const { x, y } = polarToXY(angle, LABEL_R + 4);
                  return (
                    <g key={skill} style={{ cursor: 'pointer' }} onClick={() => onSmartTrain()}>
                      <rect x={x - 52} y={y - 24} width={104} height={64} fill="transparent" style={{ pointerEvents: 'all' }} />
                      <text
                        x={x}
                        y={y - 6}
                        textAnchor="middle"
                        dominantBaseline="auto"
                        style={{
                          fontFamily: "'Noto Serif SC', serif",
                          fontSize: 16,
                          fill: SKILL_COLORS[skill],
                          opacity: 0.5,
                          pointerEvents: 'none',
                        }}
                      >{SKILL_HANZI[skill]}</text>
                      <text
                        x={x}
                        y={y + 10}
                        textAnchor="middle"
                        dominantBaseline="auto"
                        style={{
                          fontFamily: UI_FONT,
                          fontSize: 11,
                          fill: BODY,
                          opacity: 0.7,
                          fontWeight: 700,
                          pointerEvents: 'none',
                        }}
                      >{getSkillLabel(skill, uiLanguage)}</text>
                      <text
                        x={x}
                        y={y + 23}
                        textAnchor="middle"
                        dominantBaseline="auto"
                        style={{
                          fontFamily: UI_FONT,
                          fontSize: 11,
                          fill: SOFT,
                          opacity: 0.75,
                          fontWeight: 600,
                          pointerEvents: 'none',
                        }}
                      >—</text>
                    </g>
                  );
                })}

                <text
                  x={CENTER}
                  y={CENTER + 2}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={26}
                  style={{ pointerEvents: 'none', opacity: 0.88 }}
                >🔒</text>
              </svg>

              <div
                style={{
                  textAlign: 'center',
                  maxWidth: 250,
                  padding: '10px 14px',
                  borderRadius: 14,
                  background: 'rgba(200,160,80,0.06)',
                  border: '1px solid rgba(200,160,80,0.14)',
                }}
              >
                <div style={{ fontFamily: DISPLAY_FONT, fontSize: 'clamp(15px, 1.5vw, 20px)', color: '#f0d69b', lineHeight: 1.1 }}>
                  {tt('Finish your first Smart Session')}
                </div>
                <div style={{ marginTop: 5, fontFamily: UI_FONT, fontSize: 'clamp(11px, 1vw, 13px)', color: 'rgba(234,223,196,0.82)', lineHeight: 1.45 }}>
                  {tt('to unlock your skill map')}
                </div>
              </div>
            </div>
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
                const { x, y } = polarToXY(angle, radarLabelRadius);
                const val      = isTeacherHome ? 100 : locked ? 0 : Math.round((displayedProfile[skill] || 0) * 100);
                const hov      = hoveredSkill === skill;
                const color    = SKILL_COLORS[skill];
                const isLockedMsg = lockedMsg === skill;

                return (
                  <g key={skill}
                    style={{ cursor: isTeacherHome && onTeacherDashboard ? 'pointer' : 'pointer' }}
                    onClick={() => {
                      if (isTeacherHome && onTeacherDashboard) {
                        onTeacherDashboard();
                      } else if (locked) {
                        showLockedFeedback(skill);
                        onSmartTrain(); // routes to first session when noWords
                      } else {
                        onSkillTrain(skill);
                      }
                    }}
                    onPointerEnter={() => setHoveredSkill(skill)}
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
                        fontSize: isMobileViewport ? (hov ? 20 : 18) : (hov ? 18 : 16),
                        fill: color,
                        opacity: locked ? 0.35 : (hov ? 1 : isTeacherHome ? 0.92 : 0.78),
                        transition: 'opacity 0.15s',
                        pointerEvents: 'none',
                      }}
                    >{SKILL_HANZI[skill]}</text>

                    {/* Skill name */}
                    <text x={x} y={y + 8}
                      textAnchor="middle" dominantBaseline="auto"
                      style={{
                        fontFamily: UI_FONT,
                        fontSize: isMobileViewport ? 12 : 11,
                        fill: hov ? '#fff2d2' : BODY,
                        opacity: locked ? 0.5 : isTeacherHome ? 0.92 : 1,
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
                        fontSize: isMobileViewport ? (hov ? 12.5 : 11.5) : (hov ? 12 : 11),
                        fill: isTeacherHome ? (hov ? color : BODY) : locked ? SOFT : (hov ? color : MUTED),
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
            onClick={smartTrainBlocked ? undefined : isTeacherHome && onTeacherDashboard ? onTeacherDashboard : onSmartTrain}
            disabled={smartTrainBlocked}
            style={{
              width: '100%',
              padding: 'clamp(10px, 1.4vw, 22px) clamp(14px, 2vw, 28px)',
              marginBottom: 'clamp(6px, 1.2vw, 18px)',
              borderRadius: 12,
              border: smartTrainLocked ? '1px solid rgba(120,113,108,0.35)' : '1px solid rgba(200,140,40,0.4)',
              background: smartTrainLocked ? 'linear-gradient(135deg, rgba(36,31,27,0.95), rgba(24,20,18,0.96))' : 'linear-gradient(135deg, #2d1a06, #1a0d03)',
              color: smartTrainLocked ? '#a8a29e' : '#e8c868',
              fontFamily: DISPLAY_FONT,
              fontSize: 'clamp(15px, 1.6vw, 22px)',
              letterSpacing: '0.04em',
              cursor: smartTrainBlocked ? 'default' : 'pointer',
              textAlign: 'center',
              outline: 'none',
              transition: 'transform 0.15s, box-shadow 0.15s',
              boxShadow: smartTrainLocked ? '0 2px 20px rgba(0,0,0,0.12)' : '0 2px 20px rgba(200,140,40,0.12)',
              opacity: smartTrainBlocked ? 0.9 : 1,
            }}
            onPointerEnter={e => {
              if (smartTrainBlocked) {
                return;
              }
              if (smartTrainLocked) {
                e.currentTarget.style.boxShadow = '0 4px 20px rgba(0,0,0,0.18)';
                e.currentTarget.style.borderColor = 'rgba(168,162,158,0.45)';
                return;
              }
              e.currentTarget.style.boxShadow = '0 8px 28px rgba(200,140,40,0.22)';
              e.currentTarget.style.borderColor = 'rgba(232,200,104,0.62)';
            }}
            onPointerDown={e => {
              if (smartTrainBlocked) return;
              e.currentTarget.style.transform = 'scale(0.97)';
            }}
            onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
            onPointerLeave={e => {
              e.currentTarget.style.transform = 'scale(1)';
              e.currentTarget.style.boxShadow = smartTrainLocked ? '0 2px 20px rgba(0,0,0,0.12)' : '0 2px 20px rgba(200,140,40,0.12)';
              e.currentTarget.style.borderColor = smartTrainLocked ? 'rgba(120,113,108,0.35)' : 'rgba(200,140,40,0.4)';
            }}
          >
            {isTeacherHome ? (
              <>
                <span style={{ fontSize: '1.15em' }}>🏫</span>{' '}
                {tt('Teacher Dashboard')}
                <div style={{ fontSize: 'clamp(12px, 1.1vw, 14px)', color: BODY, fontWeight: 500, marginTop: 6, fontFamily: UI_FONT, letterSpacing: '0.01em' }}>
                  {resolvedAccess.hasTeacherAccess
                    ? tt('Review student activity, weakest skills, and class progress')
                    : tt('Open demo analytics and see how class tracking works')}
                </div>
              </>
            ) : noWords ? (
              <>
                <span style={{ fontSize: '1.15em' }}>⚡</span>{' '}
                {tt('Begin Training')}
                <div style={{ fontSize: 'clamp(12px, 1.1vw, 14px)', color: BODY, fontWeight: 500, marginTop: 6, fontFamily: UI_FONT, letterSpacing: '0.01em' }}>
                  {tt('Start with a short guided Smart Session')}
                </div>
              </>
            ) : (
              <>
                <span style={{ fontSize: '1.15em' }}>⚡</span>{' '}
                {tt('Smart Study')}
                {smartTrainLocked ? (
                  <div style={{ fontSize: 'clamp(12px, 1.1vw, 14px)', color: '#d6c0a4', fontWeight: 500, marginTop: 6, fontFamily: UI_FONT, letterSpacing: '0.01em' }}>
                    {tt('Upgrade to keep training')}
                  </div>
                ) : focusSkills.length === 2 && (
                  <div style={{ fontSize: 'clamp(12px, 1.1vw, 14px)', color: BODY, fontWeight: 500, marginTop: 6, fontFamily: UI_FONT, letterSpacing: '0.01em' }}>
                    {tt('Session Focus: {a} · {b}', { a: getSkillLabel(focusSkills[0], uiLanguage), b: getSkillLabel(focusSkills[1], uiLanguage) })}
                  </div>
                )}
              </>
            )}
          </button>

          {/* Radar hint */}
          {!locked && !isTeacherHome && (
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

          {onOpenProgress && (
            <button
              onClick={onOpenProgress}
              style={{
                width: '100%',
                marginTop: 'clamp(8px, 1vw, 14px)',
                padding: 'clamp(10px, 1.2vw, 16px) clamp(14px, 1.8vw, 22px)',
                borderRadius: 10,
                border: '1px solid rgba(200,140,40,0.2)',
                background: 'rgba(255,255,255,0.03)',
                color: BODY,
                fontFamily: UI_FONT,
                fontSize: 'clamp(13px, 1.2vw, 15px)',
                letterSpacing: '0.03em',
                cursor: 'pointer',
                outline: 'none',
                transition: 'background 0.18s, border-color 0.18s, color 0.18s',
                fontWeight: 600,
              }}
              onPointerEnter={e => {
                e.currentTarget.style.background = 'rgba(200,160,80,0.08)';
                e.currentTarget.style.borderColor = 'rgba(200,140,40,0.34)';
                e.currentTarget.style.color = 'rgba(245,220,160,0.96)';
              }}
              onPointerLeave={e => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.03)';
                e.currentTarget.style.borderColor = 'rgba(200,140,40,0.2)';
                e.currentTarget.style.color = BODY;
              }}
            >
              {tt('Progress')}
            </button>
          )}

          {noWords && !isTeacherHome && (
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

          {!isTeacherHome && userRole === 'teacher' && resolvedAccess.hasTeacherAccess && onTeacherDashboard && (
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

          {resolvedAccess.showSupportDeveloper && onSupportDeveloper ? (
            <button
              onClick={onSupportDeveloper}
              style={{
                width: '100%',
                marginTop: 'clamp(8px, 1vw, 12px)',
                marginBottom: 'clamp(10px, 1.2vw, 18px)',
                padding: 'clamp(10px, 1.2vw, 16px) clamp(14px, 1.8vw, 22px)',
                borderRadius: 10,
                border: '1px solid rgba(217,169,78,0.30)',
                background: 'rgba(217,169,78,0.08)',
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
                e.currentTarget.style.background = 'rgba(217,169,78,0.14)';
                e.currentTarget.style.borderColor = 'rgba(217,169,78,0.50)';
                e.currentTarget.style.color = '#fff4d6';
              }}
              onPointerLeave={e => {
                e.currentTarget.style.background = 'rgba(217,169,78,0.08)';
                e.currentTarget.style.borderColor = 'rgba(217,169,78,0.30)';
                e.currentTarget.style.color = '#f3dfb4';
              }}
            >
              {`☕ ${tt('Support the Developer')}`}
            </button>
          ) : !resolvedAccess.hasPaidAccess && onOpenPricing && (
            <div
              style={{
                width: '100%',
                marginTop: 'clamp(10px, 1.2vw, 18px)',
                marginBottom: 'clamp(10px, 1.2vw, 18px)',
                borderRadius: 18,
                padding: '16px 16px 14px',
                background: 'linear-gradient(145deg, rgba(126,86,28,0.24) 0%, rgba(29,18,7,0.96) 100%)',
                border: '1px solid rgba(232,200,104,0.34)',
                boxShadow: '0 18px 40px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,227,170,0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: pricingBody || dailySessionsLeft !== null ? 10 : 0 }}>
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
                  {resolvedAccess.accessLabel}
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

              {dailySessionsLeft !== null && (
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
                  marginTop: pricingBody || dailySessionsLeft !== null ? 12 : 10,
                  padding: '12px 14px',
                  borderRadius: 12,
                  border: '1px solid rgba(255,227,170,0.24)',
                  background: 'linear-gradient(135deg, #c59a3d 0%, #8b6420 100%)',
                  color: '#1a1109',
                  fontFamily: DISPLAY_FONT,
                  fontSize: '16px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  letterSpacing: '0.04em',
                  boxShadow: '0 12px 24px rgba(197,154,61,0.22)',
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
                {tt('Streak:')}{' '}
              </span>
              <span style={{ fontSize: 'clamp(12px, 1vw, 13px)', color: '#ffb25f', fontFamily: UI_FONT, fontWeight: 700 }}>
                {tt('🔥 {count} {unit}', {
                  count: streak.count,
                  unit: tt(streak.count === 1 ? 'day' : 'days'),
                })}
              </span>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
