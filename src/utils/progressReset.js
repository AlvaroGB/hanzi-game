// Single source of truth for every localStorage key that holds *learning
// progress* (as opposed to device preferences like theme, the onboarding flag,
// or the Tales pinyin toggle, which are intentionally preserved).
//
// Sign-out, the minimal "Clear all progress" button, legacy "Start New Game",
// and "Delete My Data" all clear progress through this one list so they can
// never drift apart. The reported bug — signing out left the previous account's
// "words learnt" on screen, and a fresh Google account inherited stale local
// progress — traced back to these keys surviving when they shouldn't have.
//
// SCOPED VARIANTS: several of these keys are ALSO written per-account, under the
// pattern `${baseKey}__${saveKey}` (getScopedStorageKey in saveLoad.js, used by
// saveLoad.js and streak.js; yunMemory.js does the same with `__${uid}`). So a
// single base like `hanziSamurai_streak` can exist alongside
// `hanziSamurai_streak__<saveKey>` in storage. Clearing only the base names left
// those per-account variants behind, so they survived a reset and reappeared for
// the next account. The clear is therefore PREFIX-AWARE: for each listed base we
// remove the exact key AND any key starting with `${base}__`. The double-
// underscore separator is load-bearing — matching a bare `startsWith(base)`
// would also delete preserved settings like `hanzi_daily_goal_minutes` (and its
// scoped variants), so only keys that are exactly a listed base or a `${base}__`
// scoped child are removed.

// SRS / words learnt. Mirrors SAVE_KEY in saveLoad.js.
const SAVE = 'hanziSamurai_save';

// Streak, heatmap, and daily counters (some duplicated across saveLoad.js and
// streak.js — both legacy and current key names are listed so neither lingers).
const DAILY_AND_STREAK = [
  'hanziSamurai_streak',
  'hanziSamurai_studyActivity',
  'hanziSamurai_daily_words',
  'hanziSamurai_daily',
  'hanzi_daily_new',
  'hanzi_daily_streak',        // legacy duplicate streak key
  'hanzi_streak_announced',
  'hanzi_streak_pending',
];

// Drill-unlock ladder (items-studied counter) and its announce/pending state.
// Both the current (words-based) and retired (reps-based) counter keys are
// listed: `hanzi_words_studied` is the live high-water mark the ladder rides on
// (STUDIED_KEY in data.js) — leaving it behind let a fresh account on the same
// device inherit the previous user's studied count, so every drill showed
// unlocked. `hanzi_items_studied` is its retired predecessor, kept so it can
// never linger either.
const DRILLS = [
  'hanzi_words_studied',       // current drill-unlock high-water counter
  'hanzi_items_studied',       // retired reps-based predecessor
  'hanzi_drills_announced',
  'hanzi_drills_pending',
  'hanzi_drills_dismissed',
  'hanzi_drills_new',          // unlocked-but-not-yet-practised drill ids (nav badge)
  'hanzi_drills_practised',    // drills ever practised (PRACTISED_KEY) — surviving it kept re-unlocked drills from re-flagging as "New"
  'hanzi_pinned_drills',       // Home drill pins (cloud-synced via sideProgress.pinnedDrills); bare legacy + per-account `__` variants, so a new account on a shared device doesn't inherit the last user's shelf
];

// Feature progress: Sentence Bloom history, grammar SRS, Tales unlock/read
// state, and the Tea House's memory of the student. The full Tales key family
// is listed (unlocked / read / read_at / last_unlock / unseen / card_dismissed)
// so no per-story progress survives a reset and reappears for the next account.
const FEATURES = [
  'hanzi_blooms',
  'hanzi_samurai_grammar_srs',
  'hanzi_grammar_seen',
  'hanzi_tales_read',
  'hanzi_tales_read_at',       // { [id]: lastOpenedTimestamp }
  'hanzi_tales_unlocked',
  'hanzi_tales_last_unlock',   // ms timestamp of the last tale release
  'hanzi_tales_unseen',
  'hanzi_tales_card_dismissed',
  'hanzi_yun_memory',          // retired single-key Tea House memory
  // Current Tea House memory, written per-user as `${base}__${uid}` (uid falls
  // back to 'local') by yunMemory.js — facts, chat transcript, queued events.
  // Same rationale as hanzi_yun_memory above: it is the Tea House's memory of
  // the student, so it must not survive a reset and greet the next account.
  'hanzi_yun_facts_v1',
  'hanzi_yun_chat_v1',
  'hanzi_yun_events_v1',
  // Characters tab: per-glyph learning/learned ledger (charLedger.js).
  'hanzi_char_ledger',
  // Meanings shelf manual status overrides (meaningOverrides.js).
  'hanzi_meaning_overrides',
  // Phonetics / Tone Gym element proficiency (phoneticsLedger.js) — was missing
  // from clear and could leak ear-training progress across accounts.
  'hanzi_phonetics_ledger',
  // Drill belts + mode-mix meta (cloud-synced via sideProgress).
  'hanzi_belt_wins',
  'hanzi_mode_mix_meta',
  // Numbers & time difficulty ramp (numberTimeProgress.js) — an explicit reset starts the ramp over.
  'hanzi_numtime_progress',
];

