import { useEffect, useState } from 'react';
import { useUiLanguage } from './useUiLanguage.js';
import {
  effectiveTheme,
  systemPrefersDark,
  themeAfterToggle,
  themeToggleLabel,
} from './themePreference.js';

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

/**
 * Sun while the screen is dark (offers day), moon while it is light.
 * Writes the same hanzi_theme values as Settings → Appearance.
 */
export default function ThemeToggle({ theme = 'auto', onThemeChange, variant = 'header' }) {
  const { t } = useUiLanguage();
  const [prefersDark, setPrefersDark] = useState(systemPrefersDark);

  useEffect(() => {
    const mq = typeof matchMedia === 'function'
      ? matchMedia('(prefers-color-scheme: dark)')
      : null;
    if (!mq) return undefined;
    const onChange = () => setPrefersDark(!!mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const effective = effectiveTheme(theme, prefersDark);
  const label = t(themeToggleLabel(effective));

  return (
    <button
      type="button"
      className={`mn-theme-toggle${variant === 'sidebar' ? ' is-sidebar' : ''}`}
      aria-label={label}
      title={label}
      data-mode={effective}
      onClick={() => onThemeChange?.(themeAfterToggle(theme, prefersDark))}
    >
      {effective === 'dark' ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
