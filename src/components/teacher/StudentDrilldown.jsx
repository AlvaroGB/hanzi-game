import React from 'react';
import {
  computeSkillRadarData,
  computeReceptiveVsProductive,
  getOverdueWords,
  getConfusablePairs,
  computeHskCoverageBreakdown,
  getBestWords,
  getWorstWords,
  generateStudentInsights,
} from '../../utils/teacherAnalytics.js';
import HskReadinessBar from './HskReadinessBar.jsx';

// ── Skill constants ──────────────────────────────────────────────────────────
const SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

const SKILL_LABELS = {
  recall: 'Recall', reading: 'Reading', listening: 'Listening',
  production: 'Speaking', phonetics: 'Phonetics', writing: 'Writing',
};

const SKILL_HANZI = {
  recall: '记', reading: '读', listening: '听',
  production: '说', phonetics: '音', writing: '写',
};

const SKILL_COLORS = {
  recall: '#d4a030', reading: '#34d399', listening: '#38bdf8',
  production: '#f87171', phonetics: '#a78bfa', writing: '#fb923c',
};

// ── Radar geometry (adapted from SkillRadarHome) ─────────────────────────────
const CENTER = 80;
const RADIUS = 60;
const MIN_R = RADIUS * 0.05;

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

// ── Sub-components ───────────────────────────────────────────────────────────

function SkillRadar({ radarData }) {
  const dataPoints = SKILLS.map((s, i) => {
    const r = Math.max((radarData[s] || 0) * RADIUS, MIN_R);
    return polarToXY((360 / 6) * i, r);
  });
  const dataPath = dataPoints.map(p => `${p.x},${p.y}`).join(' ');

  return (
    <svg viewBox={`0 0 ${CENTER * 2} ${CENTER * 2}`} width={CENTER * 2} height={CENTER * 2}>
      {/* Grid rings */}
      {[0.25, 0.5, 0.75, 1.0].map(pct => (
        <polygon
          key={pct}
          points={hexPoints(pct)}
          fill="none"
          stroke="rgba(200,160,80,0.1)"
          strokeWidth={0.5}
        />
      ))}
      {/* Axis lines */}
      {SKILLS.map((_, i) => {
        const p = polarToXY((360 / 6) * i, RADIUS);
        return <line key={i} x1={CENTER} y1={CENTER} x2={p.x} y2={p.y} stroke="rgba(200,160,80,0.06)" strokeWidth={0.5} />;
      })}
      {/* Data polygon */}
      <polygon
        points={dataPath}
        fill="rgba(232,200,104,0.15)"
        stroke="#e8c868"
        strokeWidth={1.5}
      />
      {/* Data points */}
      {dataPoints.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={3} fill={SKILL_COLORS[SKILLS[i]]} />
      ))}
      {/* Labels */}
      {SKILLS.map((s, i) => {
        const lp = polarToXY((360 / 6) * i, RADIUS + 18);
        return (
          <text
            key={s}
            x={lp.x}
            y={lp.y}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={9}
            fill={SKILL_COLORS[s]}
            fontFamily="'Cormorant Garamond', serif"
          >
            {SKILL_HANZI[s]} {SKILL_LABELS[s]}
          </text>
        );
      })}
    </svg>
  );
}

function ReceptiveVsProductive({ data }) {
  const barW = (val) => `${Math.max((val / 1) * 100, 2)}%`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div>
        <div style={{ fontSize: 11, color: '#9a8a6a', marginBottom: 3 }}>
          Receptive <span style={{ color: '#8a7a60' }}>(recall + reading + listening)</span>
        </div>
        <div style={{ height: 12, borderRadius: 6, background: '#1a1208', overflow: 'hidden' }}>
          <div style={{
            width: barW(data.receptive),
            height: '100%',
            background: 'linear-gradient(90deg, #34d399, #38bdf8)',
            borderRadius: 6,
            transition: 'width 0.3s',
          }} />
        </div>
        <div style={{ fontSize: 11, color: '#7a6a52', marginTop: 2 }}>{Math.round(data.receptive * 100)}%</div>
      </div>
      <div>
        <div style={{ fontSize: 11, color: '#9a8a6a', marginBottom: 3 }}>
          Productive <span style={{ color: '#8a7a60' }}>(speaking + phonetics + writing)</span>
        </div>
        <div style={{ height: 12, borderRadius: 6, background: '#1a1208', overflow: 'hidden' }}>
          <div style={{
            width: barW(data.productive),
            height: '100%',
            background: 'linear-gradient(90deg, #f87171, #fb923c)',
            borderRadius: 6,
            transition: 'width 0.3s',
          }} />
        </div>
        <div style={{ fontSize: 11, color: '#7a6a52', marginTop: 2 }}>{Math.round(data.productive * 100)}%</div>
      </div>
    </div>
  );
}

