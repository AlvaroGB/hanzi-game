// Which of Today's-path steps the learner has already finished TODAY.
//
// The path is a checklist: the first unfinished step is highlighted as "do this
// now", finished ones carry a tick. That needs a per-day record of what's been
// done, which nothing else on the snapshot gives us — the SRS knows how many
// cards were answered but not *which* path step they belong to.
//
// Scoped to the local calendar day and stored under a date-stamped key, so the
// list resets itself every morning with no cleanup job. Old keys are swept on
// write (there is at most a handful, and only ever one per day the app was
// opened). localStorage rather than sessionStorage: finishing Smart Mix and
// coming back an hour later should still show it ticked.
//
// COMPLETION BAR (not "opened" or "one card"):
//   • Study / focused drills / refresh / smart-mix → see shouldMarkStudyPathStep
//   • Tone Gym → full round only (caller checks score.total >= roundLen)
//   • Sentence Bloom → grew ≥2 levels (caller)
//   • Characters today → Notebook complete, char-discover pass, or PATH_CHAR_MARKS
//   • Sounds today → Tone Gym full round (also ticks legacy tone-gym / reinforce)

const PREFIX = 'hanzi_path_done_';
const PROGRESS_PREFIX = 'hanzi_path_progress_';
const STICKY_PREFIX = 'hanzi_path_sticky_';

/** Floor for any study-based path tick — one card never finishes a drill row. */
export const PATH_MIN_STUDY_CARDS = 5;
/** Manual hanzi marks needed to tick the Characters quest today. */
export const PATH_CHAR_MARKS = 5;

// Local (not UTC) day — the path resets when the learner's morning starts, which
// is the same rule the daily rank and streak use.
function daySuffix() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function todayKey() {
  return `${PREFIX}${daySuffix()}`;
}

function read(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(s => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

// Drop every path-progress key that isn't today's. Cheap (localStorage is small
// and this runs only on a step completion), and keeps the store from accreting
// one dead key per day of use.
function sweepOldDays(keepKey) {
  try {
    const stale = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX) && k !== keepKey) stale.push(k);
    }
    stale.forEach(k => localStorage.removeItem(k));
  } catch { /* private mode */ }
}

// Drop every sticky-count key that isn't today's (mirrors sweepOldDays above).
function sweepOldSticky(keepKey) {
  try {
    const stale = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STICKY_PREFIX) && k !== keepKey) stale.push(k);
    }
    stale.forEach(k => localStorage.removeItem(k));
  } catch { /* private mode */ }
}

/**
 * A count that only ever grows across today: read the live count, compare it to
 * the highest value seen today, and return whichever is bigger (persisting the
 * new high if it grew). Backs the "To refresh" / grammar-due path rows so a step
 * that appeared this morning never vanishes mid-day just because the learner
 * cleared the backlog it was named for — it stays until it's ticked done or the
 * calendar day rolls over. `kind` namespaces separate counters (e.g. 'refresh',
 * 'grammar-due').
 */
export function getStickyDailyCount(kind, liveValue) {
  const live = Math.max(0, Number(liveValue) || 0);
  const key = `${STICKY_PREFIX}${kind}_${daySuffix()}`;
  let stored = 0;
  try {
    const raw = localStorage.getItem(key);
    stored = raw != null ? (Number(raw) || 0) : 0;
  } catch { /* private mode */ }
  const next = Math.max(stored, live);
  if (next !== stored) {
    try {
      localStorage.setItem(key, String(next));
      sweepOldSticky(key);
    } catch { /* private mode */ }
  }
  return next;
}

/** Step keys finished today, as a Set. Empty on a fresh day or in private mode. */
export function getPathDone() {
  return new Set(read(todayKey()));
}

/** Record a step as finished today. Idempotent. */
export function markPathStepDone(stepKey) {
  if (!stepKey) return;
  const key = todayKey();
  const done = read(key);
  if (done.includes(stepKey)) return;
  done.push(stepKey);
  try { localStorage.setItem(key, JSON.stringify(done)); } catch { /* private mode */ }
  sweepOldDays(key);
}

/**
 * Did this Study sitting earn its path tick?
 * Full planned session always counts; otherwise need a solid chunk — never under
 * PATH_MIN_STUDY_CARDS. One / two / three cards of a focused drill must not cross
 * out the whole drill on Today's path.
 *
 * @param {number} answered cards graded this sitting
 * @param {number} [sessionLen] Settings session length (8 / 12 / 20)
 * @param {'mix'|'refresh'|'drill'} [kind] slightly softer bar for refresh
 */
export function shouldMarkStudyPathStep(answered, sessionLen = 12, kind = 'mix') {
  const n = Math.max(0, Number(answered) || 0);
  if (n <= 0) return false;
  const len = Math.max(1, Number(sessionLen) || 12);
  // Finished the planned session length → always.
  if (n >= len) return true;
  // Refresh can be short when few forgotten words — still need a real pass.
  if (kind === 'refresh') {
    return n >= Math.min(PATH_MIN_STUDY_CARDS, Math.max(3, Math.ceil(len / 3)));
  }
  // Smart Mix + focused drills: at least half a session, and never under the floor.
  const half = Math.ceil(len / 2);
  return n >= Math.max(PATH_MIN_STUDY_CARDS, half);
}

function progressKey() {
  return todayKey().replace(PREFIX, PROGRESS_PREFIX);
}

function readProgress() {
  try {
    const raw = localStorage.getItem(progressKey());
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeProgress(obj) {
  try {
    localStorage.setItem(progressKey(), JSON.stringify(obj));
    sweepOldDays(todayKey());
    // Sweep progress keys too
    try {
      const keep = progressKey();
      const stale = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PROGRESS_PREFIX) && k !== keep) stale.push(k);
      }
      stale.forEach((k) => localStorage.removeItem(k));
    } catch { /* */ }
  } catch { /* private mode */ }
}

/**
 * Count one manual Characters-map mark toward the path quest. Returns true when
 * the Characters step should now be marked done (threshold just reached or already).
 */
export function recordCharPathMark() {
  const prog = readProgress();
  const next = (Number(prog.characters) || 0) + 1;
  prog.characters = next;
  writeProgress(prog);
  if (next >= PATH_CHAR_MARKS) {
    markPathStepDone('characters');
    markPathStepDone('characters-today');
    return true;
  }
  return false;
}

/** Test helper — wipe every day's record. */
export function clearPathDone() {
  try {
    const all = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(PREFIX) || k.startsWith(PROGRESS_PREFIX) || k.startsWith(STICKY_PREFIX))) all.push(k);
    }
    all.forEach(k => localStorage.removeItem(k));
  } catch { /* */ }
}
