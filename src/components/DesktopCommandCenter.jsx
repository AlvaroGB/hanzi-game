import React, { useMemo, useState } from 'react';
import { ALL_VOCAB } from '../constants/vocabData.js';
import { EXAMPLE_SENTENCES } from '../constants/exampleSentences.js';
import WORD_BREAKDOWN from '../constants/wordBreakdown.js';
import { computeSkillProfile, getDisplayMastery } from '../utils/srs.js';
import { getHeatmapData } from '../utils/streak.js';
import { unlockedCount } from '../utils/tales.js';
import STORIES from '../stories.json';
import AudioSystem from '../systems/AudioSystem.js';

// ── Desktop Command Center — three-column home (Mind Map | Study | Record) ──
// Rendered from MainMenu when !isMobile. Mobile keeps SkillRadarHome.
//
// Aesthetic matches the title screen: warm rice-paper backdrop (lives in
// MainMenu) shows through translucent sepia panels, gold borders, Cormorant Garamond for
// headings, Noto Serif SC for hanzi. No dark/cold surfaces.

const SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
const SKILL_HANZI = {
  recall: '记', reading: '读', listening: '听',
  production: '说', phonetics: '音', writing: '写',
};
const SKILL_LABELS = {
  recall: 'Recall', reading: 'Read', listening: 'Listen',
  production: 'Use', phonetics: 'Pronounce', writing: 'Write',
};
const SKILL_COLORS = {
  recall: '#d4a030', reading: '#34d399', listening: '#38bdf8',
  production: '#f87171', phonetics: '#a78bfa', writing: '#fb923c',
};

const DISPLAY_FONT = "'Cormorant Garamond', serif";
const HANZI_FONT = "'Noto Serif SC', serif";
const UI_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const GOLD = '#c8a050';
const GOLD_BRIGHT = '#e8c870';
const GOLD_DIM = 'rgba(200,160,80,0.6)';
const BODY = '#eadfc4';
const MUTED = '#c7b28b';
const SOFT = '#9f8057';
const DEEP = '#6a5540';

const STRENGTH_CEILING_DAYS = 14; // matches PROFILE_MAX_INTERVAL in srs.js

// HSK 0 is "Extra" content (phonetics drills, helpers) — always show after the
// numbered levels, never as level 0.
const hskLabel = (lvl) => (lvl === 0 ? 'Extra' : `HSK ${lvl}`);
const compareHskLevels = (a, b) => (a === 0 ? 99 : a) - (b === 0 ? 99 : b);

const skillStrength = (entry, skill) => {
  const card = entry?.[skill];
  if (!card || !(card.lastSeen > 0)) return 0;
  return Math.min((card.interval || 0) / STRENGTH_CEILING_DAYS, 1);
};

const isDueNow = (entry, now) => {
  if (!entry || !(entry.lastSeen > 0)) return false;
  return SKILLS.some(s => {
    const card = entry[s];
    return card && card.lastSeen > 0 && card.nextReview && card.nextReview <= now;
  });
};

// Translucent sepia surface — lets the title-screen ink wash show through
const panelStyle = {
  background: 'rgba(35,22,12,0.55)',
  border: '1px solid rgba(200,160,80,0.22)',
  borderRadius: 16,
  boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.02), 0 8px 32px rgba(0,0,0,0.25)',
  backdropFilter: 'blur(6px)',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  position: 'relative',
  minHeight: 0,
};

const colTitleStyle = {
  fontFamily: DISPLAY_FONT,
  fontSize: 16,
  fontWeight: 700,
  letterSpacing: '0.16em',
  color: GOLD_BRIGHT,
  textTransform: 'uppercase',
  margin: 0,
};

function ColumnHeader({ title, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '18px 22px 14px', borderBottom: '1px solid rgba(200,160,80,0.18)', flexShrink: 0 }}>
      <h2 style={colTitleStyle}>{title}</h2>
      {right}
    </div>
  );
}

function ChipButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '5px 12px',
        borderRadius: 999,
        border: `1px solid ${active ? GOLD_DIM : 'rgba(200,160,80,0.22)'}`,
        background: active ? 'rgba(200,160,80,0.18)' : 'transparent',
        color: active ? GOLD_BRIGHT : BODY,
        fontFamily: DISPLAY_FONT,
        fontSize: 13,
        fontWeight: 600,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        cursor: 'pointer',
        transition: 'all 0.15s',
      }}
    >{children}</button>
  );
}

