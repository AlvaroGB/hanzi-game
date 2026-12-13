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
  drillFocusState, drillReady as legacyDrillReady,
} from './drills.js';

const BLOOM_READY_STUDIED = 5;

export const DEFAULT_READY_HINT = 'Study a few more meanings this drill can use first';

/** @type {null | ((drill: object, srsMap: object, hskLevels?: number[]) => boolean)} */
let studyDrillHasContent = null;
/** @type {Promise<void> | null} */
let gatesWarm = null;

/** Start (or await) loading Study's content gates. Safe to call often. */
export function warmDrillContentGates() {
  if (studyDrillHasContent) return Promise.resolve();
  if (!gatesWarm) {
    gatesWarm = import('./Study.jsx')
      .then((m) => {
        studyDrillHasContent = m.studyDrillHasContent;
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
  if (!studyDrillHasContent) {
    warmDrillContentGates();
    // Brief window before Study gates load — same bar as legacy picker readiness.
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
