import React, { useState, useMemo } from 'react';
import {
  getHardestWords,
  getClassConfusedPairs,
  getWeakestClassSkills,
  getCoverageGaps,
} from '../../utils/teacherAnalytics.js';
import { t, getSkillLabel, getWordTranslation } from '../../utils/i18n.js';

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

function HardestWordsTable({ words, uiLanguage = 'en' }) {
  if (words.length === 0) {
    return <p style={{ fontSize: 13, color: '#b79d73' }}>{t(uiLanguage, 'Not enough data yet.')}</p>;
  }
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
      <thead>
        <tr style={{ borderBottom: '1px solid rgba(200,160,80,0.1)' }}>
          {[t(uiLanguage, 'Hanzi'), t(uiLanguage, 'Pinyin'), t(uiLanguage, 'English Meaning'), t(uiLanguage, 'Avg Ease'), t(uiLanguage, 'Students')].map(h => (
            <th key={h} style={{
              textAlign: 'left', padding: '6px 8px', color: '#c5b088',
              fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em',
            }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {words.map(w => (
          <tr key={w.id} style={{ borderBottom: '1px solid rgba(200,160,80,0.04)' }}>
            <td style={{ padding: '8px 8px', color: '#f1cf7a', fontSize: 15 }}>{w.hanzi}</td>
            <td style={{ padding: '8px 8px', color: '#d0bc94' }}>{w.pinyin}</td>
            <td style={{ padding: '8px 8px', color: '#c5b088', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{getWordTranslation(w, uiLanguage)}</td>
            <td style={{ padding: '6px 8px', color: easeColor(w.avgEase), fontVariantNumeric: 'tabular-nums' }}>{w.avgEase}</td>
            <td style={{ padding: '6px 8px', color: '#d0bc94', fontVariantNumeric: 'tabular-nums' }}>{w.studentCount}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ClassConfusedPairs({ pairs, uiLanguage = 'en' }) {
  if (pairs.length === 0) {
    return <p style={{ fontSize: 13, color: '#b79d73' }}>{t(uiLanguage, 'No confusable pairs recorded yet.')}</p>;
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {pairs.map((p, i) => (
        <div key={i} style={{
          padding: '6px 12px', borderRadius: 8,
          background: 'rgba(200,160,80,0.06)',
          border: '1px solid rgba(200,160,80,0.12)',
          fontSize: 14, color: '#eadfc4',
        }}>
          <span style={{ color: '#f1cf7a' }}>{p.wordA.hanzi}</span>
          <span style={{ color: '#9b7f57', margin: '0 6px' }}>↔</span>
          <span style={{ color: '#f1cf7a' }}>{p.wordB.hanzi}</span>
          <span style={{ color: '#c5b088', fontSize: 11, marginLeft: 6 }}>
            {t(uiLanguage, p.studentCount === 1 ? '{count} student · {total}×' : '{count} students · {total}×', { count: p.studentCount, total: p.totalConfusions })}
          </span>
        </div>
      ))}
    </div>
  );
}

function WeakestSkillsChart({ skills, uiLanguage = 'en' }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {skills.map(s => (
        <div key={s.skill} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11, color: SKILL_COLORS[s.skill], minWidth: 70, textAlign: 'right' }}>
            {getSkillLabel(s.skill, uiLanguage)}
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
            <span style={{ fontSize: 11, color: '#c5b088', minWidth: 38, fontVariantNumeric: 'tabular-nums' }}>
            {Math.round(s.avgScore * 100)}%
          </span>
        </div>
      ))}
    </div>
  );
}

function CoverageGapsTable({ gaps, uiLanguage = 'en' }) {
  if (gaps.length === 0) {
    return <p style={{ fontSize: 13, color: '#b79d73' }}>{t(uiLanguage, 'No major coverage gaps — good progress!')}</p>;
  }
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
      <thead>
        <tr style={{ borderBottom: '1px solid rgba(200,160,80,0.1)' }}>
          {[t(uiLanguage, 'Hanzi'), t(uiLanguage, 'Pinyin'), t(uiLanguage, 'English Meaning'), 'HSK', t(uiLanguage, '% Unseen')].map(h => (
            <th key={h} style={{
              textAlign: 'left', padding: '6px 8px', color: '#c5b088',
              fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em',
            }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {gaps.slice(0, 15).map(g => (
          <tr key={g.id} style={{ borderBottom: '1px solid rgba(200,160,80,0.04)' }}>
            <td style={{ padding: '8px 8px', color: '#f1cf7a', fontSize: 15 }}>{g.hanzi}</td>
            <td style={{ padding: '8px 8px', color: '#d0bc94' }}>{g.pinyin}</td>
            <td style={{ padding: '8px 8px', color: '#c5b088', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{getWordTranslation(g, uiLanguage)}</td>
            <td style={{ padding: '8px 8px', color: '#c5b088' }}>{g.hsk}</td>
            <td style={{ padding: '6px 8px', color: g.pctUnseen > 75 ? '#f87171' : '#f59e0b', fontVariantNumeric: 'tabular-nums' }}>{g.pctUnseen}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ── Main Component ───────────────────────────────────────────────────────────

export default function ClassGapAnalysis({ students, hskLevel, panel, uiLanguage = 'en' }) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
  const [expanded, setExpanded] = useState(false);

  const hardestWords = useMemo(() => getHardestWords(students, 15), [students]);
  const confusedPairs = useMemo(() => getClassConfusedPairs(students, 10), [students]);
  const weakestSkills = useMemo(() => getWeakestClassSkills(students), [students]);
  const coverageGaps = useMemo(() => getCoverageGaps(students, hskLevel), [students, hskLevel]);

  const sectionTitle = {
    fontSize: 16, color: '#f1cf7a', margin: '0 0 12px', fontWeight: 600,
    letterSpacing: '0.04em',
  };

  const sectionBox = {
    background: 'rgba(200,160,80,0.03)',
    border: '1px solid rgba(200,160,80,0.08)',
    borderRadius: 12, padding: '18px 18px', marginBottom: 14,
  };

  return (
    <div style={panel}>
      <button
        onClick={() => setExpanded(!expanded)}
        style={{
          background: 'none', border: 'none', color: '#f1cf7a',
          fontSize: 18, cursor: 'pointer', fontFamily: "'Cinzel', serif",
          padding: 0, display: 'flex', alignItems: 'center', gap: 8,
          width: '100%', textAlign: 'left',
        }}
      >
        <span style={{
          display: 'inline-block', transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)',
          transition: 'transform 0.2s', fontSize: 12,
        }}>▶</span>
        {tt('Gap Analysis')}
        <span style={{ fontSize: 12, color: '#c5b088', fontWeight: 400, marginLeft: 4 }}>
          {expanded ? tt('(click to collapse)') : tt('(click to expand)')}
        </span>
      </button>

      {expanded && (
        <div style={{ marginTop: 16 }}>
          {/* Hardest Words */}
          <div style={sectionBox}>
            <h3 style={sectionTitle}>{tt('Hardest Words')}</h3>
            <HardestWordsTable words={hardestWords} uiLanguage={uiLanguage} />
          </div>

          {/* Most Confused Pairs */}
          <div style={sectionBox}>
            <h3 style={sectionTitle}>{tt('Most Confused Pairs')}</h3>
            <ClassConfusedPairs pairs={confusedPairs} uiLanguage={uiLanguage} />
          </div>

          {/* Weakest Skills */}
          <div style={sectionBox}>
            <h3 style={sectionTitle}>{tt('Weakest Skills (Class Average)')}</h3>
            <WeakestSkillsChart skills={weakestSkills} uiLanguage={uiLanguage} />
          </div>

          {/* Coverage Gaps */}
          <div style={sectionBox}>
            <h3 style={sectionTitle}>{tt('Coverage Gaps (Unseen by >50% of class)')}</h3>
            <CoverageGapsTable gaps={coverageGaps} uiLanguage={uiLanguage} />
          </div>
        </div>
      )}
    </div>
  );
}
