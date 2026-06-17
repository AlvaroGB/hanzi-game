import { useEffect, useState } from 'react';
import './tokens.css';
import { loadSnapshot } from './data.js';
import Home from './Home.jsx';
import Library from './Library.jsx';
import Stats from './Stats.jsx';
import Study from './Study.jsx';
import Settings from './Settings.jsx';
import Onboarding from './Onboarding.jsx';
import { loadGame } from '../utils/saveLoad.js';
import { useViewport } from './useViewport.js';

const TABS = [
  { key: 'home',    label: 'Today',    icon: '◐', glyph: '日' },
  { key: 'library', label: 'Library',  icon: '字', glyph: '字' },
  { key: 'stats',   label: 'Progress', icon: '◔', glyph: '进' },
];

export default function MinimalApp() {
  const [tab, setTab] = useState('home');
  const [snapshot, setSnapshot] = useState(() => loadSnapshot());
  const [studying, setStudying] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { isDesktop } = useViewport();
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

  const goStudy = () => setStudying(true);
  const exitStudy = () => { setStudying(false); refresh(); };
  const openLibrary = () => setTab('library');
  const openSettings = () => setSettingsOpen(true);

  let body;
  if (studying) {
    body = <Study snapshot={snapshot} onExit={exitStudy} isDesktop={isDesktop} />;
  } else if (tab === 'home') {
    body = <Home snapshot={snapshot} onStudy={goStudy} onOpenLibrary={openLibrary}
                 onOpenSettings={isDesktop ? null : openSettings} isDesktop={isDesktop} />;
  } else if (tab === 'library') {
    body = <Library snapshot={snapshot} onClose={() => setTab('home')} isDesktop={isDesktop} />;
  } else {
    body = <Stats snapshot={snapshot} isDesktop={isDesktop} />;
  }

  if (needsOnboarding) {
    return (
      <div className="mn-root">
        <div className={`mn-app ${isDesktop ? 'is-desktop' : ''}`}>
          <Onboarding onDone={() => { setNeedsOnboarding(false); refresh(); }} />
        </div>
      </div>
    );
  }

  return (
    <div className="mn-root">
      <div className={`mn-app ${isDesktop ? 'is-desktop' : ''}`}>
        {/* Desktop sidebar */}
        {isDesktop && !studying && (
          <aside className="mn-sidebar">
            <div className="mn-sidebar-brand">
              <div className="mn-sidebar-brand-mark">字</div>
              <div className="mn-sidebar-brand-label">Hanzi</div>
            </div>
            {TABS.map(t => (
              <button
                key={t.key}
                aria-selected={tab === t.key}
                className={`mn-sidebar-item ${tab === t.key ? 'is-active' : ''}`}
                onClick={() => setTab(t.key)}
              >
                <span className="mn-sidebar-item-icon">{t.glyph}</span>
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
          <div className="mn-scroll-inner">{body}</div>
        </div>

        {settingsOpen && (
          <Settings
            onClose={() => { setSettingsOpen(false); refresh(); }}
            onChanged={refresh}
          />
        )}

        {!isDesktop && !studying && (
          <nav className="mn-tabbar" role="tablist">
            {TABS.map(t => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                className={`mn-tab ${tab === t.key ? 'is-active' : ''}`}
                onClick={() => setTab(t.key)}
              >
                <span className="mn-tab-icon">{t.icon}</span>
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
