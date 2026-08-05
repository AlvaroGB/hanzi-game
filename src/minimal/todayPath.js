// Today's path checklist — pure step list (no React). Home renders it; Study
// Results uses it to offer "continue with the next path item" after a round.

import { pickFeaturedDrills, drillSkillColor } from './drills.js';
import { isDrillContentReady } from './drillContentReady.js';
import { buildStudiedIdSet } from '../utils/srs.js';
import { charProgressCounts } from './charLedger.js';
import { masterySummary, takeSuggestions } from './phoneticsLedger.js';
import { CONTOUR, SOUND_SETS, patternLabel } from '../constants/toneDrills.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { loadBlooms } from '../utils/blooms.js';
import { isToneWarmupDone } from './toneWarmup.js';
import { dueCount, forgottenIdsInLevels } from './data.js';
import { allowedHskLevels } from './plan.js';
import { countDueGrammarPatterns } from './learnerTruth.js';
import { isDrillUnlocked, getDrill } from './drills.js';

function reinforceLabel(key) {
  if (!key) return 'sounds';
  if (key.startsWith('c:')) {
    const set = SOUND_SETS.find((s) => s.id === key.slice(2));
    return set ? set.note : key.slice(2);
  }
  if (key.startsWith('tone:')) {
    const n = key.slice(5);
    return `${CONTOUR[n] || n} tone`;
  }
  if (key.startsWith('pair:')) return patternLabel(key.slice(5));
  return key;
}

/**
 * At most one hanzi/sounds path step (same priority as Home).
 * Returns a plain step descriptor or null.
 */
export function pickMapEarStepMeta({
  studiedEverCount,
  charProg,
  gym,
  suggestion,
  earStillLearning,
  showToneHero,
}) {
  if (suggestion?.key) {
    const from = suggestion.wordId && VOCAB_BY_ID[suggestion.wordId]
      ? `from ${VOCAB_BY_ID[suggestion.wordId].hanzi}`
      : 'from a missed meaning';
    return {
      key: 'reinforce',
      glyph: '耳',
      color: 'var(--mn-skill-phonetics)',
      title: `Reinforce: ${reinforceLabel(suggestion.key)}`,
      blurb: from,
      launch: { kind: 'tones', opts: { focus: suggestion.key } },
    };
  }

  if ((charProg.exposed || 0) >= 6 && studiedEverCount >= 3) {
    return {
      key: 'characters',
      glyph: '字',
      color: 'var(--mn-skill-writing)',
      title: 'Train exposed hanzi',
      blurb: `${charProg.exposed} orange · mark learning/learned or study`,
      launch: { kind: 'characters', opts: { focus: 'exposed' } },
    };
  }

  if ((charProg.tracked || 0) < 40) {
    return {
      key: 'characters',
      glyph: '字',
      color: 'var(--mn-skill-writing)',
      title: 'Mark known hanzi',
      blurb: 'Top 100 · tap once learning, twice learned',
      launch: { kind: 'characters', opts: { focus: 'place' } },
    };
  }

  if (!gym.mastered && (showToneHero || earStillLearning)) {
    return {
      key: 'tone-gym',
      glyph: '耳',
      color: 'var(--mn-skill-phonetics)',
      title: 'Tone Gym',
      blurb: showToneHero
        ? 'Hear the four tones apart, so meanings stop blurring'
        : 'Tones and contrasts · pure ear training',
      launch: { kind: 'tones', opts: {} },
    };
  }

  if (!gym.mastered) {
    return {
      key: 'tone-gym',
      glyph: '耳',
      color: 'var(--mn-skill-phonetics)',
      title: 'Tone Gym',
      blurb: 'Tones and contrasts · pure ear training',
      launch: { kind: 'tones', opts: {} },
    };
  }

  return null;
}

/**
 * Ordered path steps for Today (same shape Home uses for the checklist).
 * Each step has `launch: { kind, opts }` for shell routing.
 *
 * @param {{ snapshot: object, daySeed?: number }} input
 */
