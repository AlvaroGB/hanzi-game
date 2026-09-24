// Card jobs — the perceived *kind* of work on a card, independent of the
// drill's registry id. Smart Mix, Today, and named drills all read this so a
// gear change is loud and two drills that share a shell do not feel like the
// same Anki flip.
//
// Jobs are the thing the learner should be able to name after a sitting
// ("I listened", "I said it", "I traced") instead of "I flipped cards."

export const CARD_JOBS = {
  meet:  { id: 'meet',  chip: 'Meet',  verb: 'meet the word' },
  recall:{ id: 'recall',chip: 'Meaning', verb: 'recall the meaning' },
  hear:  { id: 'hear',  chip: 'Ear',   verb: 'listen for the meaning' },
  read:  { id: 'read',  chip: 'Read',  verb: 'read it in a sentence' },
  say:   { id: 'say',   chip: 'Say',   verb: 'say it in Chinese' },
  hand:  { id: 'hand',  chip: 'Hand',  verb: 'trace the character' },
  ear:   { id: 'ear',   chip: 'Tones', verb: 'hear the tones' },
  build: { id: 'build', chip: 'Build', verb: 'build it' },
  grow:  { id: 'grow',  chip: 'Grow',  verb: 'grow a sentence' },
};

const MODE_JOB = {
  recall: 'recall',
  'char-meaning': 'recall',
  'radical-quiz': 'recall',
  listening: 'hear',
  'listen-sentence': 'hear',
  'listen-choice': 'hear',
  dictation: 'hear',
  'number-time': 'hear',
  reading: 'read',
  cloze: 'read',
  context: 'read',
  antonym: 'read',
  synonym: 'read',
  'word-family': 'read',
  'char-disc': 'read',
  'lookalike-match': 'read',
  grammar: 'read',
  'sentence-builder': 'read',
  'speed-reading': 'read',
  production: 'say',
  'recall-produce': 'say',
  'sentence-shadow': 'say',
  collocation: 'say',
  register: 'say',
  writing: 'hand',
  'char-pick': 'hand',
  'radical-spot': 'hand',
  'component-build': 'hand',
  'char-discover': 'hand',
  phonetics: 'ear',
  'tone-marks': 'ear',
  'assemble-word': 'build',
  'word-chain': 'build',
  'measure-word': 'build',
  'bloom-taste': 'grow',
};

/**
 * @param {string | null | undefined} mode
 * @param {{ teach?: boolean }} [opts]
 */
export function cardJobFor(mode, { teach = false } = {}) {
  if (teach && mode !== 'char-discover') return CARD_JOBS.meet;
  const id = MODE_JOB[mode] || 'recall';
  return CARD_JOBS[id] || CARD_JOBS.recall;
}

/** True when the learner just switched sports (mix interleave). */
export function cardJobChanged(prevMode, nextMode, { prevTeach = false, nextTeach = false } = {}) {
  if (!prevMode || !nextMode) return false;
  return cardJobFor(prevMode, { teach: prevTeach }).id
    !== cardJobFor(nextMode, { teach: nextTeach }).id;
}

// Tiny Sentence Bloom cameo — one hardcoded grow so day 1 can *feel* the
// production drill without launching the full surface or a hard sentence.
export const BLOOM_TASTE_BY_HANZI = {
  你: { grown: '你好', py: 'nǐ hǎo', en: 'hello' },
  我: { grown: '我好', py: 'wǒ hǎo', en: "I'm fine" },
  好: { grown: '你好', py: 'nǐ hǎo', en: 'hello' },
  谢谢: { grown: '谢谢你', py: 'xièxie nǐ', en: 'thank you' },
  吃: { grown: '吃饭', py: 'chī fàn', en: 'eat a meal' },
  水: { grown: '喝水', py: 'hē shuǐ', en: 'drink water' },
};

export function bloomTasteFor(word) {
  if (!word) return null;
  return BLOOM_TASTE_BY_HANZI[word.hanzi] || BLOOM_TASTE_BY_HANZI[word.id] || null;
}

export function pickBloomTasteSeed(words) {
  if (!Array.isArray(words)) return null;
  return words.find((w) => bloomTasteFor(w)) || null;
}
