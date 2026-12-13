// ============================================================
// SESSION COMEBACK — "when do these words come back?"
// ------------------------------------------------------------
// Read-only summary for the results screen. Given the words a sitting touched
// (stats.met: hanzi only) and the srsMap AFTER the sitting, says when they are
// next served. It never schedules anything; srs.js owns that.
//
//  - A word with a graded track (repetitions > 0) comes back on its earliest
//    nextReview across those tracks.
//  - A word that was only taught (teach card: lastSeen stamped, every track at
//    repetitions 0) has no date. The session builder serves these met-but-
//    ungraded words first next time (Study.jsx `introducedUngraded`), so they
//    come back "next session".
// ============================================================

const SKILL_KEYS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

const startOfDay = (ms) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** Calendar days from `now` to `at` (0 = today, 1 = tomorrow). Never negative. */
export function dayOffset(at, now = Date.now()) {
  if (!(at > now)) return 0;
  return Math.max(0, Math.round((startOfDay(at) - startOfDay(now)) / 86400000));
}

function lastTouched(entry) {
  let t = entry?.lastSeen || 0;
  for (const s of SKILL_KEYS) t = Math.max(t, entry?.[s]?.lastSeen || 0);
  return t;
}

/** Earliest nextReview over the graded tracks, or null when nothing is graded. */
function nextGradedReview(entry) {
  let best = null;
  for (const s of SKILL_KEYS) {
    const tr = entry?.[s];
    if (!tr || !((tr.repetitions || 0) > 0)) continue;
    const at = tr.nextReview || 0; // 0 on a studied track = due now
    if (best === null || at < best) best = at;
  }
  return best;
}

/**
 * @param {Array<{hanzi: string}>} met      words named on the results screen
 * @param {Record<string, object>} srsMap   progress after the sitting
 * @param {Record<string, string[]>} hanziToIds  hanzi → meaning ids
 * @returns {null | { n: number, kind: 'next'|'today'|'tomorrow'|'by'|'in'|'over', days: number }}
 */
export function sessionComeback(met, srsMap, hanziToIds, now = Date.now()) {
  if (!Array.isArray(met) || !srsMap) return null;
  const seen = new Set();
  let n = 0;
  let ungraded = 0;
  let minDay = Infinity;
  let maxDay = -Infinity;
  for (const m of met) {
    const hanzi = m?.hanzi;
    if (!hanzi || seen.has(hanzi)) continue;
    seen.add(hanzi);
    // A hanzi can carry several meanings; the one this sitting touched is the
    // most recently stamped one.
    const ids = (hanziToIds?.[hanzi] || [hanzi]).filter((id) => srsMap[id]);
    if (!ids.length) continue; // grammar rule cards etc. — not on the word schedule
    const id = ids.reduce((a, b) => (lastTouched(srsMap[b]) > lastTouched(srsMap[a]) ? b : a));
    n += 1;
    const at = nextGradedReview(srsMap[id]);
    if (at === null) { ungraded += 1; continue; }
    const d = dayOffset(at, now);
    minDay = Math.min(minDay, d);
    maxDay = Math.max(maxDay, d);
  }
  if (n === 0) return null;
  if (ungraded === n) return { n, kind: 'next', days: 0 };
  // Taught-only words come back whenever the next sitting is; fold them in as
  // "by tomorrow at the latest" so the line stays one honest sentence.
  if (ungraded > 0) { minDay = Math.min(minDay, 0); maxDay = Math.max(maxDay, 1); }
  if (minDay === maxDay) {
    if (maxDay === 0) return { n, kind: 'today', days: 0 };
    if (maxDay === 1) return { n, kind: 'tomorrow', days: 1 };
    return { n, kind: 'in', days: maxDay };
  }
  if (maxDay <= 1) return { n, kind: 'by', days: 1 };
  return { n, kind: 'over', days: maxDay };
}

/** English source strings for each kind (also the i18n keys). */
export const COMEBACK_COPY = {
  next: ['This meaning comes back in your next session', 'These {n} meanings come back in your next session'],
  today: ['This meaning comes back later today', 'These {n} meanings come back later today'],
  tomorrow: ['This meaning comes back tomorrow', 'These {n} meanings come back tomorrow'],
  by: ['This meaning comes back by tomorrow', 'These {n} meanings come back by tomorrow'],
  in: ['This meaning comes back in {d} days', 'These {n} meanings come back in {d} days'],
  over: ['This meaning comes back within {d} days', 'These {n} meanings come back over the next {d} days'],
};

export function comebackLine(plan, t = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v?.[k] ?? '')) {
  if (!plan) return '';
  const pair = COMEBACK_COPY[plan.kind];
  if (!pair) return '';
  return t(plan.n === 1 ? pair[0] : pair[1], { n: plan.n, d: plan.days });
}
