// Content-readiness for the All-drills picker (and featured / unlock feeds).
//
// Rule: a study drill must stay LOCKED until a focused launch would serve at
// least one card. Never launch into an empty session ("No words to study yet").
// Tone Gym is always content-ready (no vocab). Sentence Bloom needs a small
// studied bank so a focused launch isn't "grow a sentence from nothing".
//
// Study's render gates load on demand — a static import of Study.jsx here used
// to pull the whole Study graph into Home/Today boot and into Sounds whenever
// shared ear chunks evaluated that graph (production white-screen).

import {
  drillFocusState, drillReady as legacyDrillReady, getDrill,
} from './drills.js';
import { buildStudiedIdSet } from '../utils/srs.js';
import { pickCharFrontierWords } from './charFrontier.js';
import { allowedHskLevels } from './plan.js';
import { preloadSentenceVocab, isSentenceVocabLoaded } from '../utils/sentenceVocab.js';

const BLOOM_READY_STUDIED = 5;

export const DEFAULT_READY_HINT = 'Study a few more meanings this drill can use first';

/** @type {null | ((drill: object, srsMap: object, hskLevels?: number[]) => boolean)} */
let studyDrillHasContent = null;
/** @type {Promise<void> | null} */
let gatesWarm = null;
const readyListeners = new Set();

/** Subscribe to "content gates finished loading" (Study chunk + sentence index). */
export function onContentGatesReady(cb) {
  readyListeners.add(cb);
  return () => readyListeners.delete(cb);
}

function gatesFullyReady() {
  return !!studyDrillHasContent && isSentenceVocabLoaded();
}

export const contentGatesReady = gatesFullyReady;

/** Start (or await) loading Study's content gates. Safe to call often. */
export function warmDrillContentGates() {
  if (gatesFullyReady()) return Promise.resolve();
  if (!gatesWarm) {
    // The sentence-coverage index loads lazily; until it lands, sentence drills
    // see no coverage data and would wrongly read as "no content". Wait for both.
    gatesWarm = Promise.all([
      import('./Study.jsx').then((m) => {
        studyDrillHasContent = m.studyDrillHasContent;
      }),
      preloadSentenceVocab(),
    ])
      .then(() => {
        readyListeners.forEach((cb) => { try { cb(); } catch { /* ignore */ } });
      })
      .catch(() => {
        gatesWarm = null;
      });
  }
  return gatesWarm;
}

// Kick off as soon as anything imports this module (Home / picker), without
// making Study a synchronous dependency of ear-core / Sounds.
warmDrillContentGates();

/**
 * True when the drill can be launched without an empty session.
 * `requiresReady` (digits, etc.) still applies when present; every study mode
 * also needs ≥1 focus-eligible word that can render that mode.
 *
 * While Study gates are still loading, study launches stay locked (safe default).
 */
export function isDrillContentReady(drill, studiedSet, srsMap, hskLevels = [1, 2, 3]) {
  if (!drill) return false;
  // Preserve explicit prereq predicates (clearer hints) before the pool scan.
  if (!legacyDrillReady(drill, studiedSet)) return false;
  if (drill.id === 'sentence-bloom') {
    return (studiedSet?.size || 0) >= BLOOM_READY_STUDIED;
  }
  if (drill.launch !== 'study' || !drill.mode) return true;
  // Next characters needs a frontier glyph — answerable without Study's gates.
  if (drill.id === 'char-discover') {
    const allowed = allowedHskLevels(hskLevels);
    return !!srsMap && allowed.length > 0
      && pickCharFrontierWords(srsMap, { limit: 1, allowedHsk: allowed }).length > 0;
  }
  if (!gatesFullyReady()) {
    warmDrillContentGates();
    // Brief window before Study gates + sentence index load — same bar as legacy picker readiness.
    return true;
  }
  return studyDrillHasContent(drill, srsMap, hskLevels);
}

/**
 * Picker-facing availability: count-unlocked AND content-ready.
 * Without srsMap, falls back to the legacy studiedSet-only gate (tests).
 */
export function drillPickerState(drill, itemsStudied = 0, studiedSet = null, srsMap = null, hskLevels = [1, 2, 3]) {
  const state = drillFocusState(drill, itemsStudied);
  if (state !== 'unlocked') return state;
  if (srsMap != null) {
    return isDrillContentReady(drill, studiedSet, srsMap, hskLevels) ? 'unlocked' : 'locked';
  }
  return legacyDrillReady(drill, studiedSet) ? 'unlocked' : 'locked';
}

export function drillReadyHint(drill) {
  return drill?.readyHint || DEFAULT_READY_HINT;
}

// Drills that fill from starter words, so a launch never refuses them.
const STARTER_FILL_DRILLS = new Set([
  'recall', 'listening', 'tone-match', 'say-it', 'writing', 'next-word',
]);

/**
 * The single "will this study drill refuse to start?" check. The launcher
 * (MinimalApp.goStudy) and Today's path both use it, so the path can never
 * offer a step the launch would turn into a toast.
 */
export function canStartStudyDrill(drillId, srsMap, hskLevels = [1, 2, 3]) {
  const drill = drillId ? getDrill(drillId) : null;
  if (!drill || drill.launch !== 'study' || !drill.mode) return true;
  if (STARTER_FILL_DRILLS.has(drill.id)) return true;
  return isDrillContentReady(drill, buildStudiedIdSet(srsMap || {}), srsMap || {}, hskLevels || [1, 2, 3]);
}

/**
 * True when canStartStudyDrill's answer for this drill would still be the
 * optimistic "loading" one (Study gates / sentence index not warm yet).
 */
export function studyGatesPending(drillId) {
  const drill = drillId ? getDrill(drillId) : null;
  if (!drill || drill.launch !== 'study' || !drill.mode) return false;
  if (STARTER_FILL_DRILLS.has(drill.id) || drill.id === 'char-discover') return false;
  return !gatesFullyReady();
}
