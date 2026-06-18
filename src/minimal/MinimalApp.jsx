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
import SentenceBloom from './SentenceBloom.jsx';
import { loadGame, saveGame, SAVE_KEY } from '../utils/saveLoad.js';
import {
  seedUnlockedBaseline, collectNewlyUnlocked,
  getUnseenUnlocked, markTalesSeen, talesCardIds, dismissTalesCard, storiesByIds,
} from '../utils/tales.js';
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
  // Tales unlocks: `unseenTales` (ids) drives the nav badge; `talesCard` (ids)
  // drives the Today celebration card. Seeded from localStorage so both survive
  // a reload. See utils/tales.js for the once-only / unseen / dismissed model.
  const [unseenTales, setUnseenTales] = useState(() => getUnseenUnlocked());
  const [talesCard, setTalesCard] = useState(() => talesCardIds());
  const [studying, setStudying] = useState(false);
  const [blooming, setBlooming] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pendingWord, setPendingWord] = useState(null);
  const [focusSkill, setFocusSkill] = useState(null);
  const [weakOnly, setWeakOnly] = useState(false);
  const [studyWordId, setStudyWordId] = useState(null);
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('hanzi_theme') || 'auto'; } catch { return 'auto'; }
  });
  const [user, setUser] = useState(null);
  const [authError, setAuthError] = useState(null);
  const [signingIn, setSigningIn] = useState(false);
  // Until the first onAuthChange fires we don't know if the user is signed in.
  // Settings reads this to avoid flashing "signed out" for a returning user.
  const [authResolved, setAuthResolved] = useState(!firebaseConfigured);
  const { isDesktop } = useViewport();

  // Track Google auth state. Lives here (not in Settings) so the cloud merge
  // survives the popup-blocked redirect path, which reloads the page with
  // Settings closed.
  useEffect(() => {
    const unsub = onAuthChange((u) => { setUser(u); setAuthResolved(true); });
    return unsub;
  }, []);

  // Merge cloud save once per signed-in uid. We write the raw cloud blob into
  // localStorage and reload so loadGame()'s existing v1→v9 migration chain
  // handles it — no migration logic duplicated here. Cloud wins when it's newer
  // or has more studied words; otherwise we push local progress up.
  const mergedUidRef = useRef(null);
  useEffect(() => {
    if (!user) { mergedUidRef.current = null; return; }
    if (mergedUidRef.current === user.uid) return;
    mergedUidRef.current = user.uid;
    (async () => {
      try {
        const cloud = await loadFromCloud(user.uid);
        let local = null;
        try { local = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch {}
        const cloudWords = cloud?.srsMap ? Object.keys(cloud.srsMap).length : 0;
        const localWords = local?.srsMap ? Object.keys(local.srsMap).length : 0;
        // `>` not `>=`: once we adopt the cloud blob, the next load sees equal
        // timestamps. With `>=` that stayed "newer" forever and re-fired the
        // reload on every load (the ref guard resets on a full reload) — an
        // infinite refresh loop for any signed-in user with cloud data.
        const cloudNewer = cloudWords > 0 && (
          !local ||
          (cloud.timestamp || 0) > (local.timestamp || 0) ||
          cloudWords > localWords
        );
        // Only swap + reload when the stored blob actually changes, so adopting
        // a save we already hold can never bounce the page.
        const cloudStr = JSON.stringify(cloud);
        if (cloudNewer && cloudStr !== localStorage.getItem(SAVE_KEY)) {
          localStorage.setItem(SAVE_KEY, cloudStr);
          window.location.reload();
          return;
        }
        // Cloud empty, identical, or local is ahead → push local up (saveGame
        // auto-syncs now that currentUser is set).
        if (local?.srsMap) saveGame(local.srsMap, local.stats, local.hskLevels);
        refresh();
      } catch {
        setAuthError('Signed in, but cloud sync failed. Progress stays local.');
      }
    })();
  }, [user]);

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

  const handleSignOut = () => { signOutUser(); setAuthError(null); };
  const [needsOnboarding, setNeedsOnboarding] = useState(() => {
    let onboarded = false;
    try { onboarded = localStorage.getItem(ONBOARDED_KEY) === '1'; } catch {}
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
    const fresh = collectNewlyUnlocked(snap.srsMap);
    if (fresh.length) {
      setUnseenTales(getUnseenUnlocked());
      setTalesCard(talesCardIds());
    }
  };

  // Seed the announced baseline once on mount so returning users aren't shown a
  // flood of cards for tales that were already unlocked before this shipped.
  useEffect(() => {
    seedUnlockedBaseline(loadSnapshot().srsMap);
  }, []);

  useEffect(() => {
    const onStorage = () => setSnapshot(loadSnapshot());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Tab navigation. Opening Tales acknowledges every pending unlock — clears the
  // nav badge and the Today card together.
  const setTab = (t) => {
    if (t === 'tales') {
      markTalesSeen();
      setUnseenTales([]);
      setTalesCard([]);
    }
    setTabRaw(t);
  };

  const dismissTalesCardNow = () => {
    dismissTalesCard();
    setTalesCard([]);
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
    setFocusSkill(skill);
    setWeakOnly(!!opts.weakOnly);
    setStudyWordId(opts.wordId || null);
    setStudying(true);
  };
  const exitStudy = () => { setStudying(false); setFocusSkill(null); setWeakOnly(false); setStudyWordId(null); refresh(); };
  const goBloom = () => setBlooming(true);
  const exitBloom = () => { setBlooming(false); refresh(); };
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
    body = <Study snapshot={snapshot} onExit={exitStudy} isDesktop={isDesktop} focusSkill={focusSkill} weakOnly={weakOnly} wordId={studyWordId} />;
  } else if (blooming) {
    body = <SentenceBloom snapshot={snapshot} onExit={exitBloom} isDesktop={isDesktop} />;
  } else if (tab === 'home') {
    body = <Home snapshot={snapshot} onStudy={goStudy} onOpenLibrary={openLibrary} onBloom={goBloom}
                 onOpenSettings={isDesktop ? null : openSettings} isDesktop={isDesktop}
                 unlockedTales={storiesByIds(talesCard)}
                 onOpenTales={() => setTab('tales')}
                 onDismissUnlock={dismissTalesCardNow} />;
  } else if (tab === 'library') {
    body = <Library
      snapshot={snapshot}
      onClose={() => setTab('home')}
      isDesktop={isDesktop}
      preselect={pendingWord}
      onConsumePreselect={() => setPendingWord(null)}
      onStudyWord={(w) => goStudy(null, { wordId: w.id })}
    />;
  } else if (tab === 'tales') {
    body = <Tales isDesktop={isDesktop} />;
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
        {isDesktop && !studying && (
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
                  fontFamily: 'var(--mn-font-mono)', fontSize: 10,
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
          <div className="mn-scroll-inner mn-page" key={studying ? 'study' : tab}>{body}</div>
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

        {!isDesktop && !studying && (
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
        fontSize: 9, fontWeight: 700, lineHeight: 1,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 0 0 2px var(--mn-surface)',
      }}
    >
      {many ? count : ''}
    </span>
  );
}
