import { useMemo } from 'react';
import { SKILLS, topConfusedPairs, HSK_TOTALS } from './data.js';
import { getDailyTier, DAILY_TIERS } from './dailyTiers.js';
import { DRILLS, LAST_UNLOCK, isDrillUnlocked, getDrill } from './drills.js';
import { isDrillContentReady } from './drillContentReady.js';
import { buildStudiedIdSet, computeSkillProfile } from '../utils/srs.js';
import { charProgressCounts } from './charLedger.js';
import { computeCoverage } from './charCoverage.js';
import { CHAR_TOTAL } from '../constants/charFrequency.js';
import { masterySummary } from './phoneticsLedger.js';
import { grammarKnowledgeSummary } from './grammarTruth.js';
import SkillRadar from './SkillRadar.jsx';
import HelpTip from './HelpTip.jsx';
import TierEmblem from './TierEmblem.jsx';
import { useUiLanguage } from './useUiLanguage.js';

// HSK_TOTALS is the live object from vocabData (refreshed when packs 2/3 merge).
const HSK_PALETTE = {
  1: 'var(--mn-success)',
  2: 'var(--mn-tint)',
  3: 'var(--mn-skill-phonetics)',
};

// Friendly label for a heatmap cell's 'YYYY-MM-DD' date (e.g. "Mon, Jul 1").
// Parsed as a local date so the weekday matches the grid the user sees.
const HEAT_LABEL_FMT = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
function heatLabel(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return HEAT_LABEL_FMT.format(new Date(y, m - 1, d));
}

