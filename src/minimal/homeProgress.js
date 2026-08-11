// Pure helpers for the Today hero campaign bar + today-effort strip.
// Display only — does not change unlock math (HSK_BEAT_RATIO / isWordLearned).

/**
 * Nested funnel counts from a four-bucket breakdown (meanings / characters / sounds).
 * @param {{ learned?: number, learning?: number, linedUp?: number, unseen?: number }} breakdown
 * @param {number} [total] — optional hard total; defaults to sum of buckets
 */
export function funnelFromBreakdown(breakdown, total = null) {
  const learned = Math.max(0, Number(breakdown?.learned) || 0);
  const learning = Math.max(0, Number(breakdown?.learning) || 0);
  const linedUp = Math.max(0, Number(breakdown?.linedUp) || 0);
  const unseen = Math.max(0, Number(breakdown?.unseen) || 0);
  const sum = learned + learning + linedUp + unseen;
  const t = Math.max(0, total != null && Number(total) > 0 ? Number(total) : sum);
  const met = Math.min(t, learned + learning + linedUp);
  const working = learning;
  return {
    total: t,
    met,
    working,
    learned,
    // learned ⊆ (working+learned) ⊆ met ⊆ total
    fracMet: t > 0 ? Math.min(1, met / t) : 0,
    fracWorking: t > 0 ? Math.min(1, (working + learned) / t) : 0,
    fracLearned: t > 0 ? Math.min(1, learned / t) : 0,
  };
}

/**
 * @param {{ learned?: number, learning?: number, linedUp?: number, unseen?: number }} meanings
 * @param {number} total — |V| for active HSK level
 * @param {number} beatRatio — HSK_BEAT_RATIO (0.9)
 */
export function hskCampaignFromBreakdown(meanings, total, beatRatio = 0.9) {
  const base = funnelFromBreakdown(meanings, total);
  const target = base.total > 0 ? Math.ceil(base.total * beatRatio) : 0;
  const remaining = Math.max(0, target - base.learned);
  const unlockRatio = target > 0 ? Math.min(1, base.learned / target) : 0;
  return {
    ...base,
    target,
    remaining,
    unlockRatio,
  };
}

/**
 * Stacked bar layer widths as percentages of the track.
 * Layers paint from back to front: met (pale) → working+learned (mid) → learned (solid).
 * @returns {{ metPct: number, workingPct: number, learnedPct: number }}
 */
export function stackedBarPercents(campaign) {
  const metPct = Math.round((campaign.fracMet || 0) * 1000) / 10;
  const workingPct = Math.round((campaign.fracWorking || 0) * 1000) / 10;
  const learnedPct = Math.round((campaign.fracLearned || 0) * 1000) / 10;
  return { metPct, workingPct, learnedPct };
}

/** Hero legend stages — exclusive buckets (no double-count when multi-selected). */
export const FUNNEL_LENS_STAGES = ['learned', 'learning', 'met'];

/**
 * Count for hero X/Y when the learner multi-selects legend chips.
 * - learned → solid Learned only
 * - learning → Learning only (not including Learned)
 * - met → lined-up / “Met only” (seen, not yet Learning)
 * Default selection Learning+Learned = working + learned.
 *
 * @param {{ learned?: number, working?: number, met?: number }} funnel
 * @param {Iterable<string>|Set<string>|string[]} selected
 * @returns {number}
 */
export function funnelSelectedCount(funnel, selected) {
  const set = selected instanceof Set ? selected : new Set(selected || []);
  if (!funnel || set.size === 0) return 0;
  const learned = Math.max(0, Number(funnel.learned) || 0);
  const learning = Math.max(0, Number(funnel.working) || 0);
  const met = Math.max(0, Number(funnel.met) || 0);
  // Exclusive outer ring: met − learning − learned (clamped).
  const metOnly = Math.max(0, met - learning - learned);
  let n = 0;
  if (set.has('learned')) n += learned;
  if (set.has('learning')) n += learning;
  if (set.has('met')) n += metOnly;
  return n;
}

