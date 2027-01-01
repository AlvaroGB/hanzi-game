// Today's path checklist — pure step list (no React). Home renders it; Study
// Results uses it to offer "continue with the next path item" after a round.

import { pickFeaturedDrills, drillSkillColor } from './drills.js';
import { isDrillContentReady, canStartStudyDrill } from './drillContentReady.js';
import { getPathDone } from './pathProgress.js';
import { buildStudiedIdSet } from '../utils/srs.js';
import { charProgressCounts } from './charLedger.js';
import { masterySummary, takeSuggestions, elementStatus } from './phoneticsLedger.js';
import { CONTOUR, SOUND_SETS, patternLabel, TRIVIAL_SOUND_SET_IDS } from '../constants/toneDrills.js';
import { loadBlooms } from '../utils/blooms.js';
import { isToneWarmupDone } from './toneWarmup.js';
import { dueCount, refreshIdsInLevels } from './data.js';
import { allowedHskLevels } from './plan.js';
import { countDueGrammarPatterns } from './grammarTruth.js';
import { isDrillUnlocked, isDrillFocusUnlocked, getDrill } from './drills.js';
import { currentHskTarget } from './data.js';
import { isHskLevelLocked } from './plan.js';
import STORIES from '../stories.json';
import { getReleasedIds, getReadTaleIds, getTaleReadAt, topicMeta } from '../utils/tales.js';

// Bump when path composition changes so a frozen day-plan doesn't keep
// retired steps (map self-assessment) for the rest of the local day.
const DAILY_PLAN_PREFIX = 'hanzi_today_path_plan_v14_';

/** Newcomer template while the learner has fewer than this many studied meanings. */
export const NEWCOMER_PATH_UNTIL = 8;

/** Stable path keys for the daily hand / ear pillars (variants change; keys don't). */
export const PATH_CHARACTERS_TODAY = 'characters-today';
export const PATH_SOUNDS_TODAY = 'sounds-today';
export const PATH_TALES_TODAY = 'tales-today';
export const PATH_VOCAB_MORE = 'vocab-more';

/** A tale is still worth the path if it is at or one band below the focus. */
export function taleFitsLearnerLevel(story, focusLevel) {
  const hsk = Number(story?.hsk) || 1;
  const focus = Number(focusLevel) || 1;
  if (hsk > focus) return false;
  return focus - hsk <= 1;
}

const TALE_REREAD_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * At most one tale on a mature Today path. Prefer an unread released tale;
 * otherwise, every other day, a finished tale that is still at their level.
 */
export function pickTalePathStep({
  snapshot,
  daySeed = 0,
  now = Date.now(),
  releasedIds,
  readIds,
  readAt,
} = {}) {
  const itemsStudied = snapshot?.itemsStudied || snapshot?.studiedEverCount || 0;
  if ((itemsStudied || 0) < NEWCOMER_PATH_UNTIL) return null;

  const focus = currentHskTarget(snapshot?.srsMap || {}, snapshot?.hskFocusLevel);
  const released = new Set(releasedIds || getReleasedIds());
  const finished = new Set(readIds || getReadTaleIds());
  const opened = readAt || getTaleReadAt();

  const pool = STORIES.filter((s) => {
    if (!released.has(s.id)) return false;
    if (isHskLevelLocked(s.hsk)) return false;
    return taleFitsLearnerLevel(s, focus);
  });
  if (!pool.length) return null;

  const unread = pool.filter((s) => !finished.has(s.id));
  let story = null;
  let reread = false;
  if (unread.length) {
    story = unread[0];
  } else {
    if (Math.abs(daySeed) % 2 === 1) return null;
    const stale = pool
      .filter((s) => {
        const ts = opened[s.id];
        if (ts == null) return true;
        return now - ts >= TALE_REREAD_AFTER_MS;
      })
      .sort((a, b) => (opened[a.id] || 0) - (opened[b.id] || 0));
    if (!stale.length) return null;
    story = stale[0];
    reread = true;
  }

  return {
    key: PATH_TALES_TODAY,
    glyph: '书',
    color: 'var(--mn-gold)',
    ...talePathCopy(story, reread),
    launch: { kind: 'tale', opts: { taleId: story.id } },
  };
}

