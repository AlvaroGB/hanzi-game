// Pure first-run gates. MinimalApp owns the flags; these helpers decide
// whether a guest still needs the intro or the Google title wall.

export function guestHasFirstStudy(save) {
  return !!(save && save.srsMap && Object.keys(save.srsMap).length > 0);
}

export function computeNeedsOnboarding({ onboarded = false, save = null } = {}) {
  if (onboarded) return false;
  // A non-empty SRS map (actual study progress) skips onboarding.
  // Having default HSK levels alone MUST NOT skip onboarding for a fresh guest.
  if (guestHasFirstStudy(save)) return false;
  return true;
}

// TitleScreen is a hard Google wall. First-run guests skip it until they have
// actually studied a card (SRS progress). Sign-in stays in Settings until then.
// Returning learners with SRS still hit the wall if they are signed out.
export function guestSeesTitleScreen({
  firebaseConfigured,
  user,
  needsOnboarding,
  hasFirstStudy,
  suppressInSession = false,
} = {}) {
  return !!(firebaseConfigured && !user && !needsOnboarding && hasFirstStudy && !suppressInSession);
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
  hasFirstStudy,
  sessionActive,
} = {}) {
  if (needsOnboarding) return false;
  if (finishingSignIn && !authResolved) return false;
  if (firebaseConfigured && !authResolved) return false;
  if (guestSeesTitleScreen({ firebaseConfigured, user, needsOnboarding, hasFirstStudy })) {
    return false;
  }
  if (sessionActive) return false;
  return true;
}
