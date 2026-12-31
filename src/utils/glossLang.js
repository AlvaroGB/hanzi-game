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
