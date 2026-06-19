import { useMemo } from 'react';
import { SKILLS } from './data.js';
import vocabAll from '../hsk-vocabulary.json';
import SkillRadar from './SkillRadar.jsx';
import HelpTip from './HelpTip.jsx';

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
    tier: snapshot.daily?.tier ?? null,
  };
  const todayRank = daily.tier?.current
    ? `${daily.tier.current.hanzi} ${daily.tier.current.en}`
    : 'Not started';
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
            <Big label="Words studied" value={studiedCount} sub={`${masteredCount} mastered`}
              help="Words you've touched at least once. “Mastered” means a word has survived enough correctly-spaced reviews that it's settled into long-term memory." />
            <Big label="Day streak" value={streak.count}
              help="Consecutive days studied. A little every day beats a lot once a week — that's how spacing turns into retention." />
            <Big label="Mastery" value={`${Math.round(overallMastery * 100)}%`}
              help="Your average strength across every word and skill you've studied — a 0–100% read on how durably it's all stored. It rises as reviews succeed and dips as words fall due, so it reflects what you truly know right now, not just what you've seen." />
            <Big label="Today" value={`${daily.current} / ${daily.goal}`} sub={todayRank}
              help="Words studied today against your daily goal, and the scholar rank you've reached for it. Resets each morning." />
          </div>
        </div>
      </div>

      {/* Heatmap */}
      <div className="mn-section" style={isDesktop ? { padding: 0, marginTop: 0 } : undefined}>
        <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          Last {WEEKS} weeks
          <HelpTip title="Activity heatmap">
            Each square is a day; darker means more reviews. Seeing your consistency at a glance is motivating — gaps show where the streak broke, and a steady wall of green is the single best predictor of progress.
          </HelpTip>
        </div>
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
        <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          By HSK level
          <HelpTip title="HSK levels">
            HSK is China's official proficiency standard. We cover its first three levels — the ~600 highest-frequency words that unlock everyday conversation. These bars show how much of each level you've touched, so you always know how close you are to finishing one.
          </HelpTip>
        </div>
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
                <div className="mn-caption" style={{ marginTop: 6, fontSize: 12 }}>
                  {Math.round(pct * 100)}% of words touched
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Skill strength — the radar. Average maturity of each skill's spaced
          scheduling (partial credit, continuous). Distinct from skill mastery
          below, which counts only fully-mastered words. */}
      <div className="mn-section" style={{ marginBottom: 20, padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 24 : undefined }}>
        <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          Skill strength
          <HelpTip title="Skill strength">
            How mature each skill's spacing is — the average gap your reviews have earned, as a share of the 14-day “locked in” interval. It rises gradually with every correct review, so a skill you've half-learned still shows real progress here. The same word can be strong in one skill and weak in another; tap a skill to drill only that.
          </HelpTip>
        </div>
        <div className="mn-caption" style={{ marginTop: -2, marginBottom: 8 }}>
          Average scheduling maturity per skill — partial credit, grows with every review.
        </div>
        <div className="mn-card" style={{ padding: '18px 16px 16px' }}>
          <SkillRadar srsMap={srsMap} size={isDesktop ? 280 : 252} onSelectSkill={onStudy} />
        </div>
      </div>

      {/* Skill mastery — the bars. Share of studied words that have crossed the
          mastery threshold for each skill (binary, all-or-nothing). Reads lower
          than strength above because a word must be fully mastered to count. */}
      <div className="mn-section" style={{ marginBottom: 20, padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 24 : undefined }}>
        <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          Skill mastery
          <HelpTip title="Skill mastery">
            The share of the words you've studied in each skill that are fully mastered — survived enough correctly-spaced reviews to count as locked in. It's stricter than the strength radar above: a word only counts once it crosses the line, so this naturally reads lower while words are still on their way.
          </HelpTip>
        </div>
        <div className="mn-caption" style={{ marginTop: -2, marginBottom: 8 }}>
          Share of studied words fully mastered per skill — counts a word only once it's locked in.
        </div>
        <div className="mn-list">
          {SKILLS.map(s => {
            const { studied, mastered } = skillMastery[s.key];
            const pct = studied ? mastered / studied : 0;
            return (
              <div key={s.key} className="mn-row">
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                    <div>
                      <span style={{ fontSize: 15, fontWeight: 500 }}>{s.label}</span>
                      <span className="mn-caption" style={{ marginLeft: 8 }}>{s.hint}</span>
                    </div>
                    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6 }}>
                      <span className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-3)' }}>
                        {studied ? `${mastered} / ${studied}` : 'none studied'}
                      </span>
                      <span className="mn-mono" style={{ fontSize: 13 }}>{Math.round(pct * 100)}%</span>
                    </span>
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

function Big({ label, value, sub, help }) {
  return (
    <div>
      <div className="mn-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        {label}
        {help && <HelpTip size={13} label={`About ${label}`}>{help}</HelpTip>}
      </div>
      <div className="mn-mono" style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 2 }}>
        {value}
      </div>
      {sub && <div className="mn-caption" style={{ fontSize: 12, marginTop: 1 }}>{sub}</div>}
    </div>
  );
}
