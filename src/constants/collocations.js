// ============================================================
// CURATED COLLOCATION PAIRS
// ============================================================
// Each pair: a sentence where only ONE of two similar-meaning words fits.
// The sentence uses ＿＿ as the blank placeholder.
// correctHanzi = the word that belongs; foilHanzi = the plausible wrong choice.
// note = short human explanation shown after answering (plain English, no "X = Y; A = B" dictionary form).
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
    note: '以为 is \'I thought… and I was wrong.\' 认为 is just a calm opinion. No oops required.',
  },
  {
    correctHanzi: '觉得',
    foilHanzi: '认为',
    sentence: '我＿＿有点冷',
    pinyin: 'Wǒ ___ yǒudiǎn lěng.',
    english: 'I feel a bit cold.',
    note: '觉得 is what your body or gut says. 认为 is more \'in my opinion,\' a bit stiff for \'I feel cold.\'',
  },
  {
    correctHanzi: '认识',
    foilHanzi: '知道',
    sentence: '我＿＿很多汉字',
    pinyin: 'Wǒ ___ hěn duō hànzì.',
    english: 'I can recognise many characters.',
    note: '认识 is knowing a face or a character when you see it. 知道 is knowing a fact. You don\'t 知道 a hanzi.',
  },

  // ── Result vs. action verbs ───────────────────────────────────────────────
  {
    correctHanzi: '看',
    foilHanzi: '看见',
    sentence: '快来＿＿！',
    pinyin: 'Kuài lái ___!',
    english: 'Come and look!',
    note: '看 is the action: look! You can tell someone to 看. 看见 is the result: you saw it.',
  },
  {
    correctHanzi: '找到',
    foilHanzi: '找',
    sentence: '我终于＿＿了！',
    pinyin: 'Wǒ zhōngyú ___ le!',
    english: 'I finally found it!',
    note: '终于 wants a win. 找到 means you actually found it. 找 alone is just looking.',
  },
  {
    correctHanzi: '学会',
    foilHanzi: '学',
    sentence: '我＿＿游泳了',
    pinyin: 'Wǒ ___ yóuyǒng le.',
    english: 'I\'ve learned to swim.',
    note: '学会 is \'got it, I can do it now.\' 学 is still studying. 了 here finishes the job.',
  },
  {
    correctHanzi: '记得',
    foilHanzi: '记住',
    sentence: '我还＿＿他的名字',
    pinyin: 'Wǒ hái ___ tā de míngzi.',
    english: 'I still remember his name.',
    note: '记得 is still knowing it. 记住 is locking it into memory.',
  },

  // ── Wear verbs ────────────────────────────────────────────────────────────
  {
    correctHanzi: '戴',
    foilHanzi: '穿',
    sentence: '她＿＿着眼镜',
    pinyin: 'Tā ___ zhe yǎnjìng.',
    english: 'She is wearing glasses.',
    note: '戴 is glasses, hats, rings, things you hang on. 穿 is clothes and shoes on the body.',
  },

  // ── Transport verbs ───────────────────────────────────────────────────────
  {
    correctHanzi: '骑',
    foilHanzi: '开',
    sentence: '我＿＿自行车上班',
    pinyin: 'Wǒ ___ zìxíngchē shàngbān.',
    english: 'I cycle to work.',
    note: '骑 is straddle-and-go: bike, horse. 开 is drive a machine. You don\'t 开 a bicycle.',
  },
  {
    correctHanzi: '坐',
    foilHanzi: '开',
    sentence: '我们＿＿地铁去',
    pinyin: 'Wǒmen ___ dìtiě qù.',
    english: 'We\'ll take the subway.',
    note: '坐 is ride as a passenger. 开 is drive. Nobody drives the subway.',
  },

  // ── Quantifiers and degree words ─────────────────────────────────────────
  {
    correctHanzi: '一下',
    foilHanzi: '一次',
    sentence: '等＿＿',
    pinyin: 'Děng ___.',
    english: 'Wait a moment.',
    note: '一下 is a quick beat of doing something. 一次 is one occurrence. Waiting is a moment, not a count.',
  },
  {
    correctHanzi: '有点',
    foilHanzi: '一点',
    sentence: '我＿＿不舒服',
    pinyin: 'Wǒ ___ bù shūfu.',
    english: 'I\'m feeling a bit unwell.',
    note: '有点 sits in front of a feeling, often a slightly annoying one. 一点 usually nips at a noun, or follows an adjective.',
  },
  {
    correctHanzi: '太',
    foilHanzi: '很',
    sentence: '这＿＿贵了！',
    pinyin: 'Zhè ___ guì le!',
    english: 'This is way too expensive!',
    note: '太…了 is the fixed \'way too…!\' shape. 很 is plain \'very\' and doesn\'t want that 了.',
  },

  // ── Time and manner adverbs ───────────────────────────────────────────────
  {
    correctHanzi: '一直',
    foilHanzi: '马上',
    sentence: '他＿＿在等你',
    pinyin: 'Tā ___ zài děng nǐ.',
    english: 'He\'s been waiting for you all along.',
    note: '一直 is all along, without stopping. 马上 is \'in a second\', a point, not a stretch.',
  },
  {
    correctHanzi: '马上',
    foilHanzi: '刚才',
    sentence: '我＿＿就来',
    pinyin: 'Wǒ ___ jiù lái.',
    english: 'I\'ll be right there.',
    note: '马上 looks forward. 刚才 already happened. You can\'t promise the past.',
  },
  {
    correctHanzi: '刚才',
    foilHanzi: '马上',
    sentence: '他＿＿还在这里',
    pinyin: 'Tā ___ hái zài zhèlǐ.',
    english: 'He was still here just now.',
    note: '刚才 is a moment ago. 马上 is about to. Past ongoing state wants 刚才.',
  },
  {
    correctHanzi: '突然',
    foilHanzi: '慢慢',
    sentence: '她＿＿哭了起来',
    pinyin: 'Tā ___ kū le qǐlái.',
    english: 'She suddenly burst into tears.',
    note: '突然 is out of nowhere. 慢慢 is gradual. Tears don\'t usually ease themselves in.',
  },
  {
    correctHanzi: '曾经',
    foilHanzi: '已经',
    sentence: '他们＿＿是恋人',
    pinyin: 'Tāmen ___ shì liànrén.',
    english: 'They were once a couple.',
    note: '曾经 is \'used to / once\' and implies it\'s over. 已经 is \'already\' and still counts now.',
  },
  {
    correctHanzi: '又',
    foilHanzi: '再',
    sentence: '他＿＿迟到了',
    pinyin: 'Tā ___ chídào le.',
    english: 'He was late again.',
    note: '又 is \'again\' for something that already repeated (often with 了). 再 is for next time.',
  },
  {
    correctHanzi: '再',
    foilHanzi: '又',
    sentence: '请＿＿说一遍',
    pinyin: 'Qǐng ___ shuō yī biàn.',
    english: 'Please say it again.',
    note: '再 is \'do it again later\' or \'please say that again.\' 又 reports a past repeat.',
  },
  {
    correctHanzi: '才',
    foilHanzi: '就',
    sentence: '等了很久他＿＿来',
    pinyin: 'Děng le hěn jiǔ tā ___ lái.',
    english: 'After waiting a long time, he finally came.',
    note: '才 is \'not until\', late or hard-won. 就 is \'right away / as early as\', quick and easy.',
  },

  // ── Connectives and conjunctions ─────────────────────────────────────────
  {
    correctHanzi: '因为',
    foilHanzi: '所以',
    sentence: '＿＿天气不好我没去',
    pinyin: '___ tiānqì bù hǎo wǒ méi qù.',
    english: 'Because the weather was bad, I didn\'t go.',
    note: '因为 is the reason. 所以 is the result. Swap them and the whole logic flips.',
  },
  {
    correctHanzi: '所以',
    foilHanzi: '因为',
    sentence: '天气不好，＿＿我没去',
    pinyin: 'Tiānqì bù hǎo, ___ wǒ méi qù.',
    english: 'The weather was bad, so I didn\'t go.',
    note: '所以 is what follows. 因为 is why. Different seats at the table.',
  },
  {
    correctHanzi: '而且',
    foilHanzi: '但是',
    sentence: '他聪明＿＿很努力',
    pinyin: 'Tā cōngming ___ hěn nǔlì.',
    english: 'He\'s smart and moreover very hardworking.',
    note: '而且 piles on more of the same. 但是 turns a corner. No contrast here, so 而且.',
  },
  {
    correctHanzi: '但是',
    foilHanzi: '而且',
    sentence: '他很努力＿＿没通过',
    pinyin: 'Tā hěn nǔlì ___ méi tōngguò.',
    english: 'He worked hard but didn\'t pass.',
    note: '但是 turns the story. 而且 keeps adding. Effort then failure is a turn.',
  },
  {
    correctHanzi: '虽然',
    foilHanzi: '因为',
    sentence: '＿＿忙，他还是来了',
    pinyin: '___ máng, tā háishi lái le.',
    english: 'Although he was busy, he still came.',
    note: '虽然 sets up a concession (often with 还是 later). 因为 is plain cause. 还是 is your clue.',
  },
  {
    correctHanzi: '还是',
    foilHanzi: '或者',
    sentence: '你喝茶＿＿咖啡？',
    pinyin: 'Nǐ hē chá ___ kāfēi?',
    english: 'Do you want tea or coffee?',
    note: 'In a question, \'or\' is 还是. In a statement, \'or\' is 或者. This is a question.',
  },
  {
    correctHanzi: '只有',
    foilHanzi: '只',
    sentence: '＿＿努力才能成功',
    pinyin: '___ nǔlì cái néng chénggōng.',
    english: 'Only through hard work can you succeed.',
    note: '只有…才 is a locked pair: \'only if… then.\' Bare 只 is just \'only\' and breaks the frame.',
  },

  // ── Directed at vs given to ───────────────────────────────────────────────
  {
    correctHanzi: '对',
    foilHanzi: '给',
    sentence: '他＿＿我笑了笑',
    pinyin: 'Tā ___ wǒ xiào le xiào.',
    english: 'He smiled at me.',
    note: '对 + person aims something at them. 给 is give or for. A smile aims; it isn\'t handed over.',
  },

  // ── Direction vs destination ──────────────────────────────────────────────
  {
    correctHanzi: '往',
    foilHanzi: '到',
    sentence: '请＿＿左拐',
    pinyin: 'Qǐng ___ zuǒ guǎi.',
    english: 'Please turn left.',
    note: '往 is toward a direction. 到 is arrive at a place. 左 is a direction, not a destination.',
  },

  // ── Existence vs identity ─────────────────────────────────────────────────
  {
    correctHanzi: '有',
    foilHanzi: '是',
    sentence: '教室里＿＿很多人',
    pinyin: 'Jiàoshì lǐ ___ hěn duō rén.',
    english: 'There are many people in the classroom.',
    note: '有 is \'there is.\' 是 equates two things. Existence takes 有.',
  },

  // ── Rent vs borrow ────────────────────────────────────────────────────────
  {
    correctHanzi: '租',
    foilHanzi: '借',
    sentence: '我想＿＿一套公寓',
    pinyin: 'Wǒ xiǎng ___ yī tào gōngyù.',
    english: 'I want to rent an apartment.',
    note: '租 is pay to use for a while. 借 is free and you give it back. Flats are 租.',
  },

  // ── Help vs allow ─────────────────────────────────────────────────────────
  {
    correctHanzi: '帮',
    foilHanzi: '让',
    sentence: '你能＿＿我搬东西吗',
    pinyin: 'Nǐ néng ___ wǒ bān dōngxi ma?',
    english: 'Can you help me move things?',
    note: '帮 is you do it for me. 让 is you let me do it myself. Opposite direction of effort.',
  },

  // ── Together vs total ─────────────────────────────────────────────────────
  {
    correctHanzi: '一起',
    foilHanzi: '一共',
    sentence: '我们＿＿去吧',
    pinyin: 'Wǒmen ___ qù ba.',
    english: 'Let\'s go together.',
    note: '一起 is doing it together. 一共 is adding up a total. Going out isn\'t arithmetic.',
  },

  // ── Pick up vs see off ────────────────────────────────────────────────────
  {
    correctHanzi: '接',
    foilHanzi: '送',
    sentence: '飞机到了，快去＿＿他',
    pinyin: 'Fēijī dào le, kuài qù ___ tā.',
    english: 'The plane has landed — go and pick him up.',
    note: '接 is pick someone up when they arrive. 送 is see them off or take them there.',
  },

  // ── From vs away from ────────────────────────────────────────────────────
  {
    correctHanzi: '从',
    foilHanzi: '离',
    sentence: '她＿＿北京来的',
    pinyin: 'Tā ___ Běijīng lái de.',
    english: 'She came from Beijing.',
    note: '从 is the starting point. 离 is how far away. Origins use 从.',
  },

  // ── Continue vs start ─────────────────────────────────────────────────────
  {
    correctHanzi: '继续',
    foilHanzi: '开始',
    sentence: '休息后请大家＿＿',
    pinyin: 'Xiūxi hòu qǐng dàjiā ___.',
    english: 'Please everyone continue after the break.',
    note: '继续 is pick up where you left off. 开始 is a fresh start. After a break you 继续.',
  },

  // ── Fixed speech collocations ────────────────────────────────────────────
  {
    correctHanzi: '快乐',
    foilHanzi: '高兴',
    sentence: '新年＿＿！',
    pinyin: 'Xīnnián ___!',
    english: 'Happy New Year!',
    note: '快乐 lives in fixed greetings: 新年快乐, 生日快乐. 高兴 is a momentary mood.',
  },
  {
    correctHanzi: '讲',
    foilHanzi: '说',
    sentence: '老师在＿＿课',
    pinyin: 'Lǎoshī zài ___ kè.',
    english: 'The teacher is giving a lecture.',
    note: '讲课 is give a class. 说课 is a different thing (demo your teaching plan).',
  },
  {
    correctHanzi: '吃',
    foilHanzi: '喝',
    sentence: '你＿＿药了吗？',
    pinyin: 'Nǐ ___ yào le ma?',
    english: 'Did you take your medicine?',
    note: '吃药 is how Mandarin says take medicine. 喝药 sounds off on the mainland.',
  },
  {
    correctHanzi: '说话',
    foilHanzi: '说',
    sentence: '请不要在这里＿＿',
    pinyin: 'Qǐng bùyào zài zhèlǐ ___.',
    english: 'Please don\'t talk here.',
    note: '说话 is the act of talking. No object needed. 说 wants something said: say what?',
  },

  // ── Return direction ─────────────────────────────────────────────────────
  {
    correctHanzi: '回来',
    foilHanzi: '回去',
    sentence: '你什么时候＿＿？',
    pinyin: 'Nǐ shénme shíhou ___?',
    english: 'When are you coming back?',
    note: '回来 is come back toward the speaker. 回去 is go back away. Asking from home? 回来.',
  },

  // ── Play sports ──────────────────────────────────────────────────────────
  {
    correctHanzi: '打',
    foilHanzi: '踢',
    sentence: '我们去＿＿篮球吧',
    pinyin: 'Wǒmen qù ___ lánqiú ba.',
    english: 'Let\'s go play basketball.',
    note: '打 is hand sports: basketball, badminton, tennis. 踢 is kick, basically football only.',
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
    note: 'A language is something you learned. That\'s 会. 能 is more \'can I right now / am I free to?\'',
  },
  {
    correctHanzi: '能',
    foilHanzi: '会',
    sentence: '我今天不＿＿来',
    pinyin: 'Wǒ jīntiān bù ___ lái.',
    english: 'I can\'t come today.',
    note: '能 is about the situation: free, healthy, allowed by the moment. 会 is \'I know how.\' Free this evening? 能.',
  },
  {
    correctHanzi: '可以',
    foilHanzi: '会',
    sentence: '这里＿＿抽烟吗？',
    pinyin: 'Zhèlǐ ___ chōuyān ma?',
    english: 'Is smoking allowed here?',
    note: '可以 is permission: may I? 会 is \'do I know how?\' This one\'s about being allowed.',
  },
  {
    correctHanzi: '要',
    foilHanzi: '想',
    sentence: '我＿＿一杯咖啡',
    pinyin: 'Wǒ ___ yī bēi kāfēi.',
    english: 'I\'ll have a cup of coffee.',
    note: 'Ordering food is a concrete 要. 想 is a softer \'feel like.\' Waiters hear 要.',
  },
  {
    correctHanzi: '想',
    foilHanzi: '要',
    sentence: '我＿＿去看看',
    pinyin: 'Wǒ ___ qù kàn kan.',
    english: 'I\'d like to go take a look.',
    note: '想 is a wish or inclination. 要 is firmer, almost a plan. Soft desire stays with 想.',
  },
  {
    correctHanzi: '应该',
    foilHanzi: '必须',
    sentence: '你＿＿早点休息',
    pinyin: 'Nǐ ___ zǎodiǎn xiūxi.',
    english: 'You should rest earlier.',
    note: '应该 is friendly should. 必须 is must. Advice sounds better as 应该.',
  },

  // ── Knowing and understanding ────────────────────────────────────────────
  {
    correctHanzi: '懂',
    foilHanzi: '知道',
    sentence: '这句话我没听＿＿',
    pinyin: 'Zhè jù huà wǒ méi tīng ___.',
    english: 'I didn\'t understand this sentence.',
    note: '听懂 is understand what you heard. 知道 is know a fact. Comprehension of speech wants 懂.',
  },
  {
    correctHanzi: '明白',
    foilHanzi: '认识',
    sentence: '老师一说我就＿＿了',
    pinyin: 'Lǎoshī yī shuō wǒ jiù ___ le.',
    english: 'As soon as the teacher explained, I understood.',
    note: '明白 is \'got it, I grasp the point.\' 认识 is recognise a person or a character.',
  },
  {
    correctHanzi: '忘记',
    foilHanzi: '记得',
    sentence: '我＿＿带词典了',
    pinyin: 'Wǒ ___ dài cídiǎn le.',
    english: 'I forgot to bring my dictionary.',
    note: 'Leaving something behind is forgetting: 忘记. 记得 is still having it.',
  },

  // ── Hearing/seeing: action vs result ─────────────────────────────────────
  {
    correctHanzi: '听见',
    foilHanzi: '听',
    sentence: '我没＿＿你说什么',
    pinyin: 'Wǒ méi ___ nǐ shuō shénme.',
    english: 'I didn\'t hear what you said.',
    note: '听见 is you caught the sound. 听 is just listening. \'Didn\'t catch it\' is a result.',
  },
  {
    correctHanzi: '看见',
    foilHanzi: '看',
    sentence: '我＿＿他进来了',
    pinyin: 'Wǒ ___ tā jìnlái le.',
    english: 'I saw him come in.',
    note: '看见 is you saw it. 看 is looking or watching. Noticing something is 看见.',
  },

  // ── Speech verbs ─────────────────────────────────────────────────────────
  {
    correctHanzi: '告诉',
    foilHanzi: '说',
    sentence: '请＿＿我你的电话',
    pinyin: 'Qǐng ___ wǒ nǐ de diànhuà.',
    english: 'Please tell me your phone number.',
    note: '告诉 needs a listener: tell someone. 说 is just say. \'Tell me\' wants 告诉.',
  },
  {
    correctHanzi: '问',
    foilHanzi: '请',
    sentence: '我想＿＿你一个问题',
    pinyin: 'Wǒ xiǎng ___ nǐ yí gè wèntí.',
    english: 'I want to ask you a question.',
    note: '问 is ask a question. 请 is please or invite. Posing a question uses 问.',
  },
  {
    correctHanzi: '讲',
    foilHanzi: '告诉',
    sentence: '奶奶给我们＿＿故事',
    pinyin: 'Nǎinai gěi wǒmen ___ gùshi.',
    english: 'Grandma tells us stories.',
    note: '讲故事 is narrate a story. 告诉 is inform of a fact. Stories get 讲.',
  },

  // ── Help / let / teach ───────────────────────────────────────────────────
  {
    correctHanzi: '教',
    foilHanzi: '学',
    sentence: '王老师＿＿我们汉语',
    pinyin: 'Wáng lǎoshī ___ wǒmen Hànyǔ.',
    english: 'Teacher Wang teaches us Chinese.',
    note: '教 is give knowledge. 学 is receive it. The teacher 教s.',
  },
  {
    correctHanzi: '让',
    foilHanzi: '叫',
    sentence: '妈妈不＿＿我玩手机',
    pinyin: 'Māma bù ___ wǒ wán shǒujī.',
    english: 'Mum won\'t let me play on my phone.',
    note: '让 is allow. 叫 is tell someone to. Permission uses 让.',
  },

  // ── Study verbs ──────────────────────────────────────────────────────────
  {
    correctHanzi: '复习',
    foilHanzi: '练习',
    sentence: '考试前要好好＿＿',
    pinyin: 'Kǎoshì qián yào hǎohāo ___.',
    english: 'You should review well before the exam.',
    note: '复习 is go back over what you learned. 练习 is drill the skill. Material review is 复习.',
  },
  {
    correctHanzi: '准备',
    foilHanzi: '开始',
    sentence: '我在＿＿明天的考试',
    pinyin: 'Wǒ zài ___ míngtiān de kǎoshì.',
    english: 'I\'m preparing for tomorrow\'s exam.',
    note: '准备 is get ready for something. 开始 is start it. Getting ready is 准备.',
  },

  // ── Open / close / turn on-off ───────────────────────────────────────────
  {
    correctHanzi: '开',
    foilHanzi: '关',
    sentence: '太热了，请＿＿空调',
    pinyin: 'Tài rè le, qǐng ___ kōngtiáo.',
    english: 'It\'s too hot, please turn on the AC.',
    note: '开 turns something on or opens it. 关 turns it off. AC goes 开.',
  },
  {
    correctHanzi: '关',
    foilHanzi: '开',
    sentence: '走的时候请＿＿灯',
    pinyin: 'Zǒu de shíhou qǐng ___ dēng.',
    english: 'Please turn off the light when you leave.',
    note: '关 is off or closed. 开 is on or open. Lights out: 关.',
  },

  // ── Buy / sell / spend ───────────────────────────────────────────────────
  {
    correctHanzi: '卖',
    foilHanzi: '买',
    sentence: '这家店＿＿水果',
    pinyin: 'Zhè jiā diàn ___ shuǐguǒ.',
    english: 'This shop sells fruit.',
    note: '卖 is sell. 买 is buy. Shops 卖.',
  },
  {
    correctHanzi: '花',
    foilHanzi: '用',
    sentence: '我＿＿了一百块',
    pinyin: 'Wǒ ___ le yìbǎi kuài.',
    english: 'I spent a hundred yuan.',
    note: '花 is spend money or time. 用 is use. Money gets 花.',
  },

  // ── Carry / take / bring ─────────────────────────────────────────────────
  {
    correctHanzi: '带',
    foilHanzi: '拿',
    sentence: '出门别忘了＿＿书包',
    pinyin: 'Chūmén bié wàng le ___ shūbāo.',
    english: 'Don\'t forget to bring your bag when you go out.',
    note: '带 is bring along with you. 拿 is pick up or hold. Taking it with you is 带.',
  },
  {
    correctHanzi: '放',
    foilHanzi: '拿',
    sentence: '请把书＿＿在桌子上',
    pinyin: 'Qǐng bǎ shū ___ zài zhuōzi shàng.',
    english: 'Please put the book on the table.',
    note: '放 is put down on a surface. 拿 is pick up. Setting it down is 放.',
  },

  // ── Borrow / lend / rent / return ────────────────────────────────────────
  {
    correctHanzi: '借',
    foilHanzi: '租',
    sentence: '我能＿＿你的笔吗？',
    pinyin: 'Wǒ néng ___ nǐ de bǐ ma?',
    english: 'Can I borrow your pen?',
    note: '借 is borrow free and return it. 租 is pay for use. A pen is 借.',
  },
  {
    correctHanzi: '还',
    foilHanzi: '借',
    sentence: '这本书我明天＿＿你',
    pinyin: 'Zhè běn shū wǒ míngtiān ___ nǐ.',
    english: 'I\'ll return this book to you tomorrow.',
    note: '还 (huán) is give it back. 借 is take it in the first place.',
  },

  // ── Wear: clothing vs nothing else here ──────────────────────────────────
  {
    correctHanzi: '穿',
    foilHanzi: '带',
    sentence: '今天冷，多＿＿点衣服',
    pinyin: 'Jīntiān lěng, duō ___ diǎn yīfu.',
    english: 'It\'s cold today, wear more clothes.',
    note: '穿 is clothes and shoes on the body. 带 is bring along. Clothing is 穿.',
  },

  // ── Pick up / send off (people & things) ─────────────────────────────────
  {
    correctHanzi: '送',
    foilHanzi: '接',
    sentence: '我＿＿你回家吧',
    pinyin: 'Wǒ ___ nǐ huí jiā ba.',
    english: 'Let me see you home.',
    note: '送 is take someone somewhere or see them off. 接 is pick up an arrival.',
  },

  // ── Become / change ──────────────────────────────────────────────────────
  {
    correctHanzi: '换',
    foilHanzi: '改',
    sentence: '我想＿＿一个大房间',
    pinyin: 'Wǒ xiǎng ___ yí gè dà fángjiān.',
    english: 'I\'d like to switch to a bigger room.',
    note: '换 is swap one thing for another. 改 is revise or correct. Rooms get 换.',
  },

  // ── Verb + object fixed pairings ─────────────────────────────────────────
  {
    correctHanzi: '洗',
    foilHanzi: '换',
    sentence: '吃完饭要＿＿碗',
    pinyin: 'Chī wán fàn yào ___ wǎn.',
    english: 'You should wash the bowls after eating.',
    note: '洗碗 is wash the dishes. 换 is swap. After dinner you wash.',
  },
  {
    correctHanzi: '开',
    foilHanzi: '坐',
    sentence: '他每天＿＿车上班',
    pinyin: 'Tā měitiān ___ chē shàngbān.',
    english: 'He drives to work every day.',
    note: '开车 is drive, hands on the wheel. 坐车 is ride as a passenger.',
  },
  {
    correctHanzi: '坐',
    foilHanzi: '骑',
    sentence: '我们＿＿飞机去北京',
    pinyin: 'Wǒmen ___ fēijī qù Běijīng.',
    english: 'We\'re flying to Beijing.',
    note: '坐 is ride as a passenger. 开 is drive. Nobody drives the subway.',
  },
  {
    correctHanzi: '骑',
    foilHanzi: '坐',
    sentence: '他＿＿马很厉害',
    pinyin: 'Tā ___ mǎ hěn lìhai.',
    english: 'He rides horses very well.',
    note: '骑 is straddle-and-go: bike, horse. 开 is drive a machine. You don\'t 开 a bicycle.',
  },

  // ── 在 / 是 / 有 existence & location ─────────────────────────────────────
  {
    correctHanzi: '在',
    foilHanzi: '有',
    sentence: '我的手机＿＿桌子上',
    pinyin: 'Wǒ de shǒujī ___ zhuōzi shàng.',
    english: 'My phone is on the table.',
    note: '在 locates something you already have in mind. 有 is \'there exists.\' Where is it? 在.',
  },

  // ── Adjective + noun fixed pairings ──────────────────────────────────────
  {
    correctHanzi: '大',
    foilHanzi: '多',
    sentence: '今天的雨很＿＿',
    pinyin: 'Jīntiān de yǔ hěn ___.',
    english: 'The rain is heavy today.',
    note: 'Rain is 大 or 小 in Chinese, not 多 or 少. Heavy rain is 雨大.',
  },
  {
    correctHanzi: '高',
    foilHanzi: '大',
    sentence: '他长得很＿＿',
    pinyin: 'Tā zhǎng de hěn ___.',
    english: 'He is very tall.',
    note: 'People are 高 for height. 大 is big or old. Height of a person: 高.',
  },
  {
    correctHanzi: '长',
    foilHanzi: '高',
    sentence: '她的头发很＿＿',
    pinyin: 'Tā de tóufa hěn ___.',
    english: 'Her hair is very long.',
    note: 'Hair length is 长. 高 is vertical height. Long hair uses 长.',
  },
  {
    correctHanzi: '重',
    foilHanzi: '大',
    sentence: '这个书包太＿＿了',
    pinyin: 'Zhège shūbāo tài ___ le.',
    english: 'This school bag is too heavy.',
    note: 'Weight is 重. Size is 大. A bag you can\'t lift is 重.',
  },
  {
    correctHanzi: '贵',
    foilHanzi: '多',
    sentence: '这件衣服很＿＿',
    pinyin: 'Zhè jiàn yīfu hěn ___.',
    english: 'This piece of clothing is expensive.',
    note: 'Price is 贵 or 便宜, not 多 or 少. A pricey jacket is 贵.',
  },
  {
    correctHanzi: '干净',
    foilHanzi: '新',
    sentence: '把手洗＿＿再吃饭',
    pinyin: 'Bǎ shǒu xǐ ___ zài chīfàn.',
    english: 'Wash your hands clean before eating.',
    note: '干净 is clean. 新 is new. Washing makes things clean, not new.',
  },

  // ── Hot/cold and weather ─────────────────────────────────────────────────
  {
    correctHanzi: '热',
    foilHanzi: '冷',
    sentence: '夏天的天气很＿＿',
    pinyin: 'Xiàtiān de tiānqì hěn ___.',
    english: 'Summer weather is hot.',
    note: 'Summer is 热. Winter is 冷. Simple as that.',
  },
  {
    correctHanzi: '下',
    foilHanzi: '出',
    sentence: '外面在＿＿雨',
    pinyin: 'Wàimiàn zài ___ yǔ.',
    english: 'It\'s raining outside.',
    note: 'Rain \'falls\' in Chinese: 下雨. Not 出雨.',
  },

  // ── Feelings / physical state ────────────────────────────────────────────
  {
    correctHanzi: '饿',
    foilHanzi: '渴',
    sentence: '我没吃早饭，好＿＿',
    pinyin: 'Wǒ méi chī zǎofàn, hǎo ___.',
    english: 'I skipped breakfast, I\'m so hungry.',
    note: '饿 is hungry (need food). 渴 is thirsty (need water). Skipping a meal makes you 饿.',
  },
  {
    correctHanzi: '渴',
    foilHanzi: '饿',
    sentence: '我想喝水，太＿＿了',
    pinyin: 'Wǒ xiǎng hē shuǐ, tài ___ le.',
    english: 'I want water, I\'m so thirsty.',
    note: '渴 is thirsty (need water). 饿 is hungry (need food). Wanting water means 渴.',
  },
  {
    correctHanzi: '疼',
    foilHanzi: '病',
    sentence: '我的头有点＿＿',
    pinyin: 'Wǒ de tóu yǒudiǎn ___.',
    english: 'My head hurts a little.',
    note: '头疼 is a sore head. 病 is being ill in general.',
  },
  {
    correctHanzi: '累',
    foilHanzi: '困',
    sentence: '走了一天，我很＿＿',
    pinyin: 'Zǒu le yì tiān, wǒ hěn ___.',
    english: 'I walked all day, I\'m exhausted.',
    note: '累 is worn out from effort. 困 is sleepy. Different kinds of tired.',
  },
  {
    correctHanzi: '困',
    foilHanzi: '累',
    sentence: '太晚了，我很＿＿',
    pinyin: 'Tài wǎn le, wǒ hěn ___.',
    english: 'It\'s so late, I\'m sleepy.',
    note: '困 is sleepy (want to sleep). 累 is tired (physically worn out). Late at night you feel 困.',
  },

  // ── Degree adverbs ───────────────────────────────────────────────────────
  {
    correctHanzi: '最',
    foilHanzi: '很',
    sentence: '他是班里＿＿高的',
    pinyin: 'Tā shì bān lǐ ___ gāo de.',
    english: 'He is the tallest in the class.',
    note: '最 is most (superlative, "the -est"). 很 is very. Picking out the single highest uses 最.',
  },
  {
    correctHanzi: '更',
    foilHanzi: '最',
    sentence: '今天比昨天＿＿冷',
    pinyin: 'Jīntiān bǐ zuótiān ___ lěng.',
    english: 'Today is even colder than yesterday.',
    note: '更 is even more (comparative, used with 比). 最 is most (superlative). Comparing two days uses 更.',
  },
  {
    correctHanzi: '非常',
    foilHanzi: '太',
    sentence: '这个菜＿＿好吃',
    pinyin: 'Zhège cài ___ hǎochī.',
    english: 'This dish is extremely delicious.',
    note: '非常 is extremely (plain intensifier). 太…了 is too (fixed pattern needing 了). Without 了, use 非常.',
  },

  // ── Time adverbs ─────────────────────────────────────────────────────────
  {
    correctHanzi: '已经',
    foilHanzi: '还',
    sentence: '电影＿＿开始了',
    pinyin: 'Diànyǐng ___ kāishǐ le.',
    english: 'The movie has already started.',
    note: '已经…了 is already (completed). 还 is still (ongoing). Completion with 了 uses 已经.',
  },
  {
    correctHanzi: '还',
    foilHanzi: '已经',
    sentence: '他＿＿没回来',
    pinyin: 'Tā ___ méi huílái.',
    english: 'He still hasn\'t come back.',
    note: '还没 is still hasn\'t (ongoing absence). 已经 is already. "not yet" pairs with 还, not 已经.',
  },
  {
    correctHanzi: '先',
    foilHanzi: '才',
    sentence: '我们＿＿吃饭再去',
    pinyin: 'Wǒmen ___ chīfàn zài qù.',
    english: 'Let\'s eat first, then go.',
    note: '先…再 is first…then (sequence). 才 is only then. Ordering steps uses 先, paired with 再.',
  },
  {
    correctHanzi: '常常',
    foilHanzi: '马上',
    sentence: '他＿＿来这家店',
    pinyin: 'Tā ___ lái zhè jiā diàn.',
    english: 'He often comes to this shop.',
    note: '常常 is often (repeated habit). 马上 is right away (a single moment). A habit uses 常常.',
  },
  {
    correctHanzi: '终于',
    foilHanzi: '突然',
    sentence: '等了很久，车＿＿来了',
    pinyin: 'Děng le hěn jiǔ, chē ___ lái le.',
    english: 'After a long wait, the bus finally came.',
    note: '终于 is finally (after long anticipation). 突然 is suddenly (abrupt). A long-awaited result uses 终于.',
  },

  // ── Connectives ──────────────────────────────────────────────────────────
  {
    correctHanzi: '然后',
    foilHanzi: '但是',
    sentence: '先洗手，＿＿吃饭',
    pinyin: 'Xiān xǐshǒu, ___ chīfàn.',
    english: 'Wash your hands first, then eat.',
    note: '然后 is then/next (sequence). 但是 is but (contrast). Listing steps in order uses 然后.',
  },
  {
    correctHanzi: '或者',
    foilHanzi: '还是',
    sentence: '喝茶＿＿咖啡都行',
    pinyin: 'Hē chá ___ kāfēi dōu xíng.',
    english: 'Either tea or coffee is fine.',
    note: '或者 is or (in statements). 还是 is or (in questions). A statement of options uses 或者.',
  },
  {
    correctHanzi: '如果',
    foilHanzi: '因为',
    sentence: '＿＿下雨我就不去',
    pinyin: '___ xiàyǔ wǒ jiù bú qù.',
    english: 'If it rains, I won\'t go.',
    note: '如果…就 is if…then (condition). 因为 is because (cause). A hypothetical condition uses 如果.',
  },

  // ── Measure words ────────────────────────────────────────────────────────
  {
    correctHanzi: '本',
    foilHanzi: '个',
    sentence: '我买了三＿＿书',
    pinyin: 'Wǒ mǎi le sān ___ shū.',
    english: 'I bought three books.',
    note: '本 is measure word for books. 个 is the general one. Books take the specific 本.',
  },
  {
    correctHanzi: '条',
    foilHanzi: '个',
    sentence: '河里有一＿＿鱼',
    pinyin: 'Hé lǐ yǒu yì ___ yú.',
    english: 'There\'s a fish in the river.',
    note: '条 is measure word for long, thin things (fish, roads, rivers). 个 is the general one.',
  },
  {
    correctHanzi: '张',
    foilHanzi: '个',
    sentence: '给我一＿＿纸',
    pinyin: 'Gěi wǒ yì ___ zhǐ.',
    english: 'Give me a sheet of paper.',
    note: '张 is measure word for flat sheets (paper, tickets, tables). 个 is the general one.',
  },
  {
    correctHanzi: '杯',
    foilHanzi: '个',
    sentence: '我要一＿＿水',
    pinyin: 'Wǒ yào yì ___ shuǐ.',
    english: 'I\'d like a glass of water.',
    note: '杯 is a cup/glass of (container measure for liquids). 个 is the general one. Liquids use 杯.',
  },
  {
    correctHanzi: '位',
    foilHanzi: '个',
    sentence: '来了一＿＿老师',
    pinyin: 'Lái le yí ___ lǎoshī.',
    english: 'A teacher has arrived.',
    note: '位 is polite measure word for people (teachers, guests). 个 is the plain one. Respect uses 位.',
  },
  {
    correctHanzi: '件',
    foilHanzi: '个',
    sentence: '我买了一＿＿衣服',
    pinyin: 'Wǒ mǎi le yí ___ yīfu.',
    english: 'I bought a piece of clothing.',
    note: '件 is measure word for clothing/matters. 个 is the general one. Clothes take 件.',
  },
  {
    correctHanzi: '辆',
    foilHanzi: '个',
    sentence: '门口停着一＿＿车',
    pinyin: 'Ménkǒu tíng zhe yí ___ chē.',
    english: 'A car is parked at the entrance.',
    note: '辆 is measure word for vehicles. 个 is the general one. Cars and bikes take 辆.',
  },
  {
    correctHanzi: '双',
    foilHanzi: '个',
    sentence: '我买了一＿＿鞋',
    pinyin: 'Wǒ mǎi le yì ___ xié.',
    english: 'I bought a pair of shoes.',
    note: '双 is a pair of (things in twos: shoes, chopsticks). 个 is the general one. Shoes come in 双.',
  },

  // ── Existence/possession nuances ─────────────────────────────────────────
  {
    correctHanzi: '是',
    foilHanzi: '有',
    sentence: '他＿＿我的老师',
    pinyin: 'Tā ___ wǒ de lǎoshī.',
    english: 'He is my teacher.',
    note: '是 links two identities: A is B. 有 is \'there is / has.\' \'He is my teacher\' wants 是.',
  },

  // ── Direction complements: come vs go ────────────────────────────────────
  {
    correctHanzi: '回去',
    foilHanzi: '回来',
    sentence: '太晚了，我该＿＿了',
    pinyin: 'Tài wǎn le, wǒ gāi ___ le.',
    english: 'It\'s late, I should head back.',
    note: '回去 is go back away from here. 回来 is come back toward you. Heading home from here? 回去.',
  },
  {
    correctHanzi: '进来',
    foilHanzi: '出去',
    sentence: '请＿＿坐',
    pinyin: 'Qǐng ___ zuò.',
    english: 'Please come in and sit.',
    note: '进来 is come in (toward the speaker inside). 出去 is go out. Inviting someone inside uses 进来.',
  },
  {
    correctHanzi: '出去',
    foilHanzi: '进来',
    sentence: '天气好，我们＿＿走走',
    pinyin: 'Tiānqì hǎo, wǒmen ___ zǒuzou.',
    english: 'The weather\'s nice, let\'s go out for a stroll.',
    note: '出去 is go out (leave to outside). 进来 is come in. Heading outdoors uses 出去.',
  },

  // ── Comparison ───────────────────────────────────────────────────────────
  {
    correctHanzi: '比',
    foilHanzi: '跟',
    sentence: '哥哥＿＿弟弟高',
    pinyin: 'Gēge ___ dìdi gāo.',
    english: 'The older brother is taller than the younger.',
    note: 'Comparing height is A 比 B 高. 跟 is \'with,\' not the comparison word.',
  },
  {
    correctHanzi: '跟',
    foilHanzi: '比',
    sentence: '我＿＿朋友一起去',
    pinyin: 'Wǒ ___ péngyou yìqǐ qù.',
    english: 'I\'m going together with a friend.',
    note: '跟 is with (accompaniment, often with 一起). 比 is than. Doing something together uses 跟.',
  },

  // ── 对 / 给 / 向 directed actions ─────────────────────────────────────────
  {
    correctHanzi: '给',
    foilHanzi: '对',
    sentence: '我＿＿你买了礼物',
    pinyin: 'Wǒ ___ nǐ mǎi le lǐwù.',
    english: 'I bought you a gift.',
    note: '给 is for/to (give to a recipient). 对 is toward (face someone). Buying for someone uses 给.',
  },
  {
    correctHanzi: '向',
    foilHanzi: '到',
    sentence: '请＿＿前走',
    pinyin: 'Qǐng ___ qián zǒu.',
    english: 'Please walk forward.',
    note: '向 is toward a direction (向前). 到 is arrive at a place.',
  },

  // ── 离 / 从 distance vs origin ────────────────────────────────────────────
  {
    correctHanzi: '离',
    foilHanzi: '从',
    sentence: '学校＿＿我家很近',
    pinyin: 'Xuéxiào ___ wǒ jiā hěn jìn.',
    english: 'The school is close to my home.',
    note: '离 is distance from (A 离 B + far/near). 从 is from (a starting point). Measuring distance uses 离.',
  },

  // ── 又 / 再 again ────────────────────────────────────────────────────────
  {
    correctHanzi: '再',
    foilHanzi: '又',
    sentence: '欢迎下次＿＿来',
    pinyin: 'Huānyíng xià cì ___ lái.',
    english: 'Welcome to come again next time.',
    note: '再 is \'do it again later\' or \'please say that again.\' 又 reports a past repeat.',
  },

  // ── 才 / 就 timing ────────────────────────────────────────────────────────
  {
    correctHanzi: '就',
    foilHanzi: '才',
    sentence: '他六点＿＿起床了',
    pinyin: 'Tā liù diǎn ___ qǐchuáng le.',
    english: 'He got up as early as six.',
    note: '就 is as early as / right away (sooner than expected). 才 is not until (later than expected). "already by six" uses 就.',
  },

  // ── 一起 / 一共 ──────────────────────────────────────────────────────────
  {
    correctHanzi: '一共',
    foilHanzi: '一起',
    sentence: '这些＿＿多少钱？',
    pinyin: 'Zhèxiē ___ duōshao qián?',
    english: 'How much is this all together?',
    note: '一共 is in total (a sum). 一起 is together (joint action). Adding up a price uses 一共.',
  },

  // ── 多 / 少 quantity verbs ───────────────────────────────────────────────
  {
    correctHanzi: '多',
    foilHanzi: '很',
    sentence: '请＿＿吃一点',
    pinyin: 'Qǐng ___ chī yìdiǎn.',
    english: 'Please eat a bit more.',
    note: '多吃 is \'eat more.\' 很 only amps adjectives, not verbs like this.',
  },

  // ── Finish / result complements ──────────────────────────────────────────
  {
    correctHanzi: '完',
    foilHanzi: '好',
    sentence: '我还没做＿＿作业',
    pinyin: 'Wǒ hái méi zuò ___ zuòyè.',
    english: 'I haven\'t finished the homework yet.',
    note: '完 is finish (complete to the end, 做完). 好 is done well. "not done yet" uses 完.',
  },
  {
    correctHanzi: '到',
    foilHanzi: '见',
    sentence: '我没找＿＿手机',
    pinyin: 'Wǒ méi zhǎo ___ shǒujī.',
    english: 'I couldn\'t find my phone.',
    note: '终于 wants a win. 找到 means you actually found it. 找 alone is just looking.',
  },

  // ── 真 / 太 exclamations ─────────────────────────────────────────────────
  {
    correctHanzi: '真',
    foilHanzi: '太',
    sentence: '你的中文＿＿好！',
    pinyin: 'Nǐ de Zhōngwén ___ hǎo!',
    english: 'Your Chinese is really good!',
    note: '真 is really (sincere praise, no 了 needed). 太…了 is too (needs 了). Without 了, use 真.',
  },

  // ── Fixed greetings & set phrases ────────────────────────────────────────
  {
    correctHanzi: '过',
    foilHanzi: '看',
    sentence: '你吃＿＿饭了吗？',
    pinyin: 'Nǐ chī ___ fàn le ma?',
    english: 'Have you eaten yet?',
    note: '过 is experiential aspect (have you ever / yet). 看 is look. Asking "have you eaten" uses 过.',
  },
  {
    correctHanzi: '请',
    foilHanzi: '让',
    sentence: '今天我＿＿你吃饭',
    pinyin: 'Jīntiān wǒ ___ nǐ chīfàn.',
    english: 'Today I\'ll treat you to a meal.',
    note: '请客 is treat someone to a meal. 让 is let or allow. Different job.',
  },

  // ── 慢 / 快 speed ────────────────────────────────────────────────────────
  {
    correctHanzi: '快',
    foilHanzi: '早',
    sentence: '＿＿点，要迟到了！',
    pinyin: '___ diǎn, yào chídào le!',
    english: 'Hurry up, we\'re going to be late!',
    note: '快点 is hurry up (do it faster). 早 is early. Urging speed uses 快.',
  },

  // ── Verb + 觉 / 步 / 班 collocations ──────────────────────────────────────
  {
    correctHanzi: '睡',
    foilHanzi: '坐',
    sentence: '太晚了，快去＿＿觉',
    pinyin: 'Tài wǎn le, kuài qù ___ jiào.',
    english: 'It\'s late, go to sleep.',
    note: '睡觉 is sleep (fixed verb-object). 坐 is sit. "sleep" pairs only with 睡.',
  },
];
