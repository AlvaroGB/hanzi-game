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

  // ════════════════════════════════════════════════════════════════════════
  // EXPANSION BATCH — HSK 1–3 only. Every correctHanzi is an in-scope vocab
  // headword so the drill renders; every foil is a real, plausible confusable.
  // ════════════════════════════════════════════════════════════════════════

  // ── Modal verbs: ability vs permission vs likelihood ─────────────────────
  {
    correctHanzi: '会',
    foilHanzi: '能',
    sentence: '他＿＿说三种语言',
    pinyin: 'Tā ___ shuō sān zhǒng yǔyán.',
    english: 'He can speak three languages.',
    note: '会 = can (a learned skill); 能 = can (capacity/circumstance) — a language is a learned skill',
  },
  {
    correctHanzi: '能',
    foilHanzi: '会',
    sentence: '我今天不＿＿来',
    pinyin: 'Wǒ jīntiān bù ___ lái.',
    english: 'I can\'t come today.',
    note: '能 = can (circumstance allows it); 会 = can (a skill) — availability is circumstance, not a skill',
  },
  {
    correctHanzi: '可以',
    foilHanzi: '会',
    sentence: '这里＿＿抽烟吗？',
    pinyin: 'Zhèlǐ ___ chōuyān ma?',
    english: 'Is smoking allowed here?',
    note: '可以 = may/be permitted; 会 = know how to — asking about permission, not skill',
  },
  {
    correctHanzi: '要',
    foilHanzi: '想',
    sentence: '我＿＿一杯咖啡',
    pinyin: 'Wǒ ___ yī bēi kāfēi.',
    english: 'I\'ll have a cup of coffee.',
    note: '要 = want/will have (a concrete request); 想 = would like / feel like — ordering uses 要',
  },
  {
    correctHanzi: '想',
    foilHanzi: '要',
    sentence: '我＿＿去看看',
    pinyin: 'Wǒ ___ qù kàn kan.',
    english: 'I\'d like to go take a look.',
    note: '想 = would like to (a wish/inclination); 要 = want/will (a firm intention) — a tentative wish uses 想',
  },
  {
    correctHanzi: '应该',
    foilHanzi: '必须',
    sentence: '你＿＿早点休息',
    pinyin: 'Nǐ ___ zǎodiǎn xiūxi.',
    english: 'You should rest earlier.',
    note: '应该 = should (advice); 必须 = must (obligation) — friendly advice uses 应该, not a command',
  },

  // ── Knowing and understanding ────────────────────────────────────────────
  {
    correctHanzi: '懂',
    foilHanzi: '知道',
    sentence: '这句话我没听＿＿',
    pinyin: 'Zhè jù huà wǒ méi tīng ___.',
    english: 'I didn\'t understand this sentence.',
    note: '懂 = understand/comprehend (as a result complement 听懂); 知道 = know a fact — comprehension uses 懂',
  },
  {
    correctHanzi: '明白',
    foilHanzi: '认识',
    sentence: '老师一说我就＿＿了',
    pinyin: 'Lǎoshī yī shuō wǒ jiù ___ le.',
    english: 'As soon as the teacher explained, I understood.',
    note: '明白 = understand/get it (grasp a point); 认识 = recognise/be acquainted — grasping a point uses 明白',
  },
  {
    correctHanzi: '忘记',
    foilHanzi: '记得',
    sentence: '我＿＿带词典了',
    pinyin: 'Wǒ ___ dài cídiǎn le.',
    english: 'I forgot to bring my dictionary.',
    note: '忘记 = forget; 记得 = remember — leaving the dictionary behind is forgetting',
  },

  // ── Hearing/seeing: action vs result ─────────────────────────────────────
  {
    correctHanzi: '听见',
    foilHanzi: '听',
    sentence: '我没＿＿你说什么',
    pinyin: 'Wǒ méi ___ nǐ shuō shénme.',
    english: 'I didn\'t hear what you said.',
    note: '听见 = hear (perceive a sound, a result); 听 = listen (the action) — "didn\'t catch it" is a result',
  },
  {
    correctHanzi: '看见',
    foilHanzi: '看',
    sentence: '我＿＿他进来了',
    pinyin: 'Wǒ ___ tā jìnlái le.',
    english: 'I saw him come in.',
    note: '看见 = see (perceive, a result); 看 = look/watch (the action) — perceiving something is 看见',
  },

  // ── Speech verbs ─────────────────────────────────────────────────────────
  {
    correctHanzi: '告诉',
    foilHanzi: '说',
    sentence: '请＿＿我你的电话',
    pinyin: 'Qǐng ___ wǒ nǐ de diànhuà.',
    english: 'Please tell me your phone number.',
    note: '告诉 = tell (someone something — takes a listener); 说 = say — "tell me" needs 告诉',
  },
  {
    correctHanzi: '问',
    foilHanzi: '请',
    sentence: '我想＿＿你一个问题',
    pinyin: 'Wǒ xiǎng ___ nǐ yí gè wèntí.',
    english: 'I want to ask you a question.',
    note: '问 = ask (a question); 请 = please/invite — posing a question uses 问',
  },
  {
    correctHanzi: '讲',
    foilHanzi: '告诉',
    sentence: '奶奶给我们＿＿故事',
    pinyin: 'Nǎinai gěi wǒmen ___ gùshi.',
    english: 'Grandma tells us stories.',
    note: '讲故事 = tell a story (narrate, fixed phrase); 告诉 = tell (inform of a fact) — narrating uses 讲',
  },

  // ── Help / let / teach ───────────────────────────────────────────────────
  {
    correctHanzi: '教',
    foilHanzi: '学',
    sentence: '王老师＿＿我们汉语',
    pinyin: 'Wáng lǎoshī ___ wǒmen Hànyǔ.',
    english: 'Teacher Wang teaches us Chinese.',
    note: '教 = teach (give knowledge to others); 学 = learn (receive it) — the teacher gives, so 教',
  },
  {
    correctHanzi: '让',
    foilHanzi: '叫',
    sentence: '妈妈不＿＿我玩手机',
    pinyin: 'Māma bù ___ wǒ wán shǒujī.',
    english: 'Mum won\'t let me play on my phone.',
    note: '让 = let/allow (permission); 叫 = tell/call (an instruction) — granting/denying permission uses 让',
  },

  // ── Study verbs ──────────────────────────────────────────────────────────
  {
    correctHanzi: '复习',
    foilHanzi: '练习',
    sentence: '考试前要好好＿＿',
    pinyin: 'Kǎoshì qián yào hǎohāo ___.',
    english: 'You should review well before the exam.',
    note: '复习 = review (go over what you learned); 练习 = practise (drill a skill) — going over material is 复习',
  },
  {
    correctHanzi: '准备',
    foilHanzi: '开始',
    sentence: '我在＿＿明天的考试',
    pinyin: 'Wǒ zài ___ míngtiān de kǎoshì.',
    english: 'I\'m preparing for tomorrow\'s exam.',
    note: '准备 = prepare (get ready for); 开始 = begin — getting ready for something uses 准备',
  },

  // ── Open / close / turn on-off ───────────────────────────────────────────
  {
    correctHanzi: '开',
    foilHanzi: '关',
    sentence: '太热了，请＿＿空调',
    pinyin: 'Tài rè le, qǐng ___ kōngtiáo.',
    english: 'It\'s too hot, please turn on the AC.',
    note: '开 = turn on / open; 关 = turn off / close — to start the AC you 开 it',
  },
  {
    correctHanzi: '关',
    foilHanzi: '开',
    sentence: '走的时候请＿＿灯',
    pinyin: 'Zǒu de shíhou qǐng ___ dēng.',
    english: 'Please turn off the light when you leave.',
    note: '关 = turn off / close; 开 = turn on / open — switching the light off is 关',
  },

  // ── Buy / sell / spend ───────────────────────────────────────────────────
  {
    correctHanzi: '卖',
    foilHanzi: '买',
    sentence: '这家店＿＿水果',
    pinyin: 'Zhè jiā diàn ___ shuǐguǒ.',
    english: 'This shop sells fruit.',
    note: '卖 = sell (give goods, take money); 买 = buy (the reverse) — a shop sells, so 卖',
  },
  {
    correctHanzi: '花',
    foilHanzi: '用',
    sentence: '我＿＿了一百块',
    pinyin: 'Wǒ ___ le yìbǎi kuài.',
    english: 'I spent a hundred yuan.',
    note: '花 = spend (money/time); 用 = use — spending money uses 花',
  },

  // ── Carry / take / bring ─────────────────────────────────────────────────
  {
    correctHanzi: '带',
    foilHanzi: '拿',
    sentence: '出门别忘了＿＿书包',
    pinyin: 'Chūmén bié wàng le ___ shūbāo.',
    english: 'Don\'t forget to bring your bag when you go out.',
    note: '带 = bring/take along (carry with you); 拿 = pick up/hold (grasp in hand) — taking it along is 带',
  },
  {
    correctHanzi: '放',
    foilHanzi: '拿',
    sentence: '请把书＿＿在桌子上',
    pinyin: 'Qǐng bǎ shū ___ zài zhuōzi shàng.',
    english: 'Please put the book on the table.',
    note: '放 = put/place down (set onto a surface); 拿 = pick up/take — setting it down is 放',
  },

  // ── Borrow / lend / rent / return ────────────────────────────────────────
  {
    correctHanzi: '借',
    foilHanzi: '租',
    sentence: '我能＿＿你的笔吗？',
    pinyin: 'Wǒ néng ___ nǐ de bǐ ma?',
    english: 'Can I borrow your pen?',
    note: '借 = borrow (free, returned); 租 = rent (pay for use) — a pen is borrowed, not rented',
  },
  {
    correctHanzi: '还',
    foilHanzi: '借',
    sentence: '这本书我明天＿＿你',
    pinyin: 'Zhè běn shū wǒ míngtiān ___ nǐ.',
    english: 'I\'ll return this book to you tomorrow.',
    note: '还 (huán) = return/give back; 借 = borrow — giving it back is 还',
  },

  // ── Wear: clothing vs nothing else here ──────────────────────────────────
  {
    correctHanzi: '穿',
    foilHanzi: '带',
    sentence: '今天冷，多＿＿点衣服',
    pinyin: 'Jīntiān lěng, duō ___ diǎn yīfu.',
    english: 'It\'s cold today, wear more clothes.',
    note: '穿 = wear / put on (clothes, shoes); 带 = bring — clothing on the body uses 穿',
  },

  // ── Pick up / send off (people & things) ─────────────────────────────────
  {
    correctHanzi: '送',
    foilHanzi: '接',
    sentence: '我＿＿你回家吧',
    pinyin: 'Wǒ ___ nǐ huí jiā ba.',
    english: 'Let me see you home.',
    note: '送 = see off / take someone somewhere; 接 = pick up (a person arriving) — taking you home is 送',
  },

  // ── Become / change ──────────────────────────────────────────────────────
  {
    correctHanzi: '换',
    foilHanzi: '改',
    sentence: '我想＿＿一个大房间',
    pinyin: 'Wǒ xiǎng ___ yí gè dà fángjiān.',
    english: 'I\'d like to switch to a bigger room.',
    note: '换 = swap/exchange (one thing for another); 改 = alter/correct — swapping rooms uses 换',
  },

  // ── Verb + object fixed pairings ─────────────────────────────────────────
  {
    correctHanzi: '洗',
    foilHanzi: '换',
    sentence: '吃完饭要＿＿碗',
    pinyin: 'Chī wán fàn yào ___ wǎn.',
    english: 'You should wash the bowls after eating.',
    note: '洗碗 = wash the dishes (clean them); 换 = swap/replace — after a meal you wash bowls, not swap them',
  },
  {
    correctHanzi: '开',
    foilHanzi: '坐',
    sentence: '他每天＿＿车上班',
    pinyin: 'Tā měitiān ___ chē shàngbān.',
    english: 'He drives to work every day.',
    note: '开车 = drive (operate the car yourself); 坐车 = ride (as a passenger) — at the wheel you 开',
  },
  {
    correctHanzi: '坐',
    foilHanzi: '骑',
    sentence: '我们＿＿飞机去北京',
    pinyin: 'Wǒmen ___ fēijī qù Běijīng.',
    english: 'We\'re flying to Beijing.',
    note: '坐 = take/ride (sit inside: plane, train, bus); 骑 = ride astride (bike/horse) — a plane is 坐',
  },
  {
    correctHanzi: '骑',
    foilHanzi: '坐',
    sentence: '他＿＿马很厉害',
    pinyin: 'Tā ___ mǎ hěn lìhai.',
    english: 'He rides horses very well.',
    note: '骑 = ride astride (horse, bike); 坐 = sit in — you straddle a horse, so 骑',
  },

  // ── 在 / 是 / 有 existence & location ─────────────────────────────────────
  {
    correctHanzi: '在',
    foilHanzi: '有',
    sentence: '我的手机＿＿桌子上',
    pinyin: 'Wǒ de shǒujī ___ zhuōzi shàng.',
    english: 'My phone is on the table.',
    note: '在 = is located at (a known thing\'s location); 有 = there is/exists — locating a specific thing uses 在',
  },

  // ── Adjective + noun fixed pairings ──────────────────────────────────────
  {
    correctHanzi: '大',
    foilHanzi: '多',
    sentence: '今天的雨很＿＿',
    pinyin: 'Jīntiān de yǔ hěn ___.',
    english: 'The rain is heavy today.',
    note: '雨大 = heavy rain (Chinese describes rain as 大/小, not 多/少); 多 = many — rain intensity is 大',
  },
  {
    correctHanzi: '高',
    foilHanzi: '大',
    sentence: '他长得很＿＿',
    pinyin: 'Tā zhǎng de hěn ___.',
    english: 'He is very tall.',
    note: '高 = tall (height of a person); 大 = big (size/age) — for a person\'s height use 高',
  },
  {
    correctHanzi: '长',
    foilHanzi: '高',
    sentence: '她的头发很＿＿',
    pinyin: 'Tā de tóufa hěn ___.',
    english: 'Her hair is very long.',
    note: '长 (cháng) = long (length); 高 = tall (vertical height) — hair length uses 长',
  },
  {
    correctHanzi: '重',
    foilHanzi: '大',
    sentence: '这个书包太＿＿了',
    pinyin: 'Zhège shūbāo tài ___ le.',
    english: 'This school bag is too heavy.',
    note: '重 = heavy (weight); 大 = big (size) — a bag you can\'t lift is 重, not 大',
  },
  {
    correctHanzi: '贵',
    foilHanzi: '多',
    sentence: '这件衣服很＿＿',
    pinyin: 'Zhè jiàn yīfu hěn ___.',
    english: 'This piece of clothing is expensive.',
    note: '贵 = expensive (price is high); 多 = many — price uses 贵, not 多',
  },
  {
    correctHanzi: '干净',
    foilHanzi: '新',
    sentence: '把手洗＿＿再吃饭',
    pinyin: 'Bǎ shǒu xǐ ___ zài chīfàn.',
    english: 'Wash your hands clean before eating.',
    note: '干净 = clean; 新 = new — washing makes things clean, not new',
  },

  // ── Hot/cold and weather ─────────────────────────────────────────────────
  {
    correctHanzi: '热',
    foilHanzi: '冷',
    sentence: '夏天的天气很＿＿',
    pinyin: 'Xiàtiān de tiānqì hěn ___.',
    english: 'Summer weather is hot.',
    note: '热 = hot; 冷 = cold — summer weather is 热, the opposite of 冷',
  },
  {
    correctHanzi: '下',
    foilHanzi: '出',
    sentence: '外面在＿＿雨',
    pinyin: 'Wàimiàn zài ___ yǔ.',
    english: 'It\'s raining outside.',
    note: '下雨 = rain (fixed: rain "comes down"); 出 = come out — falling weather uses 下',
  },

  // ── Feelings / physical state ────────────────────────────────────────────
  {
    correctHanzi: '饿',
    foilHanzi: '渴',
    sentence: '我没吃早饭，好＿＿',
    pinyin: 'Wǒ méi chī zǎofàn, hǎo ___.',
    english: 'I skipped breakfast, I\'m so hungry.',
    note: '饿 = hungry (need food); 渴 = thirsty (need water) — skipping a meal makes you 饿',
  },
  {
    correctHanzi: '渴',
    foilHanzi: '饿',
    sentence: '我想喝水，太＿＿了',
    pinyin: 'Wǒ xiǎng hē shuǐ, tài ___ le.',
    english: 'I want water, I\'m so thirsty.',
    note: '渴 = thirsty (need water); 饿 = hungry (need food) — wanting water means 渴',
  },
  {
    correctHanzi: '疼',
    foilHanzi: '病',
    sentence: '我的头有点＿＿',
    pinyin: 'Wǒ de tóu yǒudiǎn ___.',
    english: 'My head hurts a little.',
    note: '疼 = hurt/ache (a sore body part); 病 = be ill — a sore head is 疼',
  },
  {
    correctHanzi: '累',
    foilHanzi: '困',
    sentence: '走了一天，我很＿＿',
    pinyin: 'Zǒu le yì tiān, wǒ hěn ___.',
    english: 'I walked all day, I\'m exhausted.',
    note: '累 = tired (physically worn out); 困 = sleepy (need sleep) — worn out from effort is 累',
  },
  {
    correctHanzi: '困',
    foilHanzi: '累',
    sentence: '太晚了，我很＿＿',
    pinyin: 'Tài wǎn le, wǒ hěn ___.',
    english: 'It\'s so late, I\'m sleepy.',
    note: '困 = sleepy (want to sleep); 累 = tired (physically worn out) — late at night you feel 困',
  },

  // ── Degree adverbs ───────────────────────────────────────────────────────
  {
    correctHanzi: '最',
    foilHanzi: '很',
    sentence: '他是班里＿＿高的',
    pinyin: 'Tā shì bān lǐ ___ gāo de.',
    english: 'He is the tallest in the class.',
    note: '最 = most (superlative, "the -est"); 很 = very — picking out the single highest uses 最',
  },
  {
    correctHanzi: '更',
    foilHanzi: '最',
    sentence: '今天比昨天＿＿冷',
    pinyin: 'Jīntiān bǐ zuótiān ___ lěng.',
    english: 'Today is even colder than yesterday.',
    note: '更 = even more (comparative, used with 比); 最 = most (superlative) — comparing two days uses 更',
  },
  {
    correctHanzi: '非常',
    foilHanzi: '太',
    sentence: '这个菜＿＿好吃',
    pinyin: 'Zhège cài ___ hǎochī.',
    english: 'This dish is extremely delicious.',
    note: '非常 = extremely (plain intensifier); 太…了 = too (fixed pattern needing 了) — without 了, use 非常',
  },

  // ── Time adverbs ─────────────────────────────────────────────────────────
  {
    correctHanzi: '已经',
    foilHanzi: '还',
    sentence: '电影＿＿开始了',
    pinyin: 'Diànyǐng ___ kāishǐ le.',
    english: 'The movie has already started.',
    note: '已经…了 = already (completed); 还 = still (ongoing) — completion with 了 uses 已经',
  },
  {
    correctHanzi: '还',
    foilHanzi: '已经',
    sentence: '他＿＿没回来',
    pinyin: 'Tā ___ méi huílái.',
    english: 'He still hasn\'t come back.',
    note: '还没 = still hasn\'t (ongoing absence); 已经 = already — "not yet" pairs with 还, not 已经',
  },
  {
    correctHanzi: '先',
    foilHanzi: '才',
    sentence: '我们＿＿吃饭再去',
    pinyin: 'Wǒmen ___ chīfàn zài qù.',
    english: 'Let\'s eat first, then go.',
    note: '先…再 = first…then (sequence); 才 = only then — ordering steps uses 先, paired with 再',
  },
  {
    correctHanzi: '常常',
    foilHanzi: '马上',
    sentence: '他＿＿来这家店',
    pinyin: 'Tā ___ lái zhè jiā diàn.',
    english: 'He often comes to this shop.',
    note: '常常 = often (repeated habit); 马上 = right away (a single moment) — a habit uses 常常',
  },
  {
    correctHanzi: '终于',
    foilHanzi: '突然',
    sentence: '等了很久，车＿＿来了',
    pinyin: 'Děng le hěn jiǔ, chē ___ lái le.',
    english: 'After a long wait, the bus finally came.',
    note: '终于 = finally (after long anticipation); 突然 = suddenly (abrupt) — a long-awaited result uses 终于',
  },

  // ── Connectives ──────────────────────────────────────────────────────────
  {
    correctHanzi: '然后',
    foilHanzi: '但是',
    sentence: '先洗手，＿＿吃饭',
    pinyin: 'Xiān xǐshǒu, ___ chīfàn.',
    english: 'Wash your hands first, then eat.',
    note: '然后 = then/next (sequence); 但是 = but (contrast) — listing steps in order uses 然后',
  },
  {
    correctHanzi: '或者',
    foilHanzi: '还是',
    sentence: '喝茶＿＿咖啡都行',
    pinyin: 'Hē chá ___ kāfēi dōu xíng.',
    english: 'Either tea or coffee is fine.',
    note: '或者 = or (in statements); 还是 = or (in questions) — a statement of options uses 或者',
  },
  {
    correctHanzi: '如果',
    foilHanzi: '因为',
    sentence: '＿＿下雨我就不去',
    pinyin: '___ xiàyǔ wǒ jiù bú qù.',
    english: 'If it rains, I won\'t go.',
    note: '如果…就 = if…then (condition); 因为 = because (cause) — a hypothetical condition uses 如果',
  },

  // ── Measure words ────────────────────────────────────────────────────────
  {
    correctHanzi: '本',
    foilHanzi: '个',
    sentence: '我买了三＿＿书',
    pinyin: 'Wǒ mǎi le sān ___ shū.',
    english: 'I bought three books.',
    note: '本 = measure word for books; 个 = the general one — books take the specific 本',
  },
  {
    correctHanzi: '条',
    foilHanzi: '个',
    sentence: '河里有一＿＿鱼',
    pinyin: 'Hé lǐ yǒu yì ___ yú.',
    english: 'There\'s a fish in the river.',
    note: '条 = measure word for long, thin things (fish, roads, rivers); 个 = the general one',
  },
  {
    correctHanzi: '张',
    foilHanzi: '个',
    sentence: '给我一＿＿纸',
    pinyin: 'Gěi wǒ yì ___ zhǐ.',
    english: 'Give me a sheet of paper.',
    note: '张 = measure word for flat sheets (paper, tickets, tables); 个 = the general one',
  },
  {
    correctHanzi: '杯',
    foilHanzi: '个',
    sentence: '我要一＿＿水',
    pinyin: 'Wǒ yào yì ___ shuǐ.',
    english: 'I\'d like a glass of water.',
    note: '杯 = a cup/glass of (container measure for liquids); 个 = the general one — liquids use 杯',
  },
  {
    correctHanzi: '位',
    foilHanzi: '个',
    sentence: '来了一＿＿老师',
    pinyin: 'Lái le yí ___ lǎoshī.',
    english: 'A teacher has arrived.',
    note: '位 = polite measure word for people (teachers, guests); 个 = the plain one — respect uses 位',
  },
  {
    correctHanzi: '件',
    foilHanzi: '个',
    sentence: '我买了一＿＿衣服',
    pinyin: 'Wǒ mǎi le yí ___ yīfu.',
    english: 'I bought a piece of clothing.',
    note: '件 = measure word for clothing/matters; 个 = the general one — clothes take 件',
  },
  {
    correctHanzi: '辆',
    foilHanzi: '个',
    sentence: '门口停着一＿＿车',
    pinyin: 'Ménkǒu tíng zhe yí ___ chē.',
    english: 'A car is parked at the entrance.',
    note: '辆 = measure word for vehicles; 个 = the general one — cars and bikes take 辆',
  },
  {
    correctHanzi: '双',
    foilHanzi: '个',
    sentence: '我买了一＿＿鞋',
    pinyin: 'Wǒ mǎi le yì ___ xié.',
    english: 'I bought a pair of shoes.',
    note: '双 = a pair of (things in twos: shoes, chopsticks); 个 = the general one — shoes come in 双',
  },

  // ── Existence/possession nuances ─────────────────────────────────────────
  {
    correctHanzi: '是',
    foilHanzi: '有',
    sentence: '他＿＿我的老师',
    pinyin: 'Tā ___ wǒ de lǎoshī.',
    english: 'He is my teacher.',
    note: '是 = is (identity, A equals B); 有 = has/there is — equating two things uses 是',
  },

  // ── Direction complements: come vs go ────────────────────────────────────
  {
    correctHanzi: '回去',
    foilHanzi: '回来',
    sentence: '太晚了，我该＿＿了',
    pinyin: 'Tài wǎn le, wǒ gāi ___ le.',
    english: 'It\'s late, I should head back.',
    note: '回去 = go back (away from where you are now); 回来 = come back (toward here) — leaving for home is 回去',
  },
  {
    correctHanzi: '进来',
    foilHanzi: '出去',
    sentence: '请＿＿坐',
    pinyin: 'Qǐng ___ zuò.',
    english: 'Please come in and sit.',
    note: '进来 = come in (toward the speaker inside); 出去 = go out — inviting someone inside uses 进来',
  },
  {
    correctHanzi: '出去',
    foilHanzi: '进来',
    sentence: '天气好，我们＿＿走走',
    pinyin: 'Tiānqì hǎo, wǒmen ___ zǒuzou.',
    english: 'The weather\'s nice, let\'s go out for a stroll.',
    note: '出去 = go out (leave to outside); 进来 = come in — heading outdoors uses 出去',
  },

  // ── Comparison ───────────────────────────────────────────────────────────
  {
    correctHanzi: '比',
    foilHanzi: '跟',
    sentence: '哥哥＿＿弟弟高',
    pinyin: 'Gēge ___ dìdi gāo.',
    english: 'The older brother is taller than the younger.',
    note: '比 = than (comparison, A 比 B + adj); 跟 = with — stating who is taller uses 比',
  },
  {
    correctHanzi: '跟',
    foilHanzi: '比',
    sentence: '我＿＿朋友一起去',
    pinyin: 'Wǒ ___ péngyou yìqǐ qù.',
    english: 'I\'m going together with a friend.',
    note: '跟 = with (accompaniment, often with 一起); 比 = than — doing something together uses 跟',
  },

  // ── 对 / 给 / 向 directed actions ─────────────────────────────────────────
  {
    correctHanzi: '给',
    foilHanzi: '对',
    sentence: '我＿＿你买了礼物',
    pinyin: 'Wǒ ___ nǐ mǎi le lǐwù.',
    english: 'I bought you a gift.',
    note: '给 = for/to (give to a recipient); 对 = toward (face someone) — buying for someone uses 给',
  },
  {
    correctHanzi: '向',
    foilHanzi: '到',
    sentence: '请＿＿前走',
    pinyin: 'Qǐng ___ qián zǒu.',
    english: 'Please walk forward.',
    note: '向 = toward (a direction); 到 = reach (a destination) — "forward" is a direction, so 向',
  },

  // ── 离 / 从 distance vs origin ────────────────────────────────────────────
  {
    correctHanzi: '离',
    foilHanzi: '从',
    sentence: '学校＿＿我家很近',
    pinyin: 'Xuéxiào ___ wǒ jiā hěn jìn.',
    english: 'The school is close to my home.',
    note: '离 = distance from (A 离 B + far/near); 从 = from (a starting point) — measuring distance uses 离',
  },

  // ── 又 / 再 again ────────────────────────────────────────────────────────
  {
    correctHanzi: '再',
    foilHanzi: '又',
    sentence: '欢迎下次＿＿来',
    pinyin: 'Huānyíng xià cì ___ lái.',
    english: 'Welcome to come again next time.',
    note: '再 = again (future); 又 = again (past, with 了) — a future invitation uses 再',
  },

  // ── 才 / 就 timing ────────────────────────────────────────────────────────
  {
    correctHanzi: '就',
    foilHanzi: '才',
    sentence: '他六点＿＿起床了',
    pinyin: 'Tā liù diǎn ___ qǐchuáng le.',
    english: 'He got up as early as six.',
    note: '就 = as early as / right away (sooner than expected); 才 = not until (later than expected) — "already by six" uses 就',
  },

  // ── 一起 / 一共 ──────────────────────────────────────────────────────────
  {
    correctHanzi: '一共',
    foilHanzi: '一起',
    sentence: '这些＿＿多少钱？',
    pinyin: 'Zhèxiē ___ duōshao qián?',
    english: 'How much is this all together?',
    note: '一共 = in total (a sum); 一起 = together (joint action) — adding up a price uses 一共',
  },

  // ── 多 / 少 quantity verbs ───────────────────────────────────────────────
  {
    correctHanzi: '多',
    foilHanzi: '很',
    sentence: '请＿＿吃一点',
    pinyin: 'Qǐng ___ chī yìdiǎn.',
    english: 'Please eat a bit more.',
    note: '多 + verb = do more of (多吃 = eat more); 很 = very (modifies adjectives, not this) — "eat more" uses 多',
  },

  // ── Finish / result complements ──────────────────────────────────────────
  {
    correctHanzi: '完',
    foilHanzi: '好',
    sentence: '我还没做＿＿作业',
    pinyin: 'Wǒ hái méi zuò ___ zuòyè.',
    english: 'I haven\'t finished the homework yet.',
    note: '完 = finish (complete to the end, 做完); 好 = done well — "not done yet" uses 完',
  },
  {
    correctHanzi: '到',
    foilHanzi: '见',
    sentence: '我没找＿＿手机',
    pinyin: 'Wǒ méi zhǎo ___ shǒujī.',
    english: 'I couldn\'t find my phone.',
    note: '找到 = find (result: located it); 找见 is non-standard — a successful search uses 到',
  },

  // ── 真 / 太 exclamations ─────────────────────────────────────────────────
  {
    correctHanzi: '真',
    foilHanzi: '太',
    sentence: '你的中文＿＿好！',
    pinyin: 'Nǐ de Zhōngwén ___ hǎo!',
    english: 'Your Chinese is really good!',
    note: '真 = really (sincere praise, no 了 needed); 太…了 = too (needs 了) — without 了, use 真',
  },

  // ── Fixed greetings & set phrases ────────────────────────────────────────
  {
    correctHanzi: '过',
    foilHanzi: '看',
    sentence: '你吃＿＿饭了吗？',
    pinyin: 'Nǐ chī ___ fàn le ma?',
    english: 'Have you eaten yet?',
    note: '过 = experiential aspect (have you ever / yet); 看 = look — asking "have you eaten" uses 过',
  },
  {
    correctHanzi: '请',
    foilHanzi: '让',
    sentence: '今天我＿＿你吃饭',
    pinyin: 'Jīntiān wǒ ___ nǐ chīfàn.',
    english: 'Today I\'ll treat you to a meal.',
    note: '请 = treat/invite (请客 = host a meal); 让 = let/allow — treating someone uses 请',
  },

  // ── 慢 / 快 speed ────────────────────────────────────────────────────────
  {
    correctHanzi: '快',
    foilHanzi: '早',
    sentence: '＿＿点，要迟到了！',
    pinyin: '___ diǎn, yào chídào le!',
    english: 'Hurry up, we\'re going to be late!',
    note: '快点 = hurry up (do it faster); 早 = early — urging speed uses 快',
  },

  // ── Verb + 觉 / 步 / 班 collocations ──────────────────────────────────────
  {
    correctHanzi: '睡',
    foilHanzi: '坐',
    sentence: '太晚了，快去＿＿觉',
    pinyin: 'Tài wǎn le, kuài qù ___ jiào.',
    english: 'It\'s late, go to sleep.',
    note: '睡觉 = sleep (fixed verb-object); 坐 = sit — "sleep" pairs only with 睡',
  },
];
