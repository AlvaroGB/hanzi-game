import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { isStandaloneShell, scheduleFullscreenRecovery } from './utils/screenFade'
import { initSentry } from './sentry.js'

initSentry();

const bootstrapStandaloneLaunch = () => {
  if (typeof window === 'undefined') return;

  document.documentElement.style.backgroundColor = '#08080A';
  document.body.style.backgroundColor = '#08080A';

  if (!isStandaloneShell()) return;

  document.documentElement.classList.add('pwa-standalone');
  document.body.classList.add('pwa-standalone');

  scheduleFullscreenRecovery();

  const onFirstGesture = () => {
    scheduleFullscreenRecovery();
  };

  window.addEventListener('pointerdown', onFirstGesture, { capture: true, once: true });
  window.addEventListener('touchstart', onFirstGesture, { capture: true, once: true });
  window.addEventListener('pageshow', scheduleFullscreenRecovery);
  window.addEventListener('focus', scheduleFullscreenRecovery);
  window.addEventListener('resize', scheduleFullscreenRecovery);
  window.addEventListener('orientationchange', scheduleFullscreenRecovery);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleFullscreenRecovery();
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) scheduleFullscreenRecovery();
  });
};

bootstrapStandaloneLaunch();

// Proactively recover legacy root-scope service workers (pre split).
// If a registration still exists at scope "/", force an update so it fetches
// the shipped /sw.js self-destroying worker which unregisters and clears caches.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  (async () => {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        const scope = reg?.scope || '';
        if (scope === window.location.origin + '/' && !scope.endsWith('/app/')) {
          try { await reg.update(); } catch { /* ignore */ }
        }
      }
    } catch { /* ignore */ }
  })();
}

// StrictMode removed — it double-mounts effects which breaks
// the imperative canvas game loop (creates duplicate RAF loops)
createRoot(document.getElementById('root')).render(
  <App />,
)