export function buildTodayPathSteps({ snapshot, daySeed }) {
  const srsMap = snapshot?.srsMap || {};
  const due = dueCount(srsMap);
  const forgottenCount = forgottenIdsInLevels(srsMap, allowedHskLevels(snapshot?.hsk)).length;
  const studiedEverCount = snapshot?.studiedEverCount ?? snapshot?.studiedCount ?? 0;
  const itemsStudied = snapshot?.itemsStudied || studiedEverCount || 0;
  const charProg = charProgressCounts(srsMap);

  let gym = { mastered: false };
  let suggestion = null;
  try { gym = masterySummary() || gym; } catch { /* */ }
  try {
    const list = takeSuggestions();
    suggestion = list?.length ? list[list.length - 1] : null;
  } catch { /* */ }

  const earStillLearning = !gym.mastered;
  const showToneHero = earStillLearning && !isToneWarmupDone();

  const steps = [];

  steps.push({
    key: 'smart-mix',
    glyph: '学',
    color: 'var(--mn-tint)',
    title: 'Smart Mix',
    blurb: due > 0
      ? 'Catch them right before you’d forget'
      : 'New meanings, plus the ones about to slip away',
    launch: { kind: 'daily' },
  });

  if (forgottenCount > 0) {
    steps.push({
      key: 'refresh',
      glyph: '复',
      color: 'var(--mn-warn)',
      title: 'To refresh',
      blurb: `${forgottenCount} ${forgottenCount === 1 ? 'meaning has' : 'meanings have'} slipped — bring ${forgottenCount === 1 ? 'it' : 'them'} back`,
      launch: { kind: 'study', opts: { refreshOnly: true } },
    });
  }

  // Grammar patterns due in GrammarSrs (particle/prep + linked HSK topics).
  let grammarDue = 0;
  try { grammarDue = countDueGrammarPatterns(itemsStudied); } catch { /* */ }
  const grammarDrill = getDrill('grammar');
  if (grammarDue > 0 && grammarDrill && isDrillUnlocked(grammarDrill, itemsStudied)) {
    steps.push({
      key: 'grammar-due',
      glyph: '法',
      color: 'var(--mn-skill-reading)',
      title: 'Grammar patterns',
      blurb: `${grammarDue} pattern${grammarDue === 1 ? '' : 's'} due · particles & prep`,
      launch: { kind: 'study', opts: { focusDrill: 'grammar' } },
    });
  }

  const mapEar = pickMapEarStepMeta({
    studiedEverCount,
    charProg,
    gym,
    suggestion,
    earStillLearning,
    showToneHero,
  });
  if (mapEar) steps.push(mapEar);

  const seed = daySeed != null
    ? daySeed
    : (() => {
      const d = new Date();
      return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    })();

  const studiedSet = buildStudiedIdSet(srsMap);
  const hskLevels = snapshot?.hsk || [1, 2, 3];
  const featured = pickFeaturedDrills(itemsStudied, studiedSet, {
    count: 2,
    excludeIds: ['tone-gym'],
    seed,
    isContentReady: (d) => isDrillContentReady(d, studiedSet, srsMap, hskLevels),
  });

  let grownBlooms = 0;
  try {
    const store = loadBlooms();
    for (const id of Object.keys(store)) {
      const list = store[id];
      if (Array.isArray(list)) grownBlooms += list.filter((b) => b?.steps?.length >= 2).length;
    }
  } catch { /* */ }

  for (const d of featured) {
    let caption = d.blurb;
    if (d.id === 'sentence-bloom' && grownBlooms > 0) {
      caption = `${grownBlooms} sentence${grownBlooms > 1 ? 's' : ''} grown · grow another`;
    }
    let launch;
    if (d.launch === 'bloom') launch = { kind: 'bloom' };
    else if (d.launch === 'tones') launch = { kind: 'tones', opts: {} };
    else launch = { kind: 'study', opts: { drill: d.id } };

    steps.push({
      key: `drill-${d.id}`,
      glyph: d.glyph || '练',
      color: drillSkillColor(d),
      title: d.label,
      blurb: caption,
      launch,
    });
  }

  return steps;
}

/** First step not in pathDone (after optionally treating some keys as done). */
export function nextOpenPathStep(steps, pathDone, assumeDoneKeys = []) {
  if (!Array.isArray(steps) || !steps.length) return null;
  const done = new Set(pathDone || []);
  for (const k of assumeDoneKeys) if (k) done.add(k);
  return steps.find((s) => !done.has(s.key)) || null;
}

/**
 * Path key this Study session will tick when the learner finishes with answers.
 * Null when the session isn't a path step (weak-only, single word, skill focus).
 */
export function pathKeyForStudySession({
  refreshOnly = false,
  focusDrill = null,
  weakOnly = false,
  wordId = null,
  focusSkill = null,
} = {}) {
  if (focusDrill) return `drill-${focusDrill}`;
  if (refreshOnly) return 'refresh';
  if (weakOnly || wordId || focusSkill) return null;
  return 'smart-mix';
}
