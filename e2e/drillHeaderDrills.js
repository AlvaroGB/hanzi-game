// Every LIVE drill in src/minimal/drills.js, as launched from the All-drills
// catalogue (skill chip + tile label). Shared by e2e/drill-header.spec.js and
// the completeness check in src/minimal/drillHeader.guard.test.js, so a new
// drill can't slip past the header guard unnoticed.
export const HEADER_DRILLS = [
  { id: 'recall', skill: 'Recall', label: 'Recall meaning' },
  { id: 'read-context', skill: 'Reading', label: 'Read in context' },
  { id: 'listening', skill: 'Listening', label: 'Word listening' },
  { id: 'tone-match', skill: 'Phonetics', label: 'Tone match' },
  { id: 'writing', skill: 'Writing', label: 'Stroke order' },
  { id: 'say-it', skill: 'Production', label: 'Say it out loud' },
  { id: 'tone-gym', skill: 'Phonetics', label: 'Tone gym' },
  { id: 'notebook-copy', skill: 'Writing', label: 'Handwriting' },
  { id: 'recall-produce', skill: 'Recall', label: 'Recall word' },
  { id: 'char-discover', skill: 'Writing', label: 'Next characters' },
  { id: 'char-meaning', skill: 'Recall', label: 'Character meaning' },
  { id: 'tone-marks', skill: 'Phonetics', label: 'Tone marks' },
  { id: 'pick-character', skill: 'Writing', label: 'Pick the character' },
  { id: 'listen-sentence', skill: 'Listening', label: 'Sentence listening' },
  { id: 'opposites', skill: 'Reading', label: 'Opposites' },
  { id: 'number-time', skill: 'Listening', label: 'Numbers & time' },
  { id: 'listen-choice', skill: 'Listening', label: 'Which word' },
  { id: 'dictation', skill: 'Listening', label: 'Dictation' },
  { id: 'assemble-word', skill: 'Production', label: 'Assemble word' },
  { id: 'sentence-builder', skill: 'Reading', label: 'Sentence builder' },
  { id: 'cloze', skill: 'Reading', label: 'Cloze' },
  { id: 'grammar', skill: 'Reading', label: 'Grammar points' },
  { id: 'speed-reading', skill: 'Reading', label: 'Speed reading' },
  { id: 'measure-word', skill: 'Recall', label: 'Measure words' },
  { id: 'synonym', skill: 'Reading', label: 'Synonyms' },
  { id: 'sentence-shadow', skill: 'Production', label: 'Sentence shadow' },
  { id: 'in-context', skill: 'Reading', label: 'In context' },
  { id: 'collocation', skill: 'Production', label: 'Collocations' },
  { id: 'look-alikes', skill: 'Reading', label: 'Look-alikes' },
  { id: 'lookalike-match', skill: 'Reading', label: 'Match twins' },
  { id: 'register', skill: 'Production', label: 'Register' },
  { id: 'word-family', skill: 'Reading', label: 'Word families' },
  { id: 'next-word', skill: 'Reading', label: 'Next word' },
  { id: 'build-word', skill: 'Writing', label: 'Build the word' },
];

// Drills that exist in drills.js but cannot be opened from the catalogue.
export const UNREACHABLE_DRILLS = {
  'sentence-bloom': 'Pro-gated: a guest sees the paywall sheet, and e2e must not sign in or fake entitlement. Renders the same shared SessionCrest (SentenceBloom.jsx).',
  'grammar-apply': 'locked until the learner has grammar-taught words in their SRS (content-ready gate, drillContentReady.js); not cheaply seedable. Same shared SessionCrest + option-tile CSS as Grammar points, which is swept.',
  'radical-recall': "status 'hidden' — not offered in the catalogue",
  'spot-radical': "status 'hidden' — not offered in the catalogue",
};
