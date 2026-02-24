// ── Grammar explanations for Chinese particles (助词) ──
// Each particle gets a short functional explanation, usage pattern, and examples.
// Used in the vocab detail modal and Grammar tab to give learners grammar context.

const PARTICLE_GRAMMAR = {
  '吗': {
    hsk: 1,
    function: 'Yes/no question marker',
    pattern: 'Statement + 吗？',
    tip: 'Add 吗 to the end of any statement to turn it into a yes/no question. No word order change needed.',
    examples: [
      { zh: '你好吗？', py: 'Nǐ hǎo ma?', en: 'Are you well?' },
      { zh: '你是学生吗？', py: 'Nǐ shì xuéshēng ma?', en: 'Are you a student?' },
      { zh: '他来了吗？', py: 'Tā lái le ma?', en: 'Did he come?' },
    ],
  },
  '呢': {
    hsk: 1,
    function: 'Follow-up question / "and you?"',
    pattern: 'Noun/Pronoun + 呢？',
    tip: 'Used to bounce a question back ("And you?") or to ask "What about X?" Also softens questions to make them less direct.',
    examples: [
      { zh: '我很好，你呢？', py: 'Wǒ hěn hǎo, nǐ ne?', en: "I'm fine, and you?" },
      { zh: '我的书呢？', py: 'Wǒ de shū ne?', en: 'Where is my book?' },
      { zh: '他呢？', py: 'Tā ne?', en: 'What about him?' },
    ],
  },
  '的': {
    hsk: 1,
    function: 'Possession & description marker',
    pattern: 'A + 的 + B  →  "A\'s B" or "the B that is A"',
    tip: 'The most common particle. Links a modifier to a noun: ownership (我的书 = my book), descriptions (红色的花 = red flower), or relative clauses.',
    examples: [
      { zh: '我的猫', py: 'wǒ de māo', en: 'my cat' },
      { zh: '新的衣服', py: 'xīn de yīfu', en: 'new clothes' },
      { zh: '他写的书', py: 'tā xiě de shū', en: 'the book he wrote' },
    ],
  },
  '了': {
    hsk: 1,
    function: 'Completed action / change of state',
    pattern: 'Verb + 了  or  Sentence + 了',
    tip: 'After a verb: marks the action as completed (我吃了 = I ate). At end of sentence: signals a new situation or change (下雨了 = It started raining).',
    examples: [
      { zh: '我吃了饭。', py: 'Wǒ chī le fàn.', en: 'I ate.' },
      { zh: '他来了。', py: 'Tā lái le.', en: 'He has arrived.' },
      { zh: '太贵了！', py: 'Tài guì le!', en: "That's too expensive!" },
    ],
  },
  '吧': {
    hsk: 2,
    function: 'Suggestion / assumption softener',
    pattern: 'Statement + 吧',
    tip: 'Softens a command into a suggestion ("Let\'s..."), or shows you\'re making an assumption rather than a definite statement.',
    examples: [
      { zh: '我们走吧。', py: 'Wǒmen zǒu ba.', en: "Let's go." },
      { zh: '你是中国人吧？', py: 'Nǐ shì Zhōngguó rén ba?', en: "You're Chinese, right?" },
      { zh: '好吧。', py: 'Hǎo ba.', en: 'Alright then.' },
    ],
  },
  '过': {
    hsk: 2,
    function: 'Experiential aspect — "have ever done"',
    pattern: 'Verb + 过',
    tip: 'Indicates that something has been experienced at least once before. It doesn\'t say when — just that it happened in your life experience.',
    examples: [
      { zh: '你去过中国吗？', py: 'Nǐ qù guò Zhōngguó ma?', en: 'Have you ever been to China?' },
      { zh: '我吃过北京烤鸭。', py: 'Wǒ chī guò Běijīng kǎoyā.', en: "I've eaten Peking duck." },
      { zh: '我没看过这部电影。', py: 'Wǒ méi kàn guò zhè bù diànyǐng.', en: "I haven't seen this movie." },
    ],
  },
  '着': {
    hsk: 2,
    function: 'Ongoing state / continuous aspect',
    pattern: 'Verb + 着',
    tip: 'Shows that an action or state is continuing. Often describes a background state while something else happens (开着窗 = with the window open).',
    examples: [
      { zh: '门开着。', py: 'Mén kāi zhe.', en: 'The door is open.' },
      { zh: '他穿着红衣服。', py: 'Tā chuān zhe hóng yīfu.', en: "He's wearing red clothes." },
      { zh: '看着我！', py: 'Kàn zhe wǒ!', en: 'Look at me!' },
    ],
  },
  '们': {
    hsk: 1,
    function: 'Plural marker for people',
    pattern: 'Pronoun/Person + 们',
    tip: 'Makes pronouns and some human nouns plural: 我→我们 (I→we), 他→他们 (he→they). Only used with people, never objects or animals.',
    examples: [
      { zh: '我们是朋友。', py: 'Wǒmen shì péngyǒu.', en: 'We are friends.' },
      { zh: '同学们好！', py: 'Tóngxuémen hǎo!', en: 'Hello, classmates!' },
      { zh: '他们都来了。', py: 'Tāmen dōu lái le.', en: 'They all came.' },
    ],
  },
  '地': {
    hsk: 2,
    function: 'Adverbial marker — how an action is done',
    pattern: 'Adverb/Adjective + 地 + Verb',
    tip: 'Connects a descriptive word to a verb, showing HOW the action is performed. Similar to English "-ly" (快 fast → 快地跑 run quickly).',
    examples: [
      { zh: '他高兴地笑了。', py: 'Tā gāoxìng de xiào le.', en: 'He laughed happily.' },
      { zh: '认真地学习', py: 'rènzhēn de xuéxí', en: 'study seriously' },
      { zh: '慢慢地走', py: 'mànmàn de zǒu', en: 'walk slowly' },
    ],
  },
  '啊': {
    hsk: 2,
    function: 'Exclamation / emotional softener',
    pattern: 'Sentence + 啊',
    tip: 'Adds emotional color or emphasis. Can express surprise, admiration, urgency, or just soften the tone of a sentence. Very versatile!',
    examples: [
      { zh: '好漂亮啊！', py: 'Hǎo piàoliang a!', en: 'So beautiful!' },
      { zh: '快来啊！', py: 'Kuài lái a!', en: 'Come quickly!' },
      { zh: '是啊。', py: 'Shì a.', en: 'Yes, indeed.' },
    ],
  },
  '得': {
    hsk: 2,
    function: 'Complement marker — degree or result',
    pattern: 'Verb + 得 + Description',
    tip: 'Links a verb to a complement that describes HOW WELL or TO WHAT DEGREE the action was done (跑得快 = runs fast, 说得好 = speaks well).',
    examples: [
      { zh: '他跑得很快。', py: 'Tā pǎo de hěn kuài.', en: 'He runs very fast.' },
      { zh: '你说得很好！', py: 'Nǐ shuō de hěn hǎo!', en: 'You speak very well!' },
      { zh: '我累得不行。', py: 'Wǒ lèi de bùxíng.', en: "I'm extremely tired." },
    ],
  },
};

export default PARTICLE_GRAMMAR;
