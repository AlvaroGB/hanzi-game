// Curated next-word chains for the concept drill. Each step has exactly one
// grammatical continuation; the two foils cannot occupy that slot.
// Hand-authored so "only one works" is true, not a runtime guess.

export const WORD_CHAINS = [
  {
    id: 'tea',
    kind: 'Vocabulary',
    zh: '我喝茶。',
    py: 'Wǒ hē chá.',
    en: 'I drink tea.',
    tokens: ['我', '喝', '茶'],
    foils: [
      ['茶', '吗'],
      ['学校', '今天'],
    ],
  },
  {
    id: 'at-school',
    kind: 'Grammar',
    zh: '他在学校。',
    py: 'Tā zài xuéxiào.',
    en: 'He is at school.',
    tokens: ['他', '在', '学校'],
    foils: [
      ['茶', '吗'],
      ['茶', '书'],
    ],
  },
  {
    id: 'class',
    kind: 'Collocation',
    zh: '我们上课。',
    py: 'Wǒmen shàng kè.',
    en: 'We have class.',
    tokens: ['我们', '上', '课'],
    foils: [
      ['茶', '吗'],
      ['水', '茶'],
    ],
  },
  {
    id: 'this-book',
    kind: 'Grammar',
    zh: '这是书。',
    py: 'Zhè shì shū.',
    en: 'This is a book.',
    tokens: ['这', '是', '书'],
    foils: [
      ['喝', '吗'],
      ['了', '吗'],
    ],
  },
  {
    id: 'not-happy',
    kind: 'Grammar',
    zh: '我不高兴。',
    py: 'Wǒ bù gāoxìng.',
    en: 'I am not happy.',
    tokens: ['我', '不', '高兴'],
    foils: [
      ['茶', '吗'],
      ['茶', '课'],
    ],
  },
  {
    id: 'weather',
    kind: 'Collocation',
    zh: '天气很好。',
    py: 'Tiānqì hěn hǎo.',
    en: 'The weather is nice.',
    tokens: ['天气', '很', '好'],
    foils: [
      ['喝', '课'],
      ['学校', '喝'],
    ],
  },
  {
    id: 'not-home',
    kind: 'Grammar',
    zh: '妈妈不在家。',
    py: 'Māma bú zài jiā.',
    en: 'Mom is not home.',
    tokens: ['妈妈', '不', '在', '家'],
    foils: [
      ['茶', '吗'],
      ['茶', '课'],
      ['水', '书'],
    ],
  },
  {
    id: 'tomorrow',
    kind: 'Vocabulary',
    zh: '我明天去。',
    py: 'Wǒ míngtiān qù.',
    en: 'I am going tomorrow.',
    tokens: ['我', '明天', '去'],
    foils: [
      ['吗', '课'],
      ['茶', '课'],
    ],
  },
];

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Stable order so a re-render does not reshuffle the three choices. */
export function shuffleChainOptions(options, seed) {
  const arr = options.slice();
  let h = hashString(String(seed));
  for (let i = arr.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const j = h % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function chainById(id) {
  return WORD_CHAINS.find((c) => c.id === id) || null;
}

/** Same word always gets the same chain for the life of that card. */
export function chainForWord(word) {
  const key = String(word?.id || word?.hanzi || 'chain');
  return WORD_CHAINS[hashString(key) % WORD_CHAINS.length];
}

export function chainStepOptions(chain, step) {
  const answer = chain.tokens[step + 1];
  const foils = chain.foils[step] || [];
  return shuffleChainOptions(
    [
      { text: answer, correct: true },
      ...foils.map((text) => ({ text, correct: false })),
    ],
    `${chain.id}:${step}`,
  );
}
