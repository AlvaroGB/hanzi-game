// Single source of truth for every localStorage key that holds *learning
// progress* (as opposed to device preferences like theme, the onboarding flag,
// or the Tales pinyin toggle, which are intentionally preserved).
//
// Sign-out, the minimal "Clear all progress" button, legacy "Start New Game",
// and "Delete My Data" all clear progress through this one list so they can
// never drift apart. The reported bug — signing out left the previous account's
// "words learnt" on screen, and a fresh Google account inherited stale local
// progress — traced back to these keys surviving when they shouldn't have.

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
const DRILLS = [
  'hanzi_items_studied',
  'hanzi_drills_announced',
  'hanzi_drills_pending',
  'hanzi_drills_dismissed',
];

// Feature progress: Sentence Bloom history, grammar SRS, Tales unlock state,
// and the Tea House's memory of the student.
const FEATURES = [
  'hanzi_blooms',
  'hanzi_samurai_grammar_srs',
  'hanzi_grammar_seen',
  'hanzi_tales_read',
  'hanzi_tales_unlocked',
  'hanzi_tales_unseen',
  'hanzi_tales_card_dismissed',
  'hanzi_yun_memory',
];

// Adaptive-drill memory: legacy confusion-pair tracking (ErrorPatternEngine,
// used by Smart Mix / srs.js to prioritize char-disc) and the milestone-toast
// state. Both survived a clear before, leaving the next session with the prior
// account's char-disc priorities and suppressed celebration toasts.
const ADAPTIVE = [
  'hanzi_samurai_error_pairs',
  'hanzi_milestones',
];

export const PROGRESS_KEYS = [SAVE, ...DAILY_AND_STREAK, ...DRILLS, ...FEATURES, ...ADAPTIVE];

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
];

// Remove every progress key. Best-effort and never throws — a failure on one
// key (e.g. storage disabled) must not leave the rest behind.
export const clearAllProgress = () => {
  for (const k of PROGRESS_KEYS) {
    try { localStorage.removeItem(k); } catch { /* ignore */ }
  }
};

// Sign-out wipe: progress plus account-scoped identity. Use this on sign-out;
// use clearAllProgress alone for in-session progress resets that should keep
// the current account's entitlement intact.
export const clearOnSignOut = () => {
  clearAllProgress();
  for (const k of ACCOUNT_KEYS) {
    try { localStorage.removeItem(k); } catch { /* ignore */ }
  }
};