/**
 * Equal-weight blend of domain funnels for the hero “HSK level progress” badge.
 *
 * For each domain d with total_d > 0:
 *   learned_d  = learned_d / total_d
 *   learning_d = working_d / total_d   (Learning only — not including Learned)
 *
 * Global (display):
 *   learnedPct  = round(100 × mean_d learned_d)
 *   learningPct = round(100 × mean_d learning_d)
 *
 * Domains with total 0 are skipped. This is display-only; HSK unlock still uses
 * meanings × HSK_BEAT_RATIO (0.9) in data.js.
 *
 * @param {{ meanings?: object, characters?: object, sounds?: object, grammar?: object }} domainFunnels
 * @returns {{ learnedPct: number, learningPct: number, domains: number }}
 */
export function globalDomainProgress(domainFunnels) {
  const keys = ['meanings', 'characters', 'sounds', 'grammar'];
  let sumLearned = 0;
  let sumLearning = 0;
  let n = 0;
  for (const key of keys) {
    const d = domainFunnels?.[key];
    const total = Math.max(0, Number(d?.total) || 0);
    if (total <= 0) continue;
    const learned = Math.max(0, Number(d?.learned) || 0);
    const working = Math.max(0, Number(d?.working) || 0);
    sumLearned += Math.min(1, learned / total);
    sumLearning += Math.min(1, working / total);
    n += 1;
  }
  if (n === 0) return { learnedPct: 0, learningPct: 0, domains: 0 };
  return {
    learnedPct: Math.min(100, Math.round((100 * sumLearned) / n)),
    learningPct: Math.min(100, Math.round((100 * sumLearning) / n)),
    domains: n,
  };
}

/**
 * Unlock headline for the active HSK level.
 * Working learners see "Toward HSK N" (the level they are currently filling),
 * not "HSK N · toward HSK N+1" — that next-level frame only kicks in when the
 * beat gate is already met.
 */
// `t` is injected so this stays a pure, testable copy builder while still
// producing Castilian when the learner has picked Español.
//
// The default is NOT a bare identity: it must still substitute {vars}, exactly
// as i18n's t() does on its English fallback path. A plain `(k) => k` returns
// the literal "Toward HSK {n}" to every caller that omits `t` — which is what
// the homeProgress tests caught.
const passthroughT = (key, vars = {}) => String(key)
  .replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));

export function campaignGoalCopy(level, nextLevel, remaining, target, learned, t = passthroughT) {
  if (nextLevel && remaining <= 0) {
    return {
      title: t('HSK {n} is ready', { n: nextLevel }),
      eyebrow: `HSK ${level}`,
      goal: `HSK ${nextLevel} is ready`,
      gate: `Open HSK ${nextLevel}`,
    };
  }
  if (!nextLevel && remaining <= 0) {
    return {
      title: `HSK ${level} complete`,
      eyebrow: `HSK ${level}`,
      goal: t('Level complete'),
      gate: t('HSK {n} complete', { n: level }),
    };
  }
  return {
    title: t('Toward HSK {n}', { n: level }),
    eyebrow: `HSK ${level}`,
    goal: t('Toward HSK {n}', { n: level }),
    gate: nextLevel
      ? t('{n} more Learned to open HSK {lvl}', { n: remaining, lvl: nextLevel })
      : t('{n} more Learned to complete HSK {lvl}', { n: remaining, lvl: level }),
  };
}

/**
 * Daily effort strip: cards toward goal + next rank label.
 */
