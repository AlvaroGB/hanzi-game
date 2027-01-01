// One rule for every gloss/hint a drill shows: use the learner's meaning
// language and NOTHING else. A missing translation renders as '' (so the caller
// shows nothing) — never a fallback to another language.
//   'en'      → entry.english
//   'spanish' → entry.spanish

/** @param {{english?: string, spanish?: string}|null} entry @param {'en'|'spanish'} [lang] */
export function glossForLang(entry, lang = 'en') {
  if (!entry) return '';
  const raw = lang === 'spanish' ? entry.spanish : entry.english;
  return typeof raw === 'string' ? raw.trim() : '';
}

/**
 * Same rule for an example sentence's translation (sentence rows use `en` /
 * `spanish`). Learner's language only; missing → '' (caller shows nothing).
 * @param {{en?: string, spanish?: string}|null} sample @param {'en'|'spanish'} [lang]
 */
export function sentenceGlossForLang(sample, lang = 'en') {
  if (!sample) return '';
  const raw = lang === 'spanish' ? sample.spanish : sample.en;
  return typeof raw === 'string' ? raw.trim() : '';
}