// Date-keyed path keys are not fixed names — clear by prefix in clearAllProgress.
const PATH_PREFIXES = [
  'hanzi_path_done_',
  'hanzi_path_progress_',
];

// Notification announce-once / log state. These decide whether a milestone
// celebration ever fires again. If they survive a reset/sign-out, a fresh
// account either re-fires the previous user's milestones or (for announce-once
// sets) suppresses its own first ones. The drill-unlock announce keys live in
// DRILLS above; this covers the streak/HSK/tales-rusty siblings and the log.
const NOTIFICATIONS = [
  'hanzi_hsk_beaten_announced', // HSK levels ever announced as beaten
  'hanzi_welcome_announced',    // first-run welcome nudge (WELCOME_ANNOUNCED_KEY) — surviving it suppressed the "Begin your first round" nudge after a reset
  'hanzi_tales_rusty',          // per-tale re-read nudge state
  'hanzi_notif_log',            // persistent notification log
];

// Adaptive-drill memory: legacy confusion-pair tracking (ErrorPatternEngine,
// used by Smart Mix / srs.js to prioritize char-disc) and the milestone-toast
// state. Both survived a clear before, leaving the next session with the prior
// account's char-disc priorities and suppressed celebration toasts.
const ADAPTIVE = [
  'hanzi_samurai_error_pairs',
  'hanzi_milestones',
];

// Everything except the SRS save blob. A brand-new account on a shared device
// must drop the previous occupant's ledgers / tale unlocks / drill high-water
// without deleting the new account's empty scoped save.
export const SIDE_STORE_KEYS = [...DAILY_AND_STREAK, ...DRILLS, ...FEATURES, ...NOTIFICATIONS, ...ADAPTIVE];

export const PROGRESS_KEYS = [SAVE, ...SIDE_STORE_KEYS];

// Account-scoped keys: entitlement (Pro) cache and institutional role/class.
// These are NOT learning progress, so resetting progress ("Start New Game",
// "Clear all progress") must leave them alone — a user who wipes their words
// keeps their subscription. They ARE account identity, though, so sign-out must
// drop them so the next account doesn't briefly inherit the previous user's Pro
// status or class assignment before the server reasserts the truth.
export const ACCOUNT_KEYS = [
  'hanzi_plan',
  'hanzi_user_role',
  'hanzi_class_id',
  'hanzi_side_owner_uid',
];

/** Which Google/guest uid last owned this device's side stores. */
export const SIDE_OWNER_KEY = 'hanzi_side_owner_uid';

export function srsMapHasCards(srsMap) {
  return !!(srsMap && typeof srsMap === 'object' && Object.keys(srsMap).length > 0);
}

const MEANING_EVIDENCE_SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics'];

/**
 * True when the learner has actually met a meaning — not ghost keys, not
 * Characters-map writing stamps. Those leftovers used to count as "has SRS"
 * and skipped the orphan wipe, so 40% Characters came back after a clear.
 */
export function srsMapHasMeaningEvidence(srsMap) {
  if (!srsMap || typeof srsMap !== 'object') return false;
  for (const card of Object.values(srsMap)) {
    if (!card || typeof card !== 'object') continue;
    if (card.everCorrect === true) return true;
    if ((card.lastSeen || 0) > 0) return true;
    if (MEANING_EVIDENCE_SKILLS.some((s) => (card[s]?.lastSeen || 0) > 0)) return true;
    if ((card.writing?.repetitions || 0) > 0) return true;
  }
  return false;
}

