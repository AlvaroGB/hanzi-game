// ── Grammar type styling — color-coded badges for word types ──
// `label` format: "汉字 Full English" — always spelled out, never abbreviated
// `accent` is a raw hex color used for inline style borders (card left-border, etc.)
const TYPE_STYLES = {
  noun:          { label: '名 Noun',          bg: 'bg-blue-900/60 text-blue-300',    accent: '#3b82f6' },
  verb:          { label: '动 Verb',          bg: 'bg-red-900/60 text-red-300',      accent: '#ef4444' },
  adjective:     { label: '形 Adjective',     bg: 'bg-green-900/60 text-green-300',  accent: '#22c55e' },
  adverb:        { label: '副 Adverb',        bg: 'bg-yellow-900/60 text-yellow-300', accent: '#eab308' },
  pronoun:       { label: '代 Pronoun',       bg: 'bg-purple-900/60 text-purple-300', accent: '#a855f7' },
  'measure word': { label: '量 Measure Word', bg: 'bg-teal-900/60 text-teal-300',    accent: '#14b8a6' },
  number:        { label: '数 Number',        bg: 'bg-orange-900/60 text-orange-300', accent: '#f97316' },
  preposition:   { label: '介 Preposition',   bg: 'bg-cyan-900/60 text-cyan-300',    accent: '#06b6d4' },
  localizer:     { label: '方 Localizer',     bg: 'bg-sky-900/60 text-sky-300',      accent: '#0ea5e9' },
  conjunction:   { label: '连 Conjunction',   bg: 'bg-pink-900/60 text-pink-300',    accent: '#ec4899' },
  particle:      { label: '助 Particle',      bg: 'bg-stone-700/60 text-stone-300',  accent: '#78716c' },
  'modal verb':  { label: '能 Modal Verb',    bg: 'bg-rose-900/60 text-rose-300',    accent: '#f43f5e' },
  interjection:  { label: '叹 Interjection',  bg: 'bg-amber-900/60 text-amber-300',  accent: '#f59e0b' },
  phrase:        { label: '短语 Phrase',       bg: 'bg-indigo-900/60 text-indigo-300', accent: '#6366f1' },
};

export default TYPE_STYLES;
