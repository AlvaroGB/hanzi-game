// Curriculum soft-cap — steer an enrolled student's study toward their class's
// HSK level, as an OVERRIDABLE default (never a hard lock).
//
// The teacher pins a class to an HSK level (class doc `hskLevel`: 1 | 2 | 3, or
// null = "all levels"). When a student joins, that level is mirrored onto their
// profile (`enrolledClass.hskLevel`, see JoinClass.jsx). This module turns that
// hint into a gentle default for what they study — WITHOUT removing their ability
// to choose another level, and WITHOUT touching consumer / non-enrolled users.
//
// Design — why this is "soft", not a filter:
//   • The single source of truth for which levels are studied stays `save.hskLevels`
//     (surfaced as snapshot.hsk, consumed by Study's pickPool). We never add a
//     second filtering layer on the study hot path.
//   • The class level only SEEDS that selection once, as a default, the first time
//     we learn it. The Settings HSK toggles still write hskLevels freely and are
//     never disabled — that's the override.
//   • The moment the student picks levels themselves (toggles HSK in Settings while
//     enrolled), we record an override flag and stop re-seeding, so their choice
//     sticks across reloads and profile re-reads.
//   • A non-null class level ALSO surfaces a quiet banner ("Your class is focusing
//     on HSK N."). null (all levels) → no seed, no banner, zero constraint.
//   • Not enrolled / signed out → none of this runs; the default study path is
//     byte-for-byte unchanged.
//
// State is kept in localStorage (not React state / props) so the synchronous
// loadSnapshot() and the banner can read it without plumbing the async profile
// through every screen. MinimalApp's profile listener writes it (see
// applyClassLevel); everything else only reads.

// The class HSK level the student is enrolled in (null = all levels / not pinned).
const CLASS_LEVEL_KEY = 'hanzi_class_hsk_level';
// "1"/"2"/"3" or absent. Distinct from "null" (enrolled, all-levels) vs not-set
// (not enrolled): both store nothing, and neither seeds or banners — identical,
// desirable behaviour.

// Set once the student explicitly chooses levels while enrolled — their override.
const OVERRIDE_KEY = 'hanzi_class_level_override';

function readInt(key) {
  try {
    const v = parseInt(localStorage.getItem(key) || '', 10);
    return Number.isFinite(v) ? v : null;
  } catch { return null; }
}

// The enrolled class's pinned HSK level, or null if not enrolled / all levels.
export function getClassLevel() {
  const v = readInt(CLASS_LEVEL_KEY);
  return v === 1 || v === 2 || v === 3 ? v : null;
}

export function hasClassLevelOverride() {
  try { return localStorage.getItem(OVERRIDE_KEY) === '1'; } catch { return false; }
}

// Mark that the student has chosen their own levels — stop seeding the class
// default. Called by Settings when the enrolled student toggles HSK.
export function markClassLevelOverride() {
  try { localStorage.setItem(OVERRIDE_KEY, '1'); } catch { /* storage unavailable */ }
}

function setClassLevel(level) {
  try {
    if (level === 1 || level === 2 || level === 3) {
      localStorage.setItem(CLASS_LEVEL_KEY, String(level));
    } else {
      localStorage.removeItem(CLASS_LEVEL_KEY);
    }
  } catch { /* storage unavailable */ }
}

function clearClassState() {
  try {
    localStorage.removeItem(CLASS_LEVEL_KEY);
    localStorage.removeItem(OVERRIDE_KEY);
  } catch { /* storage unavailable */ }
}

// Pure: given the student's saved levels, their class level, and whether they've
// overridden, return the levels their study should DEFAULT to. The class level
// seeds the default only when (a) the class is pinned to a real level and (b) the
// student hasn't overridden and (c) they aren't already studying exactly that one
// level. Otherwise the saved selection is returned untouched. Returns the same
// array reference when nothing changes, so callers can cheaply detect a no-op.
export function effectiveStudyLevels(savedLevels, classLevel, overridden) {
  const saved = Array.isArray(savedLevels) && savedLevels.length ? savedLevels : [1];
  if (overridden) return saved;
  if (classLevel !== 1 && classLevel !== 2 && classLevel !== 3) return saved;
  if (saved.length === 1 && saved[0] === classLevel) return saved; // already there
  return [classLevel];
}

// Apply a freshly-read profile to local class-cap state, and return whether a
// caller-visible default-seed should happen now. Called from MinimalApp's profile
// listener.
//
// `enrolledClass` is the mirrored profile field { classId, className, hskLevel }
// (or null). We store its level (null clears any prior pin). Returns true only
// when the student is newly steered to a pinned level they aren't already on and
// haven't overridden — the caller then re-seeds save.hskLevels and refreshes.
//
// Signed out / no enrollment → state is cleared so a shared device never carries
// one user's class cap into the next session, and the function returns false.
export function applyClassLevel(enrolledClass) {
  const level = enrolledClass && (enrolledClass.hskLevel ?? null);
  if (level !== 1 && level !== 2 && level !== 3) {
    // Enrolled-but-all-levels, or not enrolled: no pin. Clear so a previously
    // pinned class doesn't linger after the teacher unpins or the student leaves.
    clearClassState();
    return false;
  }
  setClassLevel(level);
  return !hasClassLevelOverride();
}

// Forget all class-cap state — used on sign-out so the next account / a logged-out
// session starts from a clean, consumer-default slate.
export function resetClassCap() {
  clearClassState();
}
