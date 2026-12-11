// ── "New story unlocked" on Session Results ──────────────────────────────────
// Tales are RELEASED by utils/tales.js collectNewlyUnlocked (paced, ≤1/day),
// which MinimalApp runs on every refresh() — i.e. when the learner returns to
// Today. A first session crosses the ~8-word threshold for the first micro-tale,
// but Today's path for that day is already built, so the reward went unseen.
//
// Results now asks the app shell to run that SAME release pass the moment the
// sitting ends (no second copy of the release rules lives here), and names the
// tale in one calm row. The shell exposes two calls through this context:
//   releaseTales() → story[]   run collectNewlyUnlocked now (badge + log too)
//   openTale(id)               switch to Tales and open that tale in the reader
//
// This module only decides WHICH tale to name and remembers which ones Results
// has already named, so an older unseen tale is announced here at most once.

import { createContext } from 'react';
import { getUnseenUnlocked, storiesByIds } from '../utils/tales.js';

export const ResultsTaleContext = createContext(null);

// UI-only ledger (not learning progress): tale ids Results has named already.
const SHOWN_KEY = 'hanzi_tales_results_shown';

function readShown() {
  try {
    const a = JSON.parse(localStorage.getItem(SHOWN_KEY));
    return new Set(Array.isArray(a) ? a : []);
  } catch { return new Set(); }
}

export function markResultsTaleShown(id) {
  if (!id) return;
  const s = readShown();
  if (s.has(id)) return;
  s.add(id);
  try { localStorage.setItem(SHOWN_KEY, JSON.stringify([...s])); } catch { /* storage unavailable */ }
}

/**
 * The tale to name on Results, or null.
 * A tale released by this very sitting always wins (even if a reset left its id
 * in the shown ledger). Otherwise: the first released-but-unseen tale (nav badge
 * still lit) that Results hasn't named before. `canOpen(story)` filters out
 * tales the learner can't open from here (e.g. Pro-gated levels).
 */
export function pickResultsTale(fresh = [], { canOpen = () => true } = {}) {
  const freshOk = (Array.isArray(fresh) ? fresh : []).filter((s) => s && canOpen(s));
  if (freshOk.length) return freshOk[0];
  const shown = readShown();
  return storiesByIds(getUnseenUnlocked()).find((s) => !shown.has(s.id) && canOpen(s)) || null;
}
