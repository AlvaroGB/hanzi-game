// Endless-mode word selection.
//
// growEndlessPool (Study.jsx) re-draws from the srsMap frozen at session start,
// so a sitting loops on the same handful of words and never notices a miss that
// was graded moments ago. This module is the replacement picker: a pure
// function of the LIVE srsMap plus the cards already queued this sitting.
// It does not touch SM-2. The scheduler still owns intervals; we only choose
// which meaning to show next. Callers filter candidates (HSK, focus).
//
// Skill tracks mirror SKILLS in data.js:
//   recall, reading, listening, production, phonetics, writing.
// Each track is { repetitions, interval, easeFactor, nextReview, lastSeen }.
// An "again" (sm2UpdateTuned, quality < 3) writes repetitions = 0,
// interval = 0, nextReview = Date.now() — that is a lapse, not an ungraded card.
// Ungraded tracks keep nextReview at 0. Pass the sitting's real sessionStartMs
// so a 0-date track is not mistaken for a lapse that happened this session.
//
// Optional `skills` limits due, lapse, overdue, and later to those tracks, so a
// single-skill sitting does not keep ranking words by debt it never grades.
// Unknown keys are ignored; omit it, or pass an empty/invalid list, for every
// track. Default behaviour is unchanged.

const SKILL_KEYS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

// Subset of SKILL_KEYS. Unknown keys are dropped. Missing, empty, or all-unknown
// falls back to every track so callers that omit `skills` keep full ranking.
function resolveSkillKeys(skills) {
  if (!Array.isArray(skills) || skills.length === 0) return SKILL_KEYS;
  const picked = [];
  for (const key of skills) {
    if (SKILL_KEYS.includes(key) && !picked.includes(key)) picked.push(key);
  }
  return picked.length > 0 ? picked : SKILL_KEYS;
}

// Turns before the same meaning may reappear.
// About 1–2 minutes of other cards pushes the item out of working memory, so
// the re-show is a genuine retrieval (the lag effect) rather than recognition
// of something still on the stack. 8 is also past the runner's 2–3 card
// look-ahead, so a card still sitting in the queue is not drawn again
// immediately, yet short enough that a just-missed card returns in the same
// sitting. The window shrinks to (pool size − 1) automatically, so a tiny pool
// still cycles instead of stalling with every candidate on cooldown.
export const ENDLESS_COOLDOWN = 8;

// ~1 new card per 4 reviews (1/5 of picks when both queues stay stocked).
export const ENDLESS_NEW_EVERY = 4;

// Soonest scheduled review across started tracks: lowest nextReview among
// the given skill tracks (default: all) with repetitions > 0 and a truthy
// nextReview. Same rule as pickPool's dueScore. Null when none of those
// tracks has been graded.
export function endlessDueAt(entry, skills = SKILL_KEYS) {
  if (!entry || typeof entry !== 'object') return null;
  let minNext = Infinity;
  for (const key of resolveSkillKeys(skills)) {
    const sk = entry[key];
    if (sk && sk.repetitions > 0 && sk.nextReview && sk.nextReview < minNext) {
      minNext = sk.nextReview;
    }
  }
  return Number.isFinite(minNext) ? minNext : null;
}

// Earliest "again" this sitting, or null. A lapsed track is repetitions === 0,
// interval === 0, and nextReview inside [sessionStartMs, now]. Checked across
// the given skills (default: all); the oldest lapse is the sort key.
function lapseAt(entry, now, sessionStartMs, skills) {
  if (!entry || typeof entry !== 'object') return null;
  let minNext = Infinity;
  for (const key of resolveSkillKeys(skills)) {
    const sk = entry[key];
    if (!sk || typeof sk !== 'object') continue;
    if (sk.repetitions !== 0 || sk.interval !== 0) continue;
    const at = sk.nextReview;
    if (typeof at !== 'number' || Number.isNaN(at)) continue;
    if (at >= sessionStartMs && at <= now && at < minNext) minNext = at;
  }
  return Number.isFinite(minNext) ? minNext : null;
}

// 'fresh' | 'missed' | 'overdue' | 'met' | 'later' | null.
// 'missed' is checked before 'overdue': a lapse from this sitting jumps the
// queue even when another in-scope track still carries older debt.
// `skills` limits every check to those tracks. No started track among them,
// but introduced or lastSeen > 0, is 'met' — the existing met-but-ungraded
// rule, scoped. null means the entry exists but is not servable.
export function classifyEndlessWord(entry, { now, sessionStartMs, skills } = {}) {
  if (entry == null) return 'fresh';
  if (typeof entry !== 'object') return null;
  if (lapseAt(entry, now, sessionStartMs, skills) !== null) return 'missed';
  const due = endlessDueAt(entry, skills);
  if (due !== null && due <= now) return 'overdue';
  if (due === null && (entry.introduced === true || (entry.lastSeen || 0) > 0)) return 'met';
  if (due !== null && due > now) return 'later';
  return null;
}

function dedupeCandidates(candidates) {
  const out = [];
  const seen = new Set();
  if (!Array.isArray(candidates)) return out;
  for (const word of candidates) {
    if (!word || word.id == null || seen.has(word.id)) continue;
    seen.add(word.id);
    out.push(word);
  }
  return out;
}

function copyHistory(history) {
  const out = [];
  if (!Array.isArray(history)) return out;
  for (const item of history) {
    if (!item || item.id == null) continue;
    out.push({ id: item.id, isNew: item.isNew === true });
  }
  return out;
}

