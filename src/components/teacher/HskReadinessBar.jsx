import React from 'react';

const COLORS = {
  mastered: '#34d399',  // green
  fragile: '#f59e0b',   // amber
  unseen: '#3a3020',    // dark
};

/**
 * Stacked horizontal bar showing mastered / fragile / unseen word distribution.
 * @param {{ mastered: number, fragile: number, unseen: number, total: number }} readiness
 * @param {boolean} compact - If true, renders a slim bar (for table rows)
 */
export default function HskReadinessBar({ readiness, compact = false }) {
  if (!readiness || readiness.total === 0) {
    return <span style={{ fontSize: 11, color: '#5a4a3a' }}>No data</span>;
  }

  const { mastered, fragile, unseen, total } = readiness;
  const pctM = (mastered / total) * 100;
  const pctF = (fragile / total) * 100;
  const barH = compact ? 8 : 14;

  return (
    <div style={{ minWidth: compact ? 100 : 180 }}>
      {/* Stacked bar */}
      <div style={{
        display: 'flex', height: barH, borderRadius: barH / 2,
        overflow: 'hidden', background: COLORS.unseen,
        border: '1px solid rgba(200,160,80,0.1)',
      }}>
        {pctM > 0 && (
          <div style={{ width: `${pctM}%`, background: COLORS.mastered, transition: 'width 0.3s' }} />
        )}
        {pctF > 0 && (
          <div style={{ width: `${pctF}%`, background: COLORS.fragile, transition: 'width 0.3s' }} />
        )}
      </div>

      {/* Label */}
      <div style={{
        display: 'flex', gap: 6, marginTop: compact ? 2 : 4,
        fontSize: compact ? 10 : 11, color: '#9a8a6a',
      }}>
        <span style={{ color: COLORS.mastered }}>{mastered}</span>
        <span>/</span>
        <span style={{ color: COLORS.fragile }}>{fragile}</span>
        <span>/</span>
        <span style={{ color: '#5a4a3a' }}>{unseen}</span>
        {!compact && (
          <span style={{ color: '#5a4a3a', marginLeft: 2 }}>
            ({Math.round(pctM)}% ready)
          </span>
        )}
      </div>
    </div>
  );
}
