import { useEffect, useMemo, useState } from 'react';
import { SKILLS, topConfusedPairs, HSK_TOTALS } from './data.js';
import { getDailyTier, DAILY_TIERS } from './dailyTiers.js';
import { DRILLS, LAST_UNLOCK, isDrillUnlocked, getDrill, drillFocusAt, isDrillFocusUnlocked } from './drills.js';
import { isDrillContentReady } from './drillContentReady.js';
import { buildStudiedIdSet } from '../utils/srs.js';
import { charProgressCounts } from './charLedger.js';
import { computeCoverage } from './charCoverage.js';
import { CHAR_TOTAL } from '../constants/charFrequency.js';
import { masterySummary } from './phoneticsLedger.js';
import { grammarKnowledgeSummary } from './grammarTruth.js';
import SkillRadar from './SkillRadar.jsx';
import HelpTip from './HelpTip.jsx';
import PageHeader from './PageHeader.jsx';
import TierEmblem from './TierEmblem.jsx';
import { useUiLanguage } from './useUiLanguage.js';
import { ALL_VOCAB, ensureHskLevels } from '../constants/vocabData.js';
import { allowedHskLevels } from './plan.js';
import {
  inventoryBreakdowns,
  grammarInventoryBreakdown,
  domainFunnelsFromBreakdowns,
} from './inventoryFunnels.js';
import {
  pipelineShapeFromDomainFunnels,
  pipelineStockLine,
} from './homeProgress.js';
import { LEARNED_DEFINITION } from './inventoryStatus.js';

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
    learnedCount, masteredCount = 0, streak, heat, srsMap,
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
  const daily = {
    current: snapshot.daily?.current ?? 0,
    goal: snapshot.daily?.goal ?? 20,
    tier: snapshot.daily?.tier ?? null,
  };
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
  // Funnel slices — same Learned / Learning / To refresh math as Today’s faces.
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

  // Full HSK 1–3 inventories so the pipeline shape is app-wide, not meanings-only.
  const [bankReady, setBankReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    ensureHskLevels([1, 2, 3]).then(() => {
      if (!cancelled) setBankReady(true);
    }).catch(() => {
      if (!cancelled) setBankReady(true);
    });
    return () => { cancelled = true; };
  }, []);
  const bankVocab = useMemo(
    () => (bankReady ? ALL_VOCAB.filter((w) => w.hsk >= 1 && w.hsk <= 3) : []),
    [bankReady, srsMap],
  );
  const bankBreakdowns = useMemo(
    () => (bankVocab.length ? inventoryBreakdowns(bankVocab, srsMap) : null),
    [bankVocab, srsMap],
  );
  const bankGrammar = useMemo(() => {
    const studied = itemsStudied || studiedEverCount;
    return grammarInventoryBreakdown([1, 2, 3], studied, allowedHskLevels(snapshot?.hsk || [1, 2, 3]));
  }, [itemsStudied, studiedEverCount, snapshot?.hsk]);
  const bankDomainFunnels = useMemo(() => {
    if (!bankBreakdowns) return null;
    const meaningsTotal = [1, 2, 3].reduce((sum, lvl) => sum + (HSK_TOTALS[lvl] || 0), 0);
    return domainFunnelsFromBreakdowns(bankBreakdowns, bankGrammar, meaningsTotal);
  }, [bankBreakdowns, bankGrammar]);
  const pipelineShape = useMemo(
    () => (bankDomainFunnels ? pipelineShapeFromDomainFunnels(bankDomainFunnels) : null),
    [bankDomainFunnels],
  );
  const pipelineLine = useMemo(
    () => (pipelineShape ? pipelineStockLine(pipelineShape, t) : null),
    [pipelineShape, t],
  );

  const meaningsStarted = progressReady && (
    earnedLearnedCount + funnelSlices.learningN + funnelSlices.forgottenN > 0
  );
  const charsStarted = (charCounts.learned || 0) + (charCounts.learning || 0) > 0;
  const earStarted = !!ear.mastered || (ear.passed || 0) + (ear.syllablesPassed || 0) + (ear.elementsPassed || 0) > 0;
  const grammarStarted = (grammarKnow.solid || 0) + (grammarKnow.learning || 0) + (grammarKnow.due || 0) > 0;
  const anyStarted = meaningsStarted || charsStarted || earStarted || grammarStarted;

  // Weekday labels for the heatmap rows — the builder starts each column on
  // Sunday (utils/streak.js), so rows are Sun…Sat. Label Mon / Wed / Fri.
  const WEEKDAY_ROWS = ['', t('Mon'), '', t('Wed'), '', t('Fri'), ''];

  return (
    <div className="mn-stagger mn-progress">
      <PageHeader
        title={t('Progress')}
        subtitle={progressReady && anyStarted
          ? t('{n} meanings Learned · these characters cover ~{pct}% of everyday writing', {
            n: earnedLearnedCount,
            pct: Math.round(textReachPct * 100),
          })
          : progressReady
            ? t('Everything you learn — meanings, characters, sounds, grammar — adds up here.')
            : t('Where you stand in Chinese — not just today’s cards.')}
      />

      {/* ── 1. WHAT YOU KNOW — capability across four faces ─────────────── */}
      <section className="mn-progress-section">
        <h2 className="mn-progress-h">
          {t('What you know')}
          <HelpTip title={t('What you know')}>
            Your Chinese across four faces — meanings, characters, sounds, and grammar. The big number is what you’ve earned, not what you still owe.
          </HelpTip>
        </h2>
        <div className="mn-card-lg mn-knowledge-grid mn-progress-pillars">
          <KnowledgePillar
            domain={t('Meanings')}
            color="var(--mn-rank-dragon)"
            started={meaningsStarted || !progressReady}
            next={`${t('Learned')}: ${t(LEARNED_DEFINITION.meanings)}`}
            value={progressReady ? earnedLearnedCount : '—'}
            total={progressReady ? hskBankTotal : null}
            totalLabel={t('HSK 1–3 Learned')}
            progress={progressReady && hskBankTotal ? earnedLearnedCount / hskBankTotal : 0}
            stages={progressReady ? [
              // Ladder order (Learning → Learned), then the review state.
              { n: funnelSlices.learningN, label: t('Learning'), color: 'var(--mn-tint)' },
              { n: funnelSlices.masteredN, label: t('Learned'), color: 'var(--mn-success)', hint: `${t('Learned')}: ${t(LEARNED_DEFINITION.meanings)}` },
              { n: funnelSlices.forgottenN, label: t('To refresh'), color: 'var(--mn-warn)' },
            ] : []}
            insight={progressReady
              ? t('{pct}% of the high-frequency word bank that unlocks everyday conversation', {
                pct: hskBankTotal ? Math.round((earnedLearnedCount / hskBankTotal) * 100) : 0,
              })
              : t('Loading…')}
          />
          <KnowledgePillar
            domain={t('Characters')}
            color="var(--mn-skill-writing)"
            started={charsStarted}
            next={t('Characters light up as you study words that use them — and so does your share of everyday writing.')}
            value={charCounts.learned}
            total={CHAR_TOTAL}
            totalLabel={t('frequency-ranked hanzi')}
            progress={charCounts.learned / Math.max(1, CHAR_TOTAL)}
            stages={[
              { n: charCounts.learning, label: t('Learning'), color: 'var(--mn-tint)' },
              { n: charCounts.learned, label: t('Learned'), color: 'var(--mn-success)', hint: `${t('Learned')}: ${t(LEARNED_DEFINITION.characters)}` },
            ]}
            insight={t('~{pct}% of everyday writing — Learning + Learned glyphs, by real Chinese frequency', {
              pct: Math.round(textReachPct * 100),
            })}
            accentNote={charCov.tokenPct > 0
              ? t('{pct}% solid (Learned only)', { pct: Math.round(charCov.tokenPct * 100) })
              : null}
          />
          <KnowledgePillar
            domain={t('Sounds')}
            color="var(--mn-skill-phonetics)"
            started={earStarted}
            next={t('Pass your first Tone gym unit — tones come first — to start mapping your ear.')}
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
          />
          <KnowledgePillar
            domain={t('Grammar')}
            color={grammarKnow.due > 0 ? 'var(--mn-warn)' : 'var(--mn-skill-reading)'}
            started={grammarStarted}
            next={grammarKnow.unlocked > 1
              ? t('{n} patterns open — practise one and it starts counting here.', { n: grammarKnow.unlocked })
              : grammarKnow.unlocked === 1
                ? t('Your first pattern is open — practise it and it starts counting here.')
                : t('Patterns open as you study meanings — the first comes early.')}
            value={grammarKnow.solid}
            total={grammarKnow.unlocked}
            totalLabel={t('patterns unlocked')}
            progress={grammarKnow.unlocked ? grammarKnow.solid / grammarKnow.unlocked : 0}
            stages={[
              { n: grammarKnow.learning, label: t('Learning'), color: 'var(--mn-tint)' },
              { n: grammarKnow.solid, label: t('Learned'), color: 'var(--mn-success)' },
              { n: grammarKnow.due, label: t('To refresh'), color: 'var(--mn-warn)' },
            ]}
            insight={grammarKnow.due > 0
              ? t('{n} need review · patterns that make sentences work in Chinese', { n: grammarKnow.due })
              : t('Review queue clear · sentence patterns for clear Chinese')}
          />
        </div>
        {pipelineLine && anyStarted ? (
          <p
            className="mn-progress-note"
            style={pipelineShape.level === 'overload' ? { color: 'var(--mn-warn)' } : undefined}
          >
            {pipelineLine}
          </p>
        ) : null}
      </section>

      {/* By HSK level */}
      <section className="mn-progress-section">
        <h2 className="mn-progress-h">
          {t('By HSK level')}
          <HelpTip title={t('HSK levels')}>
            HSK is China's official proficiency standard. We cover its first three levels — the ~600 highest-frequency words that unlock everyday conversation. These bars show how much of each level is officially learned through spaced Study.
          </HelpTip>
        </h2>
        <div className="mn-progress-hsk">
          {[1, 2, 3].map(level => {
            const total = progressReady ? (HSK_TOTALS[level] || 0) : 0;
            const done = progressReady ? (hskLearned[level] || 0) : 0;
            const pct = total ? done / total : 0;
            const color = HSK_PALETTE[level];
            return (
              <div key={level} className="mn-card mn-progress-hsk-card">
                <div className="mn-progress-hsk-top">
                  <span className="mn-progress-hsk-name">HSK {level}</span>
                  {progressReady && done > 0 ? (
                    <span className="mn-mono mn-progress-hsk-count">
                      {done}<span>{' / '}{total}</span>
                    </span>
                  ) : null}
                </div>
                {progressReady && done > 0 ? (
                  <>
                    <div className="mn-skillbar" style={{ marginTop: 10 }}>
                      <span style={{ width: `${pct * 100}%`, background: color }} />
                    </div>
                    <div className="mn-caption mn-progress-hsk-sub">
                      {Math.round(pct * 100)}% {t('learned')}
                    </div>
                  </>
                ) : (
                  <div className="mn-caption mn-progress-hsk-sub">
                    {progressReady
                      ? t('{n} meanings · not started', { n: total.toLocaleString() })
                      : t('Loading…')}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ── 2. YOUR DAYS — habit, not a second Today dashboard ───────────── */}
      <section className="mn-progress-section">
        <h2 className="mn-progress-h">
          {t('Your days')}
          <HelpTip title={t('Your days')}>
            Streak, cards toward today’s goal, and the animal form each day became — 蛇 to 龙.
          </HelpTip>
        </h2>
        <div className="mn-card mn-days">
          <div className="mn-days-stats">
            <DayStat
              label={t('Day streak')}
              help="Consecutive days studied. A little every day beats a lot once a week."
              value={streakCount > 0 ? streakCount : null}
              accent={streakCount > 0 ? 'var(--mn-warn)' : undefined}
              flameLevel={flameLevel}
              sub={streakCount > 0 ? (streakCount === 1 ? t('day') : t('days')) : null}
              empty={t('Study today to start one.')}
            />
            <DayStat
              label={t('Today')}
              help="Cards done today against your daily goal, and the animal form you’ve reached."
              value={daily.current > 0 ? `${daily.current} / ${daily.goal}` : null}
              accent={todayTier?.color || undefined}
              sub={todayTier ? `${todayTier.hanzi} ${todayTier.en}` : null}
              empty={t('{n} cards is today’s goal. Not started yet.', { n: daily.goal })}
            />
          </div>

          <div className="mn-days-map">
            <div className="mn-eyebrow">{t('Last {n} weeks', { n: WEEKS })}</div>
            <div className="mn-days-heat-wrap">
              <div className="mn-days-weekdays" aria-hidden="true">
                {WEEKDAY_ROWS.map((d, i) => <span key={i}>{d}</span>)}
              </div>
              <div className="mn-days-heat" role="grid" aria-label={t('Study days, last {n} weeks', { n: WEEKS })}>
                {grid.map((col, w) => col.map((cell, d) => {
                  const isToday = cell.date === todayStr;
                  const isFuture = cell.date > todayStr;
                  const rank = isFuture ? null : dayRank(cell.count);
                  const label = `${heatLabel(cell.date)} · ${cell.count} ${cell.count === 1 ? 'rep' : 'reps'}${rank ? ` · ${rank.hanzi} ${rank.en}` : ''}${isToday ? ' · today' : ''}`;
                  const edge = w >= WEEKS - 3 ? 'mn-heat-tip-end' : w <= 1 ? 'mn-heat-tip-start' : '';
                  return (
                    <div
                      key={`${w}-${d}`}
                      role="gridcell"
                      className={[
                        'mn-heat-cell',
                        isToday ? 'mn-heat-today' : '',
                        edge,
                      ].filter(Boolean).join(' ')}
                      aria-label={label}
                      tabIndex={isFuture ? -1 : 0}
                      data-tip={isFuture ? undefined : label}
                      style={{
                        ...(rank ? { background: rank.color } : null),
                        ...(isFuture ? { opacity: 0.3 } : null),
                      }}
                    />
                  );
                }))}
              </div>
            </div>
            <div className="mn-caption mn-days-caption">
              {totalDaysActive > 0 ? (
                <>
                  {totalDaysActive} active {totalDaysActive === 1 ? 'day' : 'days'} · {totalReps} {totalReps === 1 ? 'rep' : 'reps'}
                  {topRank ? ` · most often ${topRank.tier.hanzi} ${topRank.tier.en}` : ''}
                </>
              ) : t('Each day you study fills a square, coloured by the form it reached.')}
            </div>
          </div>

          {totalDaysActive > 0 && (
            <div className="mn-days-tiers">
              {DAILY_TIERS.map((tier) => (
                <span key={tier.id} className="mn-days-tier">
                  <span className="mn-inv-key-dot" style={{ background: tier.color }} aria-hidden="true" />
                  <span style={{ color: 'var(--mn-text-2)' }}>{tier.hanzi} {tier.en}</span>
                  {rankDist[tier.id] ? <span className="mn-mono" style={{ color: 'var(--mn-text-3)' }}>{rankDist[tier.id]}</span> : null}
                </span>
              ))}
              {(bestTier || rankRecords.dragonDays > 0) && (
                <span className="mn-days-best">
                  {bestTier && <TierEmblem id={bestTier.id} size={20} />}
                  {bestTier && (
                    <>{t('Best form:')} <strong style={{ color: bestTier.color || 'var(--mn-text)' }}>{bestTier.hanzi} {bestTier.en}</strong></>
                  )}
                  {bestTier && rankRecords.dragonDays > 0 ? ' · ' : null}
                  {rankRecords.dragonDays > 0 && (
                    <>龙 days: <strong className="mn-mono" style={{ color: DAILY_TIERS.find((tier) => tier.id === 'dragon')?.color }}>{rankRecords.dragonDays}</strong></>
                  )}
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Look-alike confusions the learner has actually logged in drills. */}
      {confusionPairs.length > 0 && (
        <section className="mn-progress-section">
          <h2 className="mn-progress-h">
            {t('Mixed-up pairs')}
            <HelpTip title={t('Mixed-up pairs')}>
              Characters or words you&apos;ve confused in Look-alikes and similar drills. The count is how often you mixed each pair — drill the hard ones until they stick.
            </HelpTip>
          </h2>
          <div className="mn-card" style={{ padding: 16 }}>
            <div style={{
              display: 'grid',
              gridTemplateColumns: `repeat(auto-fill, minmax(${isDesktop ? 200 : 148}px, 1fr))`,
              gap: 8,
            }}>
              {confusionPairs.map((p) => (
                <div
                  key={`${p.idA}|${p.idB}`}
                  style={{
                    display: 'flex', flexDirection: 'column', gap: 3,
                    padding: '9px 10px', borderRadius: 12,
                    background: 'var(--mn-surface-2)',
                    minWidth: 0,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span className="mn-hanzi" style={{ fontSize: 19 }}>{p.wordA.hanzi}</span>
                    <span style={{ color: 'var(--mn-text-3)', fontSize: 12 }}>↔</span>
                    <span className="mn-hanzi" style={{ fontSize: 19 }}>{p.wordB.hanzi}</span>
                    <span className="mn-mono mn-caption" style={{ color: 'var(--mn-text-3)', marginLeft: 'auto', flexShrink: 0 }}>
                      {p.count}×
                    </span>
                  </div>
                  <div className="mn-caption" style={{ color: 'var(--mn-text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.wordA.english} · {p.wordB.english}
                  </div>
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
        </section>
      )}

      {/* Skill strength — the radar. Average maturity of each skill's spaced
          scheduling (partial credit, continuous). */}
      <section className="mn-progress-section">
        <h2 className="mn-progress-h">
          {t('Skill strength')}
          <HelpTip title={t('Skill strength')}>
            How mature each skill's spacing is — the average gap your reviews have earned, as a share of the 14-day “locked in” interval. It rises gradually with every correct review, so a skill you've half-learned still shows real progress here. The same word can be strong in one skill and weak in another; tap a skill to drill only that.
          </HelpTip>
        </h2>
        <p className="mn-progress-note" style={{ marginTop: -4, marginBottom: 10 }}>
          {anyStarted
            ? 'Average scheduling maturity per skill — partial credit, grows with every review.'
            : 'Six skills — recall, reading, listening, speaking, tones, writing. Each review grows the one it trains.'}
        </p>
        <div className="mn-card" style={{ padding: '18px 16px 16px' }}>
          <SkillRadar srsMap={srsMap} size={isDesktop ? 280 : 252} onSelectSkill={onStudy} />
        </div>
      </section>

      {/* Your journey — the unlock roadmap. */}
      <Journey itemsStudied={itemsStudied} onStudy={onStudy} />
    </div>
  );
}

// The unlock ladder, rendered as a vertical timeline: a recap of what's earned,
// the next drill in reach (with a live progress bar toward its milestone), and
// the milestones beyond it — ending at full mastery (every drill at LAST_UNLOCK).
// Meter is itemsStudied (monotonic high-water), same as unlock notifications —
// NOT studiedCount, which can shrink after lapses.
function Journey({ itemsStudied, onStudy }) {
  const { t } = useUiLanguage();
  const live = useMemo(
    () => DRILLS.filter(d => d.status === 'live').sort((a, b) => drillFocusAt(a) - drillFocusAt(b) || a.unlockAt - b.unlockAt),
    [],
  );
  const unlocked = live.filter(d => isDrillFocusUnlocked(d, itemsStudied));
  const locked = live.filter(d => !isDrillFocusUnlocked(d, itemsStudied));
  const next = locked[0] || null;
  // Milestone the learner last crossed — the floor of the "to next" progress bar.
  const prevMilestone = unlocked.length ? Math.max(...unlocked.map((d) => drillFocusAt(d))) : 0;
  // The next handful to preview after the immediate next one.
  const upcoming = locked.slice(1, 4);
  const colorFor = (d) => SKILLS.find(s => s.key === d.skills[0])?.color || 'var(--mn-tint)';

  const span = Math.max(1, (next ? drillFocusAt(next) : LAST_UNLOCK) - prevMilestone);
  const toNext = next ? Math.max(0, drillFocusAt(next) - itemsStudied) : 0;
  const nextPct = next ? Math.min(1, Math.max(0, (itemsStudied - prevMilestone) / span)) : 1;

  return (
    <section className="mn-progress-section" style={{ marginBottom: 28 }}>
      <h2 className="mn-progress-h">
        {t('Your journey')}
        <HelpTip title={t('Your journey')}>
          Every drill unlocks at a milestone of distinct meanings studied. This is the road ahead — what you've already earned and exactly what each next milestone buys you, so a session always moves you toward something.
        </HelpTip>
      </h2>
      <p className="mn-progress-note" style={{ marginTop: -4, marginBottom: 10 }}>
        {unlocked.length} of {live.length} drills unlocked · {itemsStudied} meanings practiced
      </p>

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
                  <strong style={{ color: 'var(--mn-text)' }}>{toNext}</strong> more {toNext === 1 ? 'meaning' : 'meanings'} to unlock
                  <span style={{ color: 'var(--mn-text-3)' }}> · {itemsStudied} / {drillFocusAt(next)}</span>
                </div>
              </div>
            </button>

            {/* Then the milestones beyond it, dimmed, each with its meaning target. */}
            {upcoming.length > 0 && (
              <div style={{ marginTop: 16 }}>
                {upcoming.map((d, i) => (
                  <JourneyRow
                    key={d.id}
                    glyph={d.glyph}
                    color={colorFor(d)}
                    label={d.label}
                    target={`${drillFocusAt(d)} meanings`}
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
    </section>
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

// One face of "What you know". Once there's anything to count it shows the
// earned number, a bar, the stage breakdown and one insight line. Before
// that (`started` false) it shows a single "what happens next" sentence —
// no "0 / 2504", no empty bar, no row of zero stages.
function KnowledgePillar({
  domain,
  color,
  started = true,
  next = '',
  value,
  total = null,
  totalLabel = '',
  progress = 0,
  stages = [],
  insight = '',
  accentNote = null,
}) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const liveStages = stages.filter((s) => (s.n || 0) > 0 || s.of != null);
  return (
    <div className={`mn-knowledge-pillar${started ? '' : ' is-empty'}`}>
      <div className="mn-eyebrow mn-pillar-domain" style={{ color }}>
        <span className="mn-pillar-rail" aria-hidden="true" style={{ background: color }} />
        {domain}
      </div>

      {started ? (
        <>
          <div className="mn-pillar-figure">
            <span className="mn-mono mn-pillar-value">{value}</span>
            {total != null && total !== '' && (
              <span className="mn-mono mn-pillar-total">/ {total}</span>
            )}
          </div>
          {totalLabel ? <div className="mn-pillar-label">{totalLabel}</div> : null}

          <div className="mn-skillbar" style={{ marginTop: 12, height: 6 }}>
            <span style={{ width: `${pct * 100}%`, background: color }} />
          </div>

          {liveStages.length > 0 && (
            <div className="mn-pillar-stages">
              {liveStages.map((s) => (
                <span key={s.label} className="mn-pillar-stage" title={s.hint || undefined}>
                  <span className="mn-inv-key-dot" aria-hidden="true" style={{ background: s.color || color }} />
                  <span className="mn-mono mn-pillar-stage-n">
                    {s.of != null ? `${s.n}/${s.of}` : s.n}
                  </span>
                  {s.label}
                </span>
              ))}
            </div>
          )}

          <div className="mn-pillar-insight">{insight}</div>
          {accentNote ? <div className="mn-pillar-note">{accentNote}</div> : null}
        </>
      ) : (
        <p className="mn-pillar-next">{next}</p>
      )}
    </div>
  );
}

// One "Your days" figure. With a value it's a tinted number; without one it's
// a single plain sentence telling the learner what starts it.
function DayStat({ label, value, sub, help, accent, flameLevel = 0, empty }) {
  const flameClass = value != null && flameLevel > 0
    ? ['mn-streak-flame', `mn-streak-flame-${flameLevel}`].join(' ')
    : '';
  return (
    <div className="mn-day-stat">
      <div className="mn-eyebrow mn-stat-label" style={{ display: 'inline-flex', gap: 4 }}>
        {label}
        {help && <HelpTip size={13} label={`About ${label}`}>{help}</HelpTip>}
      </div>
      {value != null ? (
        <>
          <div
            className={['mn-mono', 'mn-day-stat-value', flameClass].filter(Boolean).join(' ')}
            style={accent ? { color: accent } : undefined}
          >
            {value}
          </div>
          {sub && <div className="mn-caption" style={{ marginTop: 2 }}>{sub}</div>}
        </>
      ) : (
        <p className="mn-day-stat-empty">{empty}</p>
      )}
    </div>
  );
}