/** Path title + blurb for a tale step. Title names the story; blurb sells the read. */
export function talePathCopy(story, reread = false) {
  const zh = String(story?.title || '').trim();
  const en = String(story?.titleEn || '').trim();
  const topic = topicMeta(story?.topic).label.toLowerCase();
  // Same text in both slots (e.g. an untranslated titleEn) would read "X (X)".
  const showEn = Boolean(en) && en !== zh;
  const title = zh && showEn
    ? (reread ? 'Re-read the {zh} ({en}) tale' : 'Read the {zh} ({en}) tale')
    : zh
      ? (reread ? 'Re-read the {zh} tale' : 'Read the {zh} tale')
      : (reread ? 'Re-read a tale' : 'Read a tale');
  const blurb = reread
    ? 'The {topic} story again — see how much smoother it reads'
    : 'A {topic} scene in words you already know — tap a line to hear it';
  return {
    title,
    blurb,
    titleParams: { zh, en },
    blurbParams: { topic },
  };
}

function isLiveEarSuggestion(s) {
  const key = s?.key;
  if (!key) return false;
  const id = key.startsWith('c:') ? key.slice(2) : '';
  if (id && TRIVIAL_SOUND_SET_IDS.includes(id)) return false;
  try {
    return elementStatus(key) === 'weak';
  } catch {
    return false;
  }
}

function liveEarSuggestion(explicit, daySeed = 0) {
  const pool = [];
  if (isLiveEarSuggestion(explicit)) pool.push(explicit);
  try {
    for (const s of takeSuggestions()) {
      if (isLiveEarSuggestion(s) && !pool.some((p) => p.key === s.key)) pool.push(s);
    }
  } catch { /* */ }
  if (!pool.length) return null;
  return pool[Math.abs(daySeed) % pool.length];
}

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
  void studiedEverCount;
  void charProg;
  if (suggestion?.key) {
    const from = 'Practise the sound that tripped you up';
    return {
      key: 'reinforce',
      glyph: '耳',
      color: 'var(--mn-skill-phonetics)',
      title: `Reinforce: ${reinforceLabel(suggestion.key)}`,
      blurb: from,
      launch: { kind: 'tones', opts: { focus: suggestion.key } },
    };
  }

  // Map self-assessment (mark known / train exposed) is proactive map work,
  // not a path assignment — skip to ear when there's no forced hanzi step.

  if (!gym.mastered && (showToneHero || earStillLearning)) {
    return {
      key: 'tone-gym',
      glyph: '耳',
      color: 'var(--mn-skill-phonetics)',
      title: getDrill('tone-gym')?.label || 'Tone gym',
      blurb: showToneHero
        ? 'Hear the four tones apart, so meanings stop blurring'
        : 'Train your ear to tell tones and sounds apart',
      launch: { kind: 'tones', opts: {} },
    };
  }

  if (!gym.mastered) {
    return {
      key: 'tone-gym',
      glyph: '耳',
      color: 'var(--mn-skill-phonetics)',
      title: getDrill('tone-gym')?.label || 'Tone gym',
      blurb: 'Train your ear to tell tones and sounds apart',
      launch: { kind: 'tones', opts: {} },
    };
  }

  return null;
}

/**
 * Daily character pillar — only path-friendly hand work that doesn't need
 * physical pen & paper. Handwriting (`notebook-copy`) stays on the drills grid
 * / Characters surface so learners without a notebook aren't blocked on Today.
 * Map self-assessment ("mark known", "train exposed") is proactive: open
 * Characters when you want, not as path homework.
 * @returns {object|null}
 */
