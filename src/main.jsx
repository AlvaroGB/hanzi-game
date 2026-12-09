import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { isStandaloneShell, scheduleFullscreenRecovery } from './utils/screenFade'
import { initSentry } from './sentry.js'
import { swReloadGuard } from './utils/swReloadGuard.js'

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

// PWA service worker (public/sw.js, scope "/"): network-first HTML, cached
// hashed assets only, never touches non-GET, cross-origin, /api or saves.
// Production builds only, so `vite dev` and the dev-server e2e gate are clean.
// Also drops the old vite-plugin-pwa registration scoped to /app/.
// When a new SW takes over an already-controlled tab, swReloadGuard reloads
// only if the app is idle (Today/Home, landing); mid-sitting it waits.
if (import.meta.env.PROD && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  // First install (no controller yet) is not an update: no reload.
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => swReloadGuard.onControllerChange());
  }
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
