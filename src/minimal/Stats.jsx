import { useMemo } from 'react';
import { SKILLS } from './data.js';
import vocabAll from '../hsk-vocabulary.json';
import SkillRadar from './SkillRadar.jsx';

// Pre-compute per-HSK totals once (HSK 1–3 is the app's scope)
const HSK_TOTALS = (() => {
  const t = { 1: 0, 2: 0, 3: 0 };
  for (const v of vocabAll) {
    if (t[v.hsk] != null) t[v.hsk] += 1;
  }
  return t;
})();
const HSK_PALETTE = {
  1: 'var(--mn-success)',
  2: 'var(--mn-tint)',
  3: 'var(--mn-skill-phonetics)',
};

export default function Stats({ snapshot, isDesktop, onStudy }) {
  const { studiedCount, masteredCount = 0, streak, heat, overallMastery, skillMastery, srsMap } = snapshot;
  const daily = {
    current: snapshot.daily?.current ?? 0,
    goal: snapshot.daily?.goal ?? 20,
  };
  const grid = heat?.weeks || [];
  const allDays = grid.flat();
  const totalDaysActive = allDays.filter(d => d.count > 0).length;
  const totalReps = allDays.reduce((a, d) => a + (d.count || 0), 0);
  const WEEKS = grid.length;

  // Count studied words per HSK level (a word counts as studied if any skill has reps > 0)
  const hskStudied = useMemo(() => {
    const out = { 1: 0, 2: 0, 3: 0 };
    if (!srsMap) return out;
    for (const id of Object.keys(srsMap)) {
      const card = srsMap[id];
      if (!card || typeof card !== 'object') continue;
      const v = vocabAll.find(x => x.id === id);
      if (!v || out[v.hsk] == null) continue;
      const any = SKILLS.some(s => (card[s.key]?.repetitions || 0) > 0);
      if (any) out[v.hsk] += 1;
    }
    return out;
  }, [srsMap]);

  return (
    <div className="mn-enter">
      <div style={{ padding: isDesktop ? '4px 0 4px' : '12px 20px 4px' }}>
        <div className="mn-display">Progress</div>
      </div>

      {/* Top row: headline stats + heatmap. Two-column on desktop, stacked on mobile. */}
      <div style={isDesktop ? {
        display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.3fr)', gap: 24, marginTop: 16,
      } : undefined}>

      {/* Headline stats */}
      <div className="mn-section" style={isDesktop ? { padding: 0, marginTop: 0 } : undefined}>
        <div className="mn-card-lg" style={{ padding: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
            <Big label="Words studied" value={studiedCount} sub={`${masteredCount} mastered`} />
            <Big label="Day streak" value={streak.count} />
            <Big label="Mastery" value={`${Math.round(overallMastery * 100)}%`} />
            <Big label="Today" value={`${daily.current} / ${daily.goal}`} />
          </div>
        </div>
      </div>

      {/* Heatmap */}
      <div className="mn-section" style={isDesktop ? { padding: 0, marginTop: 0 } : undefined}>
        <div className="mn-section-head">Last {WEEKS} weeks</div>
        <div className="mn-card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', gap: 3, overflowX: 'auto' }} className="scrollbar-hide">
            {grid.map((col, w) => (
              <div key={w} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {col.map((cell, d) => (
                  <div
                    key={d}
                    className={`mn-heat-cell ${cell.future ? '' : `mn-heat-${cell.level}`}`}
                    title={`${cell.date}: ${cell.count}`}
                    style={cell.future ? { opacity: 0.25 } : {}}
                  />
                ))}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
            <span className="mn-caption">
              {totalDaysActive} active {totalDaysActive === 1 ? 'day' : 'days'} · {totalReps} {totalReps === 1 ? 'rep' : 'reps'}
            </span>
            <div style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
              <span className="mn-caption">Less</span>
              {[0, 1, 2, 3, 4].map(lvl => (
                <div key={lvl} className={`mn-heat-cell ${lvl === 0 ? '' : `mn-heat-${lvl}`}`} />
              ))}
              <span className="mn-caption">More</span>
            </div>
          </div>
        </div>
      </div>

      </div>

      {/* By HSK level */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 24 : undefined }}>
        <div className="mn-section-head">By HSK level</div>
        <div style={{
          display: 'grid',
          gridTemplateColumns: isDesktop ? 'repeat(3, minmax(0, 1fr))' : '1fr',
          gap: 10,
        }}>
          {[1, 2, 3].map(level => {
            const total = HSK_TOTALS[level] || 0;
            const done = hskStudied[level] || 0;
            const pct = total ? done / total : 0;
            const color = HSK_PALETTE[level];
            return (
              <div key={level} className="mn-card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>HSK {level}</span>
                  <span className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>
                    {done}<span style={{ color: 'var(--mn-text-3)' }}> / {total}</span>
                  </span>
                </div>
                <div className="mn-skillbar" style={{ marginTop: 10 }}>
                  <span style={{ width: `${pct * 100}%`, background: color }} />
                </div>
                <div className="mn-caption" style={{ marginTop: 6, fontSize: 11 }}>
                  {Math.round(pct * 100)}% of words touched
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Skills breakdown */}
      <div className="mn-section" style={{ marginBottom: 20, padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 24 : undefined }}>
        <div className="mn-section-head">By skill</div>
        <div className="mn-card" style={{ padding: '18px 16px 16px', marginBottom: 10 }}>
          <SkillRadar srsMap={srsMap} size={isDesktop ? 280 : 252} onSelectSkill={onStudy} />
        </div>
        <div className="mn-list">
          {SKILLS.map(s => {
            const { studied, mastered } = skillMastery[s.key];
            const pct = studied ? mastered / studied : 0;
            return (
              <div key={s.key} className="mn-row">
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <div>
                      <span style={{ fontSize: 15, fontWeight: 500 }}>{s.label}</span>
                      <span className="mn-caption" style={{ marginLeft: 8 }}>{s.hint}</span>
                    </div>
                    <span className="mn-mono" style={{ fontSize: 13 }}>{Math.round(pct * 100)}%</span>
                  </div>
                  <div className="mn-skillbar">
                    <span style={{ width: `${pct * 100}%`, background: s.color }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Big({ label, value, sub }) {
  return (
    <div>
      <div className="mn-eyebrow">{label}</div>
      <div className="mn-mono" style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 2 }}>
        {value}
      </div>
      {sub && <div className="mn-caption" style={{ fontSize: 11, marginTop: 1 }}>{sub}</div>}
    </div>
  );
}
