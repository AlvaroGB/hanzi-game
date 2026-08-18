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
// COMPLETION RULE (not "opened" or a card-count estimate):
//   • Study / focused drills / refresh / smart-mix → their Results screen
//   • Tone Gym → full round only (caller checks score.total >= roundLen)
//   • Sentence Bloom → grew ≥2 levels (caller)
//   • Characters today → char-discover pass (Handwriting is grid-only, not path)
//   • Sounds today → Tone Gym full round (also ticks legacy tone-gym / reinforce)

const PREFIX = 'hanzi_path_done_';
const PROGRESS_PREFIX = 'hanzi_path_progress_';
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

function completionKeys(stepKey) {
  if (!stepKey) return [];
  const keys = new Set([stepKey]);

  // Today path moved to stable pillar keys, but older stored day-plans and a
  // few standalone flows still use their legacy drill keys.
  if (stepKey === 'characters' || stepKey === 'characters-today' || stepKey === 'drill-char-discover') {
    keys.add('characters');
    keys.add('characters-today');
    keys.add('drill-char-discover');
  }
  if (
    stepKey === 'sounds-today'
    || stepKey === 'tone-gym'
    || stepKey === 'reinforce'
    || stepKey === 'drill-tone-gym'
  ) {
    keys.add('sounds-today');
    keys.add('tone-gym');
    keys.add('reinforce');
    keys.add('drill-tone-gym');
  }

  return [...keys];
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

/** Step keys finished today, as a Set. Empty on a fresh day or in private mode. */
export function getPathDone() {
  return new Set(read(todayKey()));
}

/** Record a step as finished today. Idempotent. */
export function markPathStepDone(stepKey) {
  if (!stepKey) return;
  const key = todayKey();
  const done = read(key);
  let changed = false;
  for (const k of completionKeys(stepKey)) {
    if (done.includes(k)) continue;
    done.push(k);
    changed = true;
  }
  if (!changed) return;
  try { localStorage.setItem(key, JSON.stringify(done)); } catch { /* private mode */ }
  sweepOldDays(key);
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
      if (k && (k.startsWith(PREFIX) || k.startsWith(PROGRESS_PREFIX))) all.push(k);
    }
    all.forEach(k => localStorage.removeItem(k));
  } catch { /* */ }
}
