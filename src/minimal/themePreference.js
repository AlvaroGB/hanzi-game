// Day/night preference. Same key Settings → Appearance already writes
// (localStorage "hanzi_theme": auto | light | dark). The inline script in
// index.html is the pre-paint twin of applyDocumentTheme — keep them in sync.

export const THEME_STORAGE_KEY = 'hanzi_theme';

export const THEME_COLORS = {
  light: '#f1ece1',
  dark: '#14110c',
};

export function readThemePreference() {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'auto') return stored;
  } catch { /* private mode */ }
  return 'auto';
}

export function systemPrefersDark() {
  try {
    return !!(typeof matchMedia === 'function'
      && matchMedia('(prefers-color-scheme: dark)').matches);
  } catch {
    return false;
  }
}

/** Resolved light/dark. "auto" follows the system. */
export function effectiveTheme(pref, prefersDark = systemPrefersDark()) {
  if (pref === 'dark') return 'dark';
  if (pref === 'light') return 'light';
  return prefersDark ? 'dark' : 'light';
}

/** What the toggle offers next. A click leaves "auto" for an explicit choice. */
export function themeAfterToggle(pref, prefersDark = systemPrefersDark()) {
  return effectiveTheme(pref, prefersDark) === 'dark' ? 'light' : 'dark';
}

export function themeToggleLabel(effective) {
  return effective === 'dark' ? 'Switch to day mode' : 'Switch to night mode';
}

/** Paint html/body/#root before and after React so the paper colour does not flash. */
export function applyDocumentTheme(pref, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc?.documentElement) return effectiveTheme(pref, false);
  const effective = effectiveTheme(pref);
  const bg = THEME_COLORS[effective];
  const root = doc.documentElement;
  root.setAttribute('data-dm-theme', effective);
  root.style.backgroundColor = bg;
  root.style.colorScheme = effective;
  if (doc.body) doc.body.style.backgroundColor = bg;
  const appRoot = doc.getElementById?.('root');
  if (appRoot) appRoot.style.backgroundColor = bg;
  const metas = doc.querySelectorAll?.('meta[name="theme-color"]');
  if (metas) {
    for (const meta of metas) {
      meta.setAttribute('content', bg);
      meta.removeAttribute('media');
    }
  }
  return effective;
}
