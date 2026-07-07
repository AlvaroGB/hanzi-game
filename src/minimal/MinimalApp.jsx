import { useEffect, useRef, useState } from 'react';
import './tokens.css';
import { loadSnapshot, weakCount, HSK_TOTALS } from './data.js';
import Home from './Home.jsx';
import Library from './Library.jsx';
import Stats from './Stats.jsx';
import Study from './Study.jsx';
import Settings from './Settings.jsx';
import Onboarding from './Onboarding.jsx';
import CommandPalette from './CommandPalette.jsx';
import { planPaletteAction } from './paletteActions.js';
import Tales from './Tales.jsx';
import TeaHouse from './TeaHouse.jsx';
import RankUpCelebration from './RankUpCelebration.jsx';
import BrandMark from './BrandMark.jsx';
import { DAILY_TIERS, GOAL_TIER } from './dailyTiers.js';

// Index of the goal tier (鳄鱼 Alligator) in the ladder — used to tell a
// "you cleared the goal" celebration apart from an over-and-above ascent.
const GATE_INDEX = DAILY_TIERS.indexOf(GOAL_TIER);
import SentenceBloom from './SentenceBloom.jsx';
import TeacherMode from './TeacherMode.jsx';
import { isAdmin } from './admin.js';
import Paywall from './Paywall.jsx';
import { isLocked, paywallEnabled } from './plan.js';
import { startCheckout, subscribeEntitlement, openCustomerPortal, bootstrapAccount } from './checkout.js';
import { loadGame, saveGame, SAVE_KEY, mergeSaves, srsSignature, isForeignSave } from '../utils/saveLoad.js';
import { clearOnSignOut } from '../utils/progressReset.js';
import { updateStreak, getDailyWordProgress } from '../utils/streak.js';
import {
  seedUnlockedBaseline, collectNewlyUnlocked,
  getUnseenUnlocked, markTalesSeen, seedTaleReadBaseline,
} from '../utils/tales.js';
import {
  seedDrillBaseline, collectNewlyUnlockedDrills,
  seedStreakBaseline, collectStreakMilestone,
  seedHskBaseline, collectHskBeaten,
  logTaleUnlocks, getNotificationLog, collectRustyReads,
  markNotificationRead, markAllNotificationsRead,
  seedNotificationLogIfEmpty,
} from './notifications.js';
import { noteHskBeaten, noteStreakMilestone } from './yunMemory.js';
import { useViewport } from './useViewport.js';
import { onAuthChange, signInWithGoogle, signOutUser, loadFromCloud, firebaseConfigured, friendlyAuthError, logEvent, installCrashReporting, onUserProfile } from '../firebase';
import { applyClassLevel, resetClassCap } from './classCap.js';

// Explicit "this user has finished onboarding" flag. We gate on this rather than
// purely on hskLevels so that a cloud-merge or migration yielding empty levels
// can never silently throw a returning user back into the intro.
const ONBOARDED_KEY = 'hanzi_onboarded';

const TABS = [
  { key: 'home',     label: 'Today',     icon: '◐', glyph: '日' },
  { key: 'library',  label: 'Library',   icon: '字', glyph: '字' },
  { key: 'tales',    label: 'Tales',     icon: '书', glyph: '书' },
  { key: 'teahouse', label: 'Tea House', icon: '茶', glyph: '茶' },
  { key: 'stats',    label: 'Progress',  icon: '◔', glyph: '进' },
];

const TAB_INDEX = Object.fromEntries(TABS.map((t, i) => [t.key, i]));