/** Drop writing-only / empty SRS leftovers that still paint the Characters bar. */
export function scrubGhostSrsEntries(srsMap) {
  if (!srsMap || typeof srsMap !== 'object') return { map: {}, removed: 0 };
  const map = { ...srsMap };
  let removed = 0;
  for (const [id, card] of Object.entries(map)) {
    if (!card || typeof card !== 'object' || Object.keys(card).length === 0) {
      delete map[id];
      removed += 1;
      continue;
    }
    const meaningHit = card.everCorrect === true
      || (card.lastSeen || 0) > 0
      || MEANING_EVIDENCE_SKILLS.some((s) => (card[s]?.lastSeen || 0) > 0)
      || (card.writing?.repetitions || 0) > 0
      || card.introduced === true;
    const writingOnly = (card.writing?.lastSeen || 0) > 0 && !meaningHit;
    if (writingOnly) {
      delete map[id];
      removed += 1;
    }
  }
  return { map, removed };
}

// Side stores that paint Today as if the learner already started (Characters /
// Grammar / Tales / Bloom / the words-studied high-water). Phonetics / path
// ticks are allowed on an empty SRS — Tone Gym is the first path step.
const ORPHAN_MUSEUM_BASES = new Set([
  'hanzi_char_ledger',
  'hanzi_meaning_overrides',
  'hanzi_samurai_grammar_srs',
  'hanzi_grammar_seen',
  'hanzi_tales_unlocked',
  'hanzi_tales_read',
  'hanzi_tales_read_at',
  'hanzi_tales_unseen',
  'hanzi_blooms',
  'hanzi_words_studied',
]);

function museumValueOccupied(base, raw) {
  if (raw == null || raw === '' || raw === 'null' || raw === '[]' || raw === '{}') return false;
  if (base === 'hanzi_words_studied') return (parseInt(raw, 10) || 0) > 0;
  try {
    const o = JSON.parse(raw);
    if (!o || typeof o !== 'object') return false;
    if (base === 'hanzi_char_ledger') return Object.keys(o.chars || {}).length > 0;
    if (base === 'hanzi_meaning_overrides') return Object.keys(o.meanings || {}).length > 0;
    if (Array.isArray(o)) return o.length > 0;
    return Object.keys(o).length > 0;
  } catch {
    return String(raw).trim().length > 0;
  }
}

/** True when leftover museum stores would paint progress on an empty first sitting. */
export function orphanMuseumStoresOccupied() {
  let keys;
  try { keys = Object.keys(localStorage); } catch { return false; }
  for (const k of keys) {
    const sep = k.indexOf('__');
    const base = sep !== -1 ? k.slice(0, sep) : k;
    if (!ORPHAN_MUSEUM_BASES.has(base)) continue;
    let raw;
    try { raw = localStorage.getItem(k); } catch { continue; }
    if (museumValueOccupied(base, raw)) return true;
  }
  return false;
}

/**
 * Bind this device's unscoped ledgers to `uid`.
 * If the account has no SRS yet (and we didn't just adopt guest study), wipe
 * leftover char/grammar/tale/drill stores from the previous occupant.
 * Same-owner revisits still scrub when those museum stores are dirty — otherwise
 * a localhost Google login keeps 40% Characters after the first claim no-op.
 * Returns { wiped } so the caller can strip those bags off the save blob —
 * otherwise loadGame/saveGame hydrate them right back.
 */
export function claimDeviceSideStoresForAccount(uid, {
  hasSrs: _hasSrs = false,
  meaningsMet = false,
  adoptedGuest = false,
} = {}) {
  if (!uid) return { wiped: false };
  let prev = null;
  try { prev = localStorage.getItem(SIDE_OWNER_KEY); } catch { /* */ }
  const sameOwner = prev === uid;
  let wiped = false;
  // Ghost SRS keys used to count as hasSrs and skip this wipe. A first-session
  // account (no meaning evidence) must not keep another occupant's museum.
  const keepMuseum = adoptedGuest || meaningsMet;
  if (!keepMuseum && (!sameOwner || orphanMuseumStoresOccupied())) {
    clearOrphanMuseumStores();
    wiped = true;
  }
  try { localStorage.setItem(SIDE_OWNER_KEY, String(uid)); } catch { /* */ }
  return { wiped };
}

