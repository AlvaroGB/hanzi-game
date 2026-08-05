// Content-readiness for the All-drills picker (and featured / unlock feeds).
//
// Rule: a study drill must stay LOCKED until a focused launch would serve at
// least one card. Never launch into an empty session ("No words to study yet").
// Standalone surfaces (Sentence Bloom, Tone Gym) are always content-ready.
//
// Lives outside drills.js so it can call Study's render gates without a cycle
// (Study → drills; this module → Study + drills).

import {
  drillState, drillReady as legacyDrillReady,
} from './drills.js';
import { studyDrillHasContent } from './Study.jsx';

export const DEFAULT_READY_HINT = 'Study a few more words this drill can use first';

/**
 * True when the drill can be launched without an empty session.
 * `requiresReady` (digits, etc.) still applies when present; every study mode
 * also needs ≥1 focus-eligible word that can render that mode.
 */
export function isDrillContentReady(drill, studiedSet, srsMap, hskLevels = [1, 2, 3]) {
  if (!drill) return false;
  // Preserve explicit prereq predicates (clearer hints) before the pool scan.
  if (!legacyDrillReady(drill, studiedSet)) return false;
  return studyDrillHasContent(drill, srsMap, hskLevels);
}

/**
 * Picker-facing availability: count-unlocked AND content-ready.
 * Without srsMap, falls back to the legacy studiedSet-only gate (tests).
 */
export function drillPickerState(drill, itemsStudied = 0, studiedSet = null, srsMap = null, hskLevels = [1, 2, 3]) {
  const state = drillState(drill, itemsStudied);
  if (state !== 'unlocked') return state;
  if (srsMap != null) {
    return isDrillContentReady(drill, studiedSet, srsMap, hskLevels) ? 'unlocked' : 'locked';
  }
  return legacyDrillReady(drill, studiedSet) ? 'unlocked' : 'locked';
}

export function drillReadyHint(drill) {
  return drill?.readyHint || DEFAULT_READY_HINT;
}