export default function Stats({ snapshot, progressReady = true, isDesktop, onStudy }) {
  const { t } = useUiLanguage();
  const {
    learnedCount, masteredCount = 0, streak, heat, skillMastery, srsMap,
    // Vocabulary-progress funnel (monotonic headlines, scoped HSK 1–3):
    // discovered ⊇ studiedEver ⊇ mastered; forgotten ⊆ studiedEver.
    discoveredCount = 0, studiedEverCount = 0, forgottenCount = 0,
    learnedByHskLevel, masteredByHskLevel,
    rankRecords = { bestIndex: -1, dragonDays: 0 },
    itemsStudied = 0,
  } = snapshot;
  // Official learned counts: the same current SRS mastery definition as Today’s
  // HSK ring. A word in Learning never gets silently folded into this bar.
  const earnedLearnedCount = learnedCount ?? masteredCount;
  const hskLearned = learnedByHskLevel || masteredByHskLevel || { 1: 0, 2: 0, 3: 0 };
  // Headline "Skill strength" = the mean of the radar's six spokes (same
  // computeSkillProfile scores, untested skills counting as 0), so the big
  // number up top IS the summary of the radar below — one name, one measure.
  // (The old headline averaged the strict per-skill mastery ratios instead,
  // which shared a name with the radar while disagreeing with its numbers.)
  const skillStrength = useMemo(() => {
    const profile = computeSkillProfile(srsMap || {});
    return SKILLS.reduce((sum, s) => sum + (profile[s.key] || 0), 0) / SKILLS.length;
  }, [srsMap]);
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
  // Today's cell gets a quiet "you are here" ring. Match on the same local
  // date string the heatmap builder uses ('YYYY-MM-DD').
  const todayStr = (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  })();
  // The streak number earns the Home "living flame" once it's a real habit
  // (7+/30+/100+). Presentational only — derived from the same streak count.
  const streakCount = streak?.count || 0;
  const flameLevel = streakCount >= 100 ? 3 : streakCount >= 30 ? 2 : streakCount >= 7 ? 1 : 0;

  // Each active day's RANK is a pure function of that day's word count and the
  // current goal (getDailyTier), so we can colour every heatmap cell by the rank
  // it earned and tally a distribution — no extra per-day storage needed. (Past
  // days are scored against today's goal; the rank is inherently goal-relative.)
  const dayRank = (count) => (count > 0 ? getDailyTier(count, daily.goal).current : null);
  const rankDist = {};
  for (const dd of allDays) {
    const r = dayRank(dd.count);
    if (r) rankDist[r.id] = (rankDist[r.id] || 0) + 1;
  }
  const topRank = DAILY_TIERS.reduce((best, t) => {
    const n = rankDist[t.id] || 0;
    return n > (best?.days || 0) ? { tier: t, days: n } : best;
  }, null);

  const bestTier = rankRecords.bestIndex >= 0 ? DAILY_TIERS[rankRecords.bestIndex] : null;
  const confusionPairs = useMemo(() => topConfusedPairs(srsMap, 6), [srsMap]);
  const lookAlikesDrill = getDrill('look-alikes') || { status: 'soon', unlockAt: 99999 };
  const studiedSet = useMemo(() => buildStudiedIdSet(srsMap), [srsMap]);
  const lookAlikesUnlocked = isDrillUnlocked(lookAlikesDrill, itemsStudied)
    && isDrillContentReady(lookAlikesDrill, studiedSet, srsMap, snapshot?.hsk || [1, 2, 3]);

  // Knowledge ledgers refresh each render (same pattern as Home).
  const charCounts = useMemo(() => charProgressCounts(srsMap), [srsMap]);
  const charCov = useMemo(() => computeCoverage(srsMap), [srsMap]);
  const ear = masterySummary();
  const grammarKnow = useMemo(
    () => grammarKnowledgeSummary(itemsStudied, snapshot?.hsk || [1, 2, 3]),
    [itemsStudied, snapshot?.hsk],
  );
  const todayTier = daily.tier?.current;
  // HSK 1–3 bank size — same scope as Today’s meanings funnel.
  const hskBankTotal = useMemo(
    () => [1, 2, 3].reduce((sum, lvl) => sum + (HSK_TOTALS[lvl] || 0), 0),
    [],
  );
  // Funnel slices — identical math to FunnelBar / Today so numbers never disagree.
  const funnelSlices = useMemo(() => {
    const masteredN = Math.max(0, earnedLearnedCount);
    const forgottenN = Math.max(0, forgottenCount);
    const learningN = Math.max(0, studiedEverCount - masteredN - forgottenN);
    const seenN = Math.max(0, discoveredCount - studiedEverCount);
    return { seenN, learningN, forgottenN, masteredN };
  }, [discoveredCount, studiedEverCount, earnedLearnedCount, forgottenCount]);
  // Written-Chinese reach: Learning + Learned tokens among frequency-ranked HSK chars.
  const textReachPct = Math.min(
    1,
    (charCov.tokenPct || 0) + (charCov.learningTokenPct || 0),
  );
  const soundElementPct = ear.elementsTotal
    ? (ear.elementsPassed || 0) / Math.max(1, ear.elementsTotal)
    : 0;

  return (
    <div className="mn-stagger">
      <div style={{ padding: isDesktop ? '4px 0 4px' : '12px 20px 4px' }}>
        <div className="mn-display">{t('Progress')}</div>
      </div>

      {/* ── 1. TODAY (priority) — habit, goal, calendar ───────────────────── */}
      <div className="mn-section" style={isDesktop ? { paddingTop: 8 } : undefined}>
        <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginBottom: 8 }}>
          {t('Today')}
          <HelpTip title={t('Today’s progress')}>
            Your daily habit first: streak, cards toward the goal, and the animal form you earned. The calendar shows which form each day became — 蛇 to 龙.
          </HelpTip>
        </div>
        <div style={isDesktop ? {
          display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.15fr)', gap: 16,
        } : { display: 'flex', flexDirection: 'column', gap: 12 }}>

          <div className="mn-card-lg" style={{ padding: 18 }}>
            {/* Today’s form — emblem + ladder color aligned with Home / celebration */}
            {todayTier && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16,
                paddingBottom: 14,
                borderBottom: '0.5px solid var(--mn-divider)',
              }}>
                <TierEmblem id={todayTier.id} size={44} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="mn-eyebrow" style={{ color: todayTier.color }}>{t('Today’s form')}</div>
                  <div style={{ fontSize: 18, fontWeight: 650, color: todayTier.color, marginTop: 2 }}>
                    <span className="mn-hanzi" style={{ marginRight: 6 }}>{todayTier.hanzi}</span>
                    {todayTier.en}
                  </div>
                  {daily.tier?.next && (
                    <div className="mn-caption" style={{ marginTop: 2 }}>
                      Next · {daily.tier.next.hanzi} {daily.tier.next.en}
                      {daily.tier.toNext > 0 ? ` · ${daily.tier.toNext} more` : ''}
                    </div>
                  )}
                  {daily.tier?.atApex && (
                    <div className="mn-caption" style={{ marginTop: 2, color: 'var(--mn-rank-dragon)' }}>
                      Apex — 龙 for the day
                    </div>
                  )}
                </div>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <Big label={t('Day streak')} value={streak.count}
                emphasis accent={streakCount > 0 ? 'var(--mn-warn)' : undefined}
                flameLevel={flameLevel}
                help="Consecutive days studied. A little every day beats a lot once a week." />
              <Big label={t('Today')} value={`${daily.current} / ${daily.goal}`}
                sub={todayRank}
                emphasis accent={todayTier?.color || undefined}
                help="Cards done today against your daily goal, and the animal form you’ve reached." />
              <Big label={t('Skill strength')} value={`${Math.round(skillStrength * 100)}%`}
                accent="var(--mn-success)"
                help="Average of your six skills — same numbers as the radar below." />
              <Big label={t('Meanings')} value={progressReady ? discoveredCount : '—'}
                sub={progressReady ? `${earnedLearnedCount} learned · ${forgottenCount} to refresh` : '…'}
                help="Meanings you’ve met across HSK 1–3. The top of your learning funnel." />
            </div>
            {progressReady && (
            <FunnelBar
              discovered={discoveredCount}
              mastered={earnedLearnedCount}
              studiedEver={studiedEverCount}
              forgotten={forgottenCount}
            />
            )}
          </div>

          <div className="mn-card-lg" style={{ padding: 16 }}>
            <div className="mn-eyebrow" style={{ marginBottom: 10 }}>
              Last {WEEKS} weeks
            </div>
            <div className="mn-heat-rankgrid mn-heat-animals">
              {grid.map((col, w) => (
                <div key={w}>
                  {col.map((cell, d) => {
                    const isToday = cell.date === todayStr;
                    const isFuture = cell.date > todayStr;
                    const rank = isFuture ? null : dayRank(cell.count);
                    const label = `${heatLabel(cell.date)} · ${cell.count} ${cell.count === 1 ? 'rep' : 'reps'}${rank ? ` · ${rank.hanzi} ${rank.en}` : ''}${isToday ? ' · today' : ''}`;
                    const edge = w >= WEEKS - 2 ? 'mn-heat-tip-end' : w === 0 ? 'mn-heat-tip-start' : '';
                    const icon = rank?.hanzi || '';
                    return (
                      <div
                        key={d}
                        className={[
                          'mn-heat-cell',
                          'mn-heat-animal',
                          isToday ? 'mn-heat-today' : '',
                          edge,
                        ].filter(Boolean).join(' ')}
                        title={label}
                        aria-label={label}
                        tabIndex={isFuture ? -1 : 0}
                        data-tip={isFuture ? undefined : label}
                        style={{
                          ...(rank ? {
                            background: `color-mix(in oklab, ${rank.color} 22%, var(--mn-surface))`,
                            color: rank.color,
                            borderColor: `color-mix(in oklab, ${rank.color} 40%, transparent)`,
                          } : null),
                          ...(isFuture ? { opacity: 0.28 } : null),
                        }}
                      >
                        {!isFuture && icon ? (
                          <span
                            className="mn-hanzi"
                            aria-hidden="true"
                            style={{ fontSize: icon.length > 1 ? '0.72em' : '1em' }}
                          >
                            {icon}
                          </span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 12px', alignItems: 'center', marginTop: 12 }}>
              {DAILY_TIERS.map((t) => (
                <span key={t.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--mn-text-2)' }}>
                  <TierEmblem id={t.id} size={22} />
                  <span style={{ color: t.color, fontWeight: 560 }}>{t.en}</span>
                  {rankDist[t.id] ? <span className="mn-mono" style={{ color: 'var(--mn-text-3)' }}>·{rankDist[t.id]}</span> : null}
                </span>
              ))}
            </div>
            <div className="mn-caption" style={{ marginTop: 10 }}>
              {totalDaysActive} active {totalDaysActive === 1 ? 'day' : 'days'} · {totalReps} {totalReps === 1 ? 'rep' : 'reps'}
              {topRank ? ` · most often ${topRank.tier.hanzi} ${topRank.tier.en}` : ''}
            </div>
            {(bestTier || rankRecords.dragonDays > 0) && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 10, marginTop: 10,
                padding: '8px 10px', borderRadius: 12,
                background: 'var(--mn-surface-2)',
              }}>
                {bestTier && <TierEmblem id={bestTier.id} size={28} />}
                <div className="mn-caption" style={{ color: 'var(--mn-text-2)', flex: 1 }}>
                  {bestTier && (
                    <>{t('Best form:')} <strong style={{ color: bestTier.color || 'var(--mn-text)' }}>{bestTier.hanzi} {bestTier.en}</strong></>
                  )}
                  {bestTier && rankRecords.dragonDays > 0 ? ' · ' : null}
                  {rankRecords.dragonDays > 0 && (
                    <>龙 days: <strong className="mn-mono" style={{ color: 'var(--mn-rank-dragon)' }}>{rankRecords.dragonDays}</strong></>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── 2. KNOWLEDGE — long-term Chinese foundation (bridges from Today) ─ */}
      <div className="mn-section" style={isDesktop ? { marginTop: 24, padding: 0 } : undefined}>
        <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
          {t('Knowledge overview')}
          <HelpTip title={t('Knowledge overview')}>
            Your long-term Chinese foundation — meanings, characters, sounds, and patterns.
            Meanings use the same Seen → Learning → To refresh → Learned stages as Today’s funnel.
            Character reach estimates how much everyday writing those glyphs unlock (frequency-ranked HSK 1–3).
          </HelpTip>
        </div>
        <div className="mn-caption" style={{ marginBottom: 10, maxWidth: 52 * 8 }}>
          {t('Where you stand in Chinese overall — not just today’s streak. Same funnel language as above.')}
        </div>
        <div
          className="mn-card-lg mn-knowledge-grid"
          style={{
            padding: isDesktop ? '6px 4px' : 4,
            display: 'grid',
            gridTemplateColumns: isDesktop ? 'repeat(4, minmax(0, 1fr))' : '1fr',
            gap: 0,
          }}
        >
          <KnowledgePillar
            domain={t('Meanings')}
            color="var(--mn-rank-dragon)"
            value={progressReady ? discoveredCount : '—'}
            total={progressReady ? hskBankTotal : null}
            totalLabel={t('HSK 1–3 bank')}
            progress={progressReady && hskBankTotal ? discoveredCount / hskBankTotal : 0}
            stages={progressReady ? [
              { n: funnelSlices.seenN, label: t('Seen'), color: 'color-mix(in oklab, var(--mn-text-3) 55%, transparent)' },
              { n: funnelSlices.learningN, label: t('Learning'), color: 'var(--mn-tint)' },
              { n: funnelSlices.forgottenN, label: t('To refresh'), color: 'var(--mn-warn)' },
              { n: funnelSlices.masteredN, label: t('Learned'), color: 'var(--mn-success)' },
            ] : []}
            insight={progressReady
              ? (funnelSlices.learningN >= 80 && funnelSlices.masteredN < Math.max(8, funnelSlices.learningN * 0.15)
                ? t('Learning pile is large ({n}) — Smart Mix will deepen these before adding many new words', {
                  n: funnelSlices.learningN,
                })
                : t('{pct}% of the high-frequency word bank that unlocks everyday conversation', {
                  pct: hskBankTotal ? Math.round((discoveredCount / hskBankTotal) * 100) : 0,
                }))
              : t('Loading…')}
            isDesktop={isDesktop}
          />
          <KnowledgePillar
            domain={t('Characters')}
            color="var(--mn-skill-writing)"
            value={charCounts.tracked}
            total={CHAR_TOTAL}
            totalLabel={t('frequency-ranked hanzi')}
            progress={charCounts.tracked / Math.max(1, CHAR_TOTAL)}
            stages={[
              { n: charCounts.exposed || 0, label: t('Seen'), color: 'color-mix(in oklab, var(--mn-text-3) 55%, transparent)' },
              { n: charCounts.learning, label: t('Learning'), color: 'var(--mn-tint)' },
              { n: charCounts.learned, label: t('Learned'), color: 'var(--mn-success)' },
            ]}
            insight={t('~{pct}% of everyday writing — Learning + Learned glyphs, by real Chinese frequency', {
              pct: Math.round(textReachPct * 100),
            })}
            accentNote={charCov.tokenPct > 0
              ? t('{pct}% solid (Learned only)', { pct: Math.round(charCov.tokenPct * 100) })
              : null}
            isDesktop={isDesktop}
          />
          <KnowledgePillar
            domain={t('Sounds')}
            color="var(--mn-skill-phonetics)"
            value={ear.mastered ? t('Done') : (ear.elementsPassed ?? 0)}
            total={ear.mastered ? null : (ear.elementsTotal ?? 0)}
            totalLabel={ear.mastered ? t('sound system mastered') : t('Sound Map elements')}
            progress={ear.mastered ? 1 : soundElementPct}
            stages={[
              { n: ear.passed, label: t('units'), color: 'var(--mn-skill-phonetics)', of: ear.total },
              { n: ear.syllablesPassed ?? 0, label: t('syllables'), color: 'var(--mn-tint)', of: ear.syllablesTotal ?? 0 },
            ]}
            insight={ear.mastered
              ? t('Full Mandarin sound system — tones, initials, finals, pairs')
              : t('{n} of {total} curriculum units passed · ear training for all of Mandarin', {
                n: ear.passed,
                total: ear.total,
              })}
            isDesktop={isDesktop}
          />
          <KnowledgePillar
            domain={t('Grammar')}
            color={grammarKnow.due > 0 ? 'var(--mn-warn)' : 'var(--mn-skill-reading)'}
            value={grammarKnow.met}
            total={grammarKnow.unlocked}
            totalLabel={t('patterns unlocked')}
            progress={grammarKnow.unlocked ? grammarKnow.met / grammarKnow.unlocked : 0}
            stages={[
              { n: grammarKnow.learning, label: t('Learning'), color: 'var(--mn-tint)' },
              { n: grammarKnow.solid, label: t('Learned'), color: 'var(--mn-success)' },
              { n: grammarKnow.due, label: t('To refresh'), color: 'var(--mn-warn)' },
            ]}
            insight={grammarKnow.due > 0
              ? t('{n} need review · patterns that make sentences work in Chinese', { n: grammarKnow.due })
              : t('Review queue clear · sentence patterns for clear Chinese')}
            isDesktop={isDesktop}
          />
        </div>
      </div>

      {/* Look-alike confusions the learner has actually logged in drills. */}
      {confusionPairs.length > 0 && (
        <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 24 : undefined }}>
          <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            {t('Mixed-up pairs')}
            <HelpTip title={t('Mixed-up pairs')}>
              Characters or words you&apos;ve confused in Look-alikes and similar drills. The count is how often you mixed each pair — drill the hard ones until they stick.
            </HelpTip>
          </div>
          <div className="mn-card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {confusionPairs.map((p) => (
                <div
                  key={`${p.idA}|${p.idB}`}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '8px 10px', borderRadius: 12,
                    background: 'var(--mn-surface-2)',
                  }}
                >
                  <span className="mn-hanzi" style={{ fontSize: 22 }}>{p.wordA.hanzi}</span>
                  <span style={{ color: 'var(--mn-text-3)', fontSize: 13 }}>↔</span>
                  <span className="mn-hanzi" style={{ fontSize: 22 }}>{p.wordB.hanzi}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="mn-caption" style={{ color: 'var(--mn-text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.wordA.english} · {p.wordB.english}
                    </div>
                  </div>
                  <span className="mn-mono mn-caption" style={{ color: 'var(--mn-text-3)', flexShrink: 0 }}>
                    {p.count}×
                  </span>
                </div>
              ))}
            </div>
            {onStudy && lookAlikesUnlocked && (
              <button
                type="button"
                className="mn-cta mn-cta-tonal"
                style={{ width: '100%', marginTop: 12 }}
                onClick={() => onStudy(null, { drill: 'look-alikes' })}
              >
                {t('Drill look-alikes')}
              </button>
            )}
          </div>
        </div>
      )}

      {/* By HSK level */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 24 : undefined }}>
        <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          {t('By HSK level')}
          <HelpTip title={t('HSK levels')}>
            HSK is China's official proficiency standard. We cover its first three levels — the ~600 highest-frequency words that unlock everyday conversation. These bars show how much of each level is officially learned through spaced Study.
          </HelpTip>
        </div>
        <div style={{
          display: 'grid',
          gridTemplateColumns: isDesktop ? 'repeat(3, minmax(0, 1fr))' : '1fr',
          gap: 10,
        }}>
          {[1, 2, 3].map(level => {
            const total = progressReady ? (HSK_TOTALS[level] || 0) : 0;
            const done = progressReady ? (hskLearned[level] || 0) : 0;
            const pct = total ? done / total : 0;
            const color = HSK_PALETTE[level];
            return (
              <div key={level} className="mn-card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>HSK {level}</span>
                  <span className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>
                    {progressReady ? done : '—'}
                    <span style={{ color: 'var(--mn-text-3)' }}>
                      {' / '}{progressReady ? total : '—'}
                    </span>
                  </span>
                </div>
                <div className="mn-skillbar" style={{ marginTop: 10 }}>
                  <span style={{ width: `${pct * 100}%`, background: color }} />
                </div>
                <div className="mn-caption" style={{ marginTop: 6, fontSize: 12 }}>
                  {progressReady ? `${Math.round(pct * 100)}% learned` : 'Loading…'}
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
          {t('Skill strength')}
          <HelpTip title={t('Skill strength')}>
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
          {t('Skill mastery')}
          <HelpTip title={t('Skill mastery')}>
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
                      <span style={{ fontSize: 15, fontWeight: 500, color: s.color }}>{s.label}</span>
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

      {/* Your journey — the unlock roadmap. Shows where the learner stands on
          the distinct-words-studied ladder and exactly what each upcoming
          milestone buys them, so there's always a concrete next thing to chase. */}
      <Journey itemsStudied={itemsStudied} isDesktop={isDesktop} onStudy={onStudy} />
    </div>
  );
}

// The unlock ladder, rendered as a vertical timeline: a recap of what's earned,
// the next drill in reach (with a live progress bar toward its milestone), and
// the milestones beyond it — ending at full mastery (every drill at LAST_UNLOCK).
// Meter is itemsStudied (monotonic high-water), same as unlock notifications —
// NOT studiedCount, which can shrink after lapses.
function Journey({ itemsStudied, isDesktop, onStudy }) {
  const { t } = useUiLanguage();
  const live = useMemo(
    () => DRILLS.filter(d => d.status === 'live').sort((a, b) => a.unlockAt - b.unlockAt),
    [],
  );
  const unlocked = live.filter(d => itemsStudied >= d.unlockAt);
  const locked = live.filter(d => itemsStudied < d.unlockAt);
  const next = locked[0] || null;
  // Milestone the learner last crossed — the floor of the "to next" progress bar.
  const prevMilestone = unlocked.length ? Math.max(...unlocked.map(d => d.unlockAt)) : 0;
  // The next handful to preview after the immediate next one.
  const upcoming = locked.slice(1, 4);
  const colorFor = (d) => SKILLS.find(s => s.key === d.skills[0])?.color || 'var(--mn-tint)';

  const span = Math.max(1, (next ? next.unlockAt : LAST_UNLOCK) - prevMilestone);
  const toNext = next ? Math.max(0, next.unlockAt - itemsStudied) : 0;
  const nextPct = next ? Math.min(1, Math.max(0, (itemsStudied - prevMilestone) / span)) : 1;

  return (
    <div className="mn-section" style={{ marginBottom: 28, padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 24 : undefined }}>
      <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        {t('Your journey')}
        <HelpTip title={t('Your journey')}>
          Every drill unlocks at a milestone of distinct words studied. This is the road ahead — what you've already earned and exactly what each next milestone buys you, so a session always moves you toward something.
        </HelpTip>
      </div>
      <div className="mn-caption" style={{ marginTop: -2, marginBottom: 8 }}>
        {unlocked.length} of {live.length} drills unlocked · {itemsStudied} words practiced
      </div>

      <div className="mn-card" style={{ padding: 18 }}>
        {next ? (
          <>
            {/* Next unlock — the headline goal, tappable straight into a session. */}
            <button
              type="button"
              onClick={() => onStudy && onStudy()}
              className="mn-pressable"
              style={{
                display: 'flex', alignItems: 'center', gap: 14, width: '100%',
                background: 'none', border: 0, padding: 0, cursor: 'pointer', textAlign: 'left',
              }}
            >
              <JourneyNode glyph={next.glyph} color={colorFor(next)} state="next" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="mn-eyebrow" style={{ color: colorFor(next) }}>{t('Next unlock')}</div>
                <div style={{ fontSize: 16, fontWeight: 600, marginTop: 1 }}>{next.label}</div>
                <div className="mn-caption" style={{ fontSize: 12, marginTop: 1 }}>{next.blurb}</div>
                <div className="mn-skillbar" style={{ marginTop: 8 }}>
                  <span style={{ width: `${nextPct * 100}%`, background: colorFor(next) }} />
                </div>
                <div className="mn-caption" style={{ fontSize: 12, marginTop: 6 }}>
                  <strong style={{ color: 'var(--mn-text)' }}>{toNext}</strong> more {toNext === 1 ? 'word' : 'words'} to unlock
                  <span style={{ color: 'var(--mn-text-3)' }}> · {itemsStudied} / {next.unlockAt}</span>
                </div>
              </div>
            </button>

            {/* Then the milestones beyond it, dimmed, each with its word target. */}
            {upcoming.length > 0 && (
              <div style={{ marginTop: 16 }}>
                {upcoming.map((d, i) => (
                  <JourneyRow
                    key={d.id}
                    glyph={d.glyph}
                    color={colorFor(d)}
                    label={d.label}
                    target={`${d.unlockAt} words`}
                    last={i === upcoming.length - 1}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <JourneyNode glyph="✓" color="var(--mn-success)" state="done" />
            <div>
              <div style={{ fontSize: 16, fontWeight: 600 }}>{t('Every drill unlocked')}</div>
              <div className="mn-caption" style={{ fontSize: 12, marginTop: 2 }}>
                You've earned all {live.length} drills — now it's about depth. Keep your streak and mastery climbing.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// A circular milestone marker: filled for the next goal, hollow for what's ahead.
function JourneyNode({ glyph, color, state }) {
  const filled = state === 'next' || state === 'done';
  return (
    <div
      style={{
        flexShrink: 0,
        width: 40, height: 40, borderRadius: 999,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 19, fontWeight: 600,
        color: filled ? '#fff' : color,
        background: filled ? color : `color-mix(in oklab, ${color} 14%, transparent)`,
      }}
    >
      {glyph}
    </div>
  );
}

// A dimmed upcoming-milestone row with a connecting rail to the node above it.
function JourneyRow({ glyph, color, label, target, last }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, position: 'relative', paddingTop: 12 }}>
      {/* connector rising into this node from the row above */}
      <div style={{ position: 'absolute', left: 16, top: -4, height: 16, width: 2, background: 'color-mix(in oklab, var(--mn-text) 12%, transparent)' }} />
      <div style={{ flexShrink: 0, width: 32, height: 32, marginLeft: 4, borderRadius: 999,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 15, color: 'var(--mn-text-3)',
        background: `color-mix(in oklab, ${color} 8%, transparent)` }}>
        {glyph}
      </div>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--mn-text-2)' }}>{label}</span>
        <span className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-3)', flexShrink: 0 }}>{target}</span>
      </div>
    </div>
  );
}

// The vocabulary funnel as one compact segmented bar plus a four-count legend,
// ordered as the learner's journey: Seen → Learning → To refresh → Mastered.
// The segments partition the discovered total exactly once each and so ALWAYS
// sum to it (surfaced as the "N total" on the right):
//   seen = discovered − studied, learning = studied − mastered − to-refresh,
//   to-refresh ⊂ studied (disjoint from mastered), mastered ⊂ studied.
// Colours reuse the design tokens already used for these states elsewhere.
function FunnelBar({ discovered, mastered, studiedEver, forgotten }) {
  const { t } = useUiLanguage();
  // Clamp so rounding/edge data can never produce a negative slice.
  const masteredN = Math.max(0, mastered);
  const forgottenN = Math.max(0, forgotten);
  const learningN = Math.max(0, studiedEver - masteredN - forgottenN);
  const seenN = Math.max(0, discovered - studiedEver);
  const total = Math.max(1, seenN + learningN + forgottenN + masteredN);

  // Journey order, left → right. "Seen" gets a quiet neutral fill (not the track
  // colour) so, sitting first, it stays visible instead of blending into the bar.
  const segs = [
    { key: 'seen',     label: 'Seen',       n: seenN,      color: 'color-mix(in oklab, var(--mn-text-3) 55%, transparent)' },
    { key: 'learning', label: 'Learning',   n: learningN,  color: 'var(--mn-tint)' },
    { key: 'refresh',  label: 'To refresh', n: forgottenN, color: 'var(--mn-warn)' },
    { key: 'mastered', label: 'Learned',    n: masteredN,  color: 'var(--mn-success)' },
  ];

  return (
    <div style={{ marginTop: 18, paddingTop: 16, borderTop: '0.5px solid var(--mn-divider)' }}>
      {/* Header — names the funnel and shows the total the four parts add up to,
          so the legend below reads unmistakably as slices of one number. */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 }}>
        <span className="mn-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          {t('Your funnel')}
          <HelpTip size={13} title={t('Your four stages')} label={t('About the funnel')}>
            Every meaning you meet moves through four stages, and they always add
            up to your {discovered} discovered: <strong>{t('Seen')}</strong> — you've met
            it; <strong>{t('Learning')}</strong> — answered right at least once, now in
            rotation; <strong>{t('To refresh')}</strong> — it slipped, so it's due for a
            review; <strong>{t('Mastered')}</strong> — locked in for the long term.
          </HelpTip>
        </span>
        <span className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-3)' }}>
          {discovered} total
        </span>
      </div>
      <div style={{
        display: 'flex', height: 10, borderRadius: 999, overflow: 'hidden',
        background: 'var(--mn-divider)', gap: 1,
      }}>
        {segs.map(s => (
          s.n > 0 ? (
            <span key={s.key} title={`${s.label}: ${s.n}`}
              style={{ width: `${(s.n / total) * 100}%`, background: s.color, minWidth: 2 }} />
          ) : null
        ))}
      </div>
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 10,
      }}>
        {segs.map((s, i) => (
          <span key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span aria-hidden="true" style={{
              width: 9, height: 9, borderRadius: 3, background: s.color, flexShrink: 0,
            }} />
            <span className="mn-caption" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>
              {s.label}
            </span>
            <span className="mn-mono" style={{ fontSize: 12, fontWeight: 600 }}>{s.n}</span>
            {/* A "+" between chips makes the add-up explicit without extra copy. */}
            {i < segs.length - 1 && (
              <span aria-hidden="true" className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-3)', marginLeft: 8 }}>+</span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * One domain pillar in Knowledge overview.
 * Shared layout so Meanings / Characters / Sounds / Grammar read as one system,
 * with stages that mirror Today’s funnel where applicable.
 */
function KnowledgePillar({
  domain,
  color,
  value,
  total = null,
  totalLabel = '',
  progress = 0,
  stages = [],
  insight = '',
  accentNote = null,
  isDesktop = false,
}) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const liveStages = stages.filter((s) => (s.n || 0) > 0 || s.of != null);
  return (
    <div
      className="mn-knowledge-pillar"
      style={{
        minWidth: 0,
        padding: isDesktop ? '16px 14px 18px' : '16px 14px',
        borderTop: isDesktop ? 'none' : '0.5px solid var(--mn-divider)',
      }}
    >
      {/* Color rail — shared identity without competing tinted cards */}
      <div
        aria-hidden="true"
        style={{
          height: 3,
          width: 28,
          borderRadius: 99,
          background: color,
          marginBottom: 12,
          opacity: 0.9,
        }}
      />
      <div className="mn-eyebrow" style={{ color, letterSpacing: '0.06em' }}>{domain}</div>

      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
        <span
          className="mn-mono"
          style={{
            fontSize: isDesktop ? 28 : 26,
            lineHeight: 1,
            fontWeight: 750,
            color: 'var(--mn-text)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {value}
        </span>
        {total != null && total !== '' && (
          <span className="mn-mono" style={{ fontSize: 14, color: 'var(--mn-text-3)', fontWeight: 500 }}>
            / {total}
          </span>
        )}
      </div>
      {totalLabel ? (
        <div className="mn-caption" style={{ marginTop: 4, fontSize: 12, color: 'var(--mn-text-3)' }}>
          {totalLabel}
        </div>
      ) : null}

      <div className="mn-skillbar" style={{ marginTop: 12, height: 6 }}>
        <span style={{ width: `${pct * 100}%`, background: color }} />
      </div>

      {liveStages.length > 0 && (
        <div style={{
          display: 'flex', flexWrap: 'wrap', gap: '6px 10px',
          marginTop: 12,
        }}>
          {liveStages.map((s) => (
            <span key={s.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span
                aria-hidden="true"
                style={{
                  width: 7, height: 7, borderRadius: 2, flexShrink: 0,
                  background: s.color || color,
                }}
              />
              <span className="mn-mono" style={{ fontSize: 12, fontWeight: 650, fontVariantNumeric: 'tabular-nums' }}>
                {s.of != null ? `${s.n}/${s.of}` : s.n}
              </span>
              <span className="mn-caption" style={{ fontSize: 11, color: 'var(--mn-text-3)' }}>
                {s.label}
              </span>
            </span>
          ))}
        </div>
      )}

      <div
        className="mn-caption"
        style={{
          marginTop: 12,
          fontSize: 12,
          lineHeight: 1.4,
          color: 'var(--mn-text-2)',
          maxWidth: '32ch',
        }}
      >
        {insight}
      </div>
      {accentNote ? (
        <div className="mn-caption" style={{ marginTop: 4, fontSize: 11, color: 'var(--mn-text-3)' }}>
          {accentNote}
        </div>
      ) : null}
    </div>
  );
}

// One headline stat. `emphasis` steps the numeral up and tints it with
// `accent` so the one or two numbers that ARE the story (streak, mastery)
// carry more weight than the quiet supporting figures — same grid, no reflow.
// `flameLevel` reuses Home's living-flame treatment for a real streak (7+).
function Big({ label, value, sub, help, emphasis = false, accent, flameLevel = 0 }) {
  const flameClass = emphasis && flameLevel > 0
    ? ['mn-streak-flame', `mn-streak-flame-${flameLevel}`].join(' ')
    : '';
  return (
    <div style={{ minWidth: 0 }}>
      <div className="mn-eyebrow mn-stat-label" style={{ display: 'inline-flex', gap: 4 }}>
        {label}
        {help && <HelpTip size={13} label={`About ${label}`}>{help}</HelpTip>}
      </div>
      <div
        className={['mn-mono', flameClass].filter(Boolean).join(' ')}
        style={{
          fontSize: emphasis ? 34 : 26,
          fontWeight: 700,
          letterSpacing: '-0.02em',
          marginTop: 2,
          lineHeight: 1.05,
          color: emphasis && accent ? accent : 'var(--mn-text)',
        }}
      >
        {value}
      </div>
      {sub && <div className="mn-caption" style={{ fontSize: 12, marginTop: 1 }}>{sub}</div>}
    </div>
  );
}
