import { useEffect, useRef, useState } from 'react';
import './tokens.css';
import { loadSnapshot, weakCount } from './data.js';
import Home from './Home.jsx';
import Library from './Library.jsx';
import Stats from './Stats.jsx';
import Study from './Study.jsx';
import Settings from './Settings.jsx';
import Onboarding from './Onboarding.jsx';
import CommandPalette from './CommandPalette.jsx';
import Tales from './Tales.jsx';
import TeaHouse from './TeaHouse.jsx';
import RankUpCelebration from './RankUpCelebration.jsx';
import { DAILY_TIERS, GOAL_TIER } from './dailyTiers.js';

// Index of the goal tier (鳄鱼 Alligator) in the ladder — used to tell a
// "you cleared the goal" celebration apart from an over-and-above ascent.
const GATE_INDEX = DAILY_TIERS.indexOf(GOAL_TIER);
import SentenceBloom from './SentenceBloom.jsx';
import Paywall from './Paywall.jsx';
import { isLocked, paywallEnabled } from './plan.js';
import { startCheckout, subscribeEntitlement, openCustomerPortal, bootstrapAccount } from './checkout.js';
import { loadGame, saveGame, SAVE_KEY, mergeSaves, srsSignature, isForeignSave } from '../utils/saveLoad.js';
import { clearOnSignOut } from '../utils/progressReset.js';
import { updateStreak, getDailyWordProgress } from '../utils/streak.js';
import {
  seedUnlockedBaseline, collectNewlyUnlocked,
  getUnseenUnlocked, markTalesSeen,
} from '../utils/tales.js';
import {
  seedDrillBaseline, collectNewlyUnlockedDrills,
  seedStreakBaseline, collectStreakMilestone,
  seedHskBaseline, collectHskBeaten,
  logTaleUnlocks, getNotificationLog,
  markNotificationRead, markAllNotificationsRead,
  seedNotificationLogIfEmpty,
} from './notifications.js';
import { noteHskBeaten, noteStreakMilestone } from './yunMemory.js';
import { useViewport } from './useViewport.js';
import { onAuthChange, signInWithGoogle, signOutUser, loadFromCloud, firebaseConfigured, friendlyAuthError } from '../firebase';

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

export default function MinimalApp() {
  const [tab, setTabRaw] = useState('home');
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
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pendingWord, setPendingWord] = useState(null);
  const [focusSkill, setFocusSkill] = useState(null);
  const [focusDrill, setFocusDrill] = useState(null);
  const [weakOnly, setWeakOnly] = useState(false);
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
    seedDrillBaseline(snap.itemsStudied);
    seedStreakBaseline(snap.streak?.count || 0);
    seedHskBaseline(snap.hskBeaten);
    // Backfill already-earned drills as read entries so the Today notifications
    // box is never empty, then surface them.
    seedNotificationLogIfEmpty(snap.itemsStudied);
    setNotifLog(getNotificationLog());
  }, []);

  useEffect(() => {
    const onStorage = () => setSnapshot(loadSnapshot());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Tab navigation. Opening Tales acknowledges every pending unlock — clears the
  // nav badge.
  const setTab = (t) => {
    // Pro gate: a free user tapping a locked feature gets the paywall, not the
    // feature. No-op when the paywall is dormant (the default).
    if (t === 'teahouse' && isLocked('teahouse')) { setPaywallFor('teahouse'); return; }
    if (t === 'tales') {
      setHighlightTales(unseenTales);   // snapshot before the badge is cleared
      markTalesSeen();
      setUnseenTales([]);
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

  // Global ⌘K / Ctrl+K — opens command palette (desktop only)
  useEffect(() => {
    if (!isDesktop) return;
    const onKey = (e) => {
      const meta = e.metaKey || e.ctrlKey;
      if (meta && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setPaletteOpen(o => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDesktop]);

  const goStudy = (skill = null, opts = {}) => {
    beginSessionRankWatch();
    setFocusSkill(skill);
    setFocusDrill(opts.drill || null);
    setWeakOnly(!!opts.weakOnly);
    setStudyWordId(opts.wordId || null);
    setStudying(true);
  };
  const exitStudy = () => { setStudying(false); setFocusSkill(null); setFocusDrill(null); setWeakOnly(false); setStudyWordId(null); commitStreakIfActive(); finishSessionRankWatch(refresh()); };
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
    if (key === 'study') goStudy();
    else if (key === 'weak') goStudy(null, { weakOnly: true });
    else if (key === 'bloom') goBloom();
    else if (key === 'library') setTab('library');
    else if (key === 'tales') setTab('tales');
    else if (key === 'teahouse') setTab('teahouse');
    else if (key === 'stats') setTab('stats');
    else if (key === 'settings') openSettings();
  };
  const handlePaletteWord = (word) => {
    setTab('library');
    setPendingWord(word);
  };

  let body;
  if (studying) {
    body = <Study snapshot={snapshot} onExit={exitStudy} isDesktop={isDesktop} focusSkill={focusSkill} weakOnly={weakOnly} wordId={studyWordId} focusDrill={focusDrill} />;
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
    body = <TeaHouse isDesktop={isDesktop} />;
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
              <div className="mn-sidebar-brand-mark">字</div>
              <div className="mn-sidebar-brand-label">Hanzi</div>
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

            {TABS.map(t => (
              <button
                key={t.key}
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
                <span>{t.label}</span>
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
          <div className="mn-scroll-inner mn-page" key={studying ? 'study' : blooming ? 'bloom' : tab}>{body}</div>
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
          />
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
          />
        )}

        {!isDesktop && !studying && !blooming && (
          <nav className="mn-tabbar" role="tablist" aria-label="Primary navigation">
            {TABS.map(t => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                aria-label={t.label}
                className={`mn-tab ${tab === t.key ? 'is-active' : ''}`}
                onClick={() => setTab(t.key)}
              >
                <span className="mn-tab-icon" aria-hidden="true" style={{ position: 'relative' }}>
                  {t.icon}
                  {t.key === 'tales' && <TabBadge count={unseenTales.length} />}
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
