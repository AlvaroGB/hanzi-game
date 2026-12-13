// ── Grammar rules: resolve copy for the learner's app language ───────────────
// English lives on each rule in hskGrammar.js. Castilian Spanish (and L1
// comparisons to Spanish, not English) lives in hskGrammar.es.js.
// UI language key matches the rest of the app: localStorage `hanzi_ui_language`.

import HSK_GRAMMAR_ES from '../constants/hskGrammar.es.js';

export const UI_LANGUAGE_STORAGE_KEY = 'hanzi_ui_language';
/** Same-tab notify so Grammar / Settings update without a full reload. */
export const UI_LANGUAGE_CHANGED_EVENT = 'hanzi-ui-language-changed';

/** Normalize stored / passed language to `en` | `spanish`. */
export function normalizeUiLanguage(lang) {
  if (!lang) return 'en';
  const s = String(lang).toLowerCase();
  if (s === 'spanish' || s === 'es' || s.startsWith('es-') || s.startsWith('es_')) return 'spanish';
  return 'en';
}

/** Read app language from localStorage (unscoped key + scoped save variants). */
export function getUiLanguage() {
  try {
    if (typeof localStorage === 'undefined') return 'en';
    const direct = localStorage.getItem(UI_LANGUAGE_STORAGE_KEY);
    if (direct != null && direct !== '') return normalizeUiLanguage(direct);
    // HanziSamurai may write scoped keys like `<saveKey>:hanzi_ui_language`.
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k || !k.includes(UI_LANGUAGE_STORAGE_KEY)) continue;
      const v = localStorage.getItem(k);
      if (v != null && v !== '') return normalizeUiLanguage(v);
    }
  } catch { /* private mode */ }
  return 'en';
}

/**
 * Persist app language for meanings, grammar tips, and UI strings.
 * @returns {'en'|'spanish'}
 */
export function setUiLanguage(lang) {
  const code = normalizeUiLanguage(lang);
  const value = code === 'spanish' ? 'spanish' : 'en';
  try {
    localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, value);
  } catch { /* private mode */ }
  if (typeof window !== 'undefined' && window.dispatchEvent) {
    window.dispatchEvent(new CustomEvent(UI_LANGUAGE_CHANGED_EVENT, { detail: { lang: value } }));
  }
  return code;
}

/**
 * Localized view of a grammar rule for display.
 * @param {object} rule  English-base rule from hskGrammar.js
 * @param {string} [lang]  'en' | 'spanish' | 'es' — defaults to getUiLanguage()
 */
export function localizeGrammarRule(rule, lang) {
  if (!rule) return null;
  const code = normalizeUiLanguage(lang ?? getUiLanguage());
  if (code !== 'spanish') {
    return {
      ...rule,
      examples: (rule.examples || []).map((ex) => ({
        zh: ex.zh,
        py: ex.py,
        en: ex.en || '',
        gloss: ex.en || '',
      })),
      uiLabels: UI_LABELS.en,
    };
  }

  const es = HSK_GRAMMAR_ES[rule.id] || {};
  const examples = (rule.examples || []).map((ex, i) => {
    const gloss = (es.examples && es.examples[i]) || ex.es || ex.en || '';
    return { zh: ex.zh, py: ex.py, en: gloss, gloss };
  });

  const drillPrompt = es.drillPrompt || rule.drillPrompt || null;

  return {
    ...rule,
    title: es.title || rule.title,
    function: es.function || rule.function,
    pattern: es.pattern || rule.pattern,
    tip: es.tip || rule.tip,
    summary: es.summary || rule.summary,
    examples,
    drillPrompt: drillPrompt
      ? {
          question: String(drillPrompt.question || '').trim(),
          answer: String(drillPrompt.answer || '').trim(),
        }
      : rule.drillPrompt,
    uiLabels: UI_LABELS.spanish,
  };
}

const UI_LABELS = {
  en: {
    pattern: 'Pattern',
    whatItDoes: 'What it does',
    tip: 'Tip',
    examples: 'Examples',
    opensAfter: (n) => `Opens after ${n} meanings studied`,
    lockedBody: 'Keep studying meanings — this pattern unlocks automatically when you hit the milestone.',
    opensAtHsk: (n) => `HSK ${n} · not in your study plan`,
    lockedByLevelBody: 'Add this HSK level in Settings to open these grammar rules.',
    studyNow: 'Study now',
    practicePatterns: 'Practice patterns',
    locked: 'locked',
    openCount: (u, t, s) => `${u} / ${t} open · ${s} meanings studied`,
    filterAll: 'All',
    filterHsk: (n) => `HSK ${n}`,
    back: '← Back',
    wordsPlus: (n) => `${n}+ meanings`,
    hskLevelShort: (n) => `HSK ${n}`,
  },
  spanish: {
    pattern: 'Esquema',
    whatItDoes: 'Para qué sirve',
    tip: 'Consejo',
    examples: 'Ejemplos',
    opensAfter: (n) => `Se abre tras ${n} significados estudiados`,
    lockedBody: 'Sigue estudiando significados: este patrón se desbloquea solo al llegar al hito.',
    opensAtHsk: (n) => `HSK ${n} · fuera de tu plan`,
    lockedByLevelBody: 'Añade este nivel HSK en Ajustes para abrir estas reglas.',
    studyNow: 'Estudiar ahora',
    practicePatterns: 'Practicar patrones',
    locked: 'bloqueado',
    openCount: (u, t, s) => `${u} / ${t} abiertas · ${s} significados estudiados`,
    filterAll: 'Todas',
    filterHsk: (n) => `HSK ${n}`,
    back: '← Volver',
    wordsPlus: (n) => `${n}+ significados`,
    hskLevelShort: (n) => `HSK ${n}`,
  },
};

export function grammarUiLabels(lang) {
  const code = normalizeUiLanguage(lang ?? getUiLanguage());
  return UI_LABELS[code] || UI_LABELS.en;
}
