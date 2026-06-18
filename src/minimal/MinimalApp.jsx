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
import { loadGame, saveGame, SAVE_KEY } from '../utils/saveLoad.js';
import { useViewport } from './useViewport.js';
import { onAuthChange, signInWithGoogle, signOutUser, loadFromCloud } from '../firebase';

const TABS = [
  { key: 'home',     label: 'Today',     icon: '◐', glyph: '日' },
  { key: 'library',  label: 'Library',   icon: '字', glyph: '字' },
  { key: 'tales',    label: 'Tales',     icon: '书', glyph: '书' },
  { key: 'teahouse', label: 'Tea House', icon: '茶', glyph: '茶' },
  { key: 'stats',    label: 'Progress',  icon: '◔', glyph: '进' },
];

export default function MinimalApp() {
  const [tab, setTab] = useState('home');
  const [snapshot, setSnapshot] = useState(() => loadSnapshot());
  const [studying, setStudying] = useState(false);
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
  const { isDesktop } = useViewport();

  // Track Google auth state. Lives here (not in Settings) so the cloud merge
  // survives the popup-blocked redirect path, which reloads the page with
  // Settings closed.
  useEffect(() => {
    const unsub = onAuthChange(setUser);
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
    try {
      await signInWithGoogle();
      // Popup path resolves here → onAuthChange fires → merge effect runs.
      // Redirect path navigates away and resumes after reload.
    } catch (e) {
      setAuthError(
        /not configured/i.test(e?.message || '')
          ? 'Cloud sync isn’t set up in this build.'
          : (e?.message || 'Sign-in failed')
      );
    }
  };

  const handleSignOut = () => { signOutUser(); setAuthError(null); };
  const [needsOnboarding, setNeedsOnboarding] = useState(() => {
    const save = loadGame();
    return !save || !Array.isArray(save.hskLevels) || save.hskLevels.length === 0;
  });
  const refresh = () => setSnapshot(loadSnapshot());

  useEffect(() => {
    const refresh = () => setSnapshot(loadSnapshot());
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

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
  const openLibrary = () => setTab('library');
  const openSettings = () => setSettingsOpen(true);

  const handlePaletteAction = (key) => {
    if (key === 'study') goStudy();
    else if (key === 'weak') goStudy(null, { weakOnly: true });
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
  } else if (tab === 'home') {
    body = <Home snapshot={snapshot} onStudy={goStudy} onOpenLibrary={openLibrary}
                 onOpenSettings={isDesktop ? null : openSettings} isDesktop={isDesktop} />;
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
          <Onboarding onDone={() => { setNeedsOnboarding(false); refresh(); }} />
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
                <span className="mn-sidebar-item-icon" aria-hidden="true">{t.glyph}</span>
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
                <span className="mn-tab-icon" aria-hidden="true">{t.icon}</span>
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