// ── Mind Map tile ────────────────────────────────────────────────────────────
const Tile = React.memo(function Tile({ v, entry, due, onSelect }) {
  const studied = entry && entry.lastSeen > 0;
  const mastery = studied ? getDisplayMastery(entry) : 0;
  const mastered = mastery >= 5;

  let bg = 'rgba(255,240,200,0.02)';
  let border = '1px solid rgba(200,160,80,0.10)';
  let color = 'rgba(245,220,170,0.30)';
  if (mastered) {
    bg = 'rgba(200,160,80,0.78)';
    border = '1px solid rgba(232,200,112,0.95)';
    color = '#1a1008';
  } else if (studied) {
    bg = 'rgba(200,160,80,0.10)';
    border = due ? `1px solid ${GOLD_BRIGHT}` : '1px solid rgba(200,160,80,0.42)';
    color = BODY;
  }

  return (
    <button
      onClick={() => onSelect(v)}
      title={`${v.hanzi} · ${v.pinyin} · ${v.english}`}
      style={{
        position: 'relative',
        height: 60,
        borderRadius: 10,
        border,
        background: bg,
        color,
        fontFamily: HANZI_FONT,
        fontSize: v.hanzi.length > 2 ? 14 : (v.hanzi.length === 2 ? 18 : 22),
        lineHeight: 1.05,
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        padding: 4,
        contentVisibility: 'auto',
        containIntrinsicSize: '54px 60px',
      }}
    >
      <span style={{ overflow: 'hidden', maxWidth: '100%', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.hanzi}</span>
      {studied && !mastered && (
        <span style={{ display: 'flex', gap: 3 }}>
          {SKILLS.map(s => {
            const strength = skillStrength(entry, s);
            return (
              <span key={s} style={{
                width: 5, height: 5, borderRadius: '50%',
                background: strength > 0 ? SKILL_COLORS[s] : 'rgba(200,160,80,0.15)',
                opacity: strength > 0 ? 0.4 + strength * 0.6 : 1,
              }} />
            );
          })}
        </span>
      )}
      {due && (
        <span style={{ position: 'absolute', top: 5, right: 5, width: 6, height: 6, borderRadius: '50%', background: GOLD_BRIGHT, boxShadow: '0 0 6px rgba(232,200,112,0.6)' }} />
      )}
    </button>
  );
});

// ── Word detail sheet (inside Mind Map column) ───────────────────────────────
function WordDetailSheet({ v, entry, onClose }) {
  const mastery = entry && entry.lastSeen > 0 ? getDisplayMastery(entry) : 0;
  const sentences = EXAMPLE_SENTENCES[v.id];
  const sentence = Array.isArray(sentences) ? sentences[0] : null;
  const breakdown = v.hanzi.length > 1 ? WORD_BREAKDOWN[v.hanzi] : null;

  return (
    <div style={{
      position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 5,
      background: 'linear-gradient(180deg, rgba(45,28,18,0.97) 0%, rgba(30,20,12,0.98) 100%)',
      borderTop: '1px solid rgba(200,160,80,0.45)',
      borderRadius: '18px 18px 0 0',
      padding: '18px 22px 22px',
      maxHeight: '78%',
      overflowY: 'auto',
      animation: 'fadeInUp 0.22s ease-out',
      boxShadow: '0 -8px 24px rgba(0,0,0,0.35)',
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
        <button
          onClick={() => AudioSystem.speak(v.hanzi, v.id)}
          title="Play pronunciation"
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: HANZI_FONT, fontSize: 54, lineHeight: 1.05, color: GOLD_BRIGHT, textShadow: '0 0 16px rgba(232,200,112,0.25)' }}
        >{v.hanzi}</button>
        <div style={{ flex: 1, minWidth: 0, paddingTop: 6 }}>
          <div style={{ fontSize: 16, color: MUTED, fontFamily: UI_FONT }}>{v.pinyin}</div>
          <div style={{ fontSize: 17, fontWeight: 600, color: BODY, fontFamily: UI_FONT, marginTop: 2 }}>{v.english}</div>
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          style={{ background: 'none', border: 'none', color: SOFT, fontSize: 20, cursor: 'pointer', padding: 4, lineHeight: 1 }}
        >✕</button>
      </div>

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '12px 0' }}>
        <span style={{ fontFamily: DISPLAY_FONT, fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', color: GOLD, border: '1px solid rgba(200,160,80,0.4)', borderRadius: 999, padding: '3px 10px' }}>{hskLabel(v.hsk)}</span>
        {v.type && <span style={{ fontSize: 12, color: SOFT, fontFamily: UI_FONT }}>{v.type}</span>}
        <span style={{ fontSize: 13, color: GOLD, marginLeft: 'auto', letterSpacing: '0.1em' }}>{'★'.repeat(mastery)}{'☆'.repeat(5 - mastery)}</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 14 }}>
        {SKILLS.map(s => {
          const strength = skillStrength(entry, s);
          return (
            <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 18, fontFamily: HANZI_FONT, fontSize: 14, color: SKILL_COLORS[s], textAlign: 'center' }}>{SKILL_HANZI[s]}</span>
              <span style={{ width: 76, fontFamily: DISPLAY_FONT, fontSize: 12, fontWeight: 600, color: BODY, letterSpacing: '0.06em' }}>{SKILL_LABELS[s].toUpperCase()}</span>
              <div style={{ flex: 1, height: 6, borderRadius: 4, background: 'rgba(200,160,80,0.1)', overflow: 'hidden' }}>
                <div style={{ width: `${Math.round(strength * 100)}%`, height: '100%', borderRadius: 4, background: SKILL_COLORS[s], opacity: 0.9 }} />
              </div>
            </div>
          );
        })}
      </div>

      {breakdown && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 12 }}>
          {breakdown.map((b, i) => (
            <span key={i} style={{ fontSize: 12, color: MUTED, fontFamily: UI_FONT, border: '1px solid rgba(200,160,80,0.22)', borderRadius: 8, padding: '4px 10px' }}>
              <span style={{ fontFamily: HANZI_FONT, color: BODY, marginRight: 6, fontSize: 14 }}>{b.char}</span>{b.meaning}
            </span>
          ))}
        </div>
      )}

      {sentence && (
        <div style={{ borderTop: '1px solid rgba(200,160,80,0.16)', paddingTop: 12 }}>
          <div style={{ fontFamily: HANZI_FONT, fontSize: 18, color: BODY, lineHeight: 1.5 }}>{sentence.zh}</div>
          <div style={{ fontSize: 13, color: MUTED, marginTop: 4, fontFamily: UI_FONT }}>{sentence.py}</div>
          <div style={{ fontSize: 14, color: SOFT, marginTop: 3, fontFamily: UI_FONT }}>{sentence.en}</div>
        </div>
      )}
    </div>
  );
}

