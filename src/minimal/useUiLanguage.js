// ── App language for the minimal UI ─────────────────────────────────────────
// The translation table in utils/i18n.js has held hundreds of Castilian strings
// for a long time, but every `t()` caller lived in the DEPRECATED src/components
// legacy shell. MinimalApp — the active product UI — never called it, which is
// why switching to Español visibly changed almost nothing: the handful of words
// that did change came from one-off `lang === 'spanish' ? … : …` ternaries.
//
// This hook is the missing bridge. It owns the "which language, and re-render
// when it changes" concern once, instead of each screen hand-rolling the three
// listeners (GrammarRules.jsx did exactly that, and was the only one).
//
// Usage:
//   const { t, lang, isSpanish } = useUiLanguage();
//   <div>{t('Settings')}</div>
//
// Keys ARE the English source string, so `t()` degrades to readable English for
// anything not yet translated — a partially covered screen never shows a raw
// key like `settings.title`. That property is what makes translating the app
// screen-by-screen safe.

import { useEffect, useMemo, useState } from 'react';
import {
  getUiLanguage,
  UI_LANGUAGE_STORAGE_KEY,
  UI_LANGUAGE_CHANGED_EVENT,
} from '../utils/grammarLocale.js';
import { t as translate, subscribeToUIStringOverrides } from '../utils/i18n.js';

/**
 * @returns {{ lang: 'en'|'spanish', isSpanish: boolean, t: (key: string, vars?: object) => string }}
 */
export function useUiLanguage() {
  const [lang, setLang] = useState(() => getUiLanguage());
  // Bumped when the in-app translation editor rewrites a string, so an override
  // shows up without a reload (the editor is how translations get corrected).
  const [overrideTick, setOverrideTick] = useState(0);

  useEffect(() => {
    const sync = () => setLang(getUiLanguage());
    // `storage` covers another tab; the custom event covers this one; `focus`
    // catches a write that happened while this tab was backgrounded.
    const onStorage = (e) => {
      if (!e || e.key === UI_LANGUAGE_STORAGE_KEY || e.key == null) sync();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', sync);
    window.addEventListener(UI_LANGUAGE_CHANGED_EVENT, sync);
    const unsubscribe = subscribeToUIStringOverrides(() => setOverrideTick((n) => n + 1));
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', sync);
      window.removeEventListener(UI_LANGUAGE_CHANGED_EVENT, sync);
      unsubscribe?.();
    };
  }, []);

  const t = useMemo(() => {
    // overrideTick is read purely to re-make `t` after the translation editor
    // rewrites a string: `translate` reads the override table at call time, so
    // a stale `t` identity would leave memoized consumers showing the old copy.
    void overrideTick;
    return (key, vars) => translate(lang, key, vars);
  }, [lang, overrideTick]);

  return { lang, isSpanish: lang === 'spanish', t };
}

export default useUiLanguage;
