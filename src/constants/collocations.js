// ============================================================
// CURATED COLLOCATION PAIRS
// ============================================================
// Each pair: a sentence where only ONE of two similar-meaning words fits.
// The sentence uses ＿＿ as the blank placeholder.
// correctHanzi = the word that belongs; foilHanzi = the plausible wrong choice.
// note = one-line rule explanation shown after answering.
//
// Trigger condition (in srs.js): both words must appear in the learner's srsMap
// with recognition repetitions >= 2 (knows them in isolation).
//
// Sentence length kept ≤ 14 Chinese characters.
// ============================================================

export const COLLOCATION_PAIRS = [

  // ── Cognitive verbs ──────────────────────────────────────────────────────
  {
    correctHanzi: '以为',
    foilHanzi: '认为',
    sentence: '我＿＿你不来了',
    pinyin: 'Wǒ ___ nǐ bù lái le.',
    english: 'I thought you weren\'t coming.',
    note: '以为 = mistaken belief (you were wrong); 认为 = considered opinion (neutral)',
  },
  {
    correctHanzi: '觉得',
    foilHanzi: '认为',
    sentence: '我＿＿有点冷',
    pinyin: 'Wǒ ___ yǒudiǎn lěng.',
    english: 'I feel a bit cold.',
    note: '觉得 = sense/feel (physical or intuitive); 认为 = think/believe (formal opinion)',
  },
  {
    correctHanzi: '认识',
    foilHanzi: '知道',
    sentence: '我＿＿很多汉字',
    pinyin: 'Wǒ ___ hěn duō hànzì.',
    english: 'I can recognise many characters.',
    note: '认识 = recognise (people, characters); 知道 = know facts — can\'t 知道 a character',
  },

  // ── Result vs. action verbs ───────────────────────────────────────────────
  {
    correctHanzi: '看',
    foilHanzi: '看见',
    sentence: '快来＿＿！',
    pinyin: 'Kuài lái ___!',
    english: 'Come and look!',
    note: '看 = to look (action, can command); 看见 = to have seen (result, can\'t be commanded)',
  },
  {
    correctHanzi: '找到',
    foilHanzi: '找',
    sentence: '我终于＿＿了！',
    pinyin: 'Wǒ zhōngyú ___ le!',
    english: 'I finally found it!',
    note: '找到 = found (success); 找 = searched (no result implied) — 终于 demands a successful result',
  },
  {
    correctHanzi: '学会',
    foilHanzi: '学',
    sentence: '我＿＿游泳了',
    pinyin: 'Wǒ ___ yóuyǒng le.',
    english: 'I\'ve learned to swim.',
    note: '学会 = have mastered; 学 = am studying — 了 here marks completion, not just activity',
  },
  {
    correctHanzi: '记得',
    foilHanzi: '记住',
    sentence: '我还＿＿他的名字',
    pinyin: 'Wǒ hái ___ tā de míngzi.',
    english: 'I still remember his name.',
    note: '记得 = remember (ongoing state); 记住 = memorise (completed act of committing to memory)',
  },

  // ── Wear verbs ────────────────────────────────────────────────────────────
  {
    correctHanzi: '戴',
    foilHanzi: '穿',
    sentence: '她＿＿着眼镜',
    pinyin: 'Tā ___ zhe yǎnjìng.',
    english: 'She is wearing glasses.',
    note: '戴 = wear accessories (glasses, hat, ring); 穿 = wear clothing on the body',
  },

  // ── Transport verbs ───────────────────────────────────────────────────────
  {
    correctHanzi: '骑',
    foilHanzi: '开',
    sentence: '我＿＿自行车上班',
    pinyin: 'Wǒ ___ zìxíngchē shàngbān.',
    english: 'I cycle to work.',
    note: '骑 = ride astride (bike, horse); 开 = drive/operate — you can\'t 开 a bicycle',
  },
  {
    correctHanzi: '坐',
    foilHanzi: '开',
    sentence: '我们＿＿地铁去',
    pinyin: 'Wǒmen ___ dìtiě qù.',
    english: 'We\'ll take the subway.',
    note: '坐 = take/ride (public transport you sit in); 开 = drive — you can\'t drive the subway',
  },

  // ── Quantifiers and degree words ─────────────────────────────────────────
  {
    correctHanzi: '一下',
    foilHanzi: '一次',
    sentence: '等＿＿',
    pinyin: 'Děng ___.',
    english: 'Wait a moment.',
    note: '一下 = a brief moment (duration); 一次 = one time/occurrence — you wait a moment, not "once"',
  },
  {
    correctHanzi: '有点',
    foilHanzi: '一点',
    sentence: '我＿＿不舒服',
    pinyin: 'Wǒ ___ bù shūfu.',
    english: 'I\'m feeling a bit unwell.',
    note: '有点 + adj/verb = slight degree (often negative feeling); 一点 modifies nouns or follows adj',
  },
  {
    correctHanzi: '太',
    foilHanzi: '很',
    sentence: '这＿＿贵了！',
    pinyin: 'Zhè ___ guì le!',
    english: 'This is way too expensive!',
    note: '太…了 is a fixed exclamatory structure; 很 = very (standalone, no 了 at end)',
  },

  // ── Time and manner adverbs ───────────────────────────────────────────────
  {
    correctHanzi: '一直',
    foilHanzi: '马上',
    sentence: '他＿＿在等你',
    pinyin: 'Tā ___ zài děng nǐ.',
    english: 'He\'s been waiting for you all along.',
    note: '一直 = continuously/all along (duration); 马上 = right away (a point in time, not a duration)',
  },
  {
    correctHanzi: '马上',
    foilHanzi: '刚才',
    sentence: '我＿＿就来',
    pinyin: 'Wǒ ___ jiù lái.',
    english: 'I\'ll be right there.',
    note: '马上 = right away (future); 刚才 = just now (past) — can\'t use a past word for a future promise',
  },
  {
    correctHanzi: '刚才',
    foilHanzi: '马上',
    sentence: '他＿＿还在这里',
    pinyin: 'Tā ___ hái zài zhèlǐ.',
    english: 'He was still here just now.',
    note: '刚才 = just now (past moment); 马上 = right away (future) — 还在 describes past state',
  },
  {
    correctHanzi: '突然',
    foilHanzi: '慢慢',
    sentence: '她＿＿哭了起来',
    pinyin: 'Tā ___ kū le qǐlái.',
    english: 'She suddenly burst into tears.',
    note: '突然 = suddenly (abrupt change); 慢慢 = slowly/gradually — crying doesn\'t start slowly',
  },
  {
    correctHanzi: '曾经',
    foilHanzi: '已经',
    sentence: '他们＿＿是恋人',
    pinyin: 'Tāmen ___ shì liànrén.',
    english: 'They were once a couple.',
    note: '曾经 = used to / once (past, no longer true); 已经 = already (current completed state)',
  },
  {
    correctHanzi: '又',
    foilHanzi: '再',
    sentence: '他＿＿迟到了',
    pinyin: 'Tā ___ chídào le.',
    english: 'He was late again.',
    note: '又 = again (past/repeated event with 了); 再 = again (future/hypothetical) — past tense needs 又',
  },
  {
    correctHanzi: '再',
    foilHanzi: '又',
    sentence: '请＿＿说一遍',
    pinyin: 'Qǐng ___ shuō yī biàn.',
    english: 'Please say it again.',
    note: '再 = again (future/requested action); 又 = again (past occurrence) — requests use 再',
  },
  {
    correctHanzi: '才',
    foilHanzi: '就',
    sentence: '等了很久他＿＿来',
    pinyin: 'Děng le hěn jiǔ tā ___ lái.',
    english: 'After waiting a long time, he finally came.',
    note: '才 = not until / only then (implies delay or difficulty); 就 = right away/as early as (implies speed)',
  },

  // ── Connectives and conjunctions ─────────────────────────────────────────
  {
    correctHanzi: '因为',
    foilHanzi: '所以',
    sentence: '＿＿天气不好我没去',
    pinyin: '___ tiānqì bù hǎo wǒ méi qù.',
    english: 'Because the weather was bad, I didn\'t go.',
    note: '因为 introduces the cause; 所以 introduces the result — they swap the logic completely',
  },
  {
    correctHanzi: '所以',
    foilHanzi: '因为',
    sentence: '天气不好，＿＿我没去',
    pinyin: 'Tiānqì bù hǎo, ___ wǒ méi qù.',
    english: 'The weather was bad, so I didn\'t go.',
    note: '所以 introduces the result; 因为 introduces the cause — they come in opposite positions',
  },
  {
    correctHanzi: '而且',
    foilHanzi: '但是',
    sentence: '他聪明＿＿很努力',
    pinyin: 'Tā cōngming ___ hěn nǔlì.',
    english: 'He\'s smart and moreover very hardworking.',
    note: '而且 = and moreover (adds similar info); 但是 = but (introduces contrast) — no contrast here',
  },
  {
    correctHanzi: '但是',
    foilHanzi: '而且',
    sentence: '他很努力＿＿没通过',
    pinyin: 'Tā hěn nǔlì ___ méi tōngguò.',
    english: 'He worked hard but didn\'t pass.',
    note: '但是 introduces contrast; 而且 adds more of the same — effort and failure are contrasting',
  },
  {
    correctHanzi: '虽然',
    foilHanzi: '因为',
    sentence: '＿＿忙，他还是来了',
    pinyin: '___ máng, tā háishi lái le.',
    english: 'Although he was busy, he still came.',
    note: '虽然 = although (concession, leads to 还是); 因为 = because — 还是 signals concession, not cause',
  },
  {
    correctHanzi: '还是',
    foilHanzi: '或者',
    sentence: '你喝茶＿＿咖啡？',
    pinyin: 'Nǐ hē chá ___ kāfēi?',
    english: 'Do you want tea or coffee?',
    note: '还是 = or (in questions); 或者 = or (in statements) — this is a question, so 还是',
  },
  {
    correctHanzi: '只有',
    foilHanzi: '只',
    sentence: '＿＿努力才能成功',
    pinyin: '___ nǔlì cái néng chénggōng.',
    english: 'Only through hard work can you succeed.',
    note: '只有…才 is a fixed correlative pattern meaning "only if…then"; 只 is just an adverb and breaks the pattern',
  },

  // ── Directed at vs given to ───────────────────────────────────────────────
  {
    correctHanzi: '对',
    foilHanzi: '给',
    sentence: '他＿＿我笑了笑',
    pinyin: 'Tā ___ wǒ xiào le xiào.',
    english: 'He smiled at me.',
    note: '对 + person = directed at someone; 给 = give/for — smiling is directed at, not given to',
  },

  // ── Direction vs destination ──────────────────────────────────────────────
  {
    correctHanzi: '往',
    foilHanzi: '到',
    sentence: '请＿＿左拐',
    pinyin: 'Qǐng ___ zuǒ guǎi.',
    english: 'Please turn left.',
    note: '往 = toward (a direction); 到 = reach (a destination) — 左 is a direction, not a place',
  },

  // ── Existence vs identity ─────────────────────────────────────────────────
  {
    correctHanzi: '有',
    foilHanzi: '是',
    sentence: '教室里＿＿很多人',
    pinyin: 'Jiàoshì lǐ ___ hěn duō rén.',
    english: 'There are many people in the classroom.',
    note: '有 = there is/are (existence); 是 = is/are (identity/equation) — existence uses 有',
  },

  // ── Rent vs borrow ────────────────────────────────────────────────────────
  {
    correctHanzi: '租',
    foilHanzi: '借',
    sentence: '我想＿＿一套公寓',
    pinyin: 'Wǒ xiǎng ___ yī tào gōngyù.',
    english: 'I want to rent an apartment.',
    note: '租 = rent (pay for use over time); 借 = borrow (free, returned — you can\'t borrow a flat)',
  },

  // ── Help vs allow ─────────────────────────────────────────────────────────
  {
    correctHanzi: '帮',
    foilHanzi: '让',
    sentence: '你能＿＿我搬东西吗',
    pinyin: 'Nǐ néng ___ wǒ bān dōngxi ma?',
    english: 'Can you help me move things?',
    note: '帮 = help (you do something for me); 让 = let/ask (I do it myself) — direction is opposite',
  },

  // ── Together vs total ─────────────────────────────────────────────────────
  {
    correctHanzi: '一起',
    foilHanzi: '一共',
    sentence: '我们＿＿去吧',
    pinyin: 'Wǒmen ___ qù ba.',
    english: 'Let\'s go together.',
    note: '一起 = together (joint action); 一共 = in total (a sum) — going together is not a calculation',
  },

  // ── Pick up vs see off ────────────────────────────────────────────────────
  {
    correctHanzi: '接',
    foilHanzi: '送',
    sentence: '飞机到了，快去＿＿他',
    pinyin: 'Fēijī dào le, kuài qù ___ tā.',
    english: 'The plane has landed — go and pick him up.',
    note: '接 = pick up (arriving person); 送 = see off or take there (departing person)',
  },

  // ── From vs away from ────────────────────────────────────────────────────
  {
    correctHanzi: '从',
    foilHanzi: '离',
    sentence: '她＿＿北京来的',
    pinyin: 'Tā ___ Běijīng lái de.',
    english: 'She came from Beijing.',
    note: '从 = from (starting point/origin); 离 = away from (distance) — origins use 从',
  },

  // ── Continue vs start ─────────────────────────────────────────────────────
  {
    correctHanzi: '继续',
    foilHanzi: '开始',
    sentence: '休息后请大家＿＿',
    pinyin: 'Xiūxi hòu qǐng dàjiā ___.',
    english: 'Please everyone continue after the break.',
    note: '继续 = continue (resume something paused); 开始 = begin (a fresh start) — after a break you resume',
  },

  // ── Fixed speech collocations ────────────────────────────────────────────
  {
    correctHanzi: '快乐',
    foilHanzi: '高兴',
    sentence: '新年＿＿！',
    pinyin: 'Xīnnián ___!',
    english: 'Happy New Year!',
    note: '快乐 is used in fixed seasonal greetings (新年快乐, 生日快乐); 高兴 describes a momentary feeling',
  },
  {
    correctHanzi: '讲',
    foilHanzi: '说',
    sentence: '老师在＿＿课',
    pinyin: 'Lǎoshī zài ___ kè.',
    english: 'The teacher is giving a lecture.',
    note: '讲课 = give a lesson (fixed phrase); 说课 means to demonstrate one\'s teaching method — different meaning',
  },
  {
    correctHanzi: '吃',
    foilHanzi: '喝',
    sentence: '你＿＿药了吗？',
    pinyin: 'Nǐ ___ yào le ma?',
    english: 'Did you take your medicine?',
    note: '吃药 = take medicine (fixed collocation in Mandarin); 喝药 is non-standard in mainland Chinese',
  },
  {
    correctHanzi: '说话',
    foilHanzi: '说',
    sentence: '请不要在这里＿＿',
    pinyin: 'Qǐng bùyào zài zhèlǐ ___.',
    english: 'Please don\'t talk here.',
    note: '说话 = talk (intransitive, the act of speaking); 说 = say (needs an object — say what?)',
  },

  // ── Return direction ─────────────────────────────────────────────────────
  {
    correctHanzi: '回来',
    foilHanzi: '回去',
    sentence: '你什么时候＿＿？',
    pinyin: 'Nǐ shénme shíhou ___?',
    english: 'When are you coming back?',
    note: '回来 = come back (toward speaker); 回去 = go back (away from speaker) — speaker is asking from home',
  },

  // ── Play sports ──────────────────────────────────────────────────────────
  {
    correctHanzi: '打',
    foilHanzi: '踢',
    sentence: '我们去＿＿篮球吧',
    pinyin: 'Wǒmen qù ___ lánqiú ba.',
    english: 'Let\'s go play basketball.',
    note: '打 = play (hand-contact sports: 篮球, 羽毛球, 网球); 踢 = kick (足球 only)',
  },
];