export default function MinimalApp() {
  const [tab, setTabRaw] = useState('home');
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
  const [studying, setStudying] = useState(false);
  const [blooming, setBlooming] = useState(false);
  const [bloomSeed, setBloomSeed] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [teacherOpen, setTeacherOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pendingWord, setPendingWord] = useState(null);
  const [focusSkill, setFocusSkill] = useState(null);
  const [focusDrill, setFocusDrill] = useState(null);
  const [weakOnly, setWeakOnly] = useState(false);
  const [refreshOnly, setRefreshOnly] = useState(false);
  const [studyWordId, setStudyWordId] = useState(null);
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('hanzi_theme') || 'auto'; } catch { return 'auto'; }
  });
  const [user, setUser] = useState(null);
  const [authError, setAuthError] = useState(null);
  const [signingIn, setSigningIn] = useState(false);
  // Paywall: which Pro feature the user just bumped into (null = closed).
  const [paywallFor, setPaywallFor] = useState(null);
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState(null);
  // Until the first onAuthChange fires we don't know if the user is signed in.
  // Settings reads this to avoid flashing "signed out" for a returning user.
  const [authResolved, setAuthResolved] = useState(!firebaseConfigured);
  // Has the post-sign-in cloud merge finished for the current user? Until it has,
  // a returning user's local slate may still look empty, so we must not decide
  // first-run onboarding off it. Starts true when there's no Firebase (nothing to
  // wait for) and resets to false each time we begin merging a new uid.
  const [cloudSettled, setCloudSettled] = useState(!firebaseConfigured);
  const { isDesktop } = useViewport();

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
    const tb = tabRefs.current[tab];
    if (tb) {
      // Underline pill sized to the icon-ish center of the tab, not its full width.
      const w = Math.min(28, tb.offsetWidth - 12);
      const x = tb.offsetLeft + (tb.offsetWidth - w) / 2;
      setTabInd({ x, w, ready: true });
    }
    const sb = sideRefs.current[tab];
    if (sb) setSideInd({ y: sb.offsetTop, h: sb.offsetHeight, ready: true });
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

  // Track Google auth state. Lives here (not in Settings) so the cloud merge
  // survives the popup-blocked redirect path, which reloads the page with
  // Settings closed.
  useEffect(() => {
    const unsub = onAuthChange((u) => { setUser(u); setAuthResolved(true); });
    return unsub;
  }, []);

  // Merge cloud save once per signed-in uid. We union the cloud and local blobs
  // per vocab id (and per skill track) so neither side's unique progress is ever
  // lost — see mergeSaves. The merge also reconciles orphaned srsMap ids, fixing
  // stale keys in cloud saves already at v9. We only write + reload when the
  // merge actually adds studied progress (srsSignature change), which keeps a
  // no-op sign-in from bouncing the page in an infinite reload loop.
  const mergedUidRef = useRef(null);
  useEffect(() => {
    if (!user) { mergedUidRef.current = null; return; }
    if (mergedUidRef.current === user.uid) return;
    mergedUidRef.current = user.uid;
    setCloudSettled(false);
    (async () => {
      try {
        const cloud = await loadFromCloud(user.uid);
        let local = null;
        try { local = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch {}

        // Shared-device guard: a local save owned by a *different* account (someone
        // signed in here before and didn't sign out) must never be merged into or
        // uploaded to this account's cloud. Drop it and treat local as empty.
        // Guest/unowned saves (ownerUid null) still belong to whoever is here now.
        if (isForeignSave(local, user.uid)) {
          try { localStorage.removeItem(SAVE_KEY); } catch {}
          local = null;
        }

        // Cloud has nothing to contribute → just push local up (saveGame
        // auto-syncs now that currentUser is set).
        if (!cloud?.srsMap || Object.keys(cloud.srsMap).length === 0) {
          if (local?.srsMap) saveGame(local.srsMap, local.stats, local.hskLevels);
          refresh();
          setCloudSettled(true);
          return;
        }

        const merged = mergeSaves(local, cloud);
        // Did the merge actually bring in studied progress we didn't have?
        if (srsSignature(merged) !== srsSignature(local)) {
          // Stamp ownership so the reloaded pass doesn't treat this as a guest save.
          localStorage.setItem(SAVE_KEY, JSON.stringify({ ...merged, ownerUid: user.uid }));
          window.location.reload(); // let loadGame() finalize; next pass pushes merged to cloud
          return;
        }
        // Local already holds everything cloud had → push it up so the cloud
        // converges on the union too (covers reconciled ids / extra local words,
        // and Yun's facts merged from the other device).
        saveGame(merged.srsMap, merged.stats, merged.hskLevels, { yunFacts: merged.yunFacts });
        refresh();
        setCloudSettled(true);
      } catch {
        setAuthError('Signed in, but cloud sync failed. Progress stays local.');
        setCloudSettled(true);
      }
    })();
  }, [user]);

  // Keep the cached Pro entitlement in sync with the signed-in user's Firestore
  // access profile (the record the Stripe webhook + trial logic write). A live
  // listener means a post-checkout upgrade unlocks the UI the moment the webhook
  // lands — no polling, no manual refresh. No-op while the paywall is dormant
  // (the default), so a stock build makes zero Firestore/Stripe calls.
  useEffect(() => {
    if (!user || !paywallEnabled()) return undefined;
    // Server seeds the profile + 7-day trial (Admin SDK, under rules the client
    // can't forge); then we live-subscribe to the result. A post-checkout upgrade
    // unlocks the UI the moment the Stripe webhook writes the profile.
    bootstrapAccount();
    const unsub = subscribeEntitlement(user.uid, (plan) => {
      refresh();
      // Becoming Pro (trial started or subscription active) clears any open gate.
      if (plan?.pro) { setPaywallFor(null); setUpgradeError(null); }
    });
    return unsub;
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
    const unsub = onUserProfile(user.uid, (profile) => {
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
      await signInWithGoogle();
      // Popup path resolves here → onAuthChange fires → merge effect runs.
      // Redirect path navigates away and resumes after reload.
    } catch (e) {
      const msg = friendlyAuthError(e); // null = benign (user closed popup)
      if (msg) setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  // Sign out is a full local reset, not just a Firebase token drop. Signed-in
  // progress is already mirrored to the cloud (saveGame auto-syncs and signing
  // back in re-merges it), so wiping the device-global save + auxiliary keys is
  // what stops the previous account's "words learnt" from lingering and stops a
  // different Google account from inheriting stale local progress. Reloading is
  // the simplest way to reset every derived bit of in-memory state (snapshot,
  // tales/drill/streak cards, baselines) to a clean slate.
  const handleSignOut = async () => {
    setAuthError(null);
    try { await signOutUser(); } catch { /* sign out is best-effort */ }
    clearOnSignOut();
    window.location.reload();
  };
  const [needsOnboarding, setNeedsOnboarding] = useState(() => {
    let onboarded = false;
    // Accept both '1' (minimal) and the legacy 'true' (OnboardingFlow) so a user
    // who onboarded in the legacy UI isn't shown the intro again in minimal.
    try {
      const flag = localStorage.getItem(ONBOARDED_KEY);
      onboarded = flag === '1' || flag === 'true';
    } catch {}
    const save = loadGame();
    // Treat an explicit flag OR pre-existing progress (returning user whose
    // levels got dropped) as already-onboarded; only a truly fresh slate
    // triggers the intro.
    const hasProgress = !!(save && save.srsMap && Object.keys(save.srsMap).length > 0);
    const hasLevels = !!(save && Array.isArray(save.hskLevels) && save.hskLevels.length > 0);
    return !onboarded && !hasProgress && !hasLevels;
  });
  // Reload the snapshot and, in the same pass, detect any tales that just
  // crossed the unlock threshold (study sessions feed this). collectNewlyUnlocked
  // is idempotent — it only ever returns a given story once — so calling it on
  // every refresh is safe and keeps the badge/card current.
  const refresh = () => {
    const snap = loadSnapshot();
    setSnapshot(snap);
    const freshTales = collectNewlyUnlocked(snap.srsMap);
    if (freshTales.length) {
      setUnseenTales(getUnseenUnlocked());
      logTaleUnlocks(freshTales);          // mirror the unlock into the Today log
    }
    // Same idempotent pass for drills earned on the items-studied ladder and for
    // study-streak milestones — both log themselves into the notification feed.
    collectNewlyUnlockedDrills(snap.itemsStudied);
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
  const [celebrate, setCelebrate] = useState(null); // { tier, crossedGoal } | null
  const beginSessionRankWatch = () => {
    sessionStartRankRef.current = snapshot.daily?.tier?.index ?? -1;
    sessionStartWordsRef.current = getDailyWordProgress().count;
  };
  // Mark today on the streak if the just-ended session rated at least one card.
  // Call before refresh() so the reloaded snapshot shows the updated streak.
  const commitStreakIfActive = () => {
    if (getDailyWordProgress().count > sessionStartWordsRef.current) updateStreak();
  };
  const finishSessionRankWatch = (snap) => {
    const before = sessionStartRankRef.current;
    const t = snap.daily?.tier;
    if (t && t.current && t.index > before) {
      // "Goal cleared" when this session carried them past the goal tier;
      // otherwise it's an over-and-above ascent.
      setCelebrate({ tier: t.current, crossedGoal: before < GATE_INDEX && t.index >= GATE_INDEX });
    }
  };

  // Seed the announced baseline once on mount so returning users aren't shown a
  // flood of cards for tales that were already unlocked before this shipped.
  useEffect(() => {
    const snap = loadSnapshot();
    seedUnlockedBaseline(snap.srsMap);
    seedTaleReadBaseline();   // stamp already-read tales so they age into re-read nudges, not all at once
    seedDrillBaseline(snap.itemsStudied);
    seedStreakBaseline(snap.streak?.count || 0);
    seedHskBaseline(snap.hskBeaten);
    // Backfill already-earned drills as read entries so the Today notifications
    // box is never empty, then surface them.
    seedNotificationLogIfEmpty(snap.itemsStudied);
    // Surface a re-read nudge on open too — a learner returning after a long
    // break is exactly who should see "this tale has gone rusty".
    collectRustyReads();
    setNotifLog(getNotificationLog());
  }, []);

  useEffect(() => {
    const onStorage = () => setSnapshot(loadSnapshot());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Owner override: the admin account always has full Tea House access, regardless
  // of how many words have been studied (study gate) or Pro entitlement (paywall).
  // Same allow-list that gates the admin-only Teacher mode (src/minimal/admin.js).
  const admin = isAdmin(user);
  const yunOwnerBypass = admin;

  // Tab navigation. Opening Tales acknowledges every pending unlock — clears the
  // nav badge.
  const setTab = (t) => {
    // Tea House study gate comes FIRST, for everyone (free and Pro): a beginner
    // shouldn't be dropped into open conversation before they've got HSK 1 to
    // lean on. When still study-locked we let the tab open and render the lock
    // screen (below) — only once HSK 1 is done does the Pro paywall apply.
    if (t === 'teahouse' && !yunOwnerBypass && snapshot.hsk1Complete && isLocked('teahouse')) { setPaywallFor('teahouse'); return; }
    if (t === 'tales') {
      setHighlightTales(unseenTales);   // snapshot before the badge is cleared
      markTalesSeen();
      setUnseenTales([]);
    }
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

  const goStudy = (skill = null, opts = {}) => {
    beginSessionRankWatch();
    setFocusSkill(skill);
    setFocusDrill(opts.drill || null);
    setWeakOnly(!!opts.weakOnly);
    setRefreshOnly(!!opts.refreshOnly);
    setStudyWordId(opts.wordId || null);
    setStudying(true);
  };
  const exitStudy = () => {
    logEvent('study_session_end', {
      words: Math.max(0, getDailyWordProgress().count - sessionStartWordsRef.current),
      focusSkill: focusSkill || null, focusDrill: focusDrill || null, weakOnly, refreshOnly,
    });
    setStudying(false); setFocusSkill(null); setFocusDrill(null); setWeakOnly(false); setRefreshOnly(false); setStudyWordId(null);
    commitStreakIfActive(); finishSessionRankWatch(refresh());
  };
  const goBloom = (seed = null) => {
    if (isLocked('bloom')) { setPaywallFor('bloom'); return; }
    beginSessionRankWatch();
    setBloomSeed(seed && seed.id ? seed : null); setBlooming(true);
  };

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
      setUpgradeError(e?.message || 'Could not start checkout. Please try again.');
    } finally {
      setUpgrading(false);
    }
  };
  const exitBloom = () => { setBlooming(false); setBloomSeed(null); commitStreakIfActive(); finishSessionRankWatch(refresh()); };
  const openLibrary = () => setTab('library');
  const openSettings = () => setSettingsOpen(true);

  const handlePaletteAction = (key) => {
    // Enforce the single-mode invariant: any palette action that leaves — or
    // re-enters — a study/bloom session must first run that mode's normal
    // teardown, so its streak/rank/refresh bookkeeping fires exactly once and we
    // never have both `studying` and `blooming` true (or a session restarting
    // itself under a stale `sessionStartWordsRef`). `beginSessionRankWatch` in
    // goStudy/goBloom then re-baselines cleanly on the fresh session. The planner
    // (paletteActions.js) decides the teardown; it's pure so it's unit-tested.
    const { exit } = planPaletteAction(key, { studying, blooming });
    if (exit === 'study') exitStudy();
    else if (exit === 'bloom') exitBloom();

    if (key === 'study') goStudy();
    else if (key === 'weak') goStudy(null, { weakOnly: true });
    else if (key === 'bloom') goBloom();
    else if (key === 'library') setTab('library');
    else if (key === 'tales') setTab('tales');
    else if (key === 'teahouse') setTab('teahouse');
    else if (key === 'stats') setTab('stats');
    else if (key === 'settings') openSettings();
    else if (key === 'teacher') setTeacherOpen(true);
  };
  const handlePaletteWord = (word) => {
    setTab('library');
    setPendingWord(word);
  };

  let body;
  if (studying) {
    body = <Study snapshot={snapshot} onExit={exitStudy} isDesktop={isDesktop} focusSkill={focusSkill} weakOnly={weakOnly} refreshOnly={refreshOnly} wordId={studyWordId} focusDrill={focusDrill} user={user} />;
  } else if (blooming) {
    body = <SentenceBloom snapshot={snapshot} onExit={exitBloom} isDesktop={isDesktop} initialSeed={bloomSeed} />;
  } else if (tab === 'home') {
    body = <Home snapshot={snapshot} onStudy={goStudy} onOpenLibrary={openLibrary} onBloom={goBloom}
                 onOpenSettings={isDesktop ? null : openSettings} isDesktop={isDesktop}
                 notifications={notifLog}
                 onOpenNotification={openNotification}
                 onMarkAllRead={markAllNotificationsReadNow} />;
  } else if (tab === 'library') {
    body = <Library
      snapshot={snapshot}
      onClose={() => setTab('home')}
      isDesktop={isDesktop}
      preselect={pendingWord}
      onConsumePreselect={() => setPendingWord(null)}
      onStudyWord={(w) => goStudy(null, { wordId: w.id })}
      onBloomWord={(w) => goBloom(w)}
    />;
  } else if (tab === 'tales') {
    body = <Tales isDesktop={isDesktop} highlightIds={highlightTales} srsMap={snapshot.srsMap}
                  onProGate={(level) => setPaywallFor(level >= 3 ? 'hsk3' : 'hsk2')} />;
  } else if (tab === 'teahouse') {
    body = (snapshot.hsk1Complete || yunOwnerBypass)
      ? <TeaHouse isDesktop={isDesktop} />
      : <TeaHouseLocked studied={snapshot.hsk1Studied} total={HSK_TOTALS[1]} isDesktop={isDesktop} onStudy={() => goStudy()} />;
  } else {
    body = <Stats snapshot={snapshot} isDesktop={isDesktop} onStudy={goStudy} />;
  }

  if (needsOnboarding) {
    return (
      <div className="mn-root" data-theme={theme === 'auto' ? undefined : theme}>
        <div className={`mn-app ${isDesktop ? 'is-desktop' : ''}`}>
          <Onboarding
            onDone={() => {
              try { localStorage.setItem(ONBOARDED_KEY, '1'); } catch {}
              setNeedsOnboarding(false);
              refresh();
            }}
            user={user}
            onSignIn={handleSignIn}
            signingIn={signingIn}
            authError={authError}
          />
        </div>
      </div>
    );
  }

  const themeAttr = theme === 'auto' ? undefined : theme;

  return (
    <div className="mn-root" data-theme={themeAttr}>
      <div className={`mn-app ${isDesktop ? 'is-desktop' : ''}`}>
        {/* Desktop sidebar */}
        {isDesktop && !studying && !blooming && (
          <aside className="mn-sidebar">
            <div className="mn-sidebar-brand">
              <BrandMark size={28} />
              <div className="mn-sidebar-brand-label">Hanzi Samurai</div>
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
              <span className="mn-sidebar-item-icon" style={{ color: 'var(--mn-text-3)' }}>⌕</span>
              <span style={{ color: 'var(--mn-text-3)', fontSize: 13 }}>Quick find</span>
              <span style={{
                marginLeft: 'auto',
                display: 'flex', gap: 2,
              }}>
                <kbd style={{
                  fontFamily: 'var(--mn-font-mono)', fontSize: 11,
                  padding: '1px 5px', borderRadius: 4,
                  background: 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
                  color: 'var(--mn-text-3)',
                }}>⌘K</kbd>
              </span>
            </button>

            <span
              className={`mn-sidebar-indicator ${sideInd.ready ? 'is-ready' : ''}`}
              aria-hidden="true"
              style={{ '--ind-y': `${sideInd.y}px`, '--ind-h': `${sideInd.h}px` }}
            />
            {TABS.map(t => (
              <button
                key={t.key}
                ref={(el) => { sideRefs.current[t.key] = el; }}
                role="tab"
                aria-selected={tab === t.key}
                aria-label={t.label}
                className={`mn-sidebar-item ${tab === t.key ? 'is-active' : ''}`}
                onClick={() => setTab(t.key)}
              >
                <span className="mn-sidebar-item-icon" aria-hidden="true" style={{ position: 'relative' }}>
                  {t.glyph}
                  {t.key === 'tales' && <TabBadge count={unseenTales.length} />}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {t.label}
                  {t.key === 'teahouse' && !snapshot.hsk1Complete && (
                    <>
                      <span aria-hidden="true" style={{ lineHeight: 0, opacity: 0.75 }}><LockGlyph size={11} /></span>
                      <LevelTag />
                    </>
                  )}
                </span>
              </button>
            ))}
            <div className="mn-sidebar-foot">
              <button
                className="mn-sidebar-item"
                onClick={openSettings}
                aria-label="Settings"
              >
                <span className="mn-sidebar-item-icon">⚙</span>
                <span>Settings</span>
              </button>
            </div>
          </aside>
        )}

        <div className="mn-scroll">
          <div
            className="mn-scroll-inner mn-page"
            key={studying ? 'study' : blooming ? 'bloom' : tab}
            data-dir={(studying || blooming || !pageDir) ? undefined : pageDir}
          >{body}</div>
        </div>

        {settingsOpen && (
          <Settings
            onClose={() => { setSettingsOpen(false); refresh(); }}
            onChanged={refresh}
            theme={theme}
            onThemeChange={(t) => {
              setTheme(t);
              try { localStorage.setItem('hanzi_theme', t); } catch {}
            }}
            user={user}
            authError={authError}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            signingIn={signingIn}
            authResolved={authResolved}
            onUpgrade={() => { setSettingsOpen(false); setUpgradeError(null); setPaywallFor('pro'); }}
            onManageSubscription={() => { openCustomerPortal().catch(() => {}); }}
            isAdmin={admin}
            onOpenTeacher={() => { setSettingsOpen(false); setTeacherOpen(true); }}
          />
        )}

        {teacherOpen && admin && (
          <TeacherMode user={user} onClose={() => setTeacherOpen(false)} />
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

        {isDesktop && (
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            onAction={handlePaletteAction}
            onPickWord={handlePaletteWord}
            weakCount={weakCount(snapshot.srsMap)}
            isAdmin={admin}
          />
        )}

        {!isDesktop && !studying && !blooming && (
          <nav className="mn-tabbar" role="tablist" aria-label="Primary navigation">
            <span
              className={`mn-tab-indicator ${tabInd.ready ? 'is-ready' : ''}`}
              aria-hidden="true"
              style={{ '--ind-x': `${tabInd.x}px`, '--ind-w': `${tabInd.w}px` }}
            />
            {TABS.map(t => (
              <button
                key={t.key}
                ref={(el) => { tabRefs.current[t.key] = el; }}
                role="tab"
                aria-selected={tab === t.key}
                aria-label={t.label}
                className={`mn-tab ${tab === t.key ? 'is-active' : ''}`}
                onClick={() => setTab(t.key)}
              >
                <span className="mn-tab-icon" aria-hidden="true" style={{ position: 'relative' }}>
                  <TabIcon name={t.key} />
                  {t.key === 'tales' && <TabBadge count={unseenTales.length} />}
                  {t.key === 'teahouse' && !snapshot.hsk1Complete && <LockBadge />}
                </span>
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}

// Quiet unseen-unlock marker on a nav tab. A plain dot for one, a tiny numeric
// pill for several. The ring (box-shadow in the tab's surface colour) keeps it
// legible against the glyph behind it.
// Mobile tab-bar icons. The old set mixed two geometric glyphs (◐/◔) with three
// hanzi (字/书/茶), which read as inconsistent tiny text rather than icons. These
// are a single coherent line-icon set (24px, 1.6 stroke, currentColor) so the
// active tint cascades in via `.mn-tab.is-active`. Desktop keeps its hanzi
// glyphs in the sidebar — there the bilingual mark is on-brand; a bottom tab bar
// wants real icons.
function TabIcon({ name }) {
  const common = {
    width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.6,
    strokeLinecap: 'round', strokeLinejoin: 'round',
    'aria-hidden': true,
  };
  switch (name) {
    case 'home': // sun — the daily "Today" rhythm
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3.6" />
          <path d="M12 3.2v2.1M12 18.7v2.1M3.2 12h2.1M18.7 12h2.1M5.8 5.8l1.5 1.5M16.7 16.7l1.5 1.5M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5" />
        </svg>
      );
    case 'library': // stacked cards — the vocabulary collection
      return (
        <svg {...common}>
          <rect x="8" y="7.5" width="11.5" height="12" rx="2.4" />
          <path d="M15.5 7.5V6A2 2 0 0 0 13.5 4H6.5A2 2 0 0 0 4.5 6v9.5A2 2 0 0 0 6.5 17.5H8" />
        </svg>
      );
    case 'tales': // open book — stories to read
      return (
        <svg {...common}>
          <path d="M12 6.6C10.3 5.4 8 4.7 5.6 4.7c-.9 0-1.8.1-2.6.3v12.6c.8-.2 1.7-.3 2.6-.3 2.4 0 4.7.7 6.4 1.9 1.7-1.2 4-1.9 6.4-1.9.9 0 1.8.1 2.6.3V5c-.8-.2-1.7-.3-2.6-.3-2.4 0-4.7.7-6.4 1.9z" />
          <path d="M12 6.6v11.3" />
        </svg>
      );
    case 'teahouse': // teacup — conversation with Yun
      return (
        <svg {...common}>
          <path d="M5 9.5h11.5V13a4.75 4.75 0 0 1-4.75 4.75h-2A4.75 4.75 0 0 1 5 13V9.5z" />
          <path d="M16.5 10.5h1.4a2.1 2.1 0 0 1 0 4.2h-1.1" />
          <path d="M8.5 3.6c-.5.8-.5 1.7 0 2.5M12 3.6c-.5.8-.5 1.7 0 2.5" />
          <path d="M4.5 20.4h12.5" />
        </svg>
      );
    case 'stats': // ascending bars — progress over time
      return (
        <svg {...common} strokeWidth="2.2">
          <path d="M5.5 19v-5.5M12 19V9M18.5 19V5.5" />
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
        position: 'absolute', top: -3, right: -7,
        minWidth: many ? 15 : 8, height: many ? 15 : 8,
        padding: many ? '0 3px' : 0, boxSizing: 'border-box',
        borderRadius: 999, background: 'var(--mn-tint)', color: '#fff',
        fontSize: 10, fontWeight: 700, lineHeight: 1,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 0 0 2px var(--mn-surface)',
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
    <span style={{
      fontFamily: 'var(--mn-font-mono)',
      fontSize: 10, fontWeight: 700, lineHeight: 1, letterSpacing: '0.02em',
      padding: '2px 5px', borderRadius: 5, whiteSpace: 'nowrap',
      background: 'color-mix(in oklab, var(--mn-text) 9%, transparent)',
      color: 'var(--mn-text-3)',
    }}>HSK 1+</span>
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

// Shown in place of the Tea House until the learner has studied every HSK 1 word.
// Conversation only rewards once there are words to lean on, so we hold Yun back,
// show how close they are, and point them at studying. Applies to free and Pro
// alike; the Pro paywall (if enabled) only kicks in once this gate clears.
function TeaHouseLocked({ studied, total, isDesktop, onStudy }) {
  const pct = total > 0 ? Math.min(100, Math.round((studied / total) * 100)) : 0;
  const remaining = Math.max(0, total - studied);
  return (
    <div style={{
      maxWidth: 460, margin: '0 auto',
      padding: isDesktop ? '40px 0' : '24px 20px',
      minHeight: '62vh', justifyContent: 'center',
      display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
    }}>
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
        Yun is your personal conversation partner — she chats only in Chinese, but she knows which words you've
        studied, how well you know each one, and whether your strength is reading, listening, or speaking.
      </p>
      <p className="mn-body" style={{ color: 'var(--mn-text-2)', maxWidth: 400, marginBottom: 24, lineHeight: 1.6 }}>
        She leans on what you already know and stretches you just past it: enough to keep growing, never enough to
        drown. Finish <strong>HSK&nbsp;1</strong> first so she has the foundation to push you comfortably — from your
        very first 你好.
      </p>

      <div style={{ width: '100%', maxWidth: 320, marginBottom: 26 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <span className="mn-caption" style={{ fontSize: 12 }}>HSK 1 studied</span>
          <span className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>{studied} / {total}</span>
        </div>
        <div style={{ height: 8, borderRadius: 999, overflow: 'hidden', background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)' }}>
          <div style={{ height: '100%', width: `${pct}%`, borderRadius: 999, background: 'var(--mn-tint)', transition: 'width .4s ease' }} />
        </div>
        <div className="mn-caption" style={{ fontSize: 12, marginTop: 8, color: 'var(--mn-text-3)' }}>
          {remaining > 0 ? `${remaining} more ${remaining === 1 ? 'word' : 'words'} to go` : 'Ready — open the Tea House!'}
        </div>
      </div>

      <button className="mn-cta" style={{ maxWidth: 320 }} onClick={onStudy}>Keep studying</button>
    </div>
  );
}
