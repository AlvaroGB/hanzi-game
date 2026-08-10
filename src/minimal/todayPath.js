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
import { dueCount, refreshIdsInLevels } from './data.js';
import { allowedHskLevels } from './plan.js';
import { countDueGrammarPatterns } from './grammarTruth.js';
import { isDrillUnlocked, getDrill } from './drills.js';

const DAILY_PLAN_PREFIX = 'hanzi_today_path_plan_v1_';

/** Stable path keys for the daily hand / ear pillars (variants change; keys don't). */
export const PATH_CHARACTERS_TODAY = 'characters-today';
export const PATH_SOUNDS_TODAY = 'sounds-today';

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

function daySeedDefault() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/**
 * @deprecated Kept for tests / older callers. Prefer pickCharacterPathStep + pickSoundPathStep.
 * At most one hanzi/sounds path step (legacy).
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
      blurb: `${charProg.exposed} yellow · review into learning or study`,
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
 * Daily character pillar — always present. Variant rotates by backlog + day seed.
 */
export function pickCharacterPathStep({
  charProg,
  itemsStudied,
  studiedEverCount,
  daySeed = 0,
}) {
  const notebook = getDrill('notebook-copy');
  const discover = getDrill('char-discover');
  const notebookReady = notebook && isDrillUnlocked(notebook, itemsStudied)
    && (charProg.tracked || 0) >= 8;
  const discoverReady = discover && isDrillUnlocked(discover, itemsStudied);
  const exposedReady = (charProg.exposed || 0) >= 6 && (studiedEverCount || 0) >= 3;
  const mapPlaceReady = (charProg.tracked || 0) < 40;

  const candidates = [];
  if (notebookReady) {
    candidates.push({
      key: PATH_CHARACTERS_TODAY,
      glyph: '本',
      color: 'var(--mn-skill-writing)',
      title: 'Handwriting',
      blurb: 'Use pen and paper: copy known characters before they fade',
      launch: { kind: 'notebook' },
      weight: (charProg.exposed || 0) >= 4 ? 3 : 2,
    });
  }
  if (discoverReady) {
    candidates.push({
      key: PATH_CHARACTERS_TODAY,
      glyph: '新',
      color: 'var(--mn-skill-writing)',
      title: 'Next characters',
      blurb: 'Meet new high-frequency characters, one by one',
      launch: { kind: 'study', opts: { focusDrill: 'char-discover' } },
      weight: mapPlaceReady ? 3 : 1,
    });
  }
  if (exposedReady) {
    candidates.push({
      key: PATH_CHARACTERS_TODAY,
      glyph: '字',
      color: 'var(--mn-skill-writing)',
      title: 'Train exposed hanzi',
      blurb: `${charProg.exposed} yellow · review into learning or study`,
      launch: { kind: 'characters', opts: { focus: 'exposed' } },
      weight: 2,
    });
  }
  if (mapPlaceReady || candidates.length === 0) {
    candidates.push({
      key: PATH_CHARACTERS_TODAY,
      glyph: '字',
      color: 'var(--mn-skill-writing)',
      title: 'Mark known hanzi',
      blurb: 'Top 100 · tap once learning, twice learned',
      launch: { kind: 'characters', opts: { focus: 'place' } },
      weight: mapPlaceReady ? 2 : 1,
    });
  }

  // Weighted pick by day seed (stable for the calendar day).
  const totalW = candidates.reduce((a, c) => a + (c.weight || 1), 0);
  let slot = Math.abs(daySeed * 17 + 3) % Math.max(1, totalW);
  for (const c of candidates) {
    slot -= (c.weight || 1);
    if (slot < 0) {
      const { weight: _w, ...step } = c;
      return step;
    }
  }
  const { weight: _w, ...step } = candidates[0];
  return step;
}

/**
 * Daily sound pillar — always present. Variant rotates by suggestion / gym / drills.
 */
