/* global __BUILD_HASH__, __BUILD_DATE__ */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import './tokens.css';
import { loadSnapshot, weakCount, HSK_TOTALS, nextUnlockedHskLevels, noteRankProgress, currentHskTarget, refreshIdsInLevels, getDailyGoal } from './data.js';
import Home from './Home.jsx';
import Settings from './Settings.jsx';
import Onboarding from './Onboarding.jsx';
import OverviewIntro from './OverviewIntro.jsx';
import BootScreen from '../BootScreen.jsx';
import TitleScreen from './TitleScreen.jsx';
import {
  guestHasFirstStudy,
  guestSeesTitleScreen,
  appTourShellReady,
  computeNeedsOnboarding as needsOnboardingFromSave,
  GUEST_FIRST_SESSION_DONE_KEY,
  GUEST_GATE_SKIPPED_KEY,
  localDateKey,
  guestHasFinishedSession,
  guestSkippedGateToday,
} from './firstRun.js';
import CommandPalette from './CommandPalette.jsx';
import ShortcutsOverlay from './ShortcutsOverlay.jsx';
import AppTour from './AppTour.jsx';

import {
  loadStudy, loadSentenceBloom, loadToneGym, loadNotebookCopy, loadMockExam, loadSessionResults,
  prefetchDrillScreens,
} from './drillScreens.js';
import FeedbackFab, { FeedbackIcon } from './FeedbackFab.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import { applyDocumentTheme, readThemePreference, THEME_STORAGE_KEY } from './themePreference.js';
import { useGlobalKeys } from './keyboard/useGlobalKeys.js';
import { planPaletteAction } from './paletteActions.js';
import RankUpCelebration from './RankUpCelebration.jsx';
import RankClimbToast from './RankClimbToast.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import Toast from './Toast.jsx';
import NoAudioBanner from './NoAudioBanner.jsx';
import { DAILY_TIERS, GOAL_TIER, getDailyTier } from './dailyTiers.js';
import { advanceRun, currentPhase, phaseLabel } from './dailySession.js';
import {
  pathKeyForStudySession, extraPathKeysForStudySession,
  resolveStudyPathContinue, firstOpenTodayPathStep, resolveStartablePathStep, PATH_VOCAB_MORE,
} from './todayPath.js';


// Heavy surfaces load on demand so cold start doesn't download teacher analytics,
// legacy study sheets, or AI chat UI. Today (Home) stays eager.
const Library = lazy(() => import('./Library.jsx'));
const Characters = lazy(() => import('./Characters.jsx'));
const Sounds = lazy(() => import('./Sounds.jsx'));
// Sounds is hidden from navigation behind one flag (see sectionFlags.js).
import { SHOW_SOUNDS_SECTION, resolveTab, isNavKeyVisible } from './sectionFlags.js';
const GrammarRules = lazy(() => import('./GrammarRules.jsx'));
const Stats = lazy(() => import('./Stats.jsx'));
const Study = lazy(loadStudy);
const Tales = lazy(() => import('./Tales.jsx'));
const TeaHouse = lazy(() => import('./TeaHouse.jsx'));
const SentenceBloom = lazy(loadSentenceBloom);
const ToneGym = lazy(loadToneGym);
const NotebookCopy = lazy(loadNotebookCopy);
const MockExam = lazy(loadMockExam);
const TeacherMode = lazy(() => import('./TeacherMode.jsx'));
const Admin = lazy(() => import('./Admin.jsx'));
const SessionResults = lazy(loadSessionResults);

// Index of the goal tier (鳄鱼 Alligator) in the ladder — used to tell a
// "you cleared the goal" celebration apart from an over-and-above ascent.
const GATE_INDEX = DAILY_TIERS.indexOf(GOAL_TIER);
import { isAdmin } from './admin.js';
import Paywall from './Paywall.jsx';
import { isLocked, paywallEnabled, allowedHskLevels } from './plan.js';
import { ensureFullVocab, isHskLevelLoaded } from '../constants/vocabData.js';
import { startCheckout, subscribeEntitlement, openCustomerPortal, bootstrapAccount, isCheckoutUnavailable, CHECKOUT_UNAVAILABLE_COPY } from './checkout.js';
import {
  loadGame, saveGame, mergeSaves, mergeSavesRespectingEpoch, srsSignature, isForeignSave,
  setActiveSaveScope, getUserSaveKey, getGuestSaveKey,
  readLocalSaveData, writeLocalSaveData, clearSave, setCloudLoadInProgress,
  isCloudSyncRisky, LOCAL_SAVE_UPDATED_EVENT, stripEmbeddedSideProgress,
} from '../utils/saveLoad.js';
import { clearOnSignOut, clearAllProgress, claimDeviceSideStoresForAccount, srsMapHasMeaningEvidence } from '../utils/progressReset.js';
import { takeProgressSnapshot } from '../utils/saveSnapshots.js';
import {
  getCachedProgressEpoch, setCachedProgressEpoch, resetCachedProgressEpoch,
} from '../utils/progressEpoch.js';
import { updateStreak, getDailyWordProgress } from '../utils/streak.js';
import {
  seedUnlockedBaseline, collectNewlyUnlocked,
  getUnseenUnlocked, markTalesSeen, seedTaleReadBaseline,
  getReleasedIds, knownShare, UNLOCK_THRESHOLD,
} from '../utils/tales.js';
import { ResultsTaleContext } from './taleResultsNotice.js';
import stories from '../stories.json';
import {
  seedDrillBaseline, collectNewlyUnlockedDrills,
  seedStreakBaseline, collectStreakMilestone,
  seedHskBaseline, collectHskBeaten,
  logTaleUnlocks, getNotificationLog, collectRustyReads,
  markNotificationRead, markAllNotificationsRead,
  seedNotificationLogIfEmpty, collectWelcome,
} from './notifications.js';
import { noteHskBeaten, noteStreakMilestone } from './yunMemory.js';
import { getDrill, bumpHomeDrillShelfSeed } from './drills.js';
import { canStartStudyDrill, studyGatesPending, warmDrillContentGates } from './drillContentReady.js';
import { buildStudiedIdSet } from '../utils/srs.js';
import { useViewport } from './useViewport.js';
import { onAuthChange, signInWithGoogle, signOutUser, loadFromCloud, firebaseConfigured, friendlyAuthError, logEvent, installCrashReporting, onUserProfile, redirectResultReady, AUTH_REDIRECT_FLAG } from '../firebase';
import { applyClassLevel, resetClassCap, getClassLevel } from './classCap.js';
import { markPathStepDone, getPathDone } from './pathProgress.js';
import { useUiLanguage } from './useUiLanguage.js';
import { SidebarAccount } from './AuthUI.jsx';

// Explicit "this user has finished onboarding" flag. We gate on this rather than
// purely on hskLevels so that a cloud-merge or migration yielding empty levels
// can never silently throw a returning user back into the intro.
const ONBOARDED_KEY = 'hanzi_onboarded';
// Set when onboarding completes so the first Home paint can open the guided tour.
const PENDING_APP_TOUR_KEY = 'hanzi_pending_app_tour';
// One-time value overview (≤3 skippable screens) shown after onboarding, before drills.
const OVERVIEW_SEEN_KEY = 'hanzi_overview_seen';

// A one-shot toast message stashed across a reload. Sign-out and the post-sign-in
// cloud-merge both reload the page to reset derived state; a message written here
// survives that reload and is shown once on the next boot (see flushPendingToast).
const TOAST_PENDING_KEY = 'hanzi_toast_pending';
// Guard to break rare infinite reload loops during post-sign-in merge.
const MERGE_RELOAD_FLAG = 'hanzi_merge_reload_guard';

export const CLOUD_SAVE_ERROR_TOAST = 'Cloud sync failed. Progress stays on this device.';

export function bindCloudSaveErrorToast(show) {
  const handler = () => { try { show?.(CLOUD_SAVE_ERROR_TOAST); } catch { /* */ } };
  window.addEventListener('cloud-save-error', handler);
  return () => window.removeEventListener('cloud-save-error', handler);
}

// Decide whether to show the first-run intro, reading the CURRENTLY-active save
// scope (setActiveSaveScope must have run for the right identity first). Treat an
// explicit onboarded flag OR any pre-existing progress/levels as already-
// onboarded; only a truly fresh slate triggers the intro. Called at mount (guest
// scope) and re-run after the signed-in cloud merge settles (user scope).
function computeNeedsOnboarding() {
  let onboarded = false;
  // Accept both '1' (minimal) and the legacy 'true' (OnboardingFlow) so a user
  // who onboarded in the legacy UI isn't shown the intro again in minimal.
  try {
    const flag = localStorage.getItem(ONBOARDED_KEY);
    onboarded = flag === '1' || flag === 'true';
  } catch {}
  return needsOnboardingFromSave({ onboarded, save: loadGame() });
}

// Build watermark — git short-hash + build date, both stamped at build time
// (see vite.config.js `define`). Falls back to 'dev' on `vite dev`.
const BUILD_HASH = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';
const BUILD_DATE = typeof __BUILD_DATE__ !== 'undefined' ? __BUILD_DATE__ : '';

// Primary destinations. Desktop sidebar groups them; mobile bottom bar shows a
// short set + “More” for experiences/progress.
//
//   Today + Progress — daily coach and habit stats
//   Knowledge        — Meanings · Characters · Sounds · Grammar (chrome lenses)
//   Practice         — Tales · Tea House (experiences)
// Expressions stay inside Meanings (type "phrase"); Grammar rules are
// progressive HSK patterns (word order, 是/很, 把/被, …) — a true 4th inventory.
const TABS = [
  { key: 'home',       label: 'Today',          icon: '◐', glyph: '日', group: 'today' },
  { key: 'stats',      label: 'Progress',       icon: '◔', glyph: '进', group: 'today' },
  { key: 'sounds',     label: 'Sounds',         icon: '声', glyph: '声', group: 'knowledge' },
  { key: 'characters', label: 'Characters',     icon: '文', glyph: '字', group: 'knowledge' },
  { key: 'library',    label: 'Meanings',       icon: '字', glyph: '词', group: 'knowledge' },
  { key: 'grammar',    label: 'Grammar rules',  icon: '语', glyph: '法', group: 'knowledge' },
  { key: 'tales',      label: 'Tales',          icon: '书', glyph: '书', group: 'experiences' },
  { key: 'teahouse',   label: 'Tea House',      icon: '茶', glyph: '茶', group: 'experiences' },
];

// Mobile bottom bar: four slots. Knowledge/Practice remember the last lens.
const MOBILE_TAB_KEYS = ['home', 'knowledge', 'practice', 'more'];
const KNOWLEDGE_TAB_KEYS = ['library', 'characters', 'sounds', 'grammar'];
const PRACTICE_TAB_KEYS = ['tales', 'teahouse'];
const MORE_TAB_KEYS = ['stats'];

// Destinations offered by nav chrome (sidebar, number keys, shortcuts sheet).
// TABS itself keeps every screen so a flag-hidden one can still render when
// opened explicitly (palette "Sound map").
const NAV_TABS = TABS.filter((t) => isNavKeyVisible(t.key));

const TAB_INDEX = Object.fromEntries(TABS.map((t, i) => [t.key, i]));
const TAB_BY_KEY = Object.fromEntries(TABS.map((t) => [t.key, t]));

const SIDEBAR_SECTIONS = [
  { id: 'today', label: null, keys: ['home', 'stats'] },
  { id: 'knowledge', label: 'Knowledge', keys: ['sounds', 'characters', 'library', 'grammar'].filter((k) => isNavKeyVisible(k)) },
  { id: 'experiences', label: 'Practice', keys: ['tales', 'teahouse'] },
];

// Mobile "More" sheet: the full menu, not just what's missing from the tab bar.
// Every destination lives in one of these groups (Settings/Feedback are appended
// as a fourth "System" group in the render, since they're actions, not tabs).
const MOBILE_MENU_SECTIONS = [
  { id: 'main', label: 'Main', keys: ['home', 'stats'] },
  { id: 'knowledge', label: 'Knowledge', keys: ['sounds', 'characters', 'library', 'grammar'].filter((k) => isNavKeyVisible(k)) },
  { id: 'experiences', label: 'Practice', keys: ['tales', 'teahouse'] },
];

