import { useEffect, useState } from 'react';
import './tokens.css';
import { loadSnapshot } from './data.js';
import Home from './Home.jsx';
import Library from './Library.jsx';
import Stats from './Stats.jsx';
import Study from './Study.jsx';

const TABS = [
  { key: 'home',    label: 'Today',    icon: '◐' },
  { key: 'library', label: 'Library',  icon: '字' },
  { key: 'stats',   label: 'Progress', icon: '◔' },
];

export default function MinimalApp() {
  const [tab, setTab] = useState('home');
  const [snapshot, setSnapshot] = useState(() => loadSnapshot());
  const [studying, setStudying] = useState(false);

  // Refresh snapshot when returning from study, and on storage changes
  useEffect(() => {
    const refresh = () => setSnapshot(loadSnapshot());
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  useEffect(() => {
    // Force light/dark mode to follow OS — strip any inherited dark class
    document.documentElement.classList.remove('dark');
    return () => { /* leave as-is on unmount */ };
  }, []);

  const goStudy = () => setStudying(true);
  const exitStudy = () => { setStudying(false); setSnapshot(loadSnapshot()); };
  const openLibrary = () => setTab('library');

  let body;
  if (studying) {
    body = <Study snapshot={snapshot} onExit={exitStudy} />;
  } else if (tab === 'home') {
    body = <Home snapshot={snapshot} onStudy={goStudy} onOpenLibrary={openLibrary} />;
  } else if (tab === 'library') {
    body = <Library snapshot={snapshot} onClose={() => setTab('home')} />;
  } else {
    body = <Stats snapshot={snapshot} />;
  }

  return (
    <div className="mn-root">
      <div className="mn-app">
        <div className="mn-scroll">{body}</div>

        {!studying && (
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