// ── Mind Map column ──────────────────────────────────────────────────────────
const TILE_PAGE = 480;

function MindMapColumn({ srsMap, studiedWords, onBrowseVocab }) {
  const [search, setSearch] = useState('');
  const [hskFilter, setHskFilter] = useState(0);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showCount, setShowCount] = useState(TILE_PAGE);
  const [selected, setSelected] = useState(null);

  const hskLevels = useMemo(() => [...new Set(ALL_VOCAB.map(v => v.hsk))].sort(compareHskLevels), []);
  const [now] = useState(() => Date.now());

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_VOCAB.filter(v => {
      if (hskFilter && v.hsk !== hskFilter) return false;
      const entry = srsMap[v.id];
      if (statusFilter === 'studied' && !(entry && entry.lastSeen > 0)) return false;
      if (statusFilter === 'due' && !isDueNow(entry, now)) return false;
      if (q && !(
        v.hanzi.includes(q) ||
        v.pinyin.toLowerCase().includes(q) ||
        v.english.toLowerCase().includes(q)
      )) return false;
      return true;
    });
  }, [search, hskFilter, statusFilter, srsMap, now]);

  const visible = filtered.slice(0, showCount);

  return (
    <div style={panelStyle}>
      <ColumnHeader
        title="Mind Map"
        right={<span style={{ fontFamily: DISPLAY_FONT, fontSize: 12, letterSpacing: '0.08em', color: MUTED }}>{studiedWords} / {ALL_VOCAB.length}</span>}
      />

      <div style={{ padding: '14px 22px 0', flexShrink: 0 }}>
        <input
          value={search}
          onChange={e => { setSearch(e.target.value); setShowCount(TILE_PAGE); }}
          placeholder="Search hanzi, pinyin, meaning…"
          style={{
            width: '100%', boxSizing: 'border-box',
            background: 'rgba(0,0,0,0.28)', border: '1px solid rgba(200,160,80,0.25)',
            borderRadius: 10, padding: '9px 13px', fontSize: 14, color: BODY, outline: 'none',
            fontFamily: UI_FONT,
          }}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '12px 0 14px' }}>
          <ChipButton active={hskFilter === 0} onClick={() => { setHskFilter(0); setShowCount(TILE_PAGE); }}>All</ChipButton>
          {hskLevels.map(l => (
            <ChipButton key={l} active={hskFilter === l} onClick={() => { setHskFilter(l); setShowCount(TILE_PAGE); }}>{hskLabel(l)}</ChipButton>
          ))}
          <span style={{ width: 1, background: 'rgba(200,160,80,0.2)', margin: '0 4px' }} />
          <ChipButton active={statusFilter === 'studied'} onClick={() => { setStatusFilter(statusFilter === 'studied' ? 'all' : 'studied'); setShowCount(TILE_PAGE); }}>Studied</ChipButton>
          <ChipButton active={statusFilter === 'due'} onClick={() => { setStatusFilter(statusFilter === 'due' ? 'all' : 'due'); setShowCount(TILE_PAGE); }}>Due</ChipButton>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '0 22px 16px', minHeight: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(54px, 1fr))', gap: 7 }}>
          {visible.map(v => (
            <Tile key={v.id} v={v} entry={srsMap[v.id]} due={isDueNow(srsMap[v.id], now)} onSelect={setSelected} />
          ))}
        </div>
        {filtered.length > showCount && (
          <button
            onClick={() => setShowCount(c => c + TILE_PAGE)}
            style={{ width: '100%', marginTop: 12, padding: '10px 0', borderRadius: 10, border: '1px solid rgba(200,160,80,0.25)', background: 'transparent', color: BODY, fontFamily: DISPLAY_FONT, fontSize: 13, fontWeight: 600, letterSpacing: '0.08em', cursor: 'pointer' }}
          >SHOW {Math.min(TILE_PAGE, filtered.length - showCount)} MORE</button>
        )}
        {filtered.length === 0 && (
          <div style={{ textAlign: 'center', color: SOFT, fontSize: 14, padding: '32px 0', fontFamily: UI_FONT }}>No words match.</div>
        )}
      </div>

      <button
        onClick={onBrowseVocab}
        style={{
          // right margin includes the scroll area's scrollbar gutter so the
          // button's right edge lines up with the tile columns above
          flexShrink: 0, margin: '12px 32px 18px 22px', padding: '11px 0', borderRadius: 12,
          border: '1px solid rgba(200,160,80,0.35)', background: 'rgba(200,160,80,0.1)',
          color: GOLD_BRIGHT, fontFamily: DISPLAY_FONT, fontSize: 13, fontWeight: 600, letterSpacing: '0.1em', cursor: 'pointer',
        }}
      >🧠 EXPAND MIND MAP</button>

      {selected && (
        <WordDetailSheet v={selected} entry={srsMap[selected.id]} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

// ── Compact radar (center column) ────────────────────────────────────────────
const R_CENTER = 130;
const R_RADIUS = 92;
const R_LABEL = R_RADIUS + 30;

function polarToXY(angleDeg, r) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: R_CENTER + r * Math.cos(rad), y: R_CENTER + r * Math.sin(rad) };
}

