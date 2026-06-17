import { SKILLS } from './data.js';

export default function Stats({ snapshot, isDesktop }) {
  const { studiedCount, streak, heat, overallMastery, skillMastery } = snapshot;
  const daily = {
    current: snapshot.daily?.current ?? 0,
    goal: snapshot.daily?.goal ?? 20,
  };
  const grid = heat?.weeks || [];
  const allDays = grid.flat();
  const totalDaysActive = allDays.filter(d => d.count > 0).length;
  const totalReps = allDays.reduce((a, d) => a + (d.count || 0), 0);
  const WEEKS = grid.length;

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
            <Big label="Words studied" value={studiedCount} />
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
            <span className="mn-caption">{totalDaysActive} active days · {totalReps} reps</span>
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

      {/* Skills breakdown */}
      <div className="mn-section" style={{ marginBottom: 20, padding: isDesktop ? 0 : undefined }}>
        <div className="mn-section-head">By skill</div>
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

function Big({ label, value }) {
  return (
    <div>
      <div className="mn-eyebrow">{label}</div>
      <div className="mn-mono" style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 2 }}>
        {value}
      </div>
    </div>
  );
}
