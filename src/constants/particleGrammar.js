// ── Particle headwords for the Grammar drill / Meanings pocket ──────────────
// Prefer linking to HSK Grammar rules (`ruleId` → hskGrammar.js) so tip copy
// matches Knowledge → Grammar rules. Only keep a full local tip when there is
// no matching rule yet — and write those in the same teaching voice.

const PARTICLE_GRAMMAR = {
  '吗': { hsk: 1, ruleId: 'yes_no_ma', function: 'Yes/no with 吗' },
  '呢': { hsk: 1, ruleId: 'ne_followup', function: 'Soft questions with 呢' },
  '的': { hsk: 1, ruleId: 'de_possession', function: 'Mine, yours, of… (的)' },
  '了': { hsk: 1, ruleId: 'le_change', function: 'Something new with 了' },
  '过': { hsk: 2, ruleId: 'guo_experience', function: 'Ever done it (过)' },
  '着': { hsk: 2, ruleId: 'zhe_state', function: 'Still in that state (着)' },
  '得': { hsk: 2, ruleId: 'degree_de', function: 'How well you do it (得)' },

  '吧': { hsk: 1, ruleId: 'ba_suggestion', function: 'Suggestions with 吧' },
  '们': {
    hsk: 1,
    function: 'Us / them (们)',
    pattern: 'Pronoun or person-noun + 们',
    tip: '们 is the people-plural hook: 我 → 我们, 他 → 他们, 同学 → 同学们. English pluralizes almost every noun; Chinese mostly doesn’t. You only reach for 们 when the head is a person (or a person-word). 书们 and 猫们 are wrong — for things, number lives in the counting word or in context, not on the noun. And you don’t double-mark: once 们 is there, you rarely need a number in front.',
    examples: [
      { zh: '我们是朋友。', py: 'Wǒmen shì péngyǒu.', en: 'We are friends.' },
      { zh: '同学们好！', py: 'Tóngxuémen hǎo!', en: 'Hello, classmates!' },
      { zh: '他们都来了。', py: 'Tāmen dōu lái le.', en: 'They all came.' },
    ],
  },
  '地': { hsk: 3, ruleId: 'de_manner', function: 'Manner with 地' },
  '啊': {
    hsk: 2,
    function: 'Feeling on the end (啊)',
    pattern: 'Sentence + 啊',
    tip: '啊 doesn’t change the facts of a sentence — it changes the feeling. Surprise, warmth, urgency, soft agreement: 好漂亮啊, 快来啊, 是啊. English does this with intonation and little words like “oh” / “yeah.” Chinese can hang the mood on the last syllable instead. You don’t need it for grammar to work; you add it when the bare sentence would sound flat or blunt.',
    examples: [
      { zh: '好漂亮啊！', py: 'Hǎo piàoliang a!', en: 'So beautiful!' },
      { zh: '快来啊！', py: 'Kuài lái a!', en: 'Come quickly!' },
      { zh: '是啊。', py: 'Shì a.', en: 'Yeah / indeed.' },
    ],
  },
};

export default PARTICLE_GRAMMAR;
