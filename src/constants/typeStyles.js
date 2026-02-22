// ── Grammar type styling — color-coded badges for word types ──
const TYPE_STYLES = {
  noun:          { label: '名 Noun',     bg: 'bg-blue-900/60 text-blue-300' },
  verb:          { label: '动 Verb',     bg: 'bg-red-900/60 text-red-300' },
  adjective:     { label: '形 Adj',      bg: 'bg-green-900/60 text-green-300' },
  adverb:        { label: '副 Adv',      bg: 'bg-yellow-900/60 text-yellow-300' },
  pronoun:       { label: '代 Pron',     bg: 'bg-purple-900/60 text-purple-300' },
  'measure word': { label: '量 MW',      bg: 'bg-teal-900/60 text-teal-300' },
  number:        { label: '数 Num',      bg: 'bg-orange-900/60 text-orange-300' },
  preposition:   { label: '介 Prep',     bg: 'bg-cyan-900/60 text-cyan-300' },
  conjunction:   { label: '连 Conj',     bg: 'bg-pink-900/60 text-pink-300' },
  particle:      { label: '助 Part',     bg: 'bg-stone-700/60 text-stone-300' },
  'modal verb':  { label: '能 Modal',    bg: 'bg-rose-900/60 text-rose-300' },
  interjection:  { label: '叹 Interj',   bg: 'bg-amber-900/60 text-amber-300' },
  phrase:        { label: '短语 Phrase',  bg: 'bg-indigo-900/60 text-indigo-300' },
};

export default TYPE_STYLES;