function Radar({ profile, noWords, onSkillTrain }) {
  const [hovered, setHovered] = useState(null);

  const gridHex = (pct) => SKILLS.map((_, i) => {
    const { x, y } = polarToXY((360 / 6) * i, R_RADIUS * pct);
    return `${x},${y}`;
  }).join(' ');

  const dataPts = SKILLS.map((s, i) => {
    const r = Math.max((profile[s] || 0) * R_RADIUS, R_RADIUS * 0.05);
    return polarToXY((360 / 6) * i, r);
  });

  return (
    // viewBox padded past the 260×260 plot: labels sit at R_LABEL + text
    // metrics, which overhangs ~20px on every side
    <svg viewBox="-20 -20 300 300" style={{ width: 'min(360px, 100%)', display: 'block', margin: '0 auto' }}>
      {[1, 0.66, 0.33].map(pct => (
        <polygon key={pct} points={gridHex(pct)} fill="none" stroke="rgba(200,160,80,0.18)" strokeWidth="1" />
      ))}
      {SKILLS.map((s, i) => {
        const { x, y } = polarToXY((360 / 6) * i, R_RADIUS);
        return <line key={s} x1={R_CENTER} y1={R_CENTER} x2={x} y2={y} stroke="rgba(200,160,80,0.12)" strokeWidth="1" />;
      })}
      <polygon
        points={dataPts.map(p => `${p.x},${p.y}`).join(' ')}
        fill="rgba(200,160,80,0.16)"
        stroke={GOLD}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {SKILLS.map((s, i) => {
        const pt = dataPts[i];
        const label = polarToXY((360 / 6) * i, R_LABEL);
        const isHover = hovered === s;
        return (
          <g
            key={s}
            style={{ cursor: noWords ? 'default' : 'pointer' }}
            onClick={() => { if (!noWords) onSkillTrain(s); }}
            onPointerEnter={() => setHovered(s)}
            onPointerLeave={() => setHovered(null)}
          >
            <circle cx={pt.x} cy={pt.y} r="4" fill={SKILL_COLORS[s]} opacity={noWords ? 0.35 : 0.95} />
            <circle cx={label.x} cy={label.y} r="22" fill={isHover ? 'rgba(200,160,80,0.14)' : 'transparent'} />
            <text x={label.x} y={label.y - 1} textAnchor="middle" style={{ fontFamily: HANZI_FONT, fontSize: 18, fill: isHover ? GOLD_BRIGHT : (noWords ? DEEP : BODY) }}>{SKILL_HANZI[s]}</text>
            <text x={label.x} y={label.y + 14} textAnchor="middle" style={{ fontFamily: DISPLAY_FONT, fontSize: 11, letterSpacing: '0.1em', fontWeight: 700, fill: isHover ? GOLD : SOFT }}>{SKILL_LABELS[s].toUpperCase()}</text>
          </g>
        );
      })}
    </svg>
  );
}

