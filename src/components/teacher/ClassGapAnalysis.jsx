import React, { useState, useMemo } from 'react';
import {
  getHardestWords,
  getClassConfusedPairs,
  getWeakestClassSkills,
  getCoverageGaps,
} from '../../utils/teacherAnalytics.js';

const SKILL_LABELS = {
  recall: 'Recall', reading: 'Reading', listening: 'Listening',
  production: 'Speaking', phonetics: 'Phonetics', writing: 'Writing',
};

const SKILL_COLORS = {
  recall: '#d4a030', reading: '#34d399', listening: '#38bdf8',
  production: '#f87171', phonetics: '#a78bfa', writing: '#fb923c',
};

function easeColor(ease) {
  if (ease < 1.5) return '#f87171';
  if (ease < 2.0) return '#f59e0b';
  return '#34d399';
}

// ── Sub-sections ─────────────────────────────────────────────────────────────

function HardestWordsTable({ words }) {
  if (words.length === 0) {
    return <p style={{ fontSize: 12, color: '#8a7a60' }}>Not enough data yet.</p>;
  }
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
      <thead>
        <tr style={{ borderBottom: '1px solid rgba(200,160,80,0.1)' }}>
          {['Hanzi', 'Pinyin', 'English', 'Avg Ease', 'Students'].map(h => (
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
            <td style={{ padding: '6px 8px', color: '#7a6a52', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w.english}</td>
            <td style={{ padding: '6px 8px', color: easeColor(w.avgEase), fontVariantNumeric: 'tabular-nums' }}>{w.avgEase}</td>
            <td style={{ padding: '6px 8px', color: '#9a8a6a', fontVariantNumeric: 'tabular-nums' }}>{w.studentCount}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ClassConfusedPairs({ pairs }) {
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
          <span style={{ color: '#7a6a52', fontSize: 11, marginLeft: 6 }}>
            {p.studentCount} student{p.studentCount !== 1 ? 's' : ''} · {p.totalConfusions}×
          </span>
        </div>
      ))}
    </div>
  );
}

function WeakestSkillsChart({ skills }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {skills.map(s => (
        <div key={s.skill} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11, color: SKILL_COLORS[s.skill], minWidth: 70, textAlign: 'right' }}>
            {SKILL_LABELS[s.skill]}
          </span>
          <div style={{ flex: 1, height: 10, borderRadius: 5, background: '#1a1208', overflow: 'hidden' }}>
            <div style={{
              width: `${Math.max((s.avgScore / 1) * 100, 2)}%`,
              height: '100%',
              background: SKILL_COLORS[s.skill],
              borderRadius: 5,
              opacity: 0.7,
              transition: 'width 0.3s',
            }} />
          </div>
          <span style={{ fontSize: 11, color: '#7a6a52', minWidth: 30, fontVariantNumeric: 'tabular-nums' }}>
            {Math.round(s.avgScore * 100)}%
          </span>
        </div>
      ))}
    </div>
  );
}

function CoverageGapsTable({ gaps }) {
  if (gaps.length === 0) {
    return <p style={{ fontSize: 12, color: '#8a7a60' }}>No major coverage gaps — good progress!</p>;
  }
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
      <thead>
        <tr style={{ borderBottom: '1px solid rgba(200,160,80,0.1)' }}>
          {['Hanzi', 'Pinyin', 'English', 'HSK', '% Unseen'].map(h => (
            <th key={h} style={{
              textAlign: 'left', padding: '4px 8px', color: '#7a6a52',
              fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em',
            }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {gaps.slice(0, 15).map(g => (
          <tr key={g.id} style={{ borderBottom: '1px solid rgba(200,160,80,0.04)' }}>
            <td style={{ padding: '6px 8px', color: '#e8c868', fontSize: 14 }}>{g.hanzi}</td>
            <td style={{ padding: '6px 8px', color: '#9a8a6a' }}>{g.pinyin}</td>
            <td style={{ padding: '6px 8px', color: '#7a6a52', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.english}</td>
            <td style={{ padding: '6px 8px', color: '#7a6a52' }}>{g.hsk}</td>
            <td style={{ padding: '6px 8px', color: g.pctUnseen > 75 ? '#f87171' : '#f59e0b', fontVariantNumeric: 'tabular-nums' }}>{g.pctUnseen}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ── Main Component ───────────────────────────────────────────────────────────

export default function ClassGapAnalysis({ students, hskLevel, panel }) {
  const [expanded, setExpanded] = useState(false);

  const hardestWords = useMemo(() => getHardestWords(students, 15), [students]);
  const confusedPairs = useMemo(() => getClassConfusedPairs(students, 10), [students]);
  const weakestSkills = useMemo(() => getWeakestClassSkills(students), [students]);
  const coverageGaps = useMemo(() => getCoverageGaps(students, hskLevel), [students, hskLevel]);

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
    <div style={panel}>
      <button
        onClick={() => setExpanded(!expanded)}
        style={{
          background: 'none', border: 'none', color: '#e8c868',
          fontSize: 15, cursor: 'pointer', fontFamily: "'Cormorant Garamond', serif",
          padding: 0, display: 'flex', alignItems: 'center', gap: 8,
          width: '100%', textAlign: 'left',
        }}
      >
        <span style={{
          display: 'inline-block', transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)',
          transition: 'transform 0.2s', fontSize: 12,
        }}>▶</span>
        Gap Analysis
        <span style={{ fontSize: 11, color: '#7a6a52', fontWeight: 400, marginLeft: 4 }}>
          {expanded ? '(click to collapse)' : '(click to expand)'}
        </span>
      </button>

      {expanded && (
        <div style={{ marginTop: 16 }}>
          {/* Hardest Words */}
          <div style={sectionBox}>
            <h3 style={sectionTitle}>Hardest Words</h3>
            <HardestWordsTable words={hardestWords} />
          </div>

          {/* Most Confused Pairs */}
          <div style={sectionBox}>
            <h3 style={sectionTitle}>Most Confused Pairs</h3>
            <ClassConfusedPairs pairs={confusedPairs} />
          </div>

          {/* Weakest Skills */}
          <div style={sectionBox}>
            <h3 style={sectionTitle}>Weakest Skills (Class Average)</h3>
            <WeakestSkillsChart skills={weakestSkills} />
          </div>

          {/* Coverage Gaps */}
          <div style={sectionBox}>
            <h3 style={sectionTitle}>Coverage Gaps (Unseen by &gt;50% of class)</h3>
            <CoverageGapsTable gaps={coverageGaps} />
          </div>
        </div>
      )}
    </div>
  );
}
