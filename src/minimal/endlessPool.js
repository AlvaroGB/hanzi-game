// Endless-mode word selection.
//
// growEndlessPool (Study.jsx) re-draws from the srsMap frozen at session start,
// so a sitting loops on the same handful of words and never notices a miss that
// was graded moments ago. This module is the replacement picker: a pure
// function of the LIVE srsMap plus the cards already queued this sitting.
// It does not touch SM-2. The scheduler still owns intervals; we only choose
// which meaning to show next. Callers filter candidates (HSK, focus).
//
// Two windows, both in cards already queued (history entries):
//   - A miss earns exactly one return, then the normal review window. It uses
//     `cooldown` (default ENDLESS_COOLDOWN): once that many other cards have
//     been queued, the word jumps the queue. The return stays pending only
//     while no skill track — all six, phonetics included, ignoring `skills`
//     scoping — has lastSeen later than the lapse time + 1000 ms (the two
//     Date.now() calls in one grade). Any later grade on any skill spends it,
//     and the word ranks overdue / met / later. Another "again" is a new lapse
//     and one new return. A lapse whose id was never queued this sitting (a
//     sibling updated by fan-out) is not a miss; it ranks by its other tracks.
//   - Every other already-shown word — overdue, met, later, and a fresh word
//     once it has been shown — uses the review window from
//     endlessReviewCooldown. That grows with the eligible review pool, so one graded
//     track does not recycle a multi-skill word while the rest of the pool
//     waits. The word stays overdue (a card grades one track) but it still
//     goes behind every other servable candidate.
// If a window blocks every word the picker is allowed to take, both shrink
// one card at a time down to 0. The miss window at each step is
// min(miss, review), so it never outlasts the review window. A tiny pool
// still cycles instead of stalling.
//
// Skill tracks mirror SKILLS in data.js:
//   recall, reading, listening, production, phonetics, writing.
// Each track is { repetitions, interval, easeFactor, nextReview, lastSeen }.
// An "again" (sm2UpdateTuned, quality < 3) writes repetitions = 0,
// interval = 0, nextReview = Date.now() and lastSeen = Date.now() — that is a
// lapse, not an ungraded card. Ungraded tracks keep nextReview at 0. Pass the
// sitting's real sessionStartMs so a 0-date track is not mistaken for a lapse
// that happened this session.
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

// Miss-window length, in cards. Also the floor of the review window
// (endlessReviewCooldown). About 1–2 minutes of other cards pushes a
// just-missed item out of working memory, so the re-show is a retrieval
// rather than recognition of something still on the stack. 8 is past the
// runner's 2–3 card look-ahead, yet short enough that a lapse returns in
// the same sitting. Shown words that were not missed use the longer review
// window, so grading one track does not recycle a multi-skill word every
// 9 cards while the rest of the pool waits. Both windows shrink together
// when that is the only way to keep a tiny pool moving.
export const ENDLESS_COOLDOWN = 8;

// Review window for an already-shown word that is not a this-sitting miss.
// At least `cooldown` cards, and at least one full pass through the other
// servable candidates (poolSize − 1) so the sitting round-robins. poolSize
// is the distinct servable REVIEW set for the call: missed + overdue + met +
// later. Unseen fresh words are excluded: in plain Endless they number in the
// thousands and would make the window effectively infinite.
export function endlessReviewCooldown(poolSize, cooldown = ENDLESS_COOLDOWN) {
  return Math.max(cooldown, poolSize - 1);
}

// ~1 new card per 4 reviews (1/5 of picks when both queues stay stocked).
export const ENDLESS_NEW_EVERY = 4;

// sm2UpdateTuned stamps lastSeen and nextReview with two Date.now() calls.
// A track seen inside this window of the lapse has not been graded again.
const LAPSE_SEEN_SLACK_MS = 1000;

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

// Latest still-pending "again" this sitting, or null. A lapsed track is
// repetitions === 0, interval === 0, and nextReview inside [sessionStartMs, now].
// `skills` chooses which tracks can lapse. Of those, the latest time is the
// sort key, and only while that return is still pending: no track in
// SKILL_KEYS (phonetics included; scoping does not apply here) has lastSeen
// later than that time + LAPSE_SEEN_SLACK_MS. A later grade spends it; another
// "again" is a new latest lapse. Not pending → null, and the word ranks normally.
function lapseAt(entry, now, sessionStartMs, skills) {
  if (!entry || typeof entry !== 'object') return null;
  let latest = -Infinity;
  for (const key of resolveSkillKeys(skills)) {
    const sk = entry[key];
    if (!sk || typeof sk !== 'object') continue;
    if (sk.repetitions !== 0 || sk.interval !== 0) continue;
    const at = sk.nextReview;
    if (typeof at !== 'number' || Number.isNaN(at)) continue;
    if (at >= sessionStartMs && at <= now && at > latest) latest = at;
  }
  if (!Number.isFinite(latest)) return null;
  for (const key of SKILL_KEYS) {
    const sk = entry[key];
    if (!sk || typeof sk !== 'object') continue;
    const seen = sk.lastSeen;
    if (typeof seen === 'number' && !Number.isNaN(seen) && seen > latest + LAPSE_SEEN_SLACK_MS) {
      return null;
    }
  }
  return latest;
}