export function pickSoundPathStep({
  gym,
  suggestion,
  itemsStudied,
  studiedSet,
  srsMap,
  hskLevels,
  daySeed = 0,
  showToneHero = false,
}) {
  const listenSentence = getDrill('listen-sentence');
  const listenChoice = getDrill('listen-choice');
  const listenSentenceReady = listenSentence
    && isDrillUnlocked(listenSentence, itemsStudied)
    && isDrillContentReady(listenSentence, studiedSet, srsMap, hskLevels);
  const listenChoiceReady = listenChoice
    && isDrillUnlocked(listenChoice, itemsStudied)
    && isDrillContentReady(listenChoice, studiedSet, srsMap, hskLevels);

  const candidates = [];

  if (suggestion?.key) {
    const from = suggestion.wordId && VOCAB_BY_ID[suggestion.wordId]
      ? `from ${VOCAB_BY_ID[suggestion.wordId].hanzi}`
      : 'from a missed meaning';
    candidates.push({
      key: PATH_SOUNDS_TODAY,
      glyph: '耳',
      color: 'var(--mn-skill-phonetics)',
      title: `Reinforce: ${reinforceLabel(suggestion.key)}`,
      blurb: from,
      launch: { kind: 'tones', opts: { focus: suggestion.key } },
      weight: 5,
    });
  }

  if (listenSentenceReady) {
    candidates.push({
      key: PATH_SOUNDS_TODAY,
      glyph: '句',
      color: 'var(--mn-skill-listening)',
      title: 'Spoken sentences',
      blurb: 'Hear a full sentence — check you understood',
      launch: { kind: 'study', opts: { focusDrill: 'listen-sentence' } },
      weight: 3,
    });
  }

  if (listenChoiceReady) {
    candidates.push({
      key: PATH_SOUNDS_TODAY,
      glyph: '聆',
      color: 'var(--mn-skill-listening)',
      title: 'Which word',
      blurb: 'Hear it, pick the word from sound-alikes',
      launch: { kind: 'study', opts: { focusDrill: 'listen-choice' } },
      weight: 2,
    });
  }

  // Tone Gym is always a valid daily ear ritual.
  candidates.push({
    key: PATH_SOUNDS_TODAY,
    glyph: '耳',
    color: 'var(--mn-skill-phonetics)',
    title: 'Tone Gym',
    blurb: showToneHero
      ? 'Hear the four tones apart, so meanings stop blurring'
      : gym?.mastered
        ? 'Tones and contrasts · keep the ear sharp'
        : 'Tones and contrasts · pure ear training',
    launch: { kind: 'tones', opts: {} },
    weight: gym?.mastered ? 1 : 3,
  });

  const totalW = candidates.reduce((a, c) => a + (c.weight || 1), 0);
  let slot = Math.abs(daySeed * 31 + 11) % Math.max(1, totalW);
  for (const c of candidates) {
    slot -= (c.weight || 1);
    if (slot < 0) {
      const { weight: _w, ...step } = c;
      return step;
    }
  }
  const { weight: _w, ...step } = candidates[0];
  return step;
}

/**
 * Ordered path steps for Today (same shape Home uses for the checklist).
 * Each step has `launch: { kind, opts }` for shell routing.
 *
 * Skeleton: Smart Mix → refresh? → grammar? → Characters today → Sounds today → craft
 *
 * @param {{ snapshot: object, daySeed?: number }} input
 */
export function buildTodayPathSteps({ snapshot, daySeed }) {
  const srsMap = snapshot?.srsMap || {};
  const due = dueCount(srsMap);
  const refreshCount = refreshIdsInLevels(srsMap, allowedHskLevels(snapshot?.hsk)).length;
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
      ? 'Catch them right before you’d forget — then the Final trial'
      : 'New meanings, plus the ones about to slip away — then the Final trial',
    launch: { kind: 'daily' },
  });

  if (refreshCount > 0) {
    steps.push({
      key: 'refresh',
      glyph: '复',
      color: 'var(--mn-warn)',
      title: 'To refresh',
      blurb: `${refreshCount} ${refreshCount === 1 ? 'meaning needs' : 'meanings need'} a refresh`,
      launch: { kind: 'study', opts: { refreshOnly: true } },
    });
  }

  // Grammar patterns due in GrammarSrs (particle/prep + linked HSK topics).
  let grammarDue = 0;
  try {
    grammarDue = countDueGrammarPatterns(itemsStudied, allowedHskLevels(snapshot?.hsk));
  } catch { /* */ }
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

  const seed = daySeed != null ? daySeed : daySeedDefault();
  const studiedSet = buildStudiedIdSet(srsMap);
  const hskLevels = snapshot?.hsk || [1, 2, 3];

  steps.push(pickCharacterPathStep({
    charProg,
    itemsStudied,
    studiedEverCount,
    daySeed: seed,
  }));

  steps.push(pickSoundPathStep({
    gym,
    suggestion,
    itemsStudied,
    studiedSet,
    srsMap,
    hskLevels,
    daySeed: seed,
    showToneHero,
  }));

  // One craft drill — pillars already cover hand + ear.
  const featured = pickFeaturedDrills(itemsStudied, studiedSet, {
    count: 1,
    excludeIds: [
      'tone-gym',
      'notebook-copy',
      'char-discover',
      'listen-sentence',
      'listen-choice',
    ],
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
    else if (d.launch === 'notebook') launch = { kind: 'notebook' };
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

function localDaySuffix() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function dailyPlanKey() {
  return `${DAILY_PLAN_PREFIX}${localDaySuffix()}`;
}

function isStoredPath(value) {
  return Array.isArray(value)
    && value.length > 0
    && value.every((step) => step
      && typeof step.key === 'string'
      && typeof step.title === 'string'
      && step.launch
      && typeof step.launch.kind === 'string');
}

function sweepOldDailyPlans(keepKey) {
  try {
    const stale = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(DAILY_PLAN_PREFIX) && key !== keepKey) stale.push(key);
    }
    stale.forEach((key) => localStorage.removeItem(key));
  } catch { /* storage unavailable */ }
}