// ── Study column (center) ────────────────────────────────────────────────────
// The center is intentionally minimal: title, skill radar (clickable to focus a
// skill), and the Smart Session button. Everything else lives in the side
// columns. The radar + Smart Session pair IS the experience.
function StudyColumn({
  srsMap, noWords, streak, dailyProgress, goalMinutes,
  dailyWordGoal, dailyWordProgress,
  onSmartTrain, onSkillTrain, onOpenTales, onOpenTeaHouse,
}) {
  const profile = useMemo(() => computeSkillProfile(srsMap), [srsMap]);
  const weakest = profile.weakestSkill;
  const minutes = dailyProgress?.minutes || 0;
  const words = dailyWordProgress?.count || 0;
  const talesUnlocked = useMemo(() => unlockedCount(srsMap), [srsMap]);

  const statChip = (label, value) => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
      <span style={{ fontFamily: DISPLAY_FONT, fontSize: 12, fontWeight: 600, letterSpacing: '0.12em', color: MUTED }}>{label}</span>
      <span style={{ fontFamily: DISPLAY_FONT, fontSize: 18, fontWeight: 700, color: BODY }}>{value}</span>
    </div>
  );

  return (
    <div style={{ ...panelStyle, border: '1px solid rgba(200,160,80,0.38)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.03), 0 12px 40px rgba(0,0,0,0.35), 0 0 60px rgba(200,160,80,0.06)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', gap: 18, padding: '18px 22px 14px', borderBottom: '1px solid rgba(200,160,80,0.18)', flexShrink: 0 }}>
        {statChip('🔥 STREAK', `${streak?.count || 0} ${(streak?.count || 0) === 1 ? 'day' : 'days'}`)}
        {statChip('TODAY', `${minutes} / ${goalMinutes} minutes`)}
        {statChip('WORDS', `${words} / ${dailyWordGoal}`)}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '28px 32px 32px', gap: 14, minHeight: 0 }}>
        <div style={{ fontFamily: HANZI_FONT, fontSize: 30, color: GOLD, letterSpacing: '0.28em', textShadow: '0 0 20px rgba(200,160,80,0.3)', marginBottom: 2 }}>汉字侠</div>
        <h1 style={{ fontFamily: DISPLAY_FONT, fontSize: 34, fontWeight: 700, letterSpacing: '0.16em', color: GOLD_BRIGHT, margin: '0 0 14px', textShadow: '0 2px 12px rgba(0,0,0,0.4)' }}>STUDY</h1>

        <Radar profile={profile} noWords={noWords} onSkillTrain={onSkillTrain} />
        <div style={{ fontFamily: UI_FONT, fontSize: 14, color: SOFT, letterSpacing: '0.02em', marginTop: 6, textAlign: 'center' }}>
          {noWords ? 'Finish your first session to unlock the skill map' : 'Tap a skill above to focus there — free practice'}
        </div>

        <button
          onClick={onSmartTrain}
          style={{
            marginTop: 22, width: '100%', maxWidth: 380, padding: '18px 0',
            borderRadius: 12, border: '1px solid rgba(255,255,255,0.14)',
            background: GOLD, color: '#1a1008',
            fontFamily: DISPLAY_FONT, fontSize: 17, fontWeight: 700, letterSpacing: '0.14em',
            cursor: 'pointer', transition: 'all 0.18s',
            boxShadow: '0 0 40px rgba(200,160,80,0.32), 0 4px 14px rgba(0,0,0,0.22)',
          }}
          onPointerEnter={e => { e.currentTarget.style.background = GOLD_BRIGHT; }}
          onPointerLeave={e => { e.currentTarget.style.background = GOLD; }}
        >{noWords ? 'BEGIN — FIRST WORDS' : 'BEGIN SMART SESSION'}</button>
        <div style={{ fontFamily: UI_FONT, fontSize: 13, color: MUTED, textAlign: 'center', maxWidth: 380 }}>
          {noWords
            ? 'You will meet a few core HSK 1 words first.'
            : weakest ? `Session focus: ${SKILL_LABELS[weakest]} — the SRS surfaces your weakest skill automatically.` : 'Smart Mix across all six skills'}
        </div>

        <button
          onClick={onOpenTales}
          disabled={talesUnlocked === 0}
          style={{
            marginTop: 18, width: '100%', maxWidth: 380, padding: '13px 18px',
            borderRadius: 12, border: '1px solid rgba(200,160,80,0.28)',
            background: 'rgba(200,160,80,0.07)',
            display: 'flex', alignItems: 'center', gap: 12,
            cursor: talesUnlocked === 0 ? 'default' : 'pointer',
            opacity: talesUnlocked === 0 ? 0.55 : 1, transition: 'all 0.18s',
          }}
          onPointerEnter={e => { if (talesUnlocked) e.currentTarget.style.background = 'rgba(200,160,80,0.13)'; }}
          onPointerLeave={e => { e.currentTarget.style.background = 'rgba(200,160,80,0.07)'; }}
        >
          <span style={{ fontFamily: HANZI_FONT, fontSize: 22, color: GOLD }}>故事</span>
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minWidth: 0 }}>
            <span style={{ fontFamily: DISPLAY_FONT, fontSize: 15, fontWeight: 700, letterSpacing: '0.08em', color: GOLD_BRIGHT }}>TALES · STORY READER</span>
            <span style={{ fontFamily: UI_FONT, fontSize: 12, color: MUTED }}>
              {talesUnlocked === 0
                ? 'Study a few words to unlock your first tale'
                : `${talesUnlocked} of ${STORIES.length} tales unlocked · read with pinyin`}
            </span>
          </span>
        </button>

        <button
          onClick={onOpenTeaHouse}
          disabled={noWords}
          style={{
            marginTop: 10, width: '100%', maxWidth: 380, padding: '13px 18px',
            borderRadius: 12, border: '1px solid rgba(120,180,120,0.26)',
            background: 'rgba(120,180,120,0.07)',
            display: 'flex', alignItems: 'center', gap: 12,
            cursor: noWords ? 'default' : 'pointer',
            opacity: noWords ? 0.55 : 1, transition: 'all 0.18s',
          }}
          onPointerEnter={e => { if (!noWords) e.currentTarget.style.background = 'rgba(120,180,120,0.13)'; }}
          onPointerLeave={e => { e.currentTarget.style.background = 'rgba(120,180,120,0.07)'; }}
        >
          <span style={{ fontFamily: HANZI_FONT, fontSize: 22, color: '#8fcf8f' }}>茶馆</span>
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minWidth: 0 }}>
            <span style={{ fontFamily: DISPLAY_FONT, fontSize: 15, fontWeight: 700, letterSpacing: '0.08em', color: '#a9dba9' }}>TEA HOUSE · CHAT WITH YUN</span>
            <span style={{ fontFamily: UI_FONT, fontSize: 12, color: MUTED }}>
              {noWords ? 'Study a few words first' : 'A friend who speaks to exactly your level'}
            </span>
          </span>
        </button>
      </div>
    </div>
  );
}

