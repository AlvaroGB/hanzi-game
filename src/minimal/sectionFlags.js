// ── UI section flags ─────────────────────────────────────────────────────────
// Small switches for whole navigable sections. Flip a flag to restore a section;
// the screens, their tests and the progress/drill logic behind them stay intact
// either way — these only decide what the navigation chrome offers.

/**
 * Knowledge → Sounds (the initials / finals / tones map, Sounds.jsx).
 *
 * Hidden by default: practising phonetics lives in drills (Tone gym, tone and
 * sound cards), and the map is a reference only a few learners consult. While
 * false:
 *   - Sounds is left out of the sidebar, mobile More sheet, Knowledge tabs and
 *     the palette's default list;
 *   - any navigation to 'sounds' (stale lens memory, notifications, path
 *     launches) lands on Characters instead;
 *   - the ⌘K palette still opens it through a search-only "Sound map" entry.
 * Phonetics SRS, Tone gym, ear milestones and the Today path never depend on
 * the Sounds view being mounted.
 */
export const SHOW_SOUNDS_SECTION = false;

/** Where a hidden Sounds request lands instead. */
export const SOUNDS_FALLBACK_TAB = 'characters';

/**
 * Resolve a requested tab against the section flags.
 *
 * @param {string} tab requested tab key
 * @param {{ allowHidden?: boolean, showSounds?: boolean }} [opts]
 *   allowHidden — explicit discreet entry (palette "Sound map") may open it.
 * @returns {string} the tab to actually show
 */
export function resolveTab(tab, { allowHidden = false, showSounds = SHOW_SOUNDS_SECTION } = {}) {
  if (tab === 'sounds' && !showSounds && !allowHidden) return SOUNDS_FALLBACK_TAB;
  return tab;
}

/** True when a nav key should appear in navigation chrome. */
export function isNavKeyVisible(key, { showSounds = SHOW_SOUNDS_SECTION } = {}) {
  return key !== 'sounds' || showSounds;
}
