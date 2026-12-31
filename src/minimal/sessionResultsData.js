// Pure helpers for SessionResults: the words grid and the next-unlock meter.
import { glossForLang } from '../utils/glossLang.js';
import { DRILLS, drillFocusAt, nextLockedDrill } from './drills.js';
import { HANZI_TO_IDS, VOCAB_BY_ID } from '../constants/vocabData.js';

/** Unique met entries (first occurrence wins), new words first. */
function uniqueMet(met) {
  const seen = new Set();
  const out = [];
  for (const m of Array.isArray(met) ? met : []) {
    if (!m?.hanzi || seen.has(m.hanzi)) continue;
    seen.add(m.hanzi);
    out.push(m);
  }
  return out.sort((a, b) => Number(!!b.introduced) - Number(!!a.introduced));
}

/** First meaning of a vocab gloss: "to be; yes" → "to be". */
function shortGloss(text) {
  return String(text || '').split(/[;；]/)[0].trim();
}

/**
 * Every unique word the sitting touched, with pinyin + a short meaning when
 * the vocab table knows it. New words first (same order as metLine).
 */
export function resultWords(met, { lang = 'en' } = {}) {
  return uniqueMet(met).map((m) => {
    const ids = HANZI_TO_IDS[m.hanzi] || [m.hanzi];
    const entry = ids.map((id) => VOCAB_BY_ID[id]).find(Boolean) || null;
    const gloss = entry ? shortGloss(glossForLang(entry, lang)) : '';
    return {
      hanzi: m.hanzi,
      pinyin: entry?.pinyin || '',
      gloss,
      introduced: !!m.introduced,
      missed: !!m.missed,
    };
  });
}

/** focusAt of every live drill, ascending and de-duplicated (the unlock ladder rungs). */
function ladderRungs() {
  const rungs = new Set();
  for (const d of DRILLS) {
    if (d.status !== 'live') continue;
    const at = drillFocusAt(d);
    if (at > 0) rungs.add(at);
  }
  return [...rungs].sort((a, b) => a - b);
}

/**
 * Distance to the next drill unlock, as the learner sees it (meanings studied).
 *
 * The meter covers ONE rung of the ladder — from the last unlock already
 * earned (`from`) to this drill's threshold (`total`) — so the bar and the
 * "N to go" text always agree. (Measured from 0, 809 of 950 drew an 85% bar
 * next to "141 more", which read as a contradiction.)
 *
 * `before` is the count when the sitting started; the bar animates from
 * `fromRatio` to `ratio`.
 */
export function unlockProgress(drill, itemsStudied = 0, { before = null } = {}) {
  if (!drill) return null;
  const total = drillFocusAt(drill);
  const n = Math.max(0, itemsStudied || 0);
  const from = ladderRungs().filter((at) => at < total && at <= n).pop() || 0;
  const span = Math.max(1, total - from);
  const studied = Math.max(from, Math.min(total, n));
  const pre = before == null ? studied : Math.max(from, Math.min(studied, before || 0));
  const left = Math.max(0, total - n);
  return {
    total,
    from,
    studied,
    left,
    ratio: total > 0 ? (studied - from) / span : 1,
    fromRatio: total > 0 ? (pre - from) / span : 1,
    // Close enough to feel within reach: the last fifth of the rung, or ≤ 5.
    almost: left > 0 && (left <= 5 || left / span <= 0.2),
  };
}

/**
 * What the sitting did to the drill ladder: the drill it unlocked (the highest
 * rung crossed between `before` and `after`, if any — plus how many others
 * opened with it) and the next one to chase from `after`.
 */
export function unlockMilestone(before = 0, after = 0) {
  const pre = Math.max(0, before || 0);
  const post = Math.max(pre, after || 0);
  const crossed = DRILLS
    .filter((d) => d.status === 'live' && drillFocusAt(d) > pre && drillFocusAt(d) <= post)
    .sort((a, b) => drillFocusAt(a) - drillFocusAt(b) || a.unlockAt - b.unlockAt);
  const next = nextLockedDrill(post);
  return {
    justUnlocked: crossed.length ? crossed[crossed.length - 1] : null,
    alsoUnlocked: Math.max(0, crossed.length - 1),
    next,
    progress: next ? unlockProgress(next, post, { before: pre }) : null,
    gained: post - pre,
  };
}

/**
 * The daily rank before the sitting, from today's card count now. Ranks count
 * cards graded today; `graded` is this sitting's graded cards. Teach cards can
 * also count toward the day, so this can only over-estimate the starting count
 * — a rank-up is never celebrated that didn't happen.
 */
export function dailyCountBefore(countNow = 0, graded = 0) {
  return Math.max(0, (countNow || 0) - Math.max(0, graded || 0));
}