// Remove every localStorage key that is exactly one of `bases`, or a per-account
// scoped child of one (`${base}__…`). See the SCOPED VARIANTS note at the top:
// the `__` separator is required so we never match a preserved setting that
// merely shares a base's text prefix.
//
// Best-effort and never throws — reading the key list and each removeItem are
// wrapped so a failure on one key (or storage disabled entirely) can't abort the
// rest or bubble out. Exported so any caller that clears these families (e.g. a
// "Delete My Data" flow) can share the scoped-variant rule instead of looping
// over the base arrays and re-introducing the bug.
export const clearKeysWithScopedVariants = (bases) => {
  const baseSet = new Set(bases);
  let keys;
  try { keys = Object.keys(localStorage); } catch { return; }
  for (const k of keys) {
    const sep = k.indexOf('__');
    let isMatch = baseSet.has(k) || (sep !== -1 && baseSet.has(k.slice(0, sep)));
    // PER-ACCOUNT SAVE VARIANTS use a SINGLE-underscore scheme, not the `__`
    // scoped scheme above: the save blob itself lives at `${SAVE}_guest` and
    // `${SAVE}_user_<uid>` (getGuestSaveKey / getUserSaveKey in saveLoad.js, whose
    // separator is a single `_`). The `__` rule can't see those, so before this
    // they survived a clear — and because they hold the SRS map, the next load
    // re-hydrated the "wiped" progress AND re-uploaded it, re-creating a deleted
    // cloud save. Match a key that is exactly `${base}_guest`, or begins
    // `${base}_user_`, for a listed base. (In practice only SAVE owns these
    // variants; requiring an exact-base prefix keeps preserved settings safe.)
    if (!isMatch) {
      const gBase = k.endsWith('_guest') ? k.slice(0, -'_guest'.length) : null;
      const uAt = k.indexOf('_user_');
      const uBase = uAt !== -1 ? k.slice(0, uAt) : null;
      if ((gBase && baseSet.has(gBase)) || (uBase && baseSet.has(uBase))) isMatch = true;
    }
    if (isMatch) {
      try { localStorage.removeItem(k); } catch { /* ignore */ }
    }
  }
};

// DELIBERATELY OUT OF SCOPE: the IndexedDB rolling snapshots
// (src/utils/saveSnapshots.js) and the studied high-water mark
// (`hanzi_progress_hwm__…`, src/utils/progressGuard.js). Both exist precisely to
// survive the wipes performed here — the snapshots so a mis-aimed clear can be
// undone on this device, the high-water mark so the emptied slate can't be
// pushed over a rich cloud save. Only permanent ACCOUNT deletion purges
// snapshots (see purgeProgressSnapshots). Do not add them to the lists above.

// Remove every progress key (and its per-account scoped variants).
function clearDateKeyedPathStores() {
  try {
    const keys = Object.keys(localStorage);
    for (const k of keys) {
      if (PATH_PREFIXES.some((p) => k.startsWith(p))) {
        try { localStorage.removeItem(k); } catch { /* ignore */ }
      }
    }
  } catch { /* storage disabled */ }
}

export const clearAllProgress = () => {
  clearKeysWithScopedVariants(PROGRESS_KEYS);
  // Daily path done/progress keys are date-suffixed (`hanzi_path_done_YYYY-MM-DD`),
  // not listed as fixed bases — wipe by prefix so a reset can't leave yesterday's ticks.
  clearDateKeyedPathStores();
};

/**
 * Wipe device-global learning side stores but leave the current account's
 * scoped SRS save in place. Used when a brand-new (empty) account signs in
 * on a machine that still holds the previous occupant's char ledger, grammar
 * SRS, tale unlocks, and drill high-water — otherwise Today paints 40%
 * complete and tales already unlocked.
 */
export const clearOrphanDeviceSideStores = () => {
  clearKeysWithScopedVariants(SIDE_STORE_KEYS);
  clearDateKeyedPathStores();
};

/** Wipe only the stores that paint Today as already-started. Leaves Tone Gym. */
export const clearOrphanMuseumStores = () => {
  clearKeysWithScopedVariants([...ORPHAN_MUSEUM_BASES]);
};

// Sign-out wipe: progress plus account-scoped identity (and their scoped
// variants). Use this on sign-out; use clearAllProgress alone for in-session
// progress resets that should keep the current account's entitlement intact.
export const clearOnSignOut = () => {
  clearKeysWithScopedVariants([...PROGRESS_KEYS, ...ACCOUNT_KEYS]);
};