// True when an in-scope lapse still owes its one return. Same clock and skill
// scope as lapseAt / classifyEndlessWord.
export function endlessPendingReturn(entry, { now, sessionStartMs, skills } = {}) {
  return lapseAt(entry, now, sessionStartMs, skills) !== null;
}

// Overdue / met / later, ignoring a lapse. Used when a pending lapse must not
// count as this sitting's miss (the id was never queued).
function classifyStarted(entry, now, skills) {
  const due = endlessDueAt(entry, skills);
  if (due !== null && due <= now) return 'overdue';
  if (due === null && (entry.introduced === true || (entry.lastSeen || 0) > 0)) return 'met';
  if (due !== null && due > now) return 'later';
  return null;
}

// 'fresh' | 'missed' | 'overdue' | 'met' | 'later' | null.
// 'missed' is a still-pending in-scope lapse. selectEndlessWords also requires
// the id in this sitting's history; a fan-out sibling that was not queued is
// ranked by its other tracks instead. Checked before 'overdue': a pending
// lapse jumps the queue even when another in-scope track still carries older
// debt. `skills` limits every check to those tracks. No started track among
// them, but introduced or lastSeen > 0, is 'met' — the existing met-but-ungraded
// rule, scoped. null means the entry exists but is not servable.
export function classifyEndlessWord(entry, { now, sessionStartMs, skills } = {}) {
  if (entry == null) return 'fresh';
  if (typeof entry !== 'object') return null;
  if (lapseAt(entry, now, sessionStartMs, skills) !== null) return 'missed';
  return classifyStarted(entry, now, skills);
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

// Split candidates once per pick. srsMap is not modified during a call.
// Miss membership depends on which ids this sitting queued (`shownIds`);
// the cooldown window does not. Other buckets do not depend on history.
function bucketWords(words, srsMap, now, sessionStartMs, freshRank, skills, shownIds) {
  const keys = resolveSkillKeys(skills);
  const missed = [];
  const overdue = [];
  const met = [];
  const later = [];
  const fresh = [];
  for (let index = 0; index < words.length; index++) {
    const word = words[index];
    const entry = srsMap ? srsMap[word.id] : undefined;
    let kind = classifyEndlessWord(entry, { now, sessionStartMs, skills: keys });
    // Fan-out can lapse a sibling meaning this sitting never queued. That is
    // not a miss here; rank it by its other tracks.
    if (kind === 'missed' && !shownIds.has(word.id)) {
      kind = classifyStarted(entry, now, keys);
    }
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
  // Miss membership depends on the history passed in, not on picks appended
  // below. A card queued for its return is still ungraded, so it stays
  // 'missed'; the miss window (not a re-bucket) stops a second pick.
  const shownIds = new Set(hist.map((item) => item.id));
  const buckets = bucketWords(words, map, now, sessionStartMs, freshRank, keys, shownIds);
  const reviewPoolSize = buckets.missed.length
    + buckets.overdue.length
    + buckets.met.length
    + buckets.later.length;
  // k = 0 blocks nobody, which is what a one-word pool needs in order to repeat.
  // Miss window stays <= the review window at every step (min below).
  const missCd = Math.max(0, cooldown);
  const kStart = Math.max(0, endlessReviewCooldown(reviewPoolSize, missCd));
  const picked = [];

  for (let n = 0; n < count; n++) {
    let choice = null;
    for (let k = kStart; k >= 0; k--) {
      // k is the review window. Misses use a shorter one and never a longer one.
      const reviewBlocked = blockedIds(hist, k);
      const missBlocked = blockedIds(hist, Math.min(missCd, k));
      // Queued-but-not-yet-graded returns stay 'missed': lastSeen has not moved,
      // and the id is already in history. The card sits in the last few history
      // entries, so this window blocks a second pick. One miss, one return.
      const missed = unblocked(buckets.missed, missBlocked);
      const overdue = unblocked(buckets.overdue, reviewBlocked);
      const met = unblocked(buckets.met, reviewBlocked);
      const later = unblocked(buckets.later, reviewBlocked);
      const fresh = unblocked(buckets.fresh, reviewBlocked);
      // dueish is what is actually due (or met and waiting for a first grade).
      // 'later' is learned but not due yet — still a legal review, so an empty
      // dueish bucket must NOT dump every unseen word. New cards keep the
      // 1-per-`newEvery`-reviews trickle, and soonest-due learned cards fill
      // the gaps. On a large pool the review window is longer than the miss
      // window; shrink it before treating fresh as "nothing else to show",
      // or every learned word sits inside that window and the new-card ratio
      // collapses into a fresh burst. Once k is down to the miss cooldown the
      // fallback matches the old single window, including shrinking on to 0.
      const review = [...missed, ...overdue, ...met, ...later];
      const wantNew = allowNew && fresh.length > 0 && reviewsSinceNew(hist) >= newEvery;
      if (wantNew) {
        choice = { word: fresh[0].word, isNew: true };
      } else if (review.length > 0) {
        choice = { word: review[0].word, isNew: false };
      } else if (allowNew && fresh.length > 0 && k <= missCd) {
        choice = { word: fresh[0].word, isNew: true };
      }
      if (choice) break;
      // Everything the picker may take is inside this pair of windows.
      // Shrink both one card (miss via min) and try again, down to k = 0.
    }
    if (!choice) break;
    picked.push(choice.word);
    hist.push({ id: choice.word.id, isNew: choice.isNew });
  }
  return picked;
}
