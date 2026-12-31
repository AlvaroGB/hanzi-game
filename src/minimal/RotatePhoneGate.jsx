// Phones are portrait-only. Installed PWA on a phone → ask the OS to lock
// portrait (best effort, fails silently). In a browser tab a phone held
// sideways can't be locked, so a full-screen "rotate your phone" notice covers
// the broken layout (shown by CSS only for landscape + short + coarse pointer;
// tablets and desktop never match). Always mounted, zero cost when hidden.
import { useEffect, useState } from 'react';
import { effectiveTheme, readThemePreference } from './themePreference.js';
import { useUiLanguage } from './useUiLanguage.js';

function lockPhonePortrait() {
  try {
    if (typeof window === 'undefined') return;
    const standalone = window.matchMedia?.('(display-mode: standalone)')?.matches
      || window.matchMedia?.('(display-mode: fullscreen)')?.matches;
    const s = window.screen;
    const phone = s && Math.min(s.width, s.height) < 600;
    if (!standalone || !phone) return;
    const p = s.orientation?.lock?.('portrait');
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch { /* unsupported — ignore */ }
}

export default function RotatePhoneGate() {
  const { t } = useUiLanguage();
  useEffect(() => { lockPhonePortrait(); }, []);
  // This sits outside MinimalApp's .mn-root, so mirror its resolved theme:
  // applyDocumentTheme() stamps html[data-dm-theme] on every theme change.
  const [theme, setTheme] = useState(() => (
    document.documentElement.getAttribute('data-dm-theme') || effectiveTheme(readThemePreference())
  ));
  useEffect(() => {
    const el = document.documentElement;
    const sync = () => setTheme(el.getAttribute('data-dm-theme') || effectiveTheme(readThemePreference()));
    const mo = new MutationObserver(sync);
    mo.observe(el, { attributes: true, attributeFilter: ['data-dm-theme'] });
    sync();
    return () => mo.disconnect();
  }, []);
  return (
    <div className="mn-root mn-rotate-gate" data-theme={theme} role="alert" data-testid="rotate-phone">
      <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true">
        <rect x="19" y="6" width="18" height="34" rx="4" stroke="currentColor" strokeWidth="2.4" />
        <path d="M26 35h4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M12 46c6 5 18 5 26-1m0 0l-6-1m6 1l1-6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <p className="mn-rotate-gate-title">{t('Rotate your phone')}</p>
      <p className="mn-rotate-gate-sub">{t('Duōmiàn works best upright.')}</p>
    </div>
  );
}
