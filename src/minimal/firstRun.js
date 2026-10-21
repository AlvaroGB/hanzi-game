// Pure first-run gates. MinimalApp owns the flags and localStorage; these
// helpers decide whether a guest still needs the intro or the gentle title wall.
// No localStorage access in this file.

export const GUEST_FIRST_SESSION_DONE_KEY = 'hanzi_guest_first_session_done';
export const GUEST_GATE_SKIPPED_KEY = 'hanzi_guest_gate_skipped';

// Calendar day in the viewer's local timezone (not UTC).
export function localDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function guestHasFirstStudy(save) {
  return !!(save && save.srsMap && Object.keys(save.srsMap).length > 0);
}

// A sitting counts as finished when Results was reached (flag) or the save
// already records games played. Merely having SRS keys is not enough.
export function guestHasFinishedSession({ save = null, finishedFlag = false } = {}) {
  return !!(finishedFlag || Number(save?.stats?.gamesPlayed) > 0);
}

// Same-day "continue as guest" only. A skip stored for another day does not count.
export function guestSkippedGateToday({ skippedOn = null, today = localDateKey() } = {}) {
  return skippedOn === today;
}

export function computeNeedsOnboarding({ onboarded = false, save = null } = {}) {
  if (onboarded) return false;
  // A non-empty SRS map (actual study progress) skips onboarding.
  // Having default HSK levels alone MUST NOT skip onboarding for a fresh guest.
  if (guestHasFirstStudy(save)) return false;
  return true;
}

// Gentle title wall. Unsigned guests skip it until a study session is actually
// finished (a teach card that only writes SRS does not count). A same-day
// "continue as guest" skip, or an in-session suppress, keeps Today reachable.
// Signed-in learners, onboarding, and builds without Firebase never see it.
export function guestSeesTitleScreen({
  firebaseConfigured,
  user,
  needsOnboarding,
  hasFinishedSession,
  skippedToday = false,
  suppressInSession = false,
} = {}) {
  return !!(
    firebaseConfigured
    && !user
    && !needsOnboarding
    && hasFinishedSession
    && !skippedToday
    && !suppressInSession
  );
}

// AppTour only lives in the main shell. Do not consume hanzi_pending_app_tour
// while a full-screen gate (auth hold, onboarding, TitleScreen, or a session)
// would unmount it.
export function appTourShellReady({
  needsOnboarding,
  firebaseConfigured,
  authResolved,
  finishingSignIn,
  user,
  hasFinishedSession,
  skippedToday = false,
  sessionActive,
} = {}) {
  if (needsOnboarding) return false;
  if (finishingSignIn && !authResolved) return false;
  if (firebaseConfigured && !authResolved) return false;
  if (guestSeesTitleScreen({
    firebaseConfigured,
    user,
    needsOnboarding,
    hasFinishedSession,
    skippedToday,
  })) {
    return false;
  }
  if (sessionActive) return false;
  return true;
}