export default function MinimalApp() {
  // Nav labels live in the TABS / SIDEBAR_SECTIONS constants, so they're
  // translated at the render site rather than in the data.
  const { t } = useUiLanguage();
  const [tab, setTabRaw] = useState('home');
  const [lastKnowledgeTab, setLastKnowledgeTab] = useState('library');
  const [lastPracticeTab, setLastPracticeTab] = useState('tales');
  // Direction of the last tab move, for the directional page transition:
  // 'right' when navigating to a later tab, 'left' for an earlier one, ''
  // for the initial mount / non-tab navigation (plain fade-up). Dumb local
  // state — derived purely from the tab's position in TABS, updated in setTab.
  const [pageDir, setPageDir] = useState('');
  const [snapshot, setSnapshot] = useState(() => loadSnapshot());
  // Tales unlocks: `unseenTales` (ids) drives the nav badge. Seeded from
  // localStorage so it survives a reload. See utils/tales.js for the once-only /
  // unseen model.
  const [unseenTales, setUnseenTales] = useState(() => getUnseenUnlocked());
  // Ids to flag with a "New" badge inside the Tales list. Opening Tales clears
  // the nav badge (`unseenTales`) immediately, so we snapshot what was unseen
  // here first — otherwise the learner lands on a flat 15-story list with no
  // hint of where the just-announced tales are.
  const [highlightTales, setHighlightTales] = useState([]);
  // The Today notifications log — every unlock/milestone, newest first. Each
  // entry is persistent and clickable. See ./notifications.js for the model.
  const [notifLog, setNotifLog] = useState(() => getNotificationLog());
  // Mobile “More” sheet for Practice + Progress tabs.
  const [moreOpen, setMoreOpen] = useState(false);
  const [studying, setStudying] = useState(false);
  // Bumped by "Study again" to force a fresh Study mount (see goStudyAgain); used
  // as the Study element's key so it re-freezes its pool from the updated save.
  const [studyRunId, setStudyRunId] = useState(0);
  const [blooming, setBlooming] = useState(false);
  const [toneGym, setToneGym] = useState(false);
  const [notebookCopy, setNotebookCopy] = useState(false);
  // When set (e.g. ['learning']), Notebook Copy only pools those Characters statuses.
  const [notebookFocusStatuses, setNotebookFocusStatuses] = useState(null);
  // Mock Exam is a standalone timed sitting (like Tone Gym), opened from the
  // All-drills picker via a window event (DrillPicker lives under Home, which we
  // don't wire through) — see the goMockExam listener below.
  const [mockExam, setMockExam] = useState(false);
  // While a drill intro is up, its own slam is held so the page crossfade
  // is the only motion into that screen.
  const [drillIn, setDrillIn] = useState(false);
  const handoffSeq = useRef(0);
  // Optional focus element for Tone Gym ('c:zh-z' | 'tone:3' | 'pair:3-3') — set
  // by a Sound Map "Train" tap or a Home "Reinforce" row; cleared on exit.
  const [toneFocus, setToneFocus] = useState(null);
  // Legacy: Sound Map used to live under Library. Kept so old deep-links still work
  // (they now open the Sounds tab instead).
  const [bloomSeed, setBloomSeed] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [teacherOpen, setTeacherOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  // Increment to open the always-on feedback sheet from Settings / palette.
  const [feedbackKick, setFeedbackKick] = useState(0);
  // Live card snapshot when feedback opens mid-study (word + drill + index).
  const [feedbackCardCtx, setFeedbackCardCtx] = useState(null);
  const [pendingWord, setPendingWord] = useState(null);
  // Characters path quest: 'place' | 'exposed' | null — consumed once on open.
  const [pendingCharFocus, setPendingCharFocus] = useState(null);
  const [pendingTaleId, setPendingTaleId] = useState(null);
  const [focusSkill, setFocusSkill] = useState(null);
  const [focusDrill, setFocusDrill] = useState(null);
  // Knowledge → Grammar "Practise this pattern": the one rule to drill.
  const [studyRuleId, setStudyRuleId] = useState(null);
  const [weakOnly, setWeakOnly] = useState(false);
  const [refreshOnly, setRefreshOnly] = useState(false);
  const [studyWordId, setStudyWordId] = useState(null);
  const [studyWordHanzi, setStudyWordHanzi] = useState(null);
  const [studyPathKeyOverride, setStudyPathKeyOverride] = useState(null);
  // Today's "Word practice" row is a second meanings round, not Smart Mix.
  const [wordPractice, setWordPractice] = useState(false);
  const [extraSmartMix, setExtraSmartMix] = useState(false);
  const [startEndless, setStartEndless] = useState(false);
  const [postPathExtra, setPostPathExtra] = useState(false);
  // Characters → Review Learning: quiz words that use Learning glyphs (no discovery).
  const [reviewLearning, setReviewLearning] = useState(false);
  // Set only once Study reaches its Results screen. A Today's-path study row is
  // earned by finishing its actual (possibly short) pool, never by a guessed
  // number of successful cards.
  const [studySessionComplete, setStudySessionComplete] = useState(false);
  // Multi-phase "do this next" run (meanings → ear). Null when not in a daily path.
  const [dailyRun, setDailyRun] = useState(null);
  const dailyRunRef = useRef(null);
  // First-run carve-out: suppress TitleScreen within this app session after onboarding
  // or after completing a study sitting. Resets on reload.
  const [suppressTitleScreen, setSuppressTitleScreen] = useState(false);
  // Gentle wall: a finished sitting (not a teach card) is what walls the next
  // cold start. "Continue as guest" skips the wall for the local calendar day.
  const [finishedFlag, setFinishedFlag] = useState(() => {
    try { return localStorage.getItem(GUEST_FIRST_SESSION_DONE_KEY) === '1'; } catch { return false; }
  });
  const [skippedOn, setSkippedOn] = useState(() => {
    try { return localStorage.getItem(GUEST_GATE_SKIPPED_KEY); } catch { return null; }
  });
  // Post-onboarding: short value overview before any first drills.
  const [showOverview, setShowOverview] = useState(false);
  // Guard to block any accidental study launch in the same tick as onboarding completion.
  const [justOnboarded, setJustOnboarded] = useState(false);
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('hanzi_theme') || 'auto'; } catch { return 'auto'; }
  });
  const [user, setUser] = useState(null);
  const [authError, setAuthError] = useState(null);
  const [signingIn, setSigningIn] = useState(false);
  // Sign-out confirmation. null = closed; { risky } = open, where `risky` picks
  // the danger variant (unsynced progress may be lost).
  const [signOutPrompt, setSignOutPrompt] = useState(null);
  // Single transient toast message (null = none). Shown bottom-center.
  const [toast, setToast] = useState(null);
  // "Finishing sign-in…" hold after a redirect-based sign-in returns to a cold
  // page load. Seeded from the redirect flag; cleared once auth resolves.
  const [finishingSignIn, setFinishingSignIn] = useState(() => {
    if (!firebaseConfigured) return false;
    try { return sessionStorage.getItem(AUTH_REDIRECT_FLAG) === '1'; } catch { return false; }
  });
  // Paywall: which Pro feature the user just bumped into (null = closed).
  const [paywallFor, setPaywallFor] = useState(null);
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState(null);
  // Has the signed-in user's Pro entitlement been resolved this session (server
  // bootstrap done + first live profile read)? Until it has, we must not render a
  // paywall verdict for a signed-in user: a brand-new account's 7-day trial
  // profile is still being seeded, so gating off the empty cache would flash the
  // paywall before their trial (which unlocks everything) lands. Guests and the
  // dormant-paywall build have nothing to wait for — see the effect below.
  const [entitlementReady, setEntitlementReady] = useState(false);
  // Until the first onAuthChange fires we don't know if the user is signed in.
  // Settings reads this to avoid flashing "signed out" for a returning user.
  const [authResolved, setAuthResolved] = useState(!firebaseConfigured);
  // Has the post-sign-in cloud merge finished for the current user? Until it has,
  // a returning user's local slate may still look empty, so we must not decide
  // first-run onboarding off it. Starts true when there's no Firebase (nothing to
  // wait for) and resets to false each time we begin merging a new uid.
  const [cloudSettled, setCloudSettled] = useState(!firebaseConfigured);
  // Funnel counts (Discovered / HSK ring) need HSK 2/3 in VOCAB_BY_ID. Boot ships
  // ≤1 only; until packs merge those ids look out of scope and Home under-reports
  // (e.g. 174 → 276). Hold Progress numbers until packs land + we recount.
  const [vocabReady, setVocabReady] = useState(
    () => isHskLevelLoaded(2) && isHskLevelLoaded(3),
  );
  const { isDesktop } = useViewport();

  // Keep the pre-paint colour (index.html, keyed on hanzi_theme) in step with
  // Settings and the day/night button. Does not read or write learner progress.
  useEffect(() => {
    applyDocumentTheme(theme);
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
    const onScheme = () => {
      if (readThemePreference() === 'auto') applyDocumentTheme('auto');
    };
    const onStorage = (event) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const next = readThemePreference();
      setTheme(next);
      applyDocumentTheme(next);
    };
    mq?.addEventListener?.('change', onScheme);
    window.addEventListener('storage', onStorage);
    return () => {
      mq?.removeEventListener?.('change', onScheme);
      window.removeEventListener('storage', onStorage);
    };
  }, [theme]);

  const onThemeChange = (next) => {
    const value = next === 'light' || next === 'dark' || next === 'auto' ? next : 'auto';
    setTheme(value);
    try { localStorage.setItem(THEME_STORAGE_KEY, value); } catch { /* private mode */ }
    applyDocumentTheme(value);
  };

  // ── Gliding tab indicators ────────────────────────────────────────────────
  // A single indicator element per nav (mobile bottom bar + desktop sidebar)
  // that slides to the active tab instead of the active state snapping. We
  // measure the active button's offset off refs and keep the geometry in React
  // state so it's part of the render (robust across re-renders — no imperative
  // style that a reconcile could drop). The CSS handles the eased transition.
  // Re-measured on tab change, on resize, and whenever the tab set changes
  // (locked Tea House etc.) so it always lands on the right button even when the
  // count differs. `ready` gates the fade-in so it doesn't animate from (0,0).
  const tabRefs = useRef({});       // mobile: { [key]: <button> }
  const sideRefs = useRef({});      // desktop: { [key]: <button> }
  const [tabInd, setTabInd] = useState({ x: 0, w: 0, ready: false });
  const [sideInd, setSideInd] = useState({ y: 0, h: 0, ready: false });

  const measureIndicators = () => {
    // On mobile, Practice/Progress tabs live under More — highlight that slot.
    const mobileKey = MORE_TAB_KEYS.includes(tab) ? 'more'
      : KNOWLEDGE_TAB_KEYS.includes(tab) ? 'knowledge'
      : PRACTICE_TAB_KEYS.includes(tab) ? 'practice'
      : tab;
    const tb = tabRefs.current[mobileKey];
    if (tb) {
      // Underline pill sized to the icon-ish center of the tab, not its full width.
      const w = Math.min(28, tb.offsetWidth - 12);
      const x = tb.offsetLeft + (tb.offsetWidth - w) / 2;
      setTabInd({ x, w, ready: true });
    }
    const sb = sideRefs.current[tab];
    if (sb) setSideInd({ y: sb.offsetTop, h: sb.offsetHeight, ready: true });
    // No sidebar row for this view (e.g. Sound map opened from the palette while
    // Sounds is hidden): hide the pill instead of leaving it on the old row.
    else if (tab === 'sounds') setSideInd((s) => (s.ready ? { ...s, ready: false } : s));
  };

  // Measure after paint (offsets are only valid once laid out) on every tab
  // change and whenever we switch between the mobile/desktop nav or the study
  // shell (which mount/unmount the bars). rAF avoids reading a stale layout;
  // a setTimeout fallback covers backgrounded/throttled tabs where rAF is
  // paused, so the indicator is always positioned even off-screen.
  useEffect(() => {
    const raf = requestAnimationFrame(measureIndicators);
    const t = setTimeout(measureIndicators, 60);
    return () => { cancelAnimationFrame(raf); clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, isDesktop, studying, blooming, snapshot.hsk1Complete]);

  // Keep the indicator glued to the active button as the layout reflows.
  useEffect(() => {
    const onResize = () => measureIndicators();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, isDesktop]);

  // Failed cloud push: a non-blocking toast (roadmap A9). Do not pin this on
  // authError — that banner lives on TitleScreen/Settings and feels like a
  // sign-in failure. Progress is already on disk.
  useEffect(() => bindCloudSaveErrorToast(setToast), []);

  // Track Google auth state. Lives here (not in Settings) so the cloud merge
  // survives the popup-blocked redirect path, which reloads the page with
  // Settings closed.
  useEffect(() => {
    const unsub = onAuthChange((u) => {
      // Point the scoped save system at this identity SYNCHRONOUSLY, before any
      // load/merge or snapshot refresh runs for this user. Every study write and
      // every scoped counter (streaks, daily words via getScopedStorageKey) keys
      // off the active save key; if we let it stay at the guest default here, a
      // signed-in user would read/write the guest slate and multiple accounts on
      // one device would share it. Guest scope on sign-out (u === null).
      setActiveSaveScope(u?.uid ? { uid: u.uid } : {});
      setUser(u);
      setAuthResolved(true);
    });
    return unsub;
  }, []);

  // ── Transient toasts ───────────────────────────────────────────────────────
  // showToast displays one message now; flushPendingToast pulls a one-shot
  // message that was stashed across a reload (sign-out, post-sign-in merge) and
  // shows it exactly once. Both are safe to call repeatedly — flush removes the
  // key so a message never double-fires.
  const showToast = (message) => { if (message) setToast(message); };
  const flushPendingToast = () => {
    try {
      const pending = sessionStorage.getItem(TOAST_PENDING_KEY);
      if (pending) { sessionStorage.removeItem(TOAST_PENDING_KEY); showToast(pending); }
    } catch { /* storage disabled */ }
  };

  // On boot, surface any message queued before a reload (the sign-out confirmation
  // and the redirect-return sign-in both take this path).
  useEffect(() => { flushPendingToast(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  // When a signed-in session's cloud merge settles WITHOUT a reload (the no-new-
  // progress branch), the queued sign-in toast is still in sessionStorage — flush
  // it here so it shows in that path too.
  useEffect(() => {
    if (cloudSettled) {
      // Flush any queued toast and clear the reload-loop guard.
      flushPendingToast();
      try { sessionStorage.removeItem(MERGE_RELOAD_FLAG); } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudSettled]);

  // Redirect-based sign-in return: await the redirect result, clear the
  // "Finishing sign-in…" flag/state, and queue a welcome toast for a fresh
  // sign-in. Resolves to null when there was no pending redirect, so this always
  // self-clears the flag and can never trap a returning user on the hold screen.
  useEffect(() => {
    let cancelled = false;
    redirectResultReady.then((u) => {
      if (cancelled) return;
      try { sessionStorage.removeItem(AUTH_REDIRECT_FLAG); } catch {}
      setFinishingSignIn(false);
      if (u) {
        const name = u.displayName || u.email || 'your account';
        try { sessionStorage.setItem(TOAST_PENDING_KEY, `Signed in as ${name} — syncing your progress.`); } catch {}
      }
    });
    return () => { cancelled = true; };
  }, []);

  // Safety net: the moment auth resolves (user or not), the redirect flag has done
  // its job — drop the hold so a stale flag never traps anyone on the blank screen.
  useEffect(() => {
    if (!authResolved) return;
    if (finishingSignIn) setFinishingSignIn(false);
    try { sessionStorage.removeItem(AUTH_REDIRECT_FLAG); } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authResolved]);

  // Safety timeout: if Firebase auth never resolves (mobile hangs), drop the
  // hard gate after ~5s so the app can render signed-out UI instead of being
  // stuck on the boot screen forever.
  useEffect(() => {
    if (!firebaseConfigured || authResolved) return undefined;
    const timeoutId = setTimeout(() => {
      // One-time warn so we have a breadcrumb without spamming the console.
      console.warn('Auth state did not resolve within 5s; proceeding without it.');
      setAuthResolved(true);
      if (finishingSignIn) setFinishingSignIn(false);
      try { sessionStorage.removeItem(AUTH_REDIRECT_FLAG); } catch {}
    }, 5000);
    return () => clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseConfigured, authResolved, finishingSignIn]);

  // Safety timeout: if the signed-in cloud merge never settles (Android Chrome /
  // TWA occasionally hangs here), drop the cloud gate after ~8s so a returning
  // user is not trapped behind the boot screen. One-time warn for breadcrumbs.
  const cloudSafetyWarnedRef = useRef(false);
  useEffect(() => {
    if (!firebaseConfigured || !user || cloudSettled) return undefined;
    const id = setTimeout(() => {
      if (cloudSettled) return;
      if (!cloudSafetyWarnedRef.current) {
        console.warn('Cloud merge did not settle within 8s; proceeding without it.');
        cloudSafetyWarnedRef.current = true;
      }
      setCloudSettled(true);
    }, 8000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseConfigured, user, cloudSettled]);

  // Absolute escape hatch: if we’re still gated after ~12s, force-ready.
  useEffect(() => {
    if (!firebaseConfigured) return undefined;
    // Already ready: auth resolved and either signed-out or cloud settled.
    if (authResolved && (!user || cloudSettled)) return undefined;
    const id = setTimeout(() => {
      if (!(authResolved && (!user || cloudSettled))) {
        console.warn('Boot escape: forcing app ready after 12s.');
        setAuthResolved(true);
        if (finishingSignIn) setFinishingSignIn(false);
        setCloudSettled(true);
        try { sessionStorage.removeItem(AUTH_REDIRECT_FLAG); } catch {}
      }
    }, 12000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseConfigured, authResolved, user, cloudSettled, finishingSignIn]);

  // Merge cloud save once per signed-in uid. We union the cloud and local blobs
  // per vocab id (and per skill track) so neither side's unique progress is ever
  // lost — see mergeSaves. The merge also reconciles orphaned srsMap ids, fixing
  // stale keys in cloud saves already at v9. We only write + reload when the
  // merge actually adds studied progress (srsSignature change), which keeps a
  // no-op sign-in from bouncing the page in an infinite reload loop.
  const mergedUidRef = useRef(null);
  // Clear-progress epoch tracking for the profile listener below: last epoch
  // seen, and whether we've received at least one snapshot this subscription
  // (so catch-up on mount is never mistaken for a live remote clear).
  const epochPrevRef = useRef(0);
  const epochSeenProfileRef = useRef(false);
  useEffect(() => {
    if (!user) { mergedUidRef.current = null; return; }
    if (mergedUidRef.current === user.uid) return;
    mergedUidRef.current = user.uid;
    setCloudSettled(false);
    const userSaveKey = getUserSaveKey(user.uid);
    // Block saveGame's cloud writes while the cloud load is in flight, so a
    // saveGame() firing from another effect (entitlement refresh, class-cap seed,
    // a study rating landing mid-load) can't upload a half-merged blob. Cleared
    // in `finally`. saveGame still writes localStorage during this window; we
    // re-read that fresh disk right before we persist, so nothing is lost.
    setCloudLoadInProgress(true);
    (async () => {
      try {
        // A brand-new Google account has no cloud save. getDoc of a missing
        // doc is fine; a token/network/permission throw is not — that used to
        // abort the whole merge, skip guest adoption, and show "sync failed"
        // even though there was nothing in the cloud to read. Treat a failed
        // load as empty and still finish first-sign-in locally.
        let cloud = null;
        try {
          cloud = await loadFromCloud(user.uid);
        } catch (err) {
          console.warn('Cloud load failed on sign-in; treating as empty:', err?.code || err);
        }
        if (cloud && !srsMapHasMeaningEvidence(cloud.srsMap)) {
          cloud = { ...stripEmbeddedSideProgress(cloud), srsMap: {} };
        }

        // Read this account's local slate from its OWN scoped key. allowLegacy
        // adopts a pre-scoping save (raw SAVE_KEY) into the user key on first
        // read — the migration path for users whose minimal-UI progress was
        // never scoped. A user studying signed-in before this fix wrote to the
        // GUEST key, so also consider the guest save for first-sign-in adoption.
        let local = loadGame({ key: userSaveKey, allowLegacy: true });
        if (isForeignSave(local, user.uid)) {
          clearSave({ key: userSaveKey, deleteCloud: false });
          local = null;
        }
        // First sign-in adoption: claim the guest slate if it has real meaning
        // study OR first-run onboarding (HSK focus/levels). Ghost SRS keys
        // (Characters-map stamps) used to count as "progress" and skipped the
        // museum strip — 40% Grammar came back.
        let adoptedGuest = false;
        if (!srsMapHasMeaningEvidence(local?.srsMap)) {
          const guestKey = getGuestSaveKey();
          const guest = loadGame({ key: guestKey });
          const guestHasKeepable = srsMapHasMeaningEvidence(guest?.srsMap)
            || (Array.isArray(guest?.hskLevels) && guest.hskLevels.length > 0)
            || [1, 2, 3].includes(Number(guest?.hskFocusLevel));
          if (guestHasKeepable && !isForeignSave(guest, user.uid)) {
            local = guest;
            adoptedGuest = true;
            writeLocalSaveData({ ...guest, ownerUid: user.uid }, { key: userSaveKey });
            clearSave({ key: guestKey, deleteCloud: false });
          }
        }

        // Bind this device's unscoped ledgers to this uid. A brand-new empty
        // account must not inherit the previous occupant's char/grammar/tales
        // stores — and must not re-embed them via merge/saveGame/loadGame.
        const meaningsMet = srsMapHasMeaningEvidence(cloud?.srsMap)
          || srsMapHasMeaningEvidence(local?.srsMap);
        const { wiped: wipedOrphans } = claimDeviceSideStoresForAccount(user.uid, {
          meaningsMet,
          adoptedGuest,
        });
        // Empty first-session accounts must not rehydrate another occupant’s
        // Characters / Grammar / Tales bags from cloud or disk.
        const stripEmptyAccountSides = !meaningsMet;
        if (stripEmptyAccountSides && local) {
          local = stripEmbeddedSideProgress(local);
          writeLocalSaveData(local, { key: userSaveKey });
        }

        // Always union both sides — never a whole-blob winner — but gated by the
        // account's clear-progress epoch: a blob stamped before the last
        // account-wide "clear all progress" (or a cloud tombstone) is dropped,
        // never unioned, so wiped progress can't resurrect through this merge.
        // The effective epoch also folds in whatever the fetched cloud blob
        // carries, covering the window before the profile listener delivers it.
        let { merged, effectiveEpoch, localStale } =
          mergeSavesRespectingEpoch(local, cloud, getCachedProgressEpoch());
        setCachedProgressEpoch(effectiveEpoch);
        if (stripEmptyAccountSides) {
          merged = { ...stripEmbeddedSideProgress(merged), srsMap: {} };
        }
        if (localStale) {
          // This device's local slate predates the account's last clear — wipe
          // ALL its progress keys (streak, drills, tales, Tea House memory too)
          // NOW, so the fresh-disk re-read below can't resurrect any of it.
          try { clearAllProgress(); } catch {}
          local = null;
        }

        // Did the merge bring in studied progress we didn't already have locally?
        // Only then do we need the reload pass. srsSignature ignores metadata, so
        // a metadata-only change takes the no-reload branch below (which still
        // persists it) — that keeps a no-op sign-in from bouncing the page.
        if (srsSignature(merged) !== srsSignature(local)) {
          // Re-read disk NOW (a rating may have landed while the cloud load was in
          // flight) and fold it back in, so the reload can't clobber it. Stamp
          // ownership so the reloaded pass treats it as this account's save.
          const fresh = readLocalSaveData({ key: userSaveKey });
          let finalMerged = fresh ? mergeSaves(fresh, merged) : merged;
          if (stripEmptyAccountSides) finalMerged = stripEmbeddedSideProgress(finalMerged);
          writeLocalSaveData({ ...finalMerged, ownerUid: user.uid }, { key: userSaveKey });
          // A freshly-unioned blob is the richest state this device ever holds —
          // snapshot it (throttled to one per 6h) so it stays recoverable even if
          // a later write or wipe collapses the live copy. Fire-and-forget: the
          // reload below must not wait on IndexedDB.
          takeProgressSnapshot({
            save: finalMerged, scope: userSaveKey, ownerUid: user.uid, reason: 'post-merge',
          }).catch(() => {});
          // Hydrate before reload so the next pass already has glyph marks if
          // loadGame's hydrate runs after; writeLocalSaveData alone is enough for
          // loadGame → normalizeLoadedSaveData → hydrateCharLedgerFromSave.
          try {
            if (!stripEmptyAccountSides && finalMerged.charLedger) {
              import('./charLedger.js').then((m) => m.hydrateCharLedgerFromSave?.(finalMerged, { replace: !adoptedGuest })).catch(() => {});
            }
            if (!stripEmptyAccountSides && finalMerged.meaningOverrides) {
              import('./meaningOverrides.js').then((m) => m.hydrateMeaningOverridesFromSave?.(finalMerged)).catch(() => {});
            }
            if (!stripEmptyAccountSides && finalMerged.sideProgress) {
              import('../utils/progressSideStores.js').then((m) => m.hydrateSideProgress?.(finalMerged.sideProgress, { replace: !adoptedGuest })).catch(() => {});
            }
          } catch { /* */ }
          // If we already reloaded once for this merge, avoid looping: persist and settle.
          try {
            const alreadyReloaded = sessionStorage.getItem(MERGE_RELOAD_FLAG) === '1';
            if (alreadyReloaded) {
              setCloudLoadInProgress(false);
              // Persist the merged result through saveGame so the cloud gets the union too.
              saveGame(finalMerged.srsMap, finalMerged.stats, finalMerged.hskLevels, {
                replaceSrsMap: stripEmptyAccountSides,
                ownerUid: user.uid,
                chatStats: finalMerged.chatStats,
                grammarMap: finalMerged.grammarMap,
                hskGoalHistory: finalMerged.hskGoalHistory,
                ...(finalMerged.hskFocusLevel ? { hskFocusLevel: finalMerged.hskFocusLevel } : {}),
                ...(!stripEmptyAccountSides && finalMerged.charLedger ? { charLedger: finalMerged.charLedger } : {}),
                ...(!stripEmptyAccountSides && finalMerged.meaningOverrides ? { meaningOverrides: finalMerged.meaningOverrides } : {}),
                ...(!stripEmptyAccountSides && finalMerged.sideProgress ? { sideProgress: finalMerged.sideProgress } : {}),
              });
              try {
                if (!stripEmptyAccountSides && finalMerged.charLedger) {
                  import('./charLedger.js').then((m) => m.hydrateCharLedgerFromSave?.(finalMerged, { replace: !adoptedGuest })).catch(() => {});
                }
                if (!stripEmptyAccountSides && finalMerged.meaningOverrides) {
                  import('./meaningOverrides.js').then((m) => m.hydrateMeaningOverridesFromSave?.(finalMerged)).catch(() => {});
                }
                if (!stripEmptyAccountSides && finalMerged.sideProgress) {
                  import('../utils/progressSideStores.js').then((m) => m.hydrateSideProgress?.(finalMerged.sideProgress, { replace: !adoptedGuest })).catch(() => {});
                }
              } catch { /* */ }
              refresh();
              setCloudSettled(true);
              return;
            }
            // First pass: set a guard flag and reload. The next boot will skip reloading again.
            sessionStorage.setItem(MERGE_RELOAD_FLAG, '1');
          } catch { /* storage disabled — just reload */ }
          window.location.reload(); // loadGame() finalizes; next pass pushes merged to cloud
          return;
        }

        // No new studied progress from cloud. Persist the merged result (metadata
        // included) through saveGame, which re-unions srsMap against fresh disk
        // (clobber guard) and — now that the guard is about to clear — syncs the
        // converged union up to the cloud (reconciled ids, extra local words,
        // Yun's facts + goal history from the other device).
        setCloudLoadInProgress(false);
        takeProgressSnapshot({
          save: merged, scope: userSaveKey, ownerUid: user.uid, reason: 'post-merge',
        }).catch(() => {});
        saveGame(merged.srsMap, merged.stats, merged.hskLevels, {
          replaceSrsMap: stripEmptyAccountSides,
          ownerUid: user.uid,
          chatStats: merged.chatStats,
          grammarMap: merged.grammarMap,
          hskGoalHistory: merged.hskGoalHistory,
          ...(merged.hskFocusLevel ? { hskFocusLevel: merged.hskFocusLevel } : {}),
          // Monotonic / unioned metadata — without these the local existing values
          // would win on disk and could clobber cloud mock-exam history or the
          // "first smart training done" flag when SRS signatures match.
          firstSmartTrainingCompleted: merged.firstSmartTrainingCompleted,
          ...(Array.isArray(merged.mockExams) ? { mockExams: merged.mockExams } : {}),
          ...(merged.yunFacts ? { yunFacts: merged.yunFacts } : {}),
          // Characters map marks (manual + drill stamps) — must ride the merge
          // or a second device only sees SRS-derived "learning", never "learned".
          ...(!stripEmptyAccountSides && merged.charLedger ? { charLedger: merged.charLedger } : {}),
          ...(!stripEmptyAccountSides && merged.meaningOverrides ? { meaningOverrides: merged.meaningOverrides } : {}),
          ...(!stripEmptyAccountSides && merged.sideProgress ? { sideProgress: merged.sideProgress } : {}),
        });
        // Apply merged glyph ledger + side progress to this device's localStorage.
        try {
          if (!stripEmptyAccountSides && merged.charLedger) {
            import('./charLedger.js').then((m) => m.hydrateCharLedgerFromSave?.(merged, { replace: !adoptedGuest })).catch(() => {});
          }
          if (!stripEmptyAccountSides && merged.meaningOverrides) {
            import('./meaningOverrides.js').then((m) => m.hydrateMeaningOverridesFromSave?.(merged)).catch(() => {});
          }
          if (!stripEmptyAccountSides && merged.sideProgress) {
            import('../utils/progressSideStores.js').then((m) => m.hydrateSideProgress?.(merged.sideProgress, { replace: !adoptedGuest })).catch(() => {});
          }
        } catch { /* */ }
        refresh();
        setCloudSettled(true);
      } catch (err) {
        // Localhost / Firestore blips used to skip the orphan wipe entirely.
        try {
          const fallbackKey = getUserSaveKey(user.uid);
          const fallback = loadGame({ key: fallbackKey, allowLegacy: true });
          const { wiped } = claimDeviceSideStoresForAccount(user.uid, {
            meaningsMet: srsMapHasMeaningEvidence(fallback?.srsMap),
          });
          if (wiped && fallback) {
            writeLocalSaveData(stripEmbeddedSideProgress(fallback), { key: fallbackKey });
          }
        } catch { /* */ }
        console.warn('Signed-in cloud merge failed:', err?.code || err);
        setAuthError('Signed in, but cloud sync failed. Progress stays local.');
        setCloudSettled(true);
      } finally {
        setCloudLoadInProgress(false);
      }
    })();
  }, [user]);

  // Already-signed-in localhost sessions skip the merge (uid already claimed).
  // Run the same empty-account orphan wipe so a refresh after deploy still
  // clears leaked ledgers / tale unlocks / "Continue learning".
  useEffect(() => {
    if (!user?.uid) return undefined;
    if (firebaseConfigured && !cloudSettled) return undefined;
    const key = getUserSaveKey(user.uid);
    const save = loadGame({ key, allowLegacy: true });
    const { wiped } = claimDeviceSideStoresForAccount(user.uid, {
      meaningsMet: srsMapHasMeaningEvidence(save?.srsMap),
    });
    if (!wiped) return undefined;
    if (save) writeLocalSaveData(stripEmbeddedSideProgress(save), { key });
    refresh();
    return undefined;
  }, [user, cloudSettled]);

  // Full HSK 1–3 bank on boot for funnel counting. Study may still respect the
  // paywall for *which* levels you drill, but Progress denominators and
  // discovered/studiedEver counts must see every in-scope id or they flash low
  // then jump when deferred packs land. Always recount once packs are in.
  useEffect(() => {
    let cancelled = false;
    ensureFullVocab()
      .then(() => {
        if (cancelled) return;
        const next = loadSnapshot();
        setSnapshot((prev) => (
          prev.discoveredCount === next.discoveredCount
          && prev.studiedEverCount === next.studiedEverCount
          && prev.studiedCount === next.studiedCount
          && prev.itemsStudied === next.itemsStudied
          && JSON.stringify(prev.discoveredByHskLevel) === JSON.stringify(next.discoveredByHskLevel)
          && JSON.stringify(prev.studiedByHskLevel) === JSON.stringify(next.studiedByHskLevel)
          && JSON.stringify(prev.masteredByHskLevel) === JSON.stringify(next.masteredByHskLevel)
            ? prev
            : next
        ));
        setVocabReady(true);
      })
      .catch(() => {
        // Fail open: show whatever HSK1-backed counts we already have.
        if (!cancelled) setVocabReady(true);
      });
    return () => { cancelled = true; };
  }, []);

  // Keep the cached Pro entitlement in sync with the signed-in user's Firestore
  // access profile (the record the Stripe webhook + trial logic write). A live
  // listener means a post-checkout upgrade unlocks the UI the moment the webhook
  // lands — no polling, no manual refresh. No-op while the paywall is dormant
  // (the default), so a stock build makes zero Firestore/Stripe calls.
  useEffect(() => {
    // Dormant paywall or a guest: nothing to seed or wait for, so the entitlement
    // verdict is "ready" immediately (a guest evaluates Pro gates at once — a
    // guest tapping a Pro feature should get the trial prompt without delay).
    if (!paywallEnabled() || !user) { setEntitlementReady(true); return undefined; }
    // Signed in: hold the verdict until the trial profile is seeded and read.
    setEntitlementReady(false);
    let cancelled = false;
    let unsub = () => {};
    (async () => {
      // Server seeds the profile + 7-day trial (Admin SDK, under rules the client
      // can't forge). Await it BEFORE subscribing so the listener's first read
      // already reflects the trial — otherwise it would fire with an empty
      // profile (pro:false) and the gate would flash the paywall for a brand-new
      // trial user. bootstrapAccount() swallows its own errors (returns null), so
      // this never rejects; if the profile already exists it's a cheap no-op.
      await bootstrapAccount();
      if (cancelled) return;
      // Pass `user` so the owner account is forced Pro (isAdmin) inside the listener.
      unsub = subscribeEntitlement(user.uid, (plan) => {
        setEntitlementReady(true); // first live profile settled → gates may evaluate
        refresh();
        // Becoming Pro (trial started or subscription active) clears any open gate.
        if (plan?.pro) { setPaywallFor(null); setUpgradeError(null); }
      }, user);
    })();
    return () => { cancelled = true; unsub(); };
  }, [user]);

  // Curriculum soft-cap: steer an enrolled student's study toward their class's
  // pinned HSK level, as an OVERRIDABLE default. We live-subscribe to the user's
  // profile (the doc JoinClass mirrors `enrolledClass` onto) and stash the class
  // level locally so loadSnapshot + the banner can read it synchronously — no
  // extra fetch on the study hot path. When the student is newly steered to a
  // pinned level they aren't already on and haven't overridden, we seed their
  // saved levels to it and refresh; the Settings HSK toggles remain free (the
  // override). Signed out → reset, so a shared device never inherits a class cap.
  // See classCap.js. Consumer / non-enrolled users get hskLevel==null → no-op.
  useEffect(() => {
    if (!user) { resetClassCap(); return undefined; }
    // Baseline for the clear-progress epoch: the FIRST profile snapshot after
    // (re)subscribing is catch-up, not an event — only a bump seen mid-session
    // means "another device just cleared this account" and triggers the wipe.
    epochSeenProfileRef.current = false;
    const unsub = onUserProfile(user.uid, (profile) => {
      // ── Account-wide clear-progress fence ──────────────────────────────────
      // The users/{uid} profile carries progressEpoch (server-only, bumped by
      // each "clear all progress"). Cache it so every saveGame stamp and merge
      // gate sees the truth; on a LIVE bump, wipe this device's local progress
      // immediately — the epoch gates ensure nothing here can re-upload first.
      const epoch = Number(profile?.progressEpoch) || 0;
      const prev = epochPrevRef.current;
      setCachedProgressEpoch(epoch);
      const isLiveBump = epochSeenProfileRef.current && epoch > prev;
      epochSeenProfileRef.current = true;
      epochPrevRef.current = epoch;
      if (isLiveBump) {
        try { clearAllProgress(); } catch {}
        refresh();
        return; // freshly wiped — skip class-cap seeding on this stale snapshot
      }
      const seed = applyClassLevel(profile?.enrolledClass || null);
      if (seed) {
        const save = loadGame() || { srsMap: {}, stats: undefined, hskLevels: null };
        const level = profile.enrolledClass.hskLevel;
        const current = Array.isArray(save.hskLevels) ? save.hskLevels : [];
        // Only write when it actually changes the selection (avoids a churn loop
        // and a redundant cloud sync when they're already on the class level).
        if (!(current.length === 1 && current[0] === level)) {
          saveGame(save.srsMap, save.stats, [level]);
          refresh();
        }
      }
    });
    return unsub;
  }, [user]);

  useEffect(() => {
    let params;
    try { params = new URLSearchParams(window.location.search); } catch { return; }
    // Backend B redirects back with ?billing=success|cancelled|portal. The live
    // entitlement listener above does the actual unlock; here we just clean the
    // URL so a reload/share doesn't re-show the param.
    if (!params.get('billing') && !params.get('checkout')) return;
    params.delete('billing');
    params.delete('checkout');
    const qs = params.toString();
    try { window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : '')); } catch {}
  }, []);

  const handleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const cred = await signInWithGoogle();
      // Popup path resolves here with a credential → queue the welcome toast, then
      // onAuthChange fires and the merge effect runs (which may reload — the toast
      // rides the sessionStorage hand-off across it). The redirect fallback
      // navigates away instead and is greeted by the redirect-return effect.
      const u = cred?.user;
      if (u) {
        const name = u.displayName || u.email || 'your account';
        try { sessionStorage.setItem(TOAST_PENDING_KEY, `Signed in as ${name} — syncing your progress.`); } catch {}
      }
    } catch (e) {
      const msg = friendlyAuthError(e); // null = benign (user closed popup)
      if (msg) setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  // Sign out now asks first. The weak spot was signing out immediately and
  // silently: it could destroy unsynced progress and gave zero feedback. We open
  // a confirmation (danger variant when a cloud push is still in flight or failed)
  // and only wipe on explicit confirm.
  const handleSignOut = () => {
    const risky = !cloudSettled || isCloudSyncRisky();
    setSignOutPrompt({ risky });
  };

  // Confirmed sign-out is a full local reset, not just a Firebase token drop.
  // Signed-in progress is already mirrored to the cloud (saveGame auto-syncs and
  // signing back in re-merges it), so wiping the device-global save + auxiliary
  // keys is what stops the previous account's "words learnt" from lingering and
  // stops a different Google account from inheriting stale local progress. We
  // (a) preserve the onboarded flag so the wiped guest slate can't bounce a
  // returning user back into the intro, (b) hand a confirmation toast across the
  // reload, then (c) reload to reset every derived bit of in-memory state.
  const confirmSignOut = async () => {
    const risky = !!signOutPrompt?.risky;
    setSignOutPrompt(null);
    setAuthError(null);
    // Never re-trigger onboarding: a user with a real account is not a first-run
    // user, but clearOnSignOut wipes the levels/progress that computeNeedsOnboarding
    // reads, so pin the flag explicitly before the wipe.
    try { localStorage.setItem(ONBOARDED_KEY, '1'); } catch {}
    // Sign-out wipes this device's local progress, so capture a snapshot first
    // (forced — this is one of the moments the live copy disappears). Awaited so
    // it lands before clearOnSignOut; IndexedDB is untouched by that wipe.
    if (user?.uid) {
      const saveKey = getUserSaveKey(user.uid);
      try {
        await takeProgressSnapshot({
          save: readLocalSaveData({ key: saveKey }),
          scope: saveKey,
          ownerUid: user.uid,
          reason: 'pre-sign-out',
          force: true,
        });
      } catch { /* never block sign-out */ }
    }
    try {
      sessionStorage.setItem(
        TOAST_PENDING_KEY,
        risky ? 'Signed out.' : 'Signed out — your progress is safe in your Google account.',
      );
    } catch {}
    try { await signOutUser(); } catch { /* sign out is best-effort */ }
    clearOnSignOut();
    // The next account must not inherit this one's clear-progress epoch (its
    // own profile listener re-seeds the cache). Reload resets it anyway; this
    // just keeps the invariant explicit.
    resetCachedProgressEpoch();
    window.location.reload();
  };
  const [needsOnboarding, setNeedsOnboarding] = useState(computeNeedsOnboarding);
  // Re-evaluate once the signed-in cloud merge settles. At mount `loadGame()`
  // reads the guest scope (auth hasn't resolved yet), so a returning signed-in
  // user whose progress lives under their user-scoped key initializes as
  // needsOnboarding=true. After the merge adopts/loads their real save we must
  // recompute against the now-correct scope, or they'd be shown the intro again.
  // Only ever flips onboarding OFF (never re-triggers it mid-session).
  useEffect(() => {
    if (!cloudSettled) return;
    if (needsOnboarding && !computeNeedsOnboarding()) setNeedsOnboarding(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudSettled]);

  // After cloud settle: push any device-local progress that predates cloud
  // embedding (Characters marks + side stores) so the PC with the real data
  // uploads without needing a new study session.
  useEffect(() => {
    if (!cloudSettled || !user) return;
    try {
      const save = loadGame();
      const meta = {};
      let needsPush = false;

      const raw = localStorage.getItem('hanzi_char_ledger');
      if (raw) {
        const led = JSON.parse(raw);
        const localN = Object.keys(led?.chars || {}).length;
        const cloudN = Object.keys(save?.charLedger?.chars || {}).length;
        if (localN > 0 && localN > cloudN) {
          meta.charLedger = led;
          needsPush = true;
        }
      }

      try {
        const rawMo = localStorage.getItem('hanzi_meaning_overrides');
        if (rawMo) {
          const led = JSON.parse(rawMo);
          const localN = Object.keys(led?.meanings || {}).length;
          const cloudN = Object.keys(save?.meaningOverrides?.meanings || {}).length;
          if (localN > 0 && localN > cloudN) {
            meta.meaningOverrides = led;
            needsPush = true;
          }
        }
      } catch { /* */ }

      // Side stores (phonetics, blooms, belts, path, tales, …).
      import('../utils/progressSideStores.js').then((m) => {
        try {
          const bag = m.collectSideProgress?.() || {};
          if (!m.sideProgressHasData?.(bag)) {
            if (needsPush) {
              saveGame(save?.srsMap || {}, save?.stats, save?.hskLevels, {
                ...meta,
                ...(save?.yunFacts ? { yunFacts: save.yunFacts } : {}),
                ...(Array.isArray(save?.mockExams) ? { mockExams: save.mockExams } : {}),
              });
            }
            return;
          }
          const cloudBag = save?.sideProgress || {};
          // Push when local has fields cloud is missing, or any richer scalar count.
          const localKeys = Object.keys(bag).length;
          const cloudKeys = Object.keys(cloudBag).length;
          if (localKeys > cloudKeys || !m.sideProgressHasData(cloudBag)) {
            meta.sideProgress = m.mergeSideProgress?.(cloudBag, bag) || bag;
            needsPush = true;
          }
          if (needsPush) {
            saveGame(save?.srsMap || {}, save?.stats, save?.hskLevels, {
              ...meta,
              ...(save?.yunFacts ? { yunFacts: save.yunFacts } : {}),
              ...(Array.isArray(save?.mockExams) ? { mockExams: save.mockExams } : {}),
            });
          }
        } catch { /* ignore */ }
      }).catch(() => {
        if (needsPush) {
          try {
            saveGame(save?.srsMap || {}, save?.stats, save?.hskLevels, {
              ...meta,
              ...(save?.yunFacts ? { yunFacts: save.yunFacts } : {}),
              ...(Array.isArray(save?.mockExams) ? { mockExams: save.mockExams } : {}),
            });
          } catch { /* ignore */ }
        }
      });
    } catch { /* ignore */ }
  }, [cloudSettled, user]);

  // Reload the snapshot and, in the same pass, detect any tales that just
  // crossed the unlock threshold (study sessions feed this). collectNewlyUnlocked
  // is idempotent — it only ever returns a given story once — so calling it on
  // every refresh is safe and keeps the badge/card current.
  const releaseTales = (srsMap) => {
    const freshTales = collectNewlyUnlocked(srsMap);
    if (freshTales.length) {
      setUnseenTales(getUnseenUnlocked());
      logTaleUnlocks(freshTales);          // mirror the unlock into the Today log
    }
    return freshTales;
  };
  // Session Results runs the same release pass the moment a sitting ends (a
  // first session's micro-tale would otherwise only release back on Today) and
  // can open the named tale. See taleResultsNotice.js.
  const resultsTaleApi = {
    releaseTales: () => releaseTales(loadSnapshot().srsMap),
    openTale: (id) => { setPendingTaleId(id); setTab('tales'); },
  };
  const refresh = () => {
    // An explicit onboarding focus advances at the same 90%-learned threshold,
    // but it stays a single active study band. This lets an HSK-2 starter begin
    // honestly without pretending HSK 1 is learned. Existing learners retain
    // the historic grow-only multi-level behaviour below.
    if (getClassLevel() == null) {
      const save = loadGame();
      if (save) {
        if ([1, 2, 3].includes(Number(save.hskFocusLevel))) {
          const focus = currentHskTarget(save.srsMap, save.hskFocusLevel);
          const current = Array.isArray(save.hskLevels) ? save.hskLevels : [];
          if (focus !== save.hskFocusLevel || current.length !== 1 || current[0] !== focus) {
            saveGame(save.srsMap, save.stats, [focus], { hskFocusLevel: focus });
          }
        } else {
          const current = (Array.isArray(save.hskLevels) ? save.hskLevels : [1])
            .slice().sort((a, b) => a - b);
          const next = nextUnlockedHskLevels(current, save.srsMap); // ascending
          const changed = next.length !== current.length || next.some((l, i) => l !== current[i]);
          if (changed) saveGame(save.srsMap, save.stats, next);
        }
      }
    }
    const snap = loadSnapshot();
    setSnapshot(snap);
    releaseTales(snap.srsMap);
    // Same idempotent pass for drills earned on the items-studied ladder and for
    // study-streak milestones — both log themselves into the notification feed.
    // The studied-word Set holds back data-gated drills (e.g. Numbers & time
    // before its digit words are studied) so they announce only once truly ready.
    collectNewlyUnlockedDrills(snap.itemsStudied, {
      studiedSet: buildStudiedIdSet(snap.srsMap),
      srsMap: snap.srsMap,
      hskLevels: snap.hsk || [1, 2, 3],
    });
    // Major developments also get an in-person ping from Yun (queued for the next
    // Tea House visit), not just a Today card: streak milestones and HSK mastery.
    const streakHit = collectStreakMilestone(snap.streak?.count || 0);
    if (streakHit) noteStreakMilestone(streakHit);
    const beatenNow = collectHskBeaten(snap.hskBeaten);
    if (beatenNow.length) noteHskBeaten(beatenNow);
    // Nudge the learner to re-read a finished tale that's gone stale (spaced
    // repetition for whole-passage comprehension). At most one per pass.
    collectRustyReads();
    setNotifLog(getNotificationLog());
    return snap;
  };

  // Daily-rank celebration: capture the rank index when a session starts, and
  // when it ends show a one-shot overlay if the day's rank climbed (see
  // RankUpCelebration). The goal tier (鳄鱼) is the headline "you did it" moment.
  const sessionStartRankRef = useRef(-1);
  // Daily word count when the session began. On exit, if it grew, at least one
  // card was rated → count today toward the study streak (updateStreak is
  // idempotent within a day). Without this the minimal UI never bumped the streak.
  const sessionStartWordsRef = useRef(0);
  const [celebrate, setCelebrate] = useState(null); // { tier, crossedGoal } | null — session end only
  const [rankToast, setRankToast] = useState(null); // { tier, crossedGoal } | null — mid-drill quiet notice
  // Always baseline from LIVE daily progress — not React snapshot.daily.
  // A stale snapshot (index -1 / old count) made short sessions re-fire 龙
  // celebrations when the real day-count was already high from earlier.
  const beginSessionRankWatch = () => {
    const count = getDailyWordProgress().count || 0;
    const live = getDailyTier(count, getDailyGoal());
    sessionStartRankRef.current = live.index;
    sessionStartWordsRef.current = count;
  };
  // Mark today on the streak if the just-ended session rated at least one card.
  // Call before refresh() so the reloaded snapshot shows the updated streak.
  const commitStreakIfActive = () => {
    if (getDailyWordProgress().count > sessionStartWordsRef.current) updateStreak();
  };
  const finishSessionRankWatch = (snap) => {
    const before = sessionStartRankRef.current;
    const wordsNow = getDailyWordProgress().count || 0;
    // No successful cards this sitting → never celebrate (avoids phantom climbs).
    if (wordsNow <= sessionStartWordsRef.current) return;
    const t = snap.daily?.tier || getDailyTier(wordsNow, getDailyGoal());
    if (t && t.current && t.index > before) {
      // Session already over — full celebration is fine (not blocking a drill).
      setCelebrate({ tier: t.current, crossedGoal: before < GATE_INDEX && t.index >= GATE_INDEX });
      noteRankProgress(t.index);
      sessionStartRankRef.current = t.index;
    }
  };
  // Mid-session climb: quiet side toast only — never steal focus from the card.
  // Advances sessionStartRankRef so finishSessionRankWatch won't re-fire the same climb.
  const handleRankClimb = useCallback((payload) => {
    if (!payload?.tier || !Number.isFinite(payload.index)) return;
    if (payload.index <= sessionStartRankRef.current) return;
    setRankToast({
      tier: payload.tier,
      crossedGoal: !!payload.crossedGoal,
    });
    noteRankProgress(payload.index);
    sessionStartRankRef.current = Math.max(sessionStartRankRef.current, payload.index);
  }, []);

  // Seed the announced baseline once on mount so returning users aren't shown a
  // flood of cards for tales that were already unlocked before this shipped.
  useEffect(() => {
    const snap = loadSnapshot();
    seedUnlockedBaseline(snap.srsMap);
    seedTaleReadBaseline();   // stamp already-read tales so they age into re-read nudges, not all at once
    const studiedSet = buildStudiedIdSet(snap.srsMap);
    const hskLevels = snap.hsk || [1, 2, 3];
    seedDrillBaseline(snap.itemsStudied, studiedSet, snap.srsMap, hskLevels);
    seedStreakBaseline(snap.streak?.count || 0);
    seedHskBaseline(snap.hskBeaten);
    // Backfill already-earned drills as read entries so the Today notifications
    // box is never empty, then surface them.
    seedNotificationLogIfEmpty(snap.itemsStudied, studiedSet, snap.srsMap, hskLevels);
    // Surface a re-read nudge on open too — a learner returning after a long
    // break is exactly who should see "this tale has gone rusty".
    collectRustyReads();
    setNotifLog(getNotificationLog());
  }, []);

  // First-run welcome: a learner who hasn't studied a single card yet gets one
  // warm nudge to take their first round. This is DEFERRED until we truly know the
  // studied state — auth resolved, and for a signed-in user the cloud merge has
  // settled — because a returning user on a fresh device reads 0 studied locally
  // until their cloud save lands, and greeting them as brand-new would be wrong.
  // A guest (no user) needs no cloud wait. collectWelcome is announced-once and
  // baselines an already-studying learner silently, so running it here at most
  // once (welcomeSeededRef) can neither re-fire nor surface retroactively.
  const welcomeSeededRef = useRef(false);
  useEffect(() => {
    if (welcomeSeededRef.current) return;
    if (!authResolved || (user && !cloudSettled)) return; // wait for the real state
    welcomeSeededRef.current = true;
    const snap = loadSnapshot();
    collectWelcome({ hasStudied: snap.itemsStudied > 0 });
    setNotifLog(getNotificationLog());
  }, [authResolved, user, cloudSettled]);

  useEffect(() => {
    const refresh = () => setSnapshot(loadSnapshot());
    window.addEventListener('storage', refresh);
    // Same-tab saves (markKnownMeaning, Study grades, …) — storage events only
    // fire across tabs, so listen for our explicit local-save ping too.
    window.addEventListener(LOCAL_SAVE_UPDATED_EVENT, refresh);
    // Manual Meanings marks feed discovery / shelf — refresh Today/Stats.
    window.addEventListener('hanzi-meaning-overrides-updated', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener(LOCAL_SAVE_UPDATED_EVENT, refresh);
      window.removeEventListener('hanzi-meaning-overrides-updated', refresh);
    };
  }, []);

  // Owner allow-list — gates the admin-only Teacher mode / Admin panel
  // (src/minimal/admin.js), skips the Tea House *study* gate (HSK 1 complete),
  // and backs the owner-is-Pro plan cache (subscribeEntitlement forces ownerPlan,
  // since the owner's Firestore doc isn't marked paid). The explicit !admin
  // guards on the Pro gates below are belt-and-suspenders over that cache so a
  // listener timing edge can't wall the operator off.
  const admin = isAdmin(user);

  // Suppress Pro gates while a signed-in user's entitlement is still resolving,
  // so a just-created trial user never sees a paywall flash before their trial
  // profile lands (the dominant new-user case is trialing → fully entitled). The
  // listener flips `entitlementReady` within a second and any real gate applies
  // then. Guests / dormant paywall have entitlementReady=true, so this is false.
  const proGatePending = paywallEnabled() && !!user && !entitlementReady;

  // Tales stays fully locked (its own lock screen, like Tea House) until the
  // FIRST story is released — a beginner has nothing readable yet, so the grid of
  // all-locked cards is just a tease. getReleasedIds() is localStorage-backed and
  // grows as study crosses each tale's threshold; refresh() re-renders us when the
  // first one lands. Unlike the Tea House study gate, admin does NOT bypass this:
  // the lock is a pure progress gate (no paywall to skip), and the owner should
  // see the same real state everyone else does — a released tale unlocks it.
  const talesUnlocked = getReleasedIds().length > 0;

  // Tab navigation. Opening Tales acknowledges every pending unlock — clears the
  // nav badge.
  const setTab = (requested, { allowHidden = false } = {}) => {
    // Flag-hidden sections (Sounds) redirect — stale lens memory, notifications,
    // path launches — unless opened through their explicit palette entry.
    const t = resolveTab(requested, { allowHidden });
    // Tea House study gate comes FIRST, for everyone (free and Pro): a beginner
    // shouldn't be dropped into open conversation before they've got HSK 1 to
    // lean on. When still study-locked we let the tab open and render the lock
    // screen (below) — only once HSK 1 is done does the Pro paywall apply.
    if (t === 'teahouse' && !admin && snapshot.hsk1Complete && !proGatePending && isLocked('teahouse')) { setPaywallFor('teahouse'); return; }
    if (t === 'tales') {
      setHighlightTales(unseenTales);   // snapshot before the badge is cleared
      markTalesSeen();
      setUnseenTales([]);
    }
    if (KNOWLEDGE_TAB_KEYS.includes(t)) setLastKnowledgeTab(t);
    if (PRACTICE_TAB_KEYS.includes(t)) setLastPracticeTab(t);
    // Directional page transition: enter from the side of the tab order we're
    // moving away from. Only meaningful when both tabs are known nav tabs and
    // it's an actual change; otherwise fall back to the plain fade-up.
    const from = TAB_INDEX[tab];
    const to = TAB_INDEX[t];
    if (from != null && to != null && to !== from) {
      setPageDir(to > from ? 'right' : 'left');
    } else {
      setPageDir('');
    }
    setTabRaw(t);
  };

  // Open a notification: mark it read, then jump to the unlocked item wherever it
  // lives. Drills open the picker (handled inside Home, which owns that state);
  // here we only handle cross-tab targets (tales) and the read bookkeeping.
  const openNotification = (note) => {
    markNotificationRead(note.key);
    setNotifLog(getNotificationLog());
    if (note.nav?.type === 'tale') {
      setHighlightTales([note.nav.id]);
      markTalesSeen();
      setUnseenTales([]);
      setTabRaw('tales');
    } else if (note.nav?.type === 'tones') {
      // Tone Gym milestone pings (logToneGymMilestone) jump back into the gym.
      goToneGym();
    } else if (note.nav?.type === 'characters') {
      setTab('characters');
    } else if (note.nav?.type === 'sounds') {
      // Ear milestones point at Sounds; while that section is hidden the ear
      // work itself lives in Tone gym, so open that instead.
      if (SHOW_SOUNDS_SECTION) setTab('sounds');
      else goToneGym();
    } else if (note.nav?.type === 'tab') {
      setTab(note.nav.id);
    }
  };
  const markAllNotificationsReadNow = () => {
    markAllNotificationsRead();
    setNotifLog(getNotificationLog());
  };

  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  // ── Telemetry ──────────────────────────────────────────────────────────
  // Install global crash handlers + log app open once. Per-screen tab_view
  // and paywall_view fire from their own effects below; study_session_end /
  // tale_complete / teahouse_turn fire at their event sites. All best-effort
  // and anonymous-friendly (see firebase.js / firestore.rules).
  useEffect(() => {
    installCrashReporting();
    logEvent('app_open', { desktop: isDesktop });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mobile More sheet is a dialog. Escape closes it; capture so a later
  // shell handler can't treat it as "go home" and leave the sheet up.
  useEffect(() => {
    if (!moreOpen) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setMoreOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [moreOpen]);
  useEffect(() => { logEvent('tab_view', { tab }); }, [tab]);
  useEffect(() => { if (paywallFor) logEvent('paywall_view', { feature: paywallFor }); }, [paywallFor]);

  // Global ⌘K / Ctrl+K — opens command palette (desktop only). Skip while
  // onboarding is up: the palette isn't rendered there, so toggling its state
  // would leave it flagged open and it would appear pre-opened on the first
  // Home render once onboarding finishes.
  useEffect(() => {
    if (!isDesktop || needsOnboarding) return;
    const onKey = (e) => {
      const meta = e.metaKey || e.ctrlKey;
      if (meta && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setPaletteOpen(o => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDesktop, needsOnboarding]);

  // Load the drill surface first, then crossfade the current screen into the
  // intro. The screen the learner pressed stays up until both frames exist,
  // so the fade is one move instead of a fade-out, a gap, and a fade-in.
  const beginHandoff = (loader, commit) => {
    const seq = ++handoffSeq.current;
    loader().then(() => {
      if (handoffSeq.current !== seq) return;
      let reduce = false;
      try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* */ }
      const apply = () => {
        commit();
        setDrillIn(true);
      };
      if (reduce || typeof document.startViewTransition !== 'function') {
        apply();
        return;
      }
      document.startViewTransition(() => {
        flushSync(apply);
      });
    }).catch(() => {
      if (handoffSeq.current !== seq) return;
      commit();
    });
  };
  useEffect(() => () => { handoffSeq.current += 1; }, []);

  const goStudy = (skill = null, opts = {}) => {
    // While the one-time Overview is showing, block any accidental study launch.
    if (showOverview || justOnboarded) return false;
    // Drop the launcher's focus ring so it can't flash as a full-width tint
    // bar on the first session frame (Take today's path is a 100% .mn-cta).
    try { document.activeElement?.blur?.(); } catch { /* */ }
    if (opts.refreshOnly) {
      const liveRefresh = refreshIdsInLevels(
        snapshot.srsMap || {},
        allowedHskLevels(snapshot.hsk || [1, 2, 3]),
      );
      if (liveRefresh.length === 0) {
        showToast('Nothing to refresh right now.');
        return false;
      }
    }
    const drillId = opts.drill || opts.focusDrill || null;
    if (drillId) {
      const drill = getDrill(drillId);
      // Shared with Today's path: it never offers a step this would refuse.
      const pathStepKey = opts.pathStepKey || opts.pathKey || null;
      if (pathStepKey && !opts.pathSettled && studyGatesPending(drillId)) {
        // Gates still loading: settle them first so the answer below is real.
        warmDrillContentGates().then(() => goStudy(skill, { ...opts, pathSettled: true }));
        return true;
      }
      if (!canStartStudyDrill(drillId, snapshot.srsMap, snapshot.hsk || [1, 2, 3])) {
        if (pathStepKey) {
          // A path step that can't start is never a toast: run its startable
          // replacement (or Smart Mix) instead. Picker taps keep the toast.
          const live = resolveStartablePathStep(pathStepKey, { snapshot });
          if (live && live.key !== pathStepKey) {
            if (live.launch?.kind === 'study') {
              return goStudy(null, { ...(live.launch.opts || {}), pathKey: live.key, pathSettled: true });
            }
            if (live.launch?.kind === 'daily') return goStudy();
            launchPathStep(live);
            return true;
          }
          return goStudy();
        }
        showToast(drill?.readyHint || 'Study a few more meanings this drill can use first.');
        return false;
      }
    }
    beginHandoff(() => Promise.all([loadStudy(), ensureFullVocab()]), () => {
      setToneGym(false);
      setNotebookCopy(false);
      setNotebookFocusStatuses(null);
      setBlooming(false);
      setMockExam(false);
      beginSessionRankWatch();
      setFocusSkill(skill);
      setFocusDrill(drillId);
      setStudyRuleId(drillId === 'grammar' ? (opts.ruleId || null) : null);
      setWeakOnly(!!opts.weakOnly);
      setRefreshOnly(!!opts.refreshOnly);
      setStudyWordId(opts.wordId || null);
      setStudyWordHanzi(opts.wordHanzi || opts.hanzi || null);
      setStudyPathKeyOverride(opts.pathKey || null);
      setWordPractice(opts.pathKey === PATH_VOCAB_MORE || !!opts.wordPractice);
      setExtraSmartMix(!!opts.extraSmartMix);
      setStartEndless(!!opts.endless);
      setPostPathExtra(!!opts.postPathExtra);
      setReviewLearning(!!opts.reviewLearning);
      setStudySessionComplete(false);
      setStudying(true);
    });
    return true;
  };

  const clearDailyRun = () => {
    dailyRunRef.current = null;
    setDailyRun(null);
  };

  /** Launch the current phase of a daily run (study or tones). */
  const launchDailyPhase = (run) => {
    const phase = currentPhase(run);
    if (!phase) { clearDailyRun(); return; }
    if (phase.kind === 'tones') {
      goToneGym(phase.opts || {});
      return;
    }
    goStudy(null, phase.opts || {});
  };

  /** Primary Today CTA resumes the first unfinished item in the fixed checklist. */
  const startDailySession = () => {
    clearDailyRun();
    const next = firstOpenTodayPathStep({ snapshot, pathDone: getPathDone() });
    // Smart Mix is the only row whose launch delegates back to this CTA.
    if (!next) {
      goStudy(null, { endless: true, postPathExtra: true });
      return;
    }
    if (next.launch?.kind === 'daily') {
      goStudy();
      return;
    }
    launchPathStep(next);
  };

  /**
   * After a phase ends: tick path, advance daily run. Returns true if another
   * phase was launched (caller should skip normal "back to Home" teardown).
   * Incomplete sittings (under the path bar) clear the daily run and return home —
   * they must not skip ahead to ear / later phases.
   */
  const advanceDailyOrDone = ({ answered = true, pathKeyOverride = null } = {}) => {
    const run = dailyRunRef.current;
    if (!run) return false;
    if (!answered) {
      clearDailyRun();
      return false;
    }
    const phase = currentPhase(run);
    if (pathKeyOverride || phase?.pathKey) {
      try { markPathStepDone(pathKeyOverride || phase.pathKey); } catch { /* */ }
    }
    const next = advanceRun(run);
    if (!next) {
      clearDailyRun();
      return false;
    }
    dailyRunRef.current = next;
    setDailyRun(next);
    launchDailyPhase(next);
    return true;
  };

  const exitStudy = (result = {}) => {
    bumpHomeDrillShelfSeed();
    const answered = Math.max(0, getDailyWordProgress().count - sessionStartWordsRef.current);
    const pathKind = focusDrill ? 'drill' : refreshOnly ? 'refresh' : 'mix';
    const pathEarned = result.completed === true || studySessionComplete;
    const wasDaily = !!dailyRunRef.current;
    logEvent('study_session_end', {
      words: answered,
      focusSkill: focusSkill || null, focusDrill: focusDrill || null, weakOnly, refreshOnly,
      daily: wasDaily,
      pathEarned,
    });
    // First-run: after the initial Meet sitting ends, show the overview once.
    // Daily multi-phase: "Back to Today" / Esc leave home — tick the phase if
    // earned, but do NOT auto-launch Tone Gym / the next phase. Path chaining
    // is only for the Results "Continue · …" CTA (continuePathFromStudy).
    if (wasDaily) {
      if (pathEarned) {
        const phase = currentPhase(dailyRunRef.current);
        if (phase?.pathKey) {
          try { markPathStepDone(phase.pathKey); } catch { /* */ }
        }
      }
      clearDailyRun();
      setStudying(false); setFocusSkill(null); setFocusDrill(null); setStudyRuleId(null); setWeakOnly(false); setRefreshOnly(false); setStudyWordId(null); setStudyWordHanzi(null); setStudyPathKeyOverride(null); setWordPractice(false); setExtraSmartMix(false); setStartEndless(false); setPostPathExtra(false); setReviewLearning(false);
      commitStreakIfActive();
      finishSessionRankWatch(refresh());
      return;
    }
    // Tick Today's path only after this exact session reaches Results. This works
    // for legitimate short drills and cannot be fooled by successful-card totals.
    if (pathEarned) {
      const primary = studyPathKeyOverride || pathKeyForStudySession({
        refreshOnly, focusDrill, weakOnly, wordId: studyWordId, focusSkill,
      });
      if (primary) markPathStepDone(primary);
      for (const k of extraPathKeysForStudySession({ focusDrill })) {
        markPathStepDone(k);
      }
    }
    setStudying(false); setFocusSkill(null); setFocusDrill(null); setStudyRuleId(null); setWeakOnly(false); setRefreshOnly(false); setStudyWordId(null); setStudyWordHanzi(null); setStudyPathKeyOverride(null); setWordPractice(false); setExtraSmartMix(false); setStartEndless(false); setPostPathExtra(false); setReviewLearning(false); setStudySessionComplete(false);
    commitStreakIfActive(); finishSessionRankWatch(refresh());
  };
  // "Study again" from the session-complete screen. Study freezes its pool from
  // the snapshot at mount, so a genuinely fresh round means (a) re-read the save
  // — the just-finished grades are already persisted, so loadSnapshot() now
  // reflects the new due dates — and (b) force Study to remount by bumping the
  // key it's rendered with. We keep the SAME session params (focusSkill / weak /
  // refresh / drill / wordId), so it repeats the same kind of session with fresh
  // data. We deliberately don't run exitStudy's teardown: the streak/rank commit
  // and the rank-up celebration fire once, on the eventual Done, over the whole
  // sitting (sessionStartWordsRef/RankRef stay at the original start).
  const goStudyAgain = () => {
    setSnapshot(loadSnapshot());
    setStudySessionComplete(false);
    setStudyRunId(id => id + 1);
  };
  const goBloom = (seed = null) => {
    if (!user) { setPaywallFor('bloom'); return false; }
    // Owner always has access (like teahouse) — belt-and-suspenders over the
    // forced-Pro plan cache so a listener timing edge can't wall the operator off.
    if (!admin && !proGatePending && isLocked('bloom')) { setPaywallFor('bloom'); return false; }
    beginHandoff(loadSentenceBloom, () => {
      setToneGym(false);
      setNotebookCopy(false);
      setStudying(false);
      setMockExam(false);
      beginSessionRankWatch();
      setBloomSeed(seed && seed.id ? seed : null);
      setBlooming(true);
    });
    return true;
  };
  // Tone Gym is a standalone ear-training flow (like Bloom) with no SRS identity,
  // so it needs no rank/streak bookkeeping — just swap the body in and out. An
  // optional `focus` element (from the Sound Map or a Home reinforce row) pins the
  // session to that tone/contrast/pattern; it's cleared on exit.
  const goToneGym = (opts = {}) => {
    const focus = opts.focus || null;
    beginHandoff(loadToneGym, () => {
      setStudying(false); setBlooming(false); setMockExam(false); setNotebookCopy(false);
      setToneFocus(focus);
      setToneGym(true);
    });
    // Any entry into focused training spends the reinforce suggestion (not only Home path).
    if (focus) {
      try {
        import('./phoneticsLedger.js').then((p) => p.consumeSuggestion?.(focus)).catch(() => {});
      } catch { /* */ }
    }
    return true;
  };
  const goNotebookCopy = (opts = {}) => {
    // Handwriting is Learning-only: copy glyphs you're already training, never
    // discovery of unknown/exposed forms. Callers may still override, but default
    // is always Learning.
    const focus = Array.isArray(opts.focusStatuses) && opts.focusStatuses.length
      ? opts.focusStatuses
      : ['learning'];
    beginHandoff(loadNotebookCopy, () => {
      setStudying(false); setBlooming(false); setToneGym(false); setMockExam(false);
      setToneFocus(null);
      setNotebookFocusStatuses(focus);
      setNotebookCopy(true);
    });
    return true;
  };
  const exitNotebookCopy = () => {
    bumpHomeDrillShelfSeed();
    // Handwriting is off Today's path (pen & paper not always available) — do
    // not tick characters-today; that step is Next characters only.
    setNotebookCopy(false);
    setNotebookFocusStatuses(null);
    try { refresh(); } catch { /* */ }
  };
  // Tone Gym path ticks live in ToneGym itself (full round only). Leaving early
  // must not cross out tone-gym / reinforce on Today's path.
  const exitToneGym = (result = {}) => {
    bumpHomeDrillShelfSeed();
    const completed = !!result?.completed;
    try {
      import('./phoneticsLedger.js').then((p) => {
        import('./notifications.js').then((n) => {
          n.logEarMilestones?.(p.masterySummary?.());
          setNotifLog(getNotificationLog());
        });
      });
    } catch { /* */ }
    setToneGym(false);
    setToneFocus(null);
    // Daily run: only advance the multi-phase day when a full gym round finished.
    if (dailyRunRef.current) {
      const continued = advanceDailyOrDone({ answered: completed });
      if (!continued) {
        commitStreakIfActive();
        finishSessionRankWatch(refresh());
      }
    }
  };
  // After a full Tone Gym round: if daily path remains, follow it; else Smart Mix.
  const continueFromToneGym = (result = {}) => {
    const completed = result?.completed !== false; // complete-screen Continue = done
    setToneGym(false);
    setToneFocus(null);
    if (dailyRunRef.current) {
      const continued = advanceDailyOrDone({ answered: completed });
      if (!continued) {
        commitStreakIfActive();
        finishSessionRankWatch(refresh());
      }
      return;
    }
    const next = firstOpenTodayPathStep({ snapshot, pathDone: getPathDone() });
    if (next) {
      launchPathStep(next);
      return;
    }
    goStudy(null, { endless: true, postPathExtra: true });
  };

  // Mock Exam: another standalone body swap, no rank/streak bookkeeping (it has no
  // SRS identity). HSK 1 is free; a locked HSK 2/3 pick routes to the Paywall from
  // inside the exam's intro (onProGate), matching the Library/Tales gate pattern.
  const goMockExam = () => {
    beginHandoff(loadMockExam, () => {
      setStudying(false); setBlooming(false); setToneGym(false); setNotebookCopy(false); setMockExam(true);
    });
    return true;
  };
  const exitMockExam = () => setMockExam(false);
  // The All-drills picker (rendered under Home) launches the exam by dispatching a
  // window event, so the tile can reach this routing without threading a callback
  // through Home. Cleaned up on unmount.
  useEffect(() => {
    const open = () => goMockExam();
    window.addEventListener('hanzi-open-mock-exam', open);
    return () => window.removeEventListener('hanzi-open-mock-exam', open);
  }, []);
  // Guest path: signing in starts the free trial. A new account lands in the
  // 7-day trial automatically (bootstrapAccount → server), so the entitlement
  // listener flips to Pro and closes the paywall. If the account's trial is
  // already spent, the paywall stays open and shows the subscribe options.
  const handleStartTrial = async () => {
    setUpgradeError(null);
    setUpgrading(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      const msg = friendlyAuthError(e);
      if (msg) setUpgradeError(msg);
    } finally {
      setUpgrading(false);
    }
  };

  // Signed-in path: begin a paid subscription via Stripe Checkout (redirects).
  const handleSubscribe = async (interval = 'monthly') => {
    setUpgradeError(null);
    if (!user) return handleStartTrial();
    setUpgrading(true);
    try {
      await startCheckout(interval); // redirects to Stripe on success
    } catch (e) {
      setUpgradeError(
        isCheckoutUnavailable(e)
          ? CHECKOUT_UNAVAILABLE_COPY
          : (e?.message || 'Could not start checkout. Please try again.'),
      );
    } finally {
      setUpgrading(false);
    }
  };
  // Only tick Sentence Bloom on the path when the learner actually grew a
  // sentence (revealed ≥2 steps). Opening the picker and leaving must not check
  // the path row off.
  const exitBloom = (result = {}) => {
    bumpHomeDrillShelfSeed();
    if (result?.completed) {
      try { markPathStepDone('drill-sentence-bloom'); } catch { /* */ }
    }
    setBlooming(false); setBloomSeed(null); commitStreakIfActive(); finishSessionRankWatch(refresh());
  };

  /** Run a path step's launch descriptor (from todayPath.js). */
  const launchPathStep = (step) => {
    if (!step?.launch) return;
    const { kind, opts } = step.launch;
    if (kind === 'daily') { clearDailyRun(); goStudy(); return; }
    if (kind === 'study') { clearDailyRun(); goStudy(null, { ...(opts || {}), pathKey: step.key }); return; }
    if (kind === 'tones') { clearDailyRun(); goToneGym(opts || {}); return; }
    if (kind === 'bloom') { clearDailyRun(); goBloom(); return; }
    if (kind === 'notebook') { clearDailyRun(); goNotebookCopy(); return; }
    if (kind === 'characters') {
      clearDailyRun();
      setPendingCharFocus(opts?.focus || null);
      setTab('characters');
      return;
    }
    if (kind === 'sounds') {
      clearDailyRun();
      setTab('sounds');
      return;
    }
    if (kind === 'tale') {
      clearDailyRun();
      setPendingTaleId(opts?.taleId || null);
      try { markPathStepDone('tales-today'); } catch { /* */ }
      setTab('tales');
    }
  };

  /** Label + frozen launch for Results “Continue · …” (same object the click uses). */
  const studyPathContinueMeta = (() => {
    if (!studying) return null;
    const pathEarned = studySessionComplete;
    // Prefer ref so label matches the click path even if state lags a frame.
    return resolveStudyPathContinue({
      pathEarned,
      dailyRun: dailyRunRef.current || dailyRun,
      refreshOnly,
      focusDrill,
      weakOnly,
      wordId: studyWordId,
      focusSkill,
      pathKeyOverride: studyPathKeyOverride,
      snapshot,
      pathDone: getPathDone(),
    });
  })();

  /**
   * After Study Results: execute the frozen action from studyPathContinueMeta.
   * Never re-resolve “what’s next” on click — that drifted label vs destination.
   */
  const continuePathFromStudy = (meta) => {
    const target = meta?.action ? meta : studyPathContinueMeta;
    const action = target?.action;
    if (!action) {
      exitStudy();
      return;
    }

    if (action.type === 'daily-next') {
      const answered = Math.max(0, getDailyWordProgress().count - sessionStartWordsRef.current);
      const pathEarned = studySessionComplete;
      logEvent('study_session_end', {
        words: answered,
        focusSkill: focusSkill || null, focusDrill: focusDrill || null, weakOnly, refreshOnly,
        daily: true,
        pathEarned,
        continuePath: true,
        continueTitle: target.title || null,
      });
      setStudying(false); setFocusSkill(null); setFocusDrill(null); setStudyRuleId(null); setWeakOnly(false); setRefreshOnly(false); setStudyWordId(null); setStudyWordHanzi(null); setStudyPathKeyOverride(null);
      // Advance only when earned; launch the phase frozen on the button (not a
      // freshly recomputed checklist row).
      if (!pathEarned || !dailyRunRef.current) {
        clearDailyRun();
        commitStreakIfActive();
        finishSessionRankWatch(refresh());
        return;
      }
      const phase = currentPhase(dailyRunRef.current);
      if (phase?.pathKey) {
        try { markPathStepDone(phase.pathKey); } catch { /* */ }
      }
      const next = advanceRun(dailyRunRef.current);
      if (!next) {
        clearDailyRun();
        commitStreakIfActive();
        finishSessionRankWatch(refresh());
        return;
      }
      dailyRunRef.current = next;
      setDailyRun(next);
      // Prefer the frozen phase launch; fall back to whatever advanceRun selected.
      const launchPhase = action.phase || currentPhase(next);
      if (launchPhase?.kind === 'tones') {
        goToneGym(launchPhase.opts || {});
      } else if (launchPhase?.kind === 'study') {
        goStudy(null, launchPhase.opts || {});
      } else {
        launchDailyPhase(next);
      }
      commitStreakIfActive();
      return;
    }

    if (action.type === 'path-step' && action.step) {
      const step = action.step;
      exitStudy({ completed: true });
      setTimeout(() => launchPathStep(step), 0);
      return;
    }

    exitStudy();
  };
  const openSettings = () => setSettingsOpen(true);
  const prefetchTourScreens = () => {
    // Warm lazy chunks so tour tab hops don't flash the Suspense spinner.
    void import('./Sounds.jsx');
    void import('./Characters.jsx');
    void import('./Library.jsx');
    void import('./GrammarRules.jsx');
    void import('./Tales.jsx');
    void import('./TeaHouse.jsx');
    prefetchDrillScreens();
  };

  // Drill chunks are large. Start them while Today is on screen so a tap opens
  // the curtain instead of a spinner. Idle, with a short cap, so first paint wins.
  useEffect(() => {
    const run = () => { prefetchDrillScreens(); };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: 800 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(run, 250);
    return () => clearTimeout(id);
  }, []);

  const startAppTour = () => {
    setSettingsOpen(false);
    setTeacherOpen(false);
    setPaletteOpen(false);
    setShortcutsOpen(false);
    setMoreOpen(false);
    prefetchTourScreens();
    setTab('home');
    setTourOpen(true);
  };

  // Also require local SRS progress, so the wall's "Your progress is saved on
  // this device." is always true (e.g. a signed-out account whose guest slate
  // is empty keeps today's no-wall behaviour).
  const hasFinishedSession = guestHasFirstStudy(snapshot)
    && guestHasFinishedSession({ save: snapshot, finishedFlag });
  const skippedToday = guestSkippedGateToday({ skippedOn });

  // After onboarding (and after any post-onboarding Tone Gym hand-off), open the
  // guided tour once the main shell is free so spotlight anchors can paint.
  // Do not consume the pending flag while TitleScreen / auth hold would unmount AppTour.
  useEffect(() => {
    const sessionActive = studying || blooming || toneGym || mockExam || notebookCopy;
    if (!appTourShellReady({
      needsOnboarding,
      firebaseConfigured,
      authResolved,
      finishingSignIn,
      user,
      hasFinishedSession,
      skippedToday,
      sessionActive,
    })) return undefined;
    let pending = false;
    try { pending = sessionStorage.getItem(PENDING_APP_TOUR_KEY) === '1'; } catch { /* */ }
    if (!pending) return undefined;
    try { sessionStorage.removeItem(PENDING_APP_TOUR_KEY); } catch { /* */ }
    prefetchTourScreens();
    const t = setTimeout(() => {
      setTab('home');
      setTourOpen(true);
    }, 450);
    return () => clearTimeout(t);
  }, [needsOnboarding, studying, blooming, toneGym, mockExam, notebookCopy, snapshot, user, authResolved, finishingSignIn, hasFinishedSession, skippedToday]);

  // ── App-wide keyboard layer ────────────────────────────────────────────────
  // The shell stands down whenever a session (Study/Bloom swaps out the whole
  // body) or any modal (which stacks over it) owns the screen — both keep sole
  // ownership of the keyboard and the Esc ladder, so nothing double-fires. The
  // same `anyModalOpen` flag also suspends the per-screen list navigation
  // (Library/Tales/Home) so arrows never drive a list hidden behind an overlay.
  const sessionActive = studying || blooming || toneGym || mockExam || notebookCopy;
  const anyModalOpen = paletteOpen || settingsOpen || teacherOpen || shortcutsOpen || tourOpen
    || !!paywallFor || !!celebrate || !!signOutPrompt;
  useGlobalKeys({
    enabled: isDesktop && !needsOnboarding,
    suspended: sessionActive || anyModalOpen,
    // Number keys 1..N map to the visible nav tabs, in sidebar order.
    tabs: NAV_TABS.map(t => t.key),
    activeTab: tab,
    onSelectTab: setTab,
    onSearch: () => {
      // Screen-local search first (Library), else fall back to Quick find.
      if (tab === 'library') {
        const el = document.querySelector('.mn-search input');
        if (el) { el.focus(); return; }
      }
      setPaletteOpen(true);
    },
    onOpenSettings: openSettings,
    onShowShortcuts: () => setShortcutsOpen(true),
    onEscape: () => { if (tab !== 'home') setTab('home'); },
    // Space on the Today screen starts Smart Mix — same as Home's primary CTA
    // (goStudy() with default params, which prioritizes due words). On every
    // other screen Space has no action and just gets its default scroll killed.
    // The hook already gates this behind not-suspended (no modal / no session)
    // and focus-not-in-a-field/button, so it can't fire while typing or over a
    // dialog. Drill Space (reveal/continue) and Results Space (Study again) are
    // handled inside the session, where this hook is suspended.
    onSpace: () => { if (tab === 'home') startDailySession(); },
  });

  const handlePaletteAction = (key) => {
    // Enforce the single-mode invariant: any palette action that leaves — or
    // re-enters — a study/bloom session must first run that mode's normal
    // teardown, so its streak/rank/refresh bookkeeping fires exactly once and we
    // never have both `studying` and `blooming` true (or a session restarting
    // itself under a stale `sessionStartWordsRef`). `beginSessionRankWatch` in
    // goStudy/goBloom then re-baselines cleanly on the fresh session. The planner
    // (paletteActions.js) decides the teardown; it's pure so it's unit-tested.
    const { exit } = planPaletteAction(key, {
      studying, blooming, toneGym, mockExam, notebookCopy,
    });
    if (exit === 'study') exitStudy();
    else if (exit === 'bloom') exitBloom();
    else if (exit === 'tones') exitToneGym();
    else if (exit === 'notebook') exitNotebookCopy();
    else if (exit === 'exam') exitMockExam();

    if (key === 'study') startDailySession();
    else if (key === 'weak') { clearDailyRun(); goStudy(null, { weakOnly: true }); }
    else if (key === 'bloom') goBloom();
    else if (key === 'tones') { clearDailyRun(); goToneGym(); }
    else if (key === 'notebook') { clearDailyRun(); goNotebookCopy(); }
    // Explicit palette entry ("Sound map" when the section is hidden) may open it.
    else if (key === 'sounds') setTab('sounds', { allowHidden: true });
    else if (key === 'library') setTab('library');
    else if (key === 'characters' || key === 'chars') setTab('characters');
    else if (key === 'grammar' || key === 'grammar-rules') setTab('grammar');
    else if (key === 'tales') setTab('tales');
    else if (key === 'teahouse') setTab('teahouse');
    else if (key === 'stats') setTab('stats');
    else if (key === 'settings') openSettings();
    else if (key === 'feedback') { setFeedbackCardCtx(null); setFeedbackKick((n) => n + 1); }
    else if (key === 'teacher') setTeacherOpen(true);
    else if (key === 'admin') setTab('admin');
  };
  // First-run carve-out: once any sitting reaches Results this session,
  // allow navigation back to Today/Home without TitleScreen for guests.
  // For a guest, the persisted flag is what walls the next cold start.
  useEffect(() => {
    if (!studySessionComplete) return;
    setSuppressTitleScreen(true);
    if (user) return; // signed-in learners never see the guest wall
    try { localStorage.setItem(GUEST_FIRST_SESSION_DONE_KEY, '1'); } catch { /* private mode */ }
    setFinishedFlag(true);
  }, [studySessionComplete, user]);
  const handlePaletteWord = (word) => {
    setTab('library');
    setPendingWord(word);
  };

  // Hold Discovered / Progress funnel until vocab packs are in AND (if signed in)
  // the cloud merge has finished — otherwise Home flashes HSK1-only then jumps.
  const progressReady = vocabReady && (!user || cloudSettled);

  let body;
  // Fixed viewport frame: .mn-scroll flips to overflow:hidden + a flex column,
  // and a child region scrolls internally (see .mn-scroll.is-fixed in tokens.css).
  // Used by Today (notifications rail) and Library (list + detail panes, with
  // extra `.is-lib` so short-viewport page-scroll fallbacks stay off). Other tabs
  // keep the normal shared page scroll. Study/Bloom take over `body` entirely.
  let scrollFixed = false;
  if (studying && !showOverview && !justOnboarded) {
    body = <ResultsTaleContext.Provider value={resultsTaleApi}><Study key={`study-${studyRunId}`} snapshot={snapshot} onExit={exitStudy} onAgain={goStudyAgain} onSessionComplete={() => setStudySessionComplete(true)} isDesktop={isDesktop} focusSkill={focusSkill} weakOnly={weakOnly} refreshOnly={refreshOnly} wordId={studyWordId} wordHanzi={studyWordHanzi} focusDrill={focusDrill} ruleId={studyRuleId} wordPractice={wordPractice} extraSmartMix={extraSmartMix} startEndless={startEndless} postPathExtra={postPathExtra} reviewLearning={reviewLearning} user={user} onRankClimb={handleRankClimb} sessionLabel={dailyRun ? phaseLabel(dailyRun) : null} pathContinue={studyPathContinueMeta} onContinuePath={studyPathContinueMeta ? continuePathFromStudy : null} onOpenFeedback={(cardCtx) => { setFeedbackCardCtx(cardCtx || null); setFeedbackKick((n) => n + 1); }} /></ResultsTaleContext.Provider>;
  } else if (blooming) {
    body = <SentenceBloom snapshot={snapshot} onExit={exitBloom} isDesktop={isDesktop} initialSeed={bloomSeed} user={user} onUpgrade={() => setPaywallFor('bloom')} />;
  } else if (toneGym) {
    body = <ToneGym onExit={exitToneGym} onContinueStudy={continueFromToneGym} isDesktop={isDesktop} focus={toneFocus} />;
  } else if (notebookCopy) {
    body = (
      <NotebookCopy
        snapshot={snapshot}
        onExit={exitNotebookCopy}
        isDesktop={isDesktop}
        focusStatuses={notebookFocusStatuses}
      />
    );
  } else if (mockExam) {
    body = <MockExam onExit={exitMockExam} isDesktop={isDesktop}
                     onProGate={(level) => setPaywallFor(level >= 3 ? 'hsk3' : 'hsk2')} />;
  } else if (tab === 'home') {
    // Today is an ordinary scrolling page: header, hero + path, drill grid.
    body = <Home snapshot={snapshot} progressReady={progressReady} onStudy={goStudy} onDailySession={startDailySession} onBloom={goBloom} onToneGym={goToneGym}
                 onNotebookCopy={goNotebookCopy}
                 isDesktop={isDesktop}
                 user={user} onSignIn={handleSignIn} signingIn={signingIn}
                 notifications={notifLog}
                 onOpenNotification={openNotification}
                 onMarkAllRead={markAllNotificationsReadNow}
                 onUpgrade={() => { setUpgradeError(null); setPaywallFor('pro'); }}
                 onOpenCharacters={(opts) => {
                   // Path passes { focus: 'place'|'exposed' }; strip/browse passes nothing.
                   setPendingCharFocus(opts?.focus || null);
                   setTab('characters');
                 }}
                 onOpenTale={(opts) => {
                   setPendingTaleId(opts?.taleId || null);
                   try { markPathStepDone('tales-today'); } catch { /* */ }
                   setTab('tales');
                 }}
                 overlayOpen={anyModalOpen} />;
  } else if (tab === 'library') {
    // Fixed viewport frame (same shell as Today): chrome stays put; the meanings
    // list and detail card each scroll inside the remaining height — no whole-
    // page scroll. `.mn-scroll.is-fixed.is-lib` in tokens.css owns the chain.
    scrollFixed = true;
    body = <Library
      snapshot={snapshot}
      onClose={() => setTab('home')}
      isDesktop={isDesktop}
      preselect={pendingWord}
      onConsumePreselect={() => setPendingWord(null)}
      onStudyWord={(w) => goStudy(null, { wordId: w.id, wordHanzi: w.hanzi })}
      onStudyNewWords={() => goStudy(null, { wordPractice: true })}
      onStudyGrammarWord={(w) => goStudy(null, { wordId: w.id, focusDrill: 'grammar' })}
      onBloomWord={(w) => goBloom(w)}
      // HSK 2/3 are Pro. When a free user reaches for that (locked) content, open
      // the paywall instead of silently filtering it away. No-op while dormant.
      onProGate={(level) => setPaywallFor(level >= 3 ? 'hsk3' : 'hsk2')}
      // Suppress Library's desktop arrow-key row navigation while any modal
      // overlay sits on top of it (command palette, Settings, paywall, teacher,
      // celebration, shortcuts) — otherwise arrows move the hidden list behind it.
      overlayOpen={anyModalOpen}
      onSelectLens={setTab}
    />;
  } else if (tab === 'characters') {
    // Path step ticks when the learner actually reviews glyph status (see
    // cycleCharStatus) — not merely on open.
    // Fixed landscape frame (`.is-inventory`) — grid + rail fill the viewport.
    scrollFixed = true;
    body = <Characters
      snapshot={snapshot}
      isDesktop={isDesktop}
      onStudyWord={(w) => goStudy(null, { wordId: w.id, wordHanzi: w.hanzi })}
      onDiscoverChars={() => goStudy(null, { focusDrill: 'char-discover' })}
      onNotebookCopy={goNotebookCopy}
      onReviewLearning={() => goStudy(null, { reviewLearning: true })}
      focusIntent={pendingCharFocus}
      onConsumeFocus={() => setPendingCharFocus(null)}
      overlayOpen={anyModalOpen}
      onSelectLens={setTab}
    />;
  } else if (tab === 'sounds') {
    // Same fixed landscape inventory shell as Meanings / Characters.
    // Path step for ear work ticks on Tone Gym activity, not mere open.
    scrollFixed = true;
    body = <Sounds
      isDesktop={isDesktop}
      onToneGym={goToneGym}
      overlayOpen={anyModalOpen}
      onSelectLens={setTab}
    />;
  } else if (tab === 'grammar') {
    scrollFixed = true;
    body = <GrammarRules
      snapshot={snapshot}
      isDesktop={isDesktop}
      onStudy={() => goStudy()}
      // "Practise this pattern" passes { ruleId } for a single-rule session;
      // the header's "Practise next pattern" passes nothing (due first).
      onPracticeGrammar={(o) => goStudy(null, { focusDrill: 'grammar', ruleId: o?.ruleId || null })}
      onSelectLens={setTab}
    />;
  } else if (tab === 'tales') {
    body = talesUnlocked
      ? <Tales isDesktop={isDesktop} highlightIds={highlightTales} srsMap={snapshot.srsMap}
               onProGate={(level) => setPaywallFor(level >= 3 ? 'hsk3' : 'hsk2')}
               overlayOpen={anyModalOpen}
               openTaleId={pendingTaleId}
               onConsumeOpenTale={() => setPendingTaleId(null)} />
      : <TalesLocked srsMap={snapshot.srsMap} isDesktop={isDesktop} onStudy={() => goStudy()} />;
  } else if (tab === 'teahouse') {
    // Chat chrome + composer stay put; only the transcript scrolls (see
    // `.mn-scroll.is-fixed.is-teahouse` in tokens.css).
    scrollFixed = true;
    body = (snapshot.hsk1Complete || admin)
      ? <TeaHouse isDesktop={isDesktop} onUpgrade={() => setPaywallFor('teahouse')} />
      : <TeaHouseLocked studied={snapshot.hsk1Studied} total={HSK_TOTALS[1]} isDesktop={isDesktop} onStudy={() => goStudy()} />;
  } else if (tab === 'admin') {
    // Owner-only. isAdmin also gates the entry points; if a non-admin ever lands
    // on this tab (stale state), fall back to home rather than render the screen.
    body = admin
      ? <Admin user={user} onClose={() => setTab('home')} />
      : <Home snapshot={snapshot} progressReady={progressReady} onStudy={goStudy} onBloom={goBloom} onToneGym={goToneGym}
              onNotebookCopy={goNotebookCopy}
              isDesktop={isDesktop}
              user={user} onSignIn={handleSignIn} signingIn={signingIn}
              notifications={notifLog}
              onOpenNotification={openNotification}
              onMarkAllRead={markAllNotificationsReadNow}
              onUpgrade={() => { setUpgradeError(null); setPaywallFor('pro'); }}
              onOpenCharacters={(opts) => {
                setPendingCharFocus(opts?.focus || null);
                setTab('characters');
              }}
              overlayOpen={anyModalOpen} />;
  } else {
    body = <Stats
      snapshot={snapshot}
      progressReady={progressReady}
      isDesktop={isDesktop}
      onStudy={goStudy}
      onOpenCharacters={() => {
        setPendingCharFocus(null);
        setTab('characters');
      }}
      onOpenSounds={() => setTab('sounds')}
    />;
  }

  // Dev-only: ?previewResults=1 skips the app shell and mounts the post-round
  // payoff with sample stats — used to iterate on SessionResults visuals. The
  // sample crosses every milestone at once (a new story, a drill unlocked this
  // sitting, a rank-up) so the celebratory states can be seen;
  // ?previewResults=calm shows the same round with none reached (a long rung,
  // the owner's 809 → Word families case); ?previewResults=almost shows a
  // drill a few meanings away.
  if (import.meta.env.DEV
      && typeof window !== 'undefined'
      && new URLSearchParams(window.location.search).has('previewResults')) {
    const variant = new URLSearchParams(window.location.search).get('previewResults');
    const calm = variant === 'calm' || variant === 'almost';
    const almost = variant === 'almost';
    const previewTaleApi = calm ? null : {
      releaseTales: () => [{ id: 'preview-tale', title: '我叫大山', hsk: 1 }],
      openTale: () => {},
    };
    return (
      <div className="mn-root" data-theme={theme === 'auto' ? undefined : theme}>
        <div
          className={`mn-app is-session ${isDesktop ? 'is-desktop' : ''}`}
          style={{ width: '100%', justifyContent: 'center' }}
        >
          <Suspense fallback={<LazyScreenFallback />}>
            <ResultsTaleContext.Provider value={previewTaleApi}>
              <SessionResults
                stats={{
                  recall: 10, reading: 1, listening: 0, phonetics: 1,
                  writing: 0, production: 2, correct: 11, introduced: 2, newLearning: 3, newLearned: 1,
                  met: ['也', '在', '飞', '会', '吃饭', '朋友', '喜欢', '学生', '今天', '医生', '漂亮', '电视']
                    .map((hanzi, i) => ({ hanzi, introduced: i < 2, missed: i === 2 || i === 6 || i === 9 })),
                }}
                onExit={() => { window.history.replaceState({}, '', window.location.pathname); window.location.reload(); }}
                onAgain={() => {}}
                itemsStudied={almost ? 938 : calm ? 809 : 46}
                itemsStudiedAfter={almost ? 946 : calm ? 818 : 58}
                dailyCounts={almost ? { before: 44, now: 52 } : calm ? { before: 24, now: 32 } : { before: 30, now: 38 }}
                pathContinue={{ eyebrow: "Today's path", cta: 'Continue · Next characters' }}
                onContinuePath={() => {}}
              />
            </ResultsTaleContext.Provider>
          </Suspense>
        </div>
      </div>
    );
  }

  // Onboarding must not decide first-run off a still-empty slate. For a signed-in
  // user we wait for auth to resolve AND the post-sign-in cloud merge to settle —
  // otherwise a returning user with cleared localStorage flashes onboarding and
  // pushes default HSK levels to the cloud before their real save lands. The
  // signed-out path needs no wait (cloudSettled starts true w/o Firebase, and a
  // resolved-but-signed-out user has nothing to merge), so it stays instant.
  // Returning from a redirect-based sign-in: hold on a calm "Finishing sign-in…"
  // screen until auth resolves, so the user sees progress instead of a blank flash
  // or a premature signed-out Home. Self-clears the moment auth resolves (effect
  // above), and can never trap — if auth never comes back it still drops to Home.
  if (finishingSignIn && !authResolved) {
    return (
      <div className="mn-root" data-theme={theme === 'auto' ? undefined : theme}>
        <div className={`mn-app ${isDesktop ? 'is-desktop' : ''}`}>
          <div style={{
            position: 'absolute', inset: 0,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            gap: 14, background: 'var(--mn-bg)',
          }}>
            <svg width="26" height="26" viewBox="0 0 18 18" aria-hidden="true" style={{ animation: 'mn-spin 0.7s linear infinite', color: 'var(--mn-tint)' }}>
              <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
              <path d="M9 2a7 7 0 0 1 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <div className="mn-callout" aria-live="polite" style={{ color: 'var(--mn-text-2)' }}>Finishing sign-in…</div>
          </div>
        </div>
      </div>
    );
  }

  // Gentle sign-in wall. When Firebase is wired up, an unsigned guest who has
  // finished a study session sees TitleScreen — unless they continued as guest
  // today, or a drill is covering the shell. A teach card (SRS keys, no finished
  // sitting) does not wall. We gate ONLY when `firebaseConfigured`, so local dev
  // and the test suite (which run without Firebase) keep guest access. It sits
  // AFTER the redirect "Finishing sign-in…" hold.
  if (firebaseConfigured && !authResolved) {
    // Branded hold until auth resolves — never a black void.
    return <BootScreen />;
  }
  const sessionCoversShell = studying || blooming || toneGym || mockExam || notebookCopy;
  const handleContinueAsGuest = () => {
    const today = localDateKey();
    try { localStorage.setItem(GUEST_GATE_SKIPPED_KEY, today); } catch { /* private mode */ }
    setSkippedOn(today);
    setSuppressTitleScreen(true);
    setTab('home');
  };
  if (guestSeesTitleScreen({
    firebaseConfigured,
    user,
    needsOnboarding,
    hasFinishedSession,
    skippedToday,
    suppressInSession: suppressTitleScreen,
  }) && !sessionCoversShell) {
    return (
      <div className="mn-root" data-theme={theme === 'auto' ? undefined : theme}>
        <div className={`mn-app ${isDesktop ? 'is-desktop' : ''}`}>
          <TitleScreen
            onSignIn={handleSignIn}
            signingIn={signingIn}
            authError={authError}
            isDesktop={isDesktop}
            onContinueGuest={handleContinueAsGuest}
          />
        </div>
      </div>
    );
  }

  const onboardingGateReady = authResolved && (user ? cloudSettled : true);
  if (needsOnboarding && !onboardingGateReady) {
    return <BootScreen />;
  }

  // The settle effect above flips needsOnboarding off one commit AFTER the
  // gate opens, so a returning signed-in learner would see the intro flash
  // for a frame. Re-check against the now-correct save scope at render time.
  if (needsOnboarding && computeNeedsOnboarding()) {
    return (
      <div className="mn-root" data-theme={theme === 'auto' ? undefined : theme}>
        <div className={`mn-app ${isDesktop ? 'is-desktop' : ''}`}>
          <Onboarding
            onDone={() => {
              // Do not wall a first-run guest inside this continuous session.
              setSuppressTitleScreen(true);
              try { localStorage.setItem(ONBOARDED_KEY, '1'); } catch {}
              try { localStorage.setItem(OVERVIEW_SEEN_KEY, '1'); } catch {}
              setNeedsOnboarding(false);
              refresh();
              // Welcome already covers the pitch — skip the extra overview
              // screens and land on Today with the short app tour.
              setJustOnboarded(true);
              prefetchTourScreens();
              setTab('home');
              setTourOpen(true);
              setJustOnboarded(false);
            }}
            user={user}
            onSignIn={handleSignIn}
            signingIn={signingIn}
            authError={authError}
            cloudSettled={cloudSettled}
          />
        </div>
      </div>
    );
  }

  // After onboarding, before any drills: one-time short overview (skippable).
  if (showOverview) {
    const handleOverviewDone = () => {
      try { localStorage.setItem(OVERVIEW_SEEN_KEY, '1'); } catch { /* */ }
      setShowOverview(false);
      // Hand off to the main dashboard and open the guided tour immediately.
      prefetchTourScreens();
      setTimeout(() => {
        setTab('home');
        setTourOpen(true);
        setJustOnboarded(false);
      }, 450);
      // Best-effort cleanup if a pending flag somehow exists.
      try { sessionStorage.removeItem(PENDING_APP_TOUR_KEY); } catch { /* */ }
    };
    return (
      <div className="mn-root" data-theme={theme === 'auto' ? undefined : theme}>
        <div className={`mn-app ${isDesktop ? 'is-desktop' : ''}`}>
          <OverviewIntro onDone={handleOverviewDone} onSkip={handleOverviewDone} />
        </div>
      </div>
    );
  }

  const themeAttr = theme === 'auto' ? undefined : theme;

  return (
    <div className="mn-root" data-theme={themeAttr}>
      {/* is-session: a Study/Bloom session swaps the paper texture for a clean
          fill so the stage's skill-coloured glow owns the backdrop (tokens.css). */}
      <div className={`mn-app ${isDesktop ? 'is-desktop' : ''}${(studying || blooming || toneGym || mockExam || notebookCopy) ? ' is-session' : ''}${tourOpen ? ' is-touring' : ''}${drillIn && sessionActive ? ' is-handoff' : ''}`}>
        {/* Desktop sidebar */}
        {isDesktop && !studying && !blooming && !toneGym && !mockExam && !notebookCopy && (
          <aside className="mn-sidebar">
            <div className="mn-sidebar-brand">
              <span className="mn-sidebar-brand-hanzi" lang="zh-Hans">多面</span>
              <span className="mn-sidebar-brand-label">DuōMiàn</span>
              <ThemeToggle theme={theme} onThemeChange={onThemeChange} variant="sidebar" />
            </div>

            <button
              className="mn-sidebar-item"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              style={{
                background: 'color-mix(in oklab, var(--mn-text) 5%, transparent)',
                marginBottom: 10,
              }}
            >
              <span className="mn-sidebar-item-icon" aria-hidden="true"><TabIcon name="search" /></span>
              <span style={{ color: 'var(--mn-text-2)', fontSize: 13 }}>{t('Quick find')}</span>
              <span style={{
                marginLeft: 'auto',
                display: 'flex', gap: 2,
              }}>
                <kbd style={{
                  fontFamily: 'var(--mn-font-mono)', fontSize: 11,
                  padding: '1px 5px', borderRadius: 4,
                  background: 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
                  color: 'var(--mn-text-2)',
                }}>⌘K</kbd>
              </span>
            </button>

            <span
              className={`mn-sidebar-indicator ${sideInd.ready ? 'is-ready' : ''}`}
              aria-hidden="true"
              style={{ '--ind-y': `${sideInd.y}px`, '--ind-h': `${sideInd.h}px` }}
            />
            {SIDEBAR_SECTIONS.map((sec) => (
              <div key={sec.id} className="mn-sidebar-section">
                {sec.label && (
                  <div className="mn-sidebar-section-label" aria-hidden="true">
                    {t(sec.label)}
                  </div>
                )}
                {sec.keys.map((key) => {
                  const navTab = TAB_BY_KEY[key];
                  if (!navTab) return null;
                  return (
                    <button
                      key={navTab.key}
                      ref={(el) => { sideRefs.current[navTab.key] = el; }}
                      role="tab"
                      aria-selected={tab === navTab.key}
                      aria-label={t(navTab.label)}
                      data-tour={`nav-${navTab.key}`}
                      className={`mn-sidebar-item ${tab === navTab.key ? 'is-active' : ''}`}
                      onClick={() => setTab(navTab.key)}
                    >
                      <span className="mn-sidebar-item-icon" aria-hidden="true" style={{ position: 'relative' }}>
                        <TabIcon name={navTab.key} />
                        {navTab.key === 'tales' && <TabBadge count={unseenTales.length} />}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {t(navTab.label)}
                        {navTab.key === 'teahouse' && !snapshot.hsk1Complete && (
                          <>
                            <span aria-hidden="true" style={{ lineHeight: 0, opacity: 0.75 }}><LockGlyph size={11} /></span>
                            <LevelTag />
                          </>
                        )}
                        {navTab.key === 'tales' && !talesUnlocked && (
                          <span aria-hidden="true" style={{ lineHeight: 0, opacity: 0.75 }}><LockGlyph size={11} /></span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
            <div className="mn-sidebar-foot">
              {/* Build watermark — quiet, so Álvaro can tell which build is on
                  screen. Lives above Settings so it doesn't overlap the nav. */}
              <div
                className="mn-caption"
                style={{
                  padding: '0 12px 6px',
                  fontSize: 11,
                  color: 'var(--mn-text-2)',
                  opacity: 1,
                  userSelect: 'text',
                }}
              >
                v0.7.2 · {BUILD_HASH}{BUILD_DATE ? ` · ${BUILD_DATE}` : ''}
              </div>
              {/* One quiet row of icons: Feedback · Settings · account · sign out. */}
              <div className="mn-sidebar-iconrow" role="group" aria-label={t('Account and help')}>
                <button
                  type="button"
                  className="mn-sidebar-icon-btn"
                  onClick={() => setFeedbackKick((n) => n + 1)}
                  title={t('Feedback')}
                  aria-label={t('Send feedback')}
                >
                  <FeedbackIcon size={18} />
                </button>
                <button
                  type="button"
                  className="mn-sidebar-icon-btn"
                  onClick={openSettings}
                  title={t('Settings')}
                  aria-label={t('Settings')}
                >
                  <TabIcon name="settings" />
                </button>
                <SidebarAccount
                  compact
                  user={user}
                  authResolved={authResolved}
                  onSignOut={handleSignOut}
                  onOpenProfile={openSettings}
                  t={t}
                />
              </div>
              {authResolved && !user && (
                <SidebarAccount
                  user={user}
                  signingIn={signingIn}
                  authResolved={authResolved}
                  authError={authError || (!firebaseConfigured ? t('Sign-in is not configured in this build.') : null)}
                  onSignIn={handleSignIn}
                  onSignOut={handleSignOut}
                  t={t}
                />
              )}
            </div>
          </aside>
        )}

        <div className={[
          'mn-scroll',
          scrollFixed ? 'is-fixed' : '',
          tab === 'library' && scrollFixed ? 'is-lib' : '',
          tab === 'teahouse' && scrollFixed ? 'is-teahouse' : '',
          // Inventory column caps must not stick during a session — otherwise
          // launching Study / Tone Gym from Characters (etc.) leaves the stage
          // glow trapped in a 1200px portrait "canvas" with dark side margins.
          !sessionActive && (tab === 'library' || tab === 'characters' || tab === 'sounds' || tab === 'grammar') ? 'is-inventory' : '',
        ].filter(Boolean).join(' ')}>
          <div
            className="mn-scroll-inner mn-page"
            key={studying ? 'study' : blooming ? 'bloom' : toneGym ? 'tonegym' : notebookCopy ? 'notebook' : mockExam ? 'mockexam' : tab}
            data-dir={(studying || blooming || notebookCopy || !pageDir) ? undefined : pageDir}
            data-tour={(!studying && !blooming && !toneGym && !notebookCopy && !mockExam) ? `screen-${tab}` : undefined}
          >
            <Suspense fallback={sessionActive ? null : <LazyScreenFallback />}>
              {body}
            </Suspense>
          </div>
        </div>

        {settingsOpen && (
          <Settings
            onClose={() => { setSettingsOpen(false); refresh(); }}
            onChanged={refresh}
            theme={theme}
            onThemeChange={onThemeChange}
            user={user}
            authError={authError}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            signingIn={signingIn}
            authResolved={authResolved}
            cloudSettled={cloudSettled}
            onUpgrade={(feature) => { setSettingsOpen(false); setUpgradeError(null); setPaywallFor(typeof feature === 'string' ? feature : 'pro'); }}
            onManageSubscription={() => { openCustomerPortal().catch(() => {}); }}
            isAdmin={admin}
            onOpenTeacher={() => { setSettingsOpen(false); setTeacherOpen(true); }}
            onOpenAdmin={() => { setSettingsOpen(false); setTab('admin'); }}
            onShowShortcuts={() => { setSettingsOpen(false); setShortcutsOpen(true); }}
            onStartTour={startAppTour}
            onOpenFeedback={() => { setSettingsOpen(false); setFeedbackCardCtx(null); setFeedbackKick((n) => n + 1); }}
          />
        )}

        {teacherOpen && admin && (
          <Suspense fallback={<LazyScreenFallback />}>
            <TeacherMode user={user} onClose={() => setTeacherOpen(false)} />
          </Suspense>
        )}

        {paywallFor && (
          <Paywall
            feature={paywallFor === 'pro' ? null : paywallFor}
            user={user}
            busy={upgrading}
            error={upgradeError}
            onStartTrial={handleStartTrial}
            onSubscribe={handleSubscribe}
            onClose={() => { setPaywallFor(null); setUpgradeError(null); }}
          />
        )}

        {celebrate && (
          <RankUpCelebration
            tier={celebrate.tier}
            crossedGoal={celebrate.crossedGoal}
            isDesktop={isDesktop}
            onClose={() => setCelebrate(null)}
          />
        )}

        {rankToast && (
          <RankClimbToast
            tier={rankToast.tier}
            crossedGoal={rankToast.crossedGoal}
            isDesktop={isDesktop}
            onDismiss={() => setRankToast(null)}
          />
        )}

        {signOutPrompt && (
          <ConfirmDialog
            title="Sign out?"
            tone={signOutPrompt.risky ? 'danger' : 'neutral'}
            body={signOutPrompt.risky
              ? "Your latest progress hasn't finished syncing. If you sign out now it may be lost. Wait a moment, or sign out anyway?"
              : "You'll be signed out. Your progress is saved to your Google account and comes back when you sign in on any device."}
            confirmLabel={signOutPrompt.risky ? 'Sign out anyway' : 'Sign out'}
            cancelLabel="Cancel"
            onConfirm={confirmSignOut}
            onCancel={() => setSignOutPrompt(null)}
          />
        )}

        <NoAudioBanner />

        {toast && (
          <Toast
            message={toast}
            onDismiss={() => setToast(null)}
            bottom={!isDesktop && !studying && !blooming && !toneGym && !mockExam && !notebookCopy ? 84 : 24}
          />
        )}

        {isDesktop && (
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            onAction={handlePaletteAction}
            onPickWord={handlePaletteWord}
            weakCount={weakCount(snapshot.srsMap)}
            isAdmin={admin}
            onShowShortcuts={() => { setPaletteOpen(false); setShortcutsOpen(true); }}
          />
        )}

        {isDesktop && (
          <ShortcutsOverlay
            open={shortcutsOpen}
            onClose={() => setShortcutsOpen(false)}
            tabs={NAV_TABS}
          />
        )}

        <AppTour
          open={tourOpen}
          onClose={() => {
            setTourOpen(false);
          }}
          onNavigate={(nextTab) => {
            setMoreOpen(false);
            setTab(nextTab || 'home');
          }}
        />

        {/* Always-on feedback — identity + free text + where-in-app context.
            Hidden only while the guided tour owns the screen. */}
        <FeedbackFab
          user={user}
          isDesktop={isDesktop}
          hidden={tourOpen || needsOnboarding}
          openSignal={feedbackKick}
          location={{
            tab,
            session: feedbackCardCtx?.session
              || (studying ? 'study'
                : blooming ? 'bloom'
                : toneGym ? 'tonegym'
                : notebookCopy ? 'notebook'
                : mockExam ? 'mockexam'
                : null),
            mode: feedbackCardCtx?.mode || (studying ? (focusDrill || 'smart-mix') : null),
            drillLabel: feedbackCardCtx?.drillLabel || null,
            wordId: feedbackCardCtx?.wordId || studyWordId || null,
            wordHanzi: feedbackCardCtx?.wordHanzi || null,
            wordEnglish: feedbackCardCtx?.wordEnglish || null,
            wordPinyin: feedbackCardCtx?.wordPinyin || null,
            cardIndex: feedbackCardCtx?.cardIndex || null,
            poolSize: feedbackCardCtx?.poolSize || null,
            revealed: feedbackCardCtx?.revealed ?? null,
            teach: feedbackCardCtx?.teach ?? null,
            screen: studying ? 'study'
              : blooming ? 'bloom'
              : toneGym ? 'tone-gym'
              : notebookCopy ? 'notebook'
              : mockExam ? 'mock-exam'
              : tab,
          }}
        />

        {!isDesktop && !studying && !blooming && !toneGym && !mockExam && !notebookCopy && (
          <nav className="mn-tabbar" role="tablist" aria-label="Primary navigation">
            <div className="mn-tabbar-pill">
              {MOBILE_TAB_KEYS.map((key) => {
                if (key === 'more') {
                  const moreActive = MORE_TAB_KEYS.includes(tab);
                  return (
                    <button
                      key="more"
                      ref={(el) => { tabRefs.current.more = el; }}
                      role="tab"
                      aria-selected={moreActive || moreOpen}
                      aria-label="More"
                      data-tour="nav-more"
                      className={`mn-tab ${(moreActive || moreOpen) ? 'is-active' : ''}`}
                      onClick={() => setMoreOpen(true)}
                    >
                      <span className="mn-tab-icon" aria-hidden="true" style={{ position: 'relative' }}>
                        <TabIcon name="more" />
                      </span>
                      <span className="mn-tab-label">{t('More')}</span>
                    </button>
                  );
                }
                if (key === 'knowledge') {
                  const knowledgeActive = KNOWLEDGE_TAB_KEYS.includes(tab);
                  return (
                    <button
                      key="knowledge"
                      ref={(el) => { tabRefs.current.knowledge = el; }}
                      role="tab"
                      aria-selected={knowledgeActive}
                      aria-label={t('Knowledge')}
                      data-tour="nav-knowledge"
                      className={`mn-tab ${knowledgeActive ? 'is-active' : ''}`}
                      onClick={() => setTab(lastKnowledgeTab)}
                    >
                      <span className="mn-tab-icon" aria-hidden="true" style={{ position: 'relative' }}>
                        <TabIcon name="knowledge" />
                      </span>
                      <span className="mn-tab-label">{t('Knowledge')}</span>
                    </button>
                  );
                }
                if (key === 'practice') {
                  const practiceActive = PRACTICE_TAB_KEYS.includes(tab);
                  return (
                    <button
                      key="practice"
                      ref={(el) => { tabRefs.current.practice = el; }}
                      role="tab"
                      aria-selected={practiceActive}
                      aria-label={t('Practice')}
                      data-tour="nav-practice"
                      className={`mn-tab ${practiceActive ? 'is-active' : ''}`}
                      onClick={() => setTab(lastPracticeTab)}
                    >
                      <span className="mn-tab-icon" aria-hidden="true" style={{ position: 'relative' }}>
                        <TabIcon name="practice" />
                        {talesUnlocked && unseenTales.length > 0 && <TabBadge count={unseenTales.length} />}
                      </span>
                      <span className="mn-tab-label">{t('Practice')}</span>
                    </button>
                  );
                }
                const navTab = TAB_BY_KEY[key];
                return (
                  <button
                    key={navTab.key}
                    ref={(el) => { tabRefs.current[navTab.key] = el; }}
                    role="tab"
                    aria-selected={tab === navTab.key}
                    aria-label={t(navTab.label)}
                    data-tour={`nav-${navTab.key}`}
                    className={`mn-tab ${tab === navTab.key ? 'is-active' : ''}`}
                    onClick={() => setTab(navTab.key)}
                  >
                    <span className="mn-tab-icon" aria-hidden="true" style={{ position: 'relative' }}>
                      <TabIcon name={navTab.key} />
                    </span>
                    <span className="mn-tab-label">{t(navTab.label)}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        {/* Mobile More sheet — the full menu (every destination, grouped
            Main/Knowledge/Practice/System), not just what's missing from the
            tab bar. Mirrors SIDEBAR_SECTIONS' grouping so mobile and desktop
            nav read as the same taxonomy. */}
        {moreOpen && !isDesktop && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More"
            onClick={() => setMoreOpen(false)}
            style={{
              position: 'fixed', inset: 0, zIndex: 60,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
              animation: 'mn-scrim-in 200ms ease-out both',
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="mn-card-lg mn-sheet"
              style={{
                maxWidth: 520,
                borderRadius: '22px 22px 0 0',
                animation: 'mn-sheet-up 320ms cubic-bezier(.2,.7,.2,1) both',
              }}
            >
              <div className="mn-sheet-chrome" style={{ paddingLeft: 16, paddingRight: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
                  <div style={{
                    width: 36, height: 5, borderRadius: 3,
                    background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)',
                  }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className="mn-title-3" style={{ flex: 1 }}>More</div>
                  <button
                    type="button"
                    className="mn-sheet-close mn-pressable"
                    aria-label="Close"
                    onClick={() => setMoreOpen(false)}
                  >✕</button>
                </div>
              </div>
              <div className="mn-sheet-body" style={{ paddingLeft: 16, paddingRight: 16 }}>
              {MOBILE_MENU_SECTIONS.map((sec) => (
                <div key={sec.id} style={{ marginBottom: 20 }}>
                  <div className="mn-eyebrow" style={{ marginBottom: 8 }}>{t(sec.label)}</div>
                  <div className="mn-list">
                    {sec.keys.map((key) => {
                      const navTab = TAB_BY_KEY[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          className="mn-row mn-row-tap mn-pressable"
                          aria-selected={tab === key}
                          onClick={() => { setMoreOpen(false); setTab(key); }}
                          style={{ width: '100%', textAlign: 'left' }}
                        >
                          <span className="mn-hanzi" aria-hidden="true" style={{ fontSize: 20, width: 28, flexShrink: 0, textAlign: 'center' }}>
                            {navTab.glyph}
                          </span>
                          <span style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500, fontSize: 16 }}>
                            {t(navTab.label)}
                            {key === 'tales' && unseenTales.length > 0 && (
                              <span className="mn-callout" style={{ color: 'var(--mn-tint)', fontSize: 13 }}>{unseenTales.length} new</span>
                            )}
                            {key === 'teahouse' && !snapshot.hsk1Complete && (
                              <>
                                <span aria-hidden="true" style={{ opacity: 0.75, display: 'inline-flex', lineHeight: 0 }}><LockGlyph size={11} /></span>
                                <LevelTag />
                              </>
                            )}
                            {key === 'tales' && !talesUnlocked && (
                              <span aria-hidden="true" style={{ opacity: 0.75, display: 'inline-flex', lineHeight: 0 }}><LockGlyph size={11} /></span>
                            )}
                          </span>
                          <span className="mn-caption" aria-hidden="true" style={{ flexShrink: 0 }}>›</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {/* System scrolls with the rest: pinned, it covered the Practice
                  group on 844px phones (Tales/Tea House looked missing). */}
              <div>
                <div className="mn-eyebrow" style={{ marginBottom: 8 }}>{t('System')}</div>
                <div className="mn-list">
                  <button
                    type="button"
                    className="mn-row mn-row-tap mn-pressable"
                    onClick={() => { setMoreOpen(false); setFeedbackCardCtx(null); setFeedbackKick((n) => n + 1); }}
                    style={{ width: '100%', textAlign: 'left' }}
                  >
                    <span aria-hidden="true" style={{ width: 28, flexShrink: 0, display: 'flex', justifyContent: 'center', color: 'var(--mn-text-2)' }}>
                      <FeedbackIcon size={19} />
                    </span>
                    <span style={{ flex: 1, fontWeight: 500, fontSize: 16 }}>{t('Send feedback')}</span>
                    <span className="mn-caption" aria-hidden="true">›</span>
                  </button>
                  <button
                    type="button"
                    className="mn-row mn-row-tap mn-pressable"
                    onClick={() => { setMoreOpen(false); openSettings(); }}
                    style={{ width: '100%', textAlign: 'left' }}
                  >
                    <span aria-hidden="true" style={{ width: 28, flexShrink: 0, textAlign: 'center', color: 'var(--mn-text-2)' }}>⚙</span>
                    <span style={{ flex: 1, fontWeight: 500, fontSize: 16 }}>{t('Settings')}</span>
                    <span className="mn-caption" aria-hidden="true">›</span>
                  </button>
                </div>
                <div style={{ marginTop: 8 }}>
                  <SidebarAccount
                    user={user}
                    signingIn={signingIn}
                    authResolved={authResolved}
                    authError={authError || (!firebaseConfigured ? t('Sign-in is not configured in this build.') : null)}
                    onSignIn={handleSignIn}
                    onSignOut={handleSignOut}
                    t={t}
                  />
                </div>
              </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Quiet unseen-unlock marker on a nav tab. A plain dot for one, a tiny numeric
// pill for several. The ring (box-shadow in the tab's surface colour) keeps it
// legible against the glyph behind it.
// One outline set for the phone tab bar and the desktop sidebar. Paths are the
// local v7 drawings (lucide-style, authored for this app), stroke currentColor
// so the ink active state cascades in.
function TabIcon({ name }) {
  const common = {
    width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.75,
    strokeLinecap: 'round', strokeLinejoin: 'round',
    'aria-hidden': true,
  };
  switch (name) {
    case 'home':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      );
    case 'knowledge':
      return (
        <svg {...common}>
          <path d="m12 2 10 5-10 5L2 7z" />
          <path d="m2 12 10 5 10-5M2 17l10 5 10-5" />
        </svg>
      );
    case 'practice':
    case 'tales':
      return (
        <svg {...common}>
          <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
        </svg>
      );
    case 'library':
      return (
        <svg {...common}>
          <path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6" />
        </svg>
      );
    case 'characters':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="2.5" />
          <path d="M12 3v18M3 12h18" strokeDasharray="2.2 2.2" strokeWidth="1.4" />
        </svg>
      );
    case 'sounds':
      return (
        <svg {...common}>
          <path d="M2 10v3M6 6v11M10 3v18M14 8v7M18 5v13M22 10v3" />
        </svg>
      );
    case 'grammar':
      return (
        <svg {...common}>
          <path d="M21 12h-8M21 6H8M21 18h-8M3 6v4a2 2 0 0 0 2 2h3M3 10v6a2 2 0 0 0 2 2h3" />
        </svg>
      );
    case 'teahouse':
      return (
        <svg {...common}>
          <path d="M17 8h1a4 4 0 1 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM7 2v3M11 2v3" />
        </svg>
      );
    case 'stats':
      return (
        <svg {...common}>
          <path d="M3 3v16a2 2 0 0 0 2 2h16" />
          <path d="m7 14 4-4 4 4 5-5" />
        </svg>
      );
    case 'search':
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...common}>
          <path d="M20 7h-9M14 17H5" />
          <circle cx="17" cy="17" r="3" />
          <circle cx="7" cy="7" r="3" />
        </svg>
      );
    case 'more':
      return (
        <svg {...common}>
          <circle cx="5" cy="12" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="19" cy="12" r="1.3" fill="currentColor" stroke="none" />
        </svg>
      );
    default:
      return null;
  }
}

function TabBadge({ count }) {
  if (!count) return null;
  const many = count > 1;
  return (
    <span
      aria-label={`${count} new`}
      style={{
        position: 'absolute', top: -4, right: -6,
        minWidth: many ? 16 : 8, height: many ? 16 : 8,
        padding: many ? '0 4px' : 0, boxSizing: 'border-box',
        borderRadius: 999, background: 'var(--mn-badge)', color: '#fff',
        fontSize: 10, fontWeight: 700, lineHeight: 1,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 0 0 2px var(--mn-bg)',
      }}
    >
      {many ? count : ''}
    </span>
  );
}

// "HSK 1+" tag on the Tea House sidebar item while it's still study-locked — tells
// the learner up front when Yun unlocks, so tapping a locked tab is never a
// surprise. The cramped mobile tabbar uses LockBadge instead (the lock screen
// carries the full wording there).
function LevelTag() {
  return (
    <span
      aria-hidden="true"
      style={{
        fontFamily: 'var(--mn-font-mono)',
        fontSize: 10, fontWeight: 700, lineHeight: 1, letterSpacing: '0.02em',
        padding: '2px 5px', borderRadius: 5, whiteSpace: 'nowrap',
        background: 'color-mix(in oklab, var(--mn-text) 9%, transparent)',
        color: 'var(--mn-text-3)',
      }}
    >HSK 1+</span>
  );
}

// Monochrome stroke padlock — matches the line-icon system (currentColor)
// instead of the platform-dependent, full-colour 🔒 emoji.
function LockGlyph({ size = 11 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
         stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
         aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

// Compact locked marker for the mobile Tea House tab icon.
function LockBadge() {
  return (
    <span
      aria-label="Locked"
      style={{
        position: 'absolute', top: -4, right: -8,
        width: 14, height: 14, borderRadius: 999,
        background: 'var(--mn-surface)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'var(--mn-text-2)', lineHeight: 0,
        boxShadow: '0 0 0 2px var(--mn-surface)',
      }}
    ><LockGlyph size={9} /></span>
  );
}

/** Quiet placeholder while a lazy screen chunk downloads. */
function LazyScreenFallback() {
  return (
    <div
      style={{
        minHeight: '40vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--mn-text-3)',
      }}
      aria-busy="true"
      aria-label="Loading"
    >
      <svg width="26" height="26" viewBox="0 0 18 18" aria-hidden="true" style={{ animation: 'mn-spin 0.7s linear infinite', color: 'var(--mn-tint)' }}>
        <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
        <path d="M9 2a7 7 0 0 1 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
}

// Shown in place of the Tea House until the learner has studied every HSK 1 word.
// Conversation only rewards once there are words to lean on, so we hold Yun back,
// show how close they are, and point them at studying. Applies to free and Pro
// alike; the Pro paywall (if enabled) only kicks in once this gate clears.
function TeaHouseLocked({ studied, total, isDesktop, onStudy }) {
  const pct = total > 0 ? Math.min(100, Math.round((studied / total) * 100)) : 0;
  const remaining = Math.max(0, total - studied);
  // Decorative preview of the live chat chrome (attitude / interests) so the
  // guided tour can show how personal Yun is even before the room unlocks.
  const vibePreview = [
    { label: 'Warm', on: true },
    { label: 'Curious', on: false },
    { label: 'Food', on: true },
    { label: 'Travel', on: true },
  ];
  return (
    <div
      className="mn-enter"
      data-tour="teahouse-panel"
      style={{
        maxWidth: 460, margin: '0 auto',
        padding: isDesktop ? '40px 0' : '24px 20px',
        minHeight: '62vh', justifyContent: 'center',
        display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
      }}
    >
      <div style={{
        width: 84, height: 84, borderRadius: '50%', marginBottom: 18,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 40, fontFamily: 'var(--mn-font-hanzi, serif)', position: 'relative',
        background: 'color-mix(in oklab, var(--mn-tint) 12%, transparent)',
        color: 'var(--mn-tint)',
      }}>
        茶
        <span style={{
          position: 'absolute', right: -2, bottom: -2,
          width: 30, height: 30, borderRadius: '50%',
          background: 'var(--mn-surface)', boxShadow: '0 0 0 2px var(--mn-bg)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'var(--mn-text-2)',
        }}><LockGlyph size={15} /></span>
      </div>

      <div className="mn-caption" style={{ fontSize: 13, marginBottom: 4 }}>Tea House · HSK 1+</div>
      <div className="mn-title-1" style={{ marginBottom: 12 }}>You'll soon meet Yun</div>
      <p className="mn-body" style={{ color: 'var(--mn-text-2)', maxWidth: 400, marginBottom: 14, lineHeight: 1.6 }}>
        Yun is your personal conversation partner — she chats only in Chinese, but she knows which meanings you've
        studied, how well you know each one, and whether your strength is reading, listening, or speaking.
      </p>
      <p className="mn-body" style={{ color: 'var(--mn-text-2)', maxWidth: 400, marginBottom: 16, lineHeight: 1.6 }}>
        She leans on what you already know and stretches you just past it. Finish <strong>HSK&nbsp;1</strong> first
        so she has the foundation to push you comfortably — from your very first 你好.
      </p>

      <div
        aria-hidden="true"
        style={{
          width: '100%', maxWidth: 340, marginBottom: 22, padding: '12px 14px',
          borderRadius: 14,
          border: '0.5px solid color-mix(in oklab, var(--mn-tint) 22%, var(--mn-divider))',
          background: 'color-mix(in oklab, var(--mn-surface) 88%, transparent)',
          textAlign: 'left',
        }}
      >
        <div className="mn-display" style={{ fontSize: 18, lineHeight: 1.2, marginBottom: 4 }}>
          Yun · 云
        </div>
        <div className="mn-caption" style={{ fontSize: 11, marginBottom: 8, color: 'var(--mn-text-3)' }}>
          Tune her vibe once she unlocks
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {vibePreview.map((chip) => (
            <span
              key={chip.label}
              className="mn-pill"
              style={{
                height: 22, padding: '0 9px', fontSize: 12, pointerEvents: 'none',
                background: chip.on
                  ? 'color-mix(in oklab, var(--mn-tint) 16%, transparent)'
                  : 'color-mix(in oklab, var(--mn-text) 8%, transparent)',
                color: chip.on ? 'var(--mn-tint)' : 'var(--mn-text-2)',
              }}
            >
              {chip.label}
            </span>
          ))}
        </div>
      </div>

      <div style={{ width: '100%', maxWidth: 320, marginBottom: 26 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <span className="mn-caption" style={{ fontSize: 12 }}>HSK 1 studied</span>
          <span className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>{studied} / {total}</span>
        </div>
        <div style={{ height: 8, borderRadius: 999, overflow: 'hidden', background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)' }}>
          <div style={{ height: '100%', width: `${pct}%`, borderRadius: 999, background: 'var(--mn-tint)', transition: 'width .4s ease' }} />
        </div>
        <div className="mn-caption" style={{ fontSize: 12, marginTop: 8, color: 'var(--mn-text-3)' }}>
          {remaining > 0 ? `${remaining} more ${remaining === 1 ? 'meaning' : 'meanings'} to go` : 'Ready — open the Tea House!'}
        </div>
      </div>

      <button className="mn-cta" style={{ maxWidth: 320 }} onClick={onStudy}>Keep studying</button>
    </div>
  );
}

// Tales lock screen — shown until the first story is released (mirrors
// TeaHouseLocked). Progress tracks the story closest to its unlock threshold, so
// the bar actually moves as the learner studies the words that tale is built from.
function TalesLocked({ srsMap, isDesktop, onStudy }) {
  const bestShare = stories.reduce((m, s) => Math.max(m, knownShare(s, srsMap)), 0);
  const pct = Math.min(100, Math.round((bestShare / UNLOCK_THRESHOLD) * 100));
  return (
    <div
      data-tour="tales-grid"
      style={{
        maxWidth: 460, margin: '0 auto',
        padding: isDesktop ? '40px 0' : '24px 20px',
        minHeight: '62vh', justifyContent: 'center',
        display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
      }}
    >
      <div style={{
        width: 84, height: 84, borderRadius: '50%', marginBottom: 18,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 40, fontFamily: 'var(--mn-font-hanzi, serif)', position: 'relative',
        background: 'color-mix(in oklab, var(--mn-tint) 12%, transparent)',
        color: 'var(--mn-tint)',
      }}>
        书
        <span style={{
          position: 'absolute', right: -2, bottom: -2,
          width: 30, height: 30, borderRadius: '50%',
          background: 'var(--mn-surface)', boxShadow: '0 0 0 2px var(--mn-bg)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'var(--mn-text-2)',
        }}><LockGlyph size={15} /></span>
      </div>

      <div className="mn-caption" style={{ fontSize: 13, marginBottom: 4 }}>Tales</div>
      <div className="mn-title-1" style={{ marginBottom: 12 }}>Your first story is coming</div>
      <p className="mn-body" style={{ color: 'var(--mn-text-2)', maxWidth: 400, marginBottom: 14, lineHeight: 1.6 }}>
        Tales are short stories written entirely from words you're learning, so you read real Chinese — not
        flashcards — without constantly hitting characters you don't know.
      </p>
      <p className="mn-body" style={{ color: 'var(--mn-text-2)', maxWidth: 400, marginBottom: 24, lineHeight: 1.6 }}>
        Each one unlocks once you've studied enough of the meanings it's built from. Keep studying and your
        first tale will open on its own.
      </p>

      <div style={{ width: '100%', maxWidth: 320, marginBottom: 26 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <span className="mn-caption" style={{ fontSize: 12 }}>Closest tale</span>
          <span className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>{pct}%</span>
        </div>
        <div style={{ height: 8, borderRadius: 999, overflow: 'hidden', background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)' }}>
          <div style={{ height: '100%', width: `${pct}%`, borderRadius: 999, background: 'var(--mn-tint)', transition: 'width .4s ease' }} />
        </div>
        <div className="mn-caption" style={{ fontSize: 12, marginTop: 8, color: 'var(--mn-text-3)' }}>
          {pct >= 100 ? 'Almost there — your first tale unlocks soon!' : 'Study more of the meanings it uses to unlock it'}
        </div>
      </div>

      <button className="mn-cta" style={{ maxWidth: 320 }} onClick={onStudy}>Keep studying</button>
    </div>
  );
}