export function pickCharacterPathStep({
  charProg,
  itemsStudied,
  studiedEverCount,
  daySeed = 0,
}) {
  void charProg;
  void studiedEverCount;
  void daySeed;
  const discover = getDrill('char-discover');
  const discoverReady = discover && isDrillFocusUnlocked(discover, itemsStudied);
  if (!discoverReady) return null;

  return {
    key: PATH_CHARACTERS_TODAY,
    glyph: '新',
    color: 'var(--mn-skill-writing)',
    title: 'Next characters',
    blurb: 'Meet new high-frequency characters, one by one',
    launch: { kind: 'study', opts: { focusDrill: 'char-discover' } },
  };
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
  const live = liveEarSuggestion(suggestion, daySeed);

  if (live?.key) {
    const from = 'Practise the sound that tripped you up';
    candidates.push({
      key: PATH_SOUNDS_TODAY,
      glyph: '耳',
      color: 'var(--mn-skill-phonetics)',
      title: `Reinforce: ${reinforceLabel(live.key)}`,
      blurb: from,
      launch: { kind: 'tones', opts: { focus: live.key } },
      weight: 2,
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
    title: getDrill('tone-gym')?.label || 'Tone gym',
    blurb: showToneHero
      ? 'Hear the four tones apart, so meanings stop blurring'
      : gym?.mastered
        ? 'Keep your ear sharp on tones and tricky sounds'
        : 'Train your ear to tell tones and sounds apart',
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

function pickMeetCharacterStep() {
  const discover = getDrill('char-discover');
  return {
    key: PATH_CHARACTERS_TODAY,
    glyph: discover?.glyph || '字',
    color: 'var(--mn-skill-writing)',
    title: getDrill('char-discover')?.label || 'Next characters',
    blurb: 'Meet a handful of high-frequency characters, one by one',
    launch: { kind: 'study', opts: { focusDrill: 'char-discover' } },
  };
}

function featuredStepFor(drill, grownBlooms = 0) {
  let caption = drill.blurb;
  if (drill.id === 'sentence-bloom' && grownBlooms > 0) {
    caption = 'Grow another short sentence into a longer one';
  }
  let launch;
  if (drill.launch === 'bloom') launch = { kind: 'bloom' };
  else if (drill.launch === 'tones') launch = { kind: 'tones', opts: {} };
  else if (drill.launch === 'notebook') launch = { kind: 'notebook' };
  else launch = { kind: 'study', opts: { drill: drill.id } };
  return {
    key: `drill-${drill.id}`,
    glyph: drill.glyph || '练',
    color: drillSkillColor(drill),
    title: drill.label,
    blurb: caption,
    launch,
  };
}

function grownBloomCount() {
  try {
    const store = loadBlooms();
    let n = 0;
    for (const id of Object.keys(store)) {
      const list = store[id];
      if (Array.isArray(list)) n += list.filter((b) => b?.steps?.length >= 2).length;
    }
    return n;
  } catch {
    return 0;
  }
}

function idsAlreadyOnPath(steps) {
  // Grammar points / Apply it never pad the path — the apply quiz is the tail
  // of the Grammar patterns sitting, not a second row.
  const ids = new Set(['notebook-copy', 'grammar', 'grammar-apply']);
  for (const step of steps) {
    if (step.key.startsWith('drill-')) ids.add(step.key.slice(6));
    if (step.key === PATH_SOUNDS_TODAY) {
      ids.add('tone-gym');
      ids.add('listen-sentence');
      ids.add('listen-choice');
    }
    if (step.key === PATH_CHARACTERS_TODAY) ids.add('char-discover');
    if (step.key === 'tone-gym') ids.add('tone-gym');
  }
  return ids;
}

const PAD_FALLBACK_IDS = ['recall', 'listening', 'tone-match', 'writing', 'say-it'];

function padPathToMin(steps, {
  itemsStudied,
  studiedSet,
  srsMap,
  hskLevels,
  seed,
  min = 5,
} = {}) {
  if (!Array.isArray(steps) || steps.length >= min) return steps;
  const featured = pickFeaturedDrills(itemsStudied, studiedSet, {
    count: min - steps.length,
    excludeIds: [...idsAlreadyOnPath(steps)],
    seed,
    isContentReady: (d) => isDrillContentReady(d, studiedSet, srsMap, hskLevels),
  });
  const grown = grownBloomCount();
  const out = steps.slice();
  for (const d of featured) out.push(featuredStepFor(d, grown));
  if (out.length >= min) return out;

  // Featured can come up empty (Study gates still loading, or no renderable
  // pool). Fill with focus-unlocked single-word drills + the character meet
  // so a frozen day never stays at 2–3 rows.
  const used = idsAlreadyOnPath(out);
  for (const id of PAD_FALLBACK_IDS) {
    if (out.length >= min) break;
    const d = getDrill(id);
    if (!d || used.has(id) || !isDrillFocusUnlocked(d, itemsStudied)) continue;
    used.add(id);
    out.push(featuredStepFor(d, grown));
  }
  if (out.length < min && !used.has('char-discover')) {
    out.push(pickMeetCharacterStep());
  }
  return out;
}


/**
 * Can this step actually start? Mirrors the launcher (goStudy) exactly — the
 * same canStartStudyDrill gate — so the path never offers a step that would
 * end in a "study a few more meanings" toast.
 */
export function isPathStepStartable(step, { srsMap, hskLevels, snapshot } = {}) {
  const launch = step?.launch;
  if (!launch || launch.kind !== 'study') return true;
  const opts = launch.opts || {};
  if (opts.refreshOnly) {
    return refreshIdsInLevels(srsMap || {}, allowedHskLevels(snapshot?.hsk || hskLevels)).length > 0;
  }
  const drillId = opts.drill || opts.focusDrill || null;
  return !drillId || canStartStudyDrill(drillId, srsMap, hskLevels);
}

/**
 * Swap every unfinished, unstartable step for a startable drill in the same
 * slot. Finished steps are never touched (their tick stays). Returns the same
 * array when nothing changed.
 */
/**
 * The live step for a tapped (possibly stale) path step: itself when it still
 * starts, else the step that replaced it in today's repaired plan. Null when
 * nothing startable exists (caller falls back to Smart Mix).
 */
export function resolveStartablePathStep(stepKey, { snapshot } = {}) {
  if (!stepKey) return null;
  const ctx = { srsMap: snapshot?.srsMap || {}, hskLevels: snapshot?.hsk || [1, 2, 3], snapshot };
  const steps = getTodayPathSteps({ snapshot });
  const live = steps.find((s) => s.key === stepKey || s.replaces === stepKey);
  return live && isPathStepStartable(live, ctx) ? live : null;
}

export function ensureStartablePath(steps, { snapshot, doneKeys, seed = 0 } = {}) {
  if (!Array.isArray(steps) || !steps.length) return steps;
  const srsMap = snapshot?.srsMap || {};
  const hskLevels = snapshot?.hsk || [1, 2, 3];
  const ctx = { srsMap, hskLevels, snapshot };
  const done = doneKeys || new Set();
  if (steps.every((s) => done.has(s.key) || isPathStepStartable(s, ctx))) return steps;

  const itemsStudied = snapshot?.itemsStudied || snapshot?.studiedEverCount || snapshot?.studiedCount || 0;
  const studiedSet = buildStudiedIdSet(srsMap);
  const grown = grownBloomCount();
  const out = steps.slice();
  for (let i = 0; i < out.length; i += 1) {
    if (done.has(out[i].key) || isPathStepStartable(out[i], ctx)) continue;
    const without = out.filter((_, j) => j !== i);
    const taken = new Set(without.map((s) => s.key));
    const used = idsAlreadyOnPath(without);
    const fits = (step) => !taken.has(step.key) && isPathStepStartable(step, ctx);
    let repl = null;
    const featured = pickFeaturedDrills(itemsStudied, studiedSet, {
      count: 8,
      excludeIds: [...used],
      seed: seed + i,
      isContentReady: (d) => isDrillContentReady(d, studiedSet, srsMap, hskLevels),
    });
    for (const d of featured) {
      const cand = featuredStepFor(d, grown);
      if (fits(cand)) { repl = cand; break; }
    }
    for (const id of PAD_FALLBACK_IDS) {
      if (repl) break;
      const d = getDrill(id);
      if (!d || used.has(id)) continue;
      const cand = featuredStepFor(d, grown);
      if (fits(cand)) repl = cand;
    }
    // Word practice always starts (it self-feeds new + review words).
    if (!repl && !taken.has(PATH_VOCAB_MORE)) {
      repl = {
        key: PATH_VOCAB_MORE,
        glyph: '词',
        color: 'var(--mn-skill-recall)',
        title: 'Word practice',
        blurb: 'Another round of meanings — new and review',
        launch: { kind: 'study', opts: { wordPractice: true } },
      };
    }
    if (repl) out[i] = { ...repl, replaces: out[i].replaces || out[i].key };
  }
  return out;
}

function buildNewcomerPathSteps({
  due,
  itemsStudied,
  suggestion,
  showToneHero,
  studiedSet,
  srsMap,
  hskLevels,
  seed,
}) {
  const freshStart = (itemsStudied || 0) < 1;
  const n = itemsStudied || 0;
  const live = liveEarSuggestion(suggestion, seed);

  const steps = [
    {
      key: 'smart-mix',
      glyph: '学',
      color: 'var(--mn-tint)',
      title: freshStart ? 'Study' : 'Smart Mix',
      blurb: due > 0
        ? 'Catch your reviews right before you’d forget them'
        : (freshStart
          ? 'Meet your first meanings'
          : 'Meet new meanings and catch the ones slipping away'),
      launch: { kind: 'daily' },
    },
    {
      key: PATH_SOUNDS_TODAY,
      glyph: '耳',
      color: 'var(--mn-skill-phonetics)',
      title: getDrill('tone-gym')?.label || 'Tone gym',
      blurb: showToneHero
        ? 'Hear the four tones apart, so meanings stop blurring'
        : 'Train your ear to tell tones and sounds apart',
      launch: { kind: 'tones', opts: live?.key ? { focus: live.key } : {} },
    },
  ];

  // Only assign homework they can actually do. Say-it / Read in context wait
  // for focusAt (week-1, not day-0). Next characters wait for unlockAt 12.
  const listening = getDrill('listening');
  if (listening && isDrillFocusUnlocked(listening, n)) {
    steps.push({
      key: 'drill-listening',
      glyph: listening.glyph || '听',
      color: 'var(--mn-skill-listening)',
      title: listening.label || 'Word listening',
      blurb: freshStart
        ? 'Hear a new word, then pick what it means'
        : 'Hear a word you just met, then pick the meaning',
      launch: { kind: 'study', opts: { focusDrill: 'listening' } },
    });
  }

  const say = getDrill('say-it');
  if (say && isDrillFocusUnlocked(say, n)) {
    steps.push({
      key: 'drill-say-it',
      glyph: say.glyph || '说',
      color: 'var(--mn-skill-production)',
      title: say.label || 'Say it out loud',
      blurb: 'See the English, say the Chinese — the other direction',
      launch: { kind: 'study', opts: { focusDrill: 'say-it' } },
    });
  }

  const discover = getDrill('char-discover');
  if (discover && isDrillFocusUnlocked(discover, n)) {
    steps.push(pickMeetCharacterStep());
  }

  return padPathToMin(steps, {
    itemsStudied: n,
    studiedSet,
    srsMap,
    hskLevels,
    seed,
    min: 5,
  });
}

/**
 * Ordered path steps for Today (same shape Home uses for the checklist).
 * Each step has `launch: { kind, opts }` for shell routing.
 *
 * Newcomers (itemsStudied < 8): Study + Tone Gym plus only focus-unlocked
 * homework, padded to 5. No sentence / produce / character work before it's fair.
 * Later: Smart Mix → refresh? → Word practice → one daily extra (grammar /
 * characters / sounds / tales), padded to 5 with vocab drills.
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
  const seed = daySeed != null ? daySeed : daySeedDefault();
  const studiedSet = buildStudiedIdSet(srsMap);
  const hskLevels = snapshot?.hsk || [1, 2, 3];

  const startable = (steps) => ensureStartablePath(steps, { snapshot, seed });

  if ((itemsStudied || 0) < NEWCOMER_PATH_UNTIL) {
    return startable(buildNewcomerPathSteps({
      due,
      itemsStudied,
      suggestion,
      studiedSet,
      srsMap,
      hskLevels,
      seed,
      showToneHero,
    }));
  }

  const steps = [];

  const freshStart = (itemsStudied || 0) < 1;
  steps.push({
    key: 'smart-mix',
    glyph: '学',
    color: 'var(--mn-tint)',
    title: freshStart ? 'Study' : 'Smart Mix',
    blurb: due > 0
      ? 'Catch your reviews right before you’d forget them'
      : (freshStart
        ? 'Meet your first meanings'
        : 'Meet new meanings and catch the ones slipping away'),
    launch: { kind: 'daily' },
  });

  if (refreshCount > 0) {
    steps.push({
      key: 'refresh',
      glyph: '复',
      color: 'var(--mn-warn)',
      title: 'To refresh',
      blurb: 'Bring back the meanings that have started to slip',
      launch: { kind: 'study', opts: { refreshOnly: true } },
    });
  }

  // Second vocab sitting so Tales / Sounds / Characters don't crowd out meanings.
  steps.push({
    key: PATH_VOCAB_MORE,
    glyph: '词',
    color: 'var(--mn-skill-recall)',
    title: 'Word practice',
    blurb: 'Another round of meanings — new and review',
    launch: { kind: 'study', opts: { wordPractice: true } },
  });

  // One daily extra among grammar / characters / sounds / tales — not all four.
  const extras = [];
  let grammarDue = 0;
  try {
    grammarDue = countDueGrammarPatterns(itemsStudied, allowedHskLevels(snapshot?.hsk));
  } catch { /* */ }
  const grammarDrill = getDrill('grammar');
  if (grammarDue > 0 && grammarDrill && isDrillUnlocked(grammarDrill, itemsStudied)) {
    extras.push({
      key: 'grammar-due',
      glyph: '法',
      color: 'var(--mn-skill-reading)',
      title: 'Grammar patterns',
      blurb: 'Practise the sentence patterns you have met',
      launch: { kind: 'study', opts: { focusDrill: 'grammar' } },
    });
  }
  const charStep = pickCharacterPathStep({
    charProg,
    itemsStudied,
    studiedEverCount,
    daySeed: seed,
  });
  if (charStep) extras.push(charStep);
  extras.push(pickSoundPathStep({
    gym,
    suggestion,
    itemsStudied,
    studiedSet,
    srsMap,
    hskLevels,
    daySeed: seed,
    showToneHero,
  }));
  const taleStep = pickTalePathStep({ snapshot, daySeed: seed });
  if (taleStep) extras.push(taleStep);
  if (extras.length) {
    steps.push(extras[Math.abs(seed) % extras.length]);
  }

  return startable(padPathToMin(steps, {
    itemsStudied,
    studiedSet,
    srsMap,
    hskLevels,
    seed,
    min: 5,
  }));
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
const HIDDEN_PATH_DRILLS = new Set(['radical-recall', 'spot-radical', 'familias']);

function withoutHiddenExercises(steps) {
  if (!Array.isArray(steps)) return steps;
  return steps.filter((step) => {
    const drillId = step?.launch?.opts?.focusDrill || step?.drillId;
    if (HIDDEN_PATH_DRILLS.has(step?.key) || HIDDEN_PATH_DRILLS.has(drillId)) return false;
    if (String(step?.key || '').startsWith('drill-') && HIDDEN_PATH_DRILLS.has(String(step.key).slice(6))) return false;
    return true;
  });
}

export function getTodayPathSteps(input) {
  const key = dailyPlanKey();
  try {
    const stored = JSON.parse(localStorage.getItem(key) || 'null');
    if (isStoredPath(stored)) {
      // Before progress has fully loaded (vocab / cloud sync) the snapshot is
      // transient: show the stored plan untouched and repair once it is real.
      if (input?.persist === false) return withoutHiddenExercises(stored);
      // A plan frozen earlier today may hold a step that can't start now
      // (e.g. Next characters with no frontier left). Swap it in place —
      // only the local plan changes, never learner progress.
      const base = withoutHiddenExercises(stored);
      const fixed = ensureStartablePath(base, { snapshot: input?.snapshot, doneKeys: getPathDone() });
      if (fixed !== base) writeTodayPathSteps(fixed);
      return fixed;
    }
  } catch { /* build a non-persistent fallback below */ }

  const steps = withoutHiddenExercises(buildTodayPathSteps(input));
  if (input?.persist === false) return steps;
  try {
    localStorage.setItem(key, JSON.stringify(steps));
    sweepOldDailyPlans(key);
  } catch { /* private mode: keep this render's proposal */ }
  return steps;
}

/**
 * Replace today's frozen checklist. Local plan only — not the cloud save.
 * Used when Today's focus swaps the remaining steps.
 */
export function writeTodayPathSteps(steps) {
  if (!isStoredPath(steps)) return false;
  const key = dailyPlanKey();
  try {
    localStorage.setItem(key, JSON.stringify(steps));
    return true;
  } catch {
    return false;
  }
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
  pathKeyOverride = null,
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
    ? (pathKeyOverride || pathKeyForStudySession({
      refreshOnly, focusDrill, weakOnly, wordId, focusSkill,
    }))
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
  // This session finished the last open step: the natural next move is back
  // to Today (the day is a win), not another round of the same drill.
  if (!next) {
    return completing
      ? { eyebrow: "Today's path is done", cta: 'Back to Today', action: { type: 'path-done' } }
      : null;
  }

  const currentKey = pathKeyOverride || pathKeyForStudySession({
    refreshOnly, focusDrill, weakOnly, wordId, focusSkill,
  });
  // Don't advertise continuing the same unfinished row — offer Study again instead.
  if (!pathEarned && currentKey && next.key === currentKey) return null;

  return {
    eyebrow: "Today's path",
    title: next.title,
    // Tale titles are templates ("Read the {zh} ({en}) tale"); carry the
    // params so Results can fill them in (see pathContinueCtaLabel).
    titleParams: next.titleParams || null,
    cta: `Continue · ${next.title}`,
    action: { type: 'path-step', step: next },
  };
}
