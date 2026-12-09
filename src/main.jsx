import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { isStandaloneShell, scheduleFullscreenRecovery } from './utils/screenFade'
import { initSentry } from './sentry.js'
import { applyDocumentTheme, readThemePreference } from './minimal/themePreference.js'

initSentry();

const bootstrapStandaloneLaunch = () => {
  if (typeof window === 'undefined') return;

  applyDocumentTheme(readThemePreference());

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

// PWA service worker (public/sw.js, scope "/"): network-first HTML, cached
// hashed assets only, never touches non-GET, cross-origin, /api or saves.
// Production builds only, so `vite dev` and the dev-server e2e gate are clean.
// Also drops the old vite-plugin-pwa registration scoped to /app/.
if (import.meta.env.PROD && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.getRegistrations()
      .then((regs) => Promise.all(regs
        .filter((reg) => reg.scope !== window.location.origin + '/')
        .map((reg) => reg.unregister().catch(() => {}))))
      .catch(() => {})
      .finally(() => {
        navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
      });
  });
}

// StrictMode removed — it double-mounts effects which breaks
// the imperative canvas game loop (creates duplicate RAF loops)
createRoot(document.getElementById('root')).render(
  <App />,
)