// ── Record column ────────────────────────────────────────────────────────────
const HEAT_LEVELS = ['rgba(200,160,80,0.08)', 'rgba(200,160,80,0.34)', 'rgba(200,160,80,0.6)', 'rgba(232,200,112,0.92)'];

function RecordColumn({
  srsMap, streak, dailyProgress, goalMinutes, dailyWordGoal, dailyWordProgress,
  catchUpWords, onOpenStats, onOpenSettings, onOpenGuide,
  userRole, devUser, onTeacherDashboard,
}) {
  const heatmap = useMemo(() => getHeatmapData(), []);
  const minutes = dailyProgress?.minutes || 0;
  const words = dailyWordProgress?.count || 0;
  const minutesPct = Math.min(minutes / goalMinutes, 1);
  const wordsPct = Math.min(words / (dailyWordGoal || 1), 1);

  const readiness = useMemo(() => {
    const byLevel = new Map();
    for (const v of ALL_VOCAB) {
      if (!byLevel.has(v.hsk)) byLevel.set(v.hsk, { total: 0, solid: 0 });
      const bucket = byLevel.get(v.hsk);
      bucket.total++;
      const entry = srsMap[v.id];
      if (entry && entry.lastSeen > 0 && getDisplayMastery(entry) >= 3) bucket.solid++;
    }
    return [...byLevel.entries()].sort((a, b) => compareHskLevels(a[0], b[0]));
  }, [srsMap]);

  const goalBar = (label, pct, valueText) => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
        <span style={{ fontFamily: DISPLAY_FONT, fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', color: MUTED }}>{label}</span>
        <span style={{ fontFamily: UI_FONT, fontSize: 13, color: MUTED }}>{valueText}</span>
      </div>
      <div style={{ height: 7, borderRadius: 4, background: 'rgba(200,160,80,0.1)', overflow: 'hidden' }}>
        <div style={{ width: `${Math.round(pct * 100)}%`, height: '100%', borderRadius: 4, background: pct >= 1 ? GOLD_BRIGHT : GOLD, boxShadow: pct > 0 ? '0 0 8px rgba(200,160,80,0.4)' : 'none' }} />
      </div>
    </div>
  );

  const rowButton = (emoji, label, onClick) => (
    <button
      key={label}
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 12, width: '100%',
        padding: '12px 14px', borderRadius: 10,
        border: '1px solid rgba(200,160,80,0.2)', background: 'rgba(200,160,80,0.05)',
        color: BODY, fontFamily: DISPLAY_FONT, fontSize: 15, fontWeight: 600,
        letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', textAlign: 'left',
        transition: 'background 0.15s',
      }}
      onPointerEnter={e => { e.currentTarget.style.background = 'rgba(200,160,80,0.14)'; }}
      onPointerLeave={e => { e.currentTarget.style.background = 'rgba(200,160,80,0.05)'; }}
    ><span style={{ fontSize: 15 }}>{emoji}</span>{label}<span style={{ marginLeft: 'auto', color: SOFT, fontSize: 14 }}>→</span></button>
  );

  return (
    <div style={panelStyle}>
      <ColumnHeader
        title="Record"
        right={<span style={{ fontFamily: DISPLAY_FONT, fontSize: 13, letterSpacing: '0.08em', color: GOLD }}>🔥 {streak?.count || 0} {(streak?.count || 0) === 1 ? 'day' : 'days'}</span>}
      />

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 22px', display: 'flex', flexDirection: 'column', gap: 18, minHeight: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {goalBar('TODAY · MINUTES', minutesPct, `${minutes} / ${goalMinutes}`)}
          {goalBar('TODAY · WORDS', wordsPct, `${words} / ${dailyWordGoal}`)}
          {catchUpWords > 0 && (
            <div style={{ fontFamily: UI_FONT, fontSize: 12, color: '#f0a0a0' }}>+{catchUpWords} catch-up words from missed days</div>
          )}
        </div>

        <div>
          <div style={{ fontFamily: DISPLAY_FONT, fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', color: MUTED, marginBottom: 8 }}>LAST 12 WEEKS</div>
          <div style={{ display: 'flex', gap: 3 }}>
            {heatmap.weeks.map((week, wi) => (
              <div key={wi} style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
                {week.map((day, di) => (
                  <div key={di} title={`${day.date}: ${day.count} words`} style={{ width: '100%', aspectRatio: '1', borderRadius: 2, background: HEAT_LEVELS[day.level] }} />
                ))}
              </div>
            ))}
          </div>
        </div>

        <div>
          <div style={{ fontFamily: DISPLAY_FONT, fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', color: MUTED, marginBottom: 10 }}>HSK READINESS</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {readiness.map(([level, { total, solid }]) => (
              <div key={level} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 52, fontFamily: DISPLAY_FONT, fontSize: 13, color: BODY, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{hskLabel(level)}</span>
                <div style={{ flex: 1, height: 7, borderRadius: 4, background: 'rgba(200,160,80,0.1)', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.round((solid / total) * 100)}%`, height: '100%', borderRadius: 4, background: GOLD }} />
                </div>
                <span style={{ fontFamily: UI_FONT, fontSize: 12, color: MUTED, width: 64, textAlign: 'right' }}>{solid} / {total}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto' }}>
          {rowButton('📊', 'Your full Record', onOpenStats)}
          {rowButton('⚙️', 'Settings', onOpenSettings)}
          {rowButton('❓', 'Guide', onOpenGuide)}
          {(userRole === 'teacher' || devUser) && rowButton('🏫', 'Teacher Dashboard', onTeacherDashboard)}
        </div>
      </div>
    </div>
  );
}

// ── Shell ────────────────────────────────────────────────────────────────────
export default function DesktopCommandCenter({
  srsMap, studiedWords, noWords,
  streak, dailyProgress, goalMinutes, dailyWordGoal, dailyWordProgress, catchUpWords,
  onSmartTrain, onSkillTrain,
  onBrowseVocab, onOpenStats, onOpenSettings, onOpenGuide, onOpenTales, onOpenTeaHouse,
  userRole, devUser, onTeacherDashboard,
}) {
  return (
    <div
      className="relative z-10"
      style={{
        width: '100%',
        height: '100dvh',
        boxSizing: 'border-box',
        padding: '64px 28px 48px',
        display: 'grid',
        gridTemplateColumns: 'minmax(300px, 380px) minmax(440px, 580px) minmax(280px, 340px)',
        justifyContent: 'center',
        gap: 24,
        animation: 'fadeInUp 0.5s ease-out both',
      }}
    >
      <MindMapColumn srsMap={srsMap} studiedWords={studiedWords} onBrowseVocab={onBrowseVocab} />
      <StudyColumn
        srsMap={srsMap}
        noWords={noWords}
        streak={streak}
        dailyProgress={dailyProgress}
        goalMinutes={goalMinutes}
        dailyWordGoal={dailyWordGoal}
        dailyWordProgress={dailyWordProgress}
        onSmartTrain={onSmartTrain}
        onSkillTrain={onSkillTrain}
        onOpenTales={onOpenTales}
        onOpenTeaHouse={onOpenTeaHouse}
      />
      <RecordColumn
        srsMap={srsMap}
        streak={streak}
        dailyProgress={dailyProgress}
        goalMinutes={goalMinutes}
        dailyWordGoal={dailyWordGoal}
        dailyWordProgress={dailyWordProgress}
        catchUpWords={catchUpWords}
        onOpenStats={onOpenStats}
        onOpenSettings={onOpenSettings}
        onOpenGuide={onOpenGuide}
        userRole={userRole}
        devUser={devUser}
        onTeacherDashboard={onTeacherDashboard}
      />
    </div>
  );
}