/**
 * The checklist is a daily proposal, not a live queue. Its exact drill choices
 * are captured the first time it is opened each local day and reused everywhere
 * (Home and Results) until tomorrow. New lapses or ear suggestions therefore
 * belong to tomorrow's proposal instead of inserting themselves mid-path.
 */
export function getTodayPathSteps(input) {
  const key = dailyPlanKey();
  try {
    const stored = JSON.parse(localStorage.getItem(key) || 'null');
    if (isStoredPath(stored)) return stored;
  } catch { /* build a non-persistent fallback below */ }

  const steps = buildTodayPathSteps(input);
  try {
    localStorage.setItem(key, JSON.stringify(steps));
    sweepOldDailyPlans(key);
  } catch { /* private mode: keep this render's proposal */ }
  return steps;
}

/** First step not in pathDone (after optionally treating some keys as done). */
export function nextOpenPathStep(steps, pathDone, assumeDoneKeys = []) {
  if (!Array.isArray(steps) || !steps.length) return null;
  const done = new Set(pathDone || []);
  for (const k of assumeDoneKeys) if (k) done.add(k);
  return steps.find((s) => !done.has(s.key)) || null;
}

/** The next item for the hero CTA — always the first unticked item in today's frozen path. */
export function firstOpenTodayPathStep({ snapshot, pathDone } = {}) {
  return nextOpenPathStep(getTodayPathSteps({ snapshot }), pathDone);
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
  if (focusDrill === 'char-discover') return PATH_CHARACTERS_TODAY;
  if (focusDrill === 'listen-sentence' || focusDrill === 'listen-choice') return PATH_SOUNDS_TODAY;
  if (focusDrill === 'grammar') return 'grammar-due';
  if (focusDrill) return `drill-${focusDrill}`;
  if (refreshOnly) return 'refresh';
  if (weakOnly || wordId || focusSkill) return null;
  return 'smart-mix';
}

/** Extra path keys to tick alongside the primary study path key. */
export function extraPathKeysForStudySession({ focusDrill = null } = {}) {
  // Featured drills that reuse pillar modes still tick their drill-* row when present.
  if (focusDrill === 'char-discover') return [`drill-${focusDrill}`];
  if (focusDrill === 'listen-sentence' || focusDrill === 'listen-choice') return [`drill-${focusDrill}`];
  return [];
}

/**
 * Freeze the Results “Continue · …” target so the label and the click launch
 * cannot drift (e.g. CTA says Look-alikes while daily-run advance opens Tone Gym).
 *
 * @returns {null | {
 *   eyebrow: string,
 *   title: string,
 *   cta: string,
 *   action: { type: 'daily-next', phase: object } | { type: 'path-step', step: object },
 * }}
 */
export function resolveStudyPathContinue({
  pathEarned,
  dailyRun = null,
  refreshOnly = false,
  focusDrill = null,
  weakOnly = false,
  wordId = null,
  focusSkill = null,
  snapshot,
  pathDone,
} = {}) {
  // Active daily multi-phase run: only offer the next daily phase — never mix in
  // the Today checklist (that was the Look-alikes label / Tone Gym launch bug).
  if (dailyRun?.phases?.length && pathEarned) {
    const nextPhase = dailyRun.phases[(dailyRun.index || 0) + 1];
    if (nextPhase) {
      return {
        eyebrow: "Today's path",
        title: nextPhase.label,
        cta: `Continue · ${nextPhase.label}`,
        action: { type: 'daily-next', phase: nextPhase },
      };
    }
    return null;
  }
  if (dailyRun?.phases?.length) {
    // Daily sitting that didn't earn its bar — no path-continue CTA.
    return null;
  }

  const completing = pathEarned
    ? pathKeyForStudySession({
      refreshOnly, focusDrill, weakOnly, wordId, focusSkill,
    })
    : null;
  const assumeDone = [
    completing,
    ...(pathEarned ? extraPathKeysForStudySession({ focusDrill }) : []),
  ].filter(Boolean);
  const next = nextOpenPathStep(
    getTodayPathSteps({ snapshot }),
    pathDone,
    assumeDone,
  );
  if (!next) return null;

  const currentKey = pathKeyForStudySession({
    refreshOnly, focusDrill, weakOnly, wordId, focusSkill,
  });
  // Don't advertise continuing the same unfinished row — offer Study again instead.
  if (!pathEarned && currentKey && next.key === currentKey) return null;

  return {
    eyebrow: "Today's path",
    title: next.title,
    cta: `Continue · ${next.title}`,
    action: { type: 'path-step', step: next },
  };
}