function OverdueWordsTable({ words }) {
  if (words.length === 0) {
    return <p style={{ fontSize: 12, color: '#8a7a60' }}>No overdue words — great!</p>;
  }
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
      <thead>
        <tr style={{ borderBottom: '1px solid rgba(200,160,80,0.1)' }}>
          {['Hanzi', 'Pinyin', 'English', 'Days Overdue'].map(h => (
            <th key={h} style={{
              textAlign: 'left', padding: '4px 8px', color: '#7a6a52',
              fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em',
            }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {words.map(w => (
          <tr key={w.id} style={{ borderBottom: '1px solid rgba(200,160,80,0.04)' }}>
            <td style={{ padding: '6px 8px', color: '#e8c868', fontSize: 14 }}>{w.hanzi}</td>
            <td style={{ padding: '6px 8px', color: '#9a8a6a' }}>{w.pinyin}</td>
            <td style={{ padding: '6px 8px', color: '#7a6a52', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w.english}</td>
            <td style={{ padding: '6px 8px', color: w.daysOverdue > 7 ? '#f87171' : '#f59e0b', fontVariantNumeric: 'tabular-nums' }}>{w.daysOverdue}d</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ConfusablePairsList({ pairs }) {
  if (pairs.length === 0) {
    return <p style={{ fontSize: 12, color: '#8a7a60' }}>No confusable pairs recorded yet.</p>;
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {pairs.map((p, i) => (
        <div key={i} style={{
          padding: '6px 12px', borderRadius: 8,
          background: 'rgba(200,160,80,0.06)',
          border: '1px solid rgba(200,160,80,0.12)',
          fontSize: 13, color: '#d4c4a0',
        }}>
          <span style={{ color: '#e8c868' }}>{p.wordA.hanzi}</span>
          <span style={{ color: '#8a7a60', margin: '0 6px' }}>↔</span>
          <span style={{ color: '#e8c868' }}>{p.wordB.hanzi}</span>
          <span style={{ color: '#7a6a52', fontSize: 11, marginLeft: 6 }}>({p.count}×)</span>
        </div>
      ))}
    </div>
  );
}

function WordChips({ words, color }) {
  if (words.length === 0) return <p style={{ fontSize: 12, color: '#8a7a60' }}>Not enough data yet.</p>;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {words.map(w => (
        <div key={w.id} style={{
          padding: '4px 10px', borderRadius: 7,
          background: 'rgba(200,160,80,0.05)',
          border: `1px solid ${color}22`,
          fontSize: 12,
        }}>
          <span style={{ color, fontSize: 14, marginRight: 4 }}>{w.hanzi}</span>
          <span style={{ color: '#7a6a52' }}>{w.pinyin}</span>
          <span style={{ color: '#8a7a60', marginLeft: 4, fontSize: 11 }}>{w.english}</span>
        </div>
      ))}
    </div>
  );
}

function InsightsList({ insights }) {
  if (insights.length === 0) return null;
  const icons = { positive: '●', warning: '●', info: '●' };
  const colors = { positive: '#34d399', warning: '#f59e0b', info: '#38bdf8' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {insights.map((ins, i) => (
        <div key={i} style={{
          display: 'flex', gap: 8, alignItems: 'flex-start',
          fontSize: 12, lineHeight: 1.5, color: '#d4c4a0',
        }}>
          <span style={{ color: colors[ins.type], fontSize: 8, marginTop: 4, flexShrink: 0 }}>{icons[ins.type]}</span>
          <span>{ins.text}</span>
        </div>
      ))}
    </div>
  );
}

function HskCoverageTable({ breakdown }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {[1, 2, 3].map(level => {
        const data = breakdown[level];
        if (!data || data.total === 0) return null;
        return (
          <div key={level} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{
              fontSize: 11, padding: '2px 8px', borderRadius: 99, minWidth: 46, textAlign: 'center',
              background: level === 1 ? 'rgba(16,185,129,0.12)' : level === 2 ? 'rgba(14,165,233,0.12)' : 'rgba(139,92,246,0.12)',
              color: level === 1 ? '#34d399' : level === 2 ? '#38bdf8' : '#a78bfa',
              border: `1px solid ${level === 1 ? 'rgba(16,185,129,0.25)' : level === 2 ? 'rgba(14,165,233,0.25)' : 'rgba(139,92,246,0.25)'}`,
            }}>HSK {level}</span>
            <div style={{ flex: 1 }}>
              <HskReadinessBar readiness={data} compact />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Main Component ───────────────────────────────────────────────────────────

function formatLastActive(date) {
  if (!date) return 'Never';
  const diffMs = Date.now() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return `${Math.floor(diffDays / 30)}mo ago`;
}

export default function StudentDrilldown({ student, onClose }) {
  const srsData = student.srsData || {};
  const radarData = computeSkillRadarData(srsData);
  const receptiveProductive = computeReceptiveVsProductive(radarData);
  const overdueWords = getOverdueWords(srsData, 10);
  const confusablePairs = getConfusablePairs(srsData, 8);
  const hskBreakdown = computeHskCoverageBreakdown(srsData);
  const bestWords = getBestWords(srsData, 8);
  const worstWords = getWorstWords(srsData, 8);
  const insights = generateStudentInsights(srsData, student.hskLevel);

  const sectionTitle = {
    fontSize: 13, color: '#e8c868', margin: '0 0 10px', fontWeight: 600,
    letterSpacing: '0.04em',
  };

  const sectionBox = {
    background: 'rgba(200,160,80,0.03)',
    border: '1px solid rgba(200,160,80,0.08)',
    borderRadius: 10, padding: '14px 16px', marginBottom: 14,
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,0.7)',
        display: 'flex', justifyContent: 'center', alignItems: 'flex-start',
        padding: '40px 16px', overflowY: 'auto',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'linear-gradient(160deg, #1a1208 0%, #0e0a06 100%)',
          border: '1px solid rgba(200,160,80,0.2)',
          borderRadius: 16, padding: '24px 28px',
          maxWidth: 900, width: '100%',
          color: '#d4c4a0', fontFamily: "'Cormorant Garamond', serif",
          maxHeight: 'calc(100dvh - 80px)', overflowY: 'auto',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, color: '#e8c868' }}>{student.displayName}</h2>
            <p style={{ margin: '2px 0 0', fontSize: 11, color: '#7a6a52' }}>{student.email}</p>
            <div style={{ display: 'flex', gap: 12, marginTop: 8, fontSize: 11, color: '#9a8a6a' }}>
              <span>HSK {student.hskLevel}</span>
              <span>·</span>
              <span>{student.studyMinutes}m studied</span>
              <span>·</span>
              <span>{student.lastActive ? formatLastActive(student.lastActive) : 'Never active'}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none', border: 'none', color: '#7a6a52',
              fontSize: 22, cursor: 'pointer', padding: '0 4px', lineHeight: 1,
            }}
          >×</button>
        </div>

        {/* Insights */}
        {insights.length > 0 && (
          <div style={{ ...sectionBox, borderColor: 'rgba(200,160,80,0.15)' }}>
            <h3 style={sectionTitle}>Insights</h3>
            <InsightsList insights={insights} />
          </div>
        )}

        {/* Top row: Radar + Receptive/Productive + HSK Coverage */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginBottom: 14 }}>
          <div style={{ ...sectionBox, flex: '0 0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 0 }}>
            <h3 style={sectionTitle}>Skill Profile</h3>
            <SkillRadar radarData={radarData} />
          </div>
          <div style={{ ...sectionBox, flex: '1 1 180px', marginBottom: 0 }}>
            <h3 style={sectionTitle}>Receptive vs Productive</h3>
            <ReceptiveVsProductive data={receptiveProductive} />
            <div style={{ marginTop: 14 }}>
              <h3 style={sectionTitle}>HSK Coverage</h3>
              <HskCoverageTable breakdown={hskBreakdown} />
            </div>
          </div>
        </div>

        {/* Best & Worst Words side by side */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginBottom: 14 }}>
          <div style={{ ...sectionBox, flex: '1 1 250px', marginBottom: 0 }}>
            <h3 style={sectionTitle}>Strongest Words</h3>
            <WordChips words={bestWords} color="#34d399" />
          </div>
          <div style={{ ...sectionBox, flex: '1 1 250px', marginBottom: 0 }}>
            <h3 style={sectionTitle}>Weakest Words</h3>
            <WordChips words={worstWords} color="#f87171" />
          </div>
        </div>

        {/* Most Overdue Words */}
        <div style={sectionBox}>
          <h3 style={sectionTitle}>Most Overdue Words</h3>
          <OverdueWordsTable words={overdueWords} />
        </div>

        {/* Confusable Pairs */}
        <div style={sectionBox}>
          <h3 style={sectionTitle}>Confusable Pairs</h3>
          <ConfusablePairsList pairs={confusablePairs} />
        </div>
      </div>
    </div>
  );
}