// Reviews since the last new card. No new card yet → the whole history counts,
// so the first new waits until `newEvery` reviews have been queued.
function reviewsSinceNew(history) {
  let n = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].isNew) break;
    n += 1;
  }
  return n;
}

function blockedIds(history, k) {
  const blocked = new Set();
  if (k <= 0 || history.length === 0) return blocked;
  const start = Math.max(0, history.length - k);
  for (let i = start; i < history.length; i++) blocked.add(history[i].id);
  return blocked;
}

function byNumberThenIndex(keyOf) {
  return (a, b) => {
    const ka = keyOf(a);
    const kb = keyOf(b);
    if (ka !== kb) return ka < kb ? -1 : 1;
    return a.index - b.index;
  };
}

function freshRankValue(freshRank, word) {
  if (typeof freshRank !== 'function') return null;
  const rank = freshRank(word);
  return typeof rank === 'number' && Number.isFinite(rank) ? rank : null;
}

// Split candidates once per pick. srsMap is not modified during a call, but
// history is, and a word's bucket does not depend on cooldown.
function bucketWords(words, srsMap, now, sessionStartMs, freshRank, skills) {
  const keys = resolveSkillKeys(skills);
  const missed = [];
  const overdue = [];
  const met = [];
  const later = [];
  const fresh = [];
  for (let index = 0; index < words.length; index++) {
    const word = words[index];
    const entry = srsMap ? srsMap[word.id] : undefined;
    const kind = classifyEndlessWord(entry, { now, sessionStartMs, skills: keys });
    const row = { word, index, entry };
    if (kind === 'missed') missed.push(row);
    else if (kind === 'overdue') overdue.push(row);
    else if (kind === 'met') met.push(row);
    else if (kind === 'later') later.push(row);
    else if (kind === 'fresh') fresh.push(row);
  }
  missed.sort(byNumberThenIndex((row) => lapseAt(row.entry, now, sessionStartMs, keys)));
  overdue.sort(byNumberThenIndex((row) => endlessDueAt(row.entry, keys)));
  met.sort(byNumberThenIndex((row) => row.entry?.lastSeen || 0));
  later.sort(byNumberThenIndex((row) => endlessDueAt(row.entry, keys)));
  // Lower freshRank introduces first. Missing rank sorts after ranked words.
  // Equal ranks (and the no-rank default) keep candidate order.
  fresh.sort((a, b) => {
    const ra = freshRankValue(freshRank, a.word);
    const rb = freshRankValue(freshRank, b.word);
    const aRank = ra === null ? Infinity : ra;
    const bRank = rb === null ? Infinity : rb;
    if (aRank !== bRank) return aRank < bRank ? -1 : 1;
    return a.index - b.index;
  });
  return { missed, overdue, met, later, fresh };
}

function unblocked(rows, blocked) {
  if (blocked.size === 0) return rows;
  return rows.filter((row) => !blocked.has(row.word.id));
}

// Pick up to `count` words, one at a time. Each pick is appended to a local
// copy of history so cooldown and the new/review ratio see earlier picks from
// this same call. Inputs are never mutated. No Math.random — ties keep
// candidate order, so the same arguments always return the same words.
export function selectEndlessWords({
  candidates,
  srsMap,
  now = Date.now(),
  sessionStartMs = 0,
  history = [],
  count = 3,
  cooldown = ENDLESS_COOLDOWN,
  newEvery = ENDLESS_NEW_EVERY,
  allowNew = true,
  freshRank = null,
  skills,
} = {}) {
  const words = dedupeCandidates(candidates);
  if (words.length === 0 || !(count > 0)) return [];
  const map = srsMap && typeof srsMap === 'object' ? srsMap : {};
  const hist = copyHistory(history);
  const keys = resolveSkillKeys(skills);
  // k = 0 blocks nobody, which is what a one-word pool needs in order to repeat.
  const kStart = Math.max(0, Math.min(cooldown, words.length - 1));
  const picked = [];

  for (let n = 0; n < count; n++) {
    const buckets = bucketWords(words, map, now, sessionStartMs, freshRank, keys);
    let choice = null;
    for (let k = kStart; k >= 0; k--) {
      const blocked = blockedIds(hist, k);
      const missed = unblocked(buckets.missed, blocked);
      const overdue = unblocked(buckets.overdue, blocked);
      const met = unblocked(buckets.met, blocked);
      const later = unblocked(buckets.later, blocked);
      const fresh = unblocked(buckets.fresh, blocked);
      // dueish is what is actually due (or met and waiting for a first grade).
      // 'later' is learned but not due yet — still a legal review, so an empty
      // dueish bucket must NOT dump every unseen word. New cards keep the
      // 1-per-`newEvery`-reviews trickle, and soonest-due learned cards fill
      // the gaps. Fresh is forced only when the review queue itself is empty
      // (the third branch below), which is the "nothing else to show" case.
      const review = [...missed, ...overdue, ...met, ...later];
      const wantNew = allowNew && fresh.length > 0 && reviewsSinceNew(hist) >= newEvery;
      if (wantNew) {
        choice = { word: fresh[0].word, isNew: true };
      } else if (review.length > 0) {
        choice = { word: review[0].word, isNew: false };
      } else if (allowNew && fresh.length > 0) {
        choice = { word: fresh[0].word, isNew: true };
      }
      if (choice) break;
      // Everything servable is inside the cooldown window. Shrink it and try
      // again, down to k = 0 (no block), before giving up on this pick.
    }
    if (!choice) break;
    picked.push(choice.word);
    hist.push({ id: choice.word.id, isNew: choice.isNew });
  }
  return picked;
}