export function todayEffortCopy(dailyCurrent, dailyGoal, tier) {
  const current = Math.max(0, Number(dailyCurrent) || 0);
  const goal = Math.max(1, Number(dailyGoal) || 20);
  const ratio = Math.min(1, current / goal);
  const notStarted = !tier?.current;
  return {
    current,
    goal,
    ratio,
    notStarted,
    rankLabel: tier?.current ? `${tier.current.hanzi} ${tier.current.en}` : null,
    nextLabel: tier?.atApex
      ? 'Apex · 龙'
      : tier?.next
        ? `${tier.toNext} to ${tier.next.hanzi} ${tier.next.en}`
        : `${Math.max(0, goal - current)} to goal`,
    goalMet: !!tier?.goalMet,
  };
}

// ── Sounds funnel stage (study exposure + ear tracks + Tone Gym) ─────────────
// Tone Gym is one strong signal, not the only paint source. Everyday study
// already exposes the learner to syllable audio; under-counting that made the
// Sounds bar look empty while Meanings/Characters moved.
//
// Stages (best of all evidence):
//   learned  — gym passed; or sticky listening/phonetics on a carrier word;
//              or meaning-Learned carrier that also has ear-track practice
//   learning — gym learning/weak; ever-studied carrier; any listening/phonetics
//              reps; meaning-Learned carrier (study audio path without gym)
//   met      — any carrier word seen (intro / lined-up)
//   unseen   — never met a focus-level word carrying this base

const SOUND_STAGE_RANK = { unseen: 0, met: 1, learning: 2, learned: 3 };

function promoteSoundStage(cur, next) {
  return (SOUND_STAGE_RANK[next] || 0) > (SOUND_STAGE_RANK[cur] || 0) ? next : cur;
}

/** Sticky ear practice on a skill track (not a single lucky hit). */
function earTrackStrong(track) {
  if (!track || typeof track !== 'object') return false;
  const reps = Number(track.repetitions) || 0;
  const interval = Number(track.interval) || 0;
  return reps >= 2 || interval >= 3;
}

function earTrackAny(track) {
  if (!track || typeof track !== 'object') return false;
  return (Number(track.repetitions) || 0) > 0 || (Number(track.lastSeen) || 0) > 0;
}

/**
 * @param {object} opts
 * @param {string|null|undefined} opts.gymStatus — syllableStatuses(): passed|learning|weak|heard|unseen
 * @param {Array<object|null|undefined>} opts.carrierCards — SRS cards for words that carry this base
 * @param {(card: object) => boolean} opts.isWordSeen
 * @param {(card: object) => boolean} opts.everStudied
 * @param {(card: object) => boolean} opts.isWordLearned
 * @returns {'unseen'|'met'|'learning'|'learned'}
 */
export function soundStageFromEvidence({
  gymStatus = null,
  carrierCards = [],
  isWordSeen,
  everStudied,
  isWordLearned,
}) {
  let stage = 'unseen';

  if (gymStatus === 'passed') stage = promoteSoundStage(stage, 'learned');
  else if (gymStatus === 'learning' || gymStatus === 'weak') {
    stage = promoteSoundStage(stage, 'learning');
  }
  // gym "heard" (trials, no correct yet) ≈ met via ear map — still weaker than study working

  for (const card of carrierCards || []) {
    if (!card || typeof card !== 'object') continue;
    const listen = card.listening;
    const phon = card.phonetics;
    const earStrong = earTrackStrong(listen) || earTrackStrong(phon);
    const earAny = earTrackAny(listen) || earTrackAny(phon);
    const learned = typeof isWordLearned === 'function' && isWordLearned(card);
    const studied = typeof everStudied === 'function' && everStudied(card);
    const seen = typeof isWordSeen === 'function' && isWordSeen(card);

    if (earStrong || (learned && earAny)) {
      stage = promoteSoundStage(stage, 'learned');
    } else if (earAny || studied || learned) {
      // meaning-Learned alone still counts as learning: card audio is heard
      // constantly in study even without a dedicated listening grade.
      stage = promoteSoundStage(stage, 'learning');
    } else if (seen || gymStatus === 'heard') {
      stage = promoteSoundStage(stage, 'met');
    }
  }

  if (stage === 'unseen' && gymStatus === 'heard') stage = 'met';
  return stage;
}
