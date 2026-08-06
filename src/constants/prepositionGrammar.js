// ── Preposition / coverb headwords for the Grammar drill / Meanings pocket ──
// Prefer `ruleId` → hskGrammar.js teaching tips. Local tips only when no rule
// matches — same voice as Grammar rules (English contrast, not lab glosses).

const PREPOSITION_GRAMMAR = {
  '在': { hsk: 1, ruleId: 'zai_location', function: 'Where with 在' },
  '比': { hsk: 2, ruleId: 'comparison_bi', function: 'Comparing with 比' },
  '把': { hsk: 2, ruleId: 'ba_disposal', function: 'What you do to it (把)' },
  '被': { hsk: 2, ruleId: 'bei_passive', function: 'It happened to me (被)' },
  '到': { hsk: 1, ruleId: 'result_jian_dao', function: 'Getting there (到)' },

  '后': {
    hsk: 1,
    function: 'After… (后)',
    pattern: 'Event / time + 后',
    tip: '后 sits after the time you’re using as a landmark: 吃饭后, 三天后. English often leads with “after”: “After dinner, we walk.” Chinese finishes the landmark first, then says 后, then the next action. 以后 is the bigger, vaguer cousin (“from then on / later”); 后 is tighter and usually tied to a concrete event or count of days.',
    examples: [
      { zh: '吃饭后去散步。', py: 'Chīfàn hòu qù sànbù.', en: 'Take a walk after eating.' },
      { zh: '三天后见。', py: 'Sān tiān hòu jiàn.', en: 'See you in three days.' },
      { zh: '下课后做什么？', py: 'Xiàkè hòu zuò shénme?', en: 'What do you do after class?' },
    ],
  },
  '对': {
    hsk: 2,
    function: 'Toward someone (对)',
    pattern: '对 + person / thing + verb or description',
    tip: '对 names who an attitude or action is aimed at: 对我很好, 对他说. English often uses “to” / “toward” / “about.” The Chinese piece usually sits before the verb or adjective, not after. Don’t confuse it with 对 as “correct” — same character, different job in the sentence.',
    examples: [
      { zh: '他对我很好。', py: 'Tā duì wǒ hěn hǎo.', en: 'He treats me well.' },
      { zh: '对不起。', py: 'Duìbuqǐ.', en: "I'm sorry." },
      { zh: '我对中文很感兴趣。', py: 'Wǒ duì Zhōngwén hěn gǎn xìngqù.', en: "I'm interested in Chinese." },
    ],
  },
  '从': {
    hsk: 1,
    function: 'Starting from (从)',
    pattern: '从 + start (+ 到 + end)',
    tip: '从 marks where or when something begins: 从北京来, 从明天. Pair it with 到 for a span: 从早到晚. English “from… to…” maps cleanly here — just keep the start before the verb phrase, not trailing at the end the way spoken English sometimes does.',
    examples: [
      { zh: '我从中国来。', py: 'Wǒ cóng Zhōngguó lái.', en: 'I come from China.' },
      { zh: '从早到晚都在学习。', py: 'Cóng zǎo dào wǎn dōu zài xuéxí.', en: 'Study from morning to night.' },
      { zh: '从这里走。', py: 'Cóng zhèlǐ zǒu.', en: 'Go from here.' },
    ],
  },
  '里': {
    hsk: 1,
    function: 'Inside (里)',
    pattern: 'Place + 里  ·  在 + place + 里',
    tip: '里 is a position word that follows the place: 家里, 房间里 — not “里房间.” English says “in the room”; Chinese builds “room-inside.” With 在 you get the full location phrase: 在房间里. Think of 里 as the “inside” sticker stuck on the noun, not a little preposition floating in front.',
    examples: [
      { zh: '他在房间里。', py: 'Tā zài fángjiān lǐ.', en: 'He is in the room.' },
      { zh: '书包里有什么？', py: 'Shūbāo lǐ yǒu shénme?', en: "What's in the backpack?" },
      { zh: '心里很高兴。', py: 'Xīnlǐ hěn gāoxìng.', en: 'Happy inside / at heart.' },
    ],
  },
  '跟': {
    hsk: 2,
    function: 'With someone (跟)',
    pattern: '跟 + person + verb',
    tip: '跟 brings a companion into the action: 跟他一起去, 跟我说. English “with” can trail behind; Chinese usually parks 跟 + person before the verb. It also shows up in casual “and” between nouns. If you catch yourself putting the companion at the end like English, drag them forward.',
    examples: [
      { zh: '我跟他一起去。', py: 'Wǒ gēn tā yīqǐ qù.', en: 'I go with him.' },
      { zh: '跟我说中文。', py: 'Gēn wǒ shuō Zhōngwén.', en: 'Speak Chinese with me.' },
      { zh: '这个跟那个不一样。', py: 'Zhège gēn nàge bù yīyàng.', en: 'This one is different from that one.' },
    ],
  },
  '给': {
    hsk: 1,
    function: 'For / to someone (给)',
    pattern: '给 + person + verb  ·  verb + 给 + person',
    tip: '给 marks the person who receives the benefit or the thing: 给你打电话, 给我一杯水. Sometimes it behaves like English “give,” sometimes like “for.” Either way, the person tagged by 给 is the recipient — keep that role clear and don’t leave them stranded after the whole sentence the way English “for you” often does.',
    examples: [
      { zh: '我给你打电话。', py: 'Wǒ gěi nǐ dǎ diànhuà.', en: "I'll call you." },
      { zh: '请给我一杯水。', py: 'Qǐng gěi wǒ yī bēi shuǐ.', en: 'Please give me a glass of water.' },
      { zh: '他送给我一本书。', py: 'Tā sòng gěi wǒ yī běn shū.', en: 'He gave me a book.' },
    ],
  },
  '用': {
    hsk: 2,
    function: 'Using a tool (用)',
    pattern: '用 + tool / method + verb',
    tip: '用 introduces the instrument or means before the verb: 用筷子吃饭, 用中文说. English often ends with “with chopsticks”; Chinese puts the tool up front. If the tool is trailing in your head, move it before the action.',
    examples: [
      { zh: '用筷子吃饭。', py: 'Yòng kuàizi chīfàn.', en: 'Eat with chopsticks.' },
      { zh: '请用中文说。', py: 'Qǐng yòng Zhōngwén shuō.', en: 'Please say it in Chinese.' },
      { zh: '用手机拍照。', py: 'Yòng shǒujī pāizhào.', en: 'Take photos with a phone.' },
    ],
  },
  '外': {
    hsk: 1,
    function: 'Outside (外)',
    pattern: 'Place + 外  ·  在 + place + 外',
    tip: 'Like 里, 外 sticks after the place noun: 门外, 窗外. English “outside the door” becomes door-outside in Chinese. Combine with 在 when you need a full location: 在门外.',
    examples: [
      { zh: '他在门外等。', py: 'Tā zài mén wài děng.', en: 'He waits outside the door.' },
      { zh: '窗外下雨了。', py: 'Chuāng wài xiàyǔ le.', en: "It's raining outside the window." },
      { zh: '除此之外', py: 'chú cǐ zhī wài', en: 'besides this' },
    ],
  },
  '为': {
    hsk: 2,
    function: 'For a reason (为)',
    pattern: '为 + person / reason + verb',
    tip: '为 points at purpose or cause: 为你高兴. It’s a bit more formal than everyday 给. When you mean “in order to,” 为了 is usually clearer. Don’t force 为 into every English “for” — many “for”s are really 给 or a bare beneficiary.',
    examples: [
      { zh: '我为你高兴。', py: 'Wǒ wèi nǐ gāoxìng.', en: "I'm happy for you." },
      { zh: '为人民服务。', py: 'Wèi rénmín fúwù.', en: 'Serve the people.' },
      { zh: '这是为什么？', py: 'Zhè shì wèishénme?', en: 'Why is this?' },
    ],
  },
  '靠': {
    hsk: 3,
    function: 'By / relying on (靠)',
    pattern: '靠 + place / person',
    tip: '靠 covers “next to” and “relying on”: 靠窗, 靠自己. English splits those ideas; Chinese reuses one word. Context tells you whether it’s furniture or grit.',
    examples: [
      { zh: '靠窗的位子', py: 'kào chuāng de wèizi', en: 'the seat by the window' },
      { zh: '靠自己努力。', py: 'Kào zìjǐ nǔlì.', en: 'Rely on your own effort.' },
      { zh: '你家靠近学校吗？', py: 'Nǐ jiā kàojìn xuéxiào ma?', en: 'Is your home near the school?' },
    ],
  },
  '以前': {
    hsk: 2,
    function: 'Before then (以前)',
    pattern: 'Time / event + 以前',
    tip: '以前 follows the landmark: 三年以前, 来中国以前. English likes “before coming to China” up front; Chinese finishes the event, then says 以前. Alone, 以前 can mean “in the past.”',
    examples: [
      { zh: '三年以前我住在北京。', py: 'Sān nián yǐqián wǒ zhù zài Běijīng.', en: 'Three years ago I lived in Beijing.' },
      { zh: '来中国以前', py: 'lái Zhōngguó yǐqián', en: 'before coming to China' },
      { zh: '以前没学过。', py: 'Yǐqián méi xué guò.', en: "Haven't studied it before." },
    ],
  },
  '以下': {
    hsk: 3,
    function: 'Below a line (以下)',
    pattern: 'Number / standard + 以下',
    tip: '以下 marks “under this threshold”: 十八岁以下, 零度以下. It sits after the number. Opposite: 以上. In writing it can also mean “the following…”',
    examples: [
      { zh: '零度以下', py: 'líng dù yǐxià', en: 'below zero degrees' },
      { zh: '十八岁以下', py: 'shíbā suì yǐxià', en: 'under 18 years old' },
      { zh: '以下内容很重要。', py: 'Yǐxià nèiróng hěn zhòngyào.', en: 'The following content is important.' },
    ],
  },
  '以后': {
    hsk: 2,
    function: 'After that (以后)',
    pattern: 'Time / event + 以后',
    tip: '以后 is the broad “afterwards / later”: 吃饭以后, or alone 以后再说. Compared with 后, it’s freer and less tied to a tight count of days. Landmark first, then 以后.',
    examples: [
      { zh: '吃饭以后去散步。', py: 'Chīfàn yǐhòu qù sànbù.', en: 'Take a walk after eating.' },
      { zh: '以后再说吧。', py: 'Yǐhòu zài shuō ba.', en: "Let's talk about it later." },
      { zh: '毕业以后工作。', py: 'Bìyè yǐhòu gōngzuò.', en: 'Work after graduation.' },
    ],
  },
  '经过': {
    hsk: 3,
    function: 'Going through (经过)',
    pattern: '经过 + process / place',
    tip: '经过 stresses passage — through a process or past a place: 经过努力, 经过那个路口. It’s heavier than a bare 过. Use it when the journey through something matters.',
    examples: [
      { zh: '经过努力，他成功了。', py: 'Jīngguò nǔlì, tā chénggōng le.', en: 'Through hard work, he succeeded.' },
      { zh: '经过那个路口小心。', py: 'Jīngguò nàge lùkǒu xiǎoxīn.', en: 'Be careful passing that intersection.' },
      { zh: '经过讨论决定的。', py: 'Jīngguò tǎolùn juédìng de.', en: 'Decided after discussion.' },
    ],
  },
  '往': {
    hsk: 2,
    function: 'Heading toward (往)',
    pattern: '往 + direction + verb',
    tip: '往 aims movement: 往前走, 往左转. Direction sits right after 往, then the verb. Spoken Chinese loves 往 for this; 向 is a bit more formal cousin.',
    examples: [
      { zh: '往前走。', py: 'Wǎng qián zǒu.', en: 'Walk forward.' },
      { zh: '往左转。', py: 'Wǎng zuǒ zhuǎn.', en: 'Turn left.' },
      { zh: '往南开。', py: 'Wǎng nán kāi.', en: 'Drive south.' },
    ],
  },
  '其中': {
    hsk: 3,
    function: 'Among them (其中)',
    pattern: '其中 + number / part',
    tip: '其中 zooms into a subset of a group already on the table: 有五个人，其中三个是学生. English “of which / among them” is the feel. It usually opens the second clause.',
    examples: [
      { zh: '有五个人，其中三个是学生。', py: 'Yǒu wǔ gè rén, qízhōng sān gè shì xuéshēng.', en: 'There are five people, three of whom are students.' },
      { zh: '其中一个是我的。', py: 'Qízhōng yī gè shì wǒ de.', en: 'One of them is mine.' },
      { zh: '其中包括…', py: 'Qízhōng bāokuò...', en: 'Among them, including...' },
    ],
  },
  '通过': {
    hsk: 3,
    function: 'By means of (通过)',
    pattern: '通过 + method + verb',
    tip: '通过 introduces the channel or method: 通过朋友认识, 通过努力. It also means “pass” an exam: 通过了考试. Same spelling, two jobs — method vs success at a gate.',
    examples: [
      { zh: '通过努力学习进步了。', py: 'Tōngguò nǔlì xuéxí jìnbù le.', en: 'Improved through hard study.' },
      { zh: '他通过了考试。', py: 'Tā tōngguò le kǎoshì.', en: 'He passed the exam.' },
      { zh: '通过朋友认识的。', py: 'Tōngguò péngyou rènshi de.', en: 'Met through a friend.' },
    ],
  },
  '当': {
    hsk: 3,
    function: 'When / as (当)',
    pattern: '当 + event + 的时候',
    tip: '当 often teams with 时候 to frame a moment: 当我到的时候. It’s a written-leaning way to say “when.” Also watch 当 as “work as”: 当老师 — same character, different pattern.',
    examples: [
      { zh: '当我到的时候，他走了。', py: 'Dāng wǒ dào de shíhou, tā zǒu le.', en: 'When I arrived, he had left.' },
      { zh: '当时不知道。', py: 'Dāngshí bù zhīdào.', en: "Didn't know at the time." },
      { zh: '当老师很辛苦。', py: 'Dāng lǎoshī hěn xīnkǔ.', en: 'Being a teacher is hard.' },
    ],
  },
  '向': {
    hsk: 2,
    function: 'Toward (向)',
    pattern: '向 + direction / person + verb',
    tip: '向 points the action: 向前看, 向他学习. Close to 往 for directions, a bit more formal, and common when the target is a person you learn from or speak to.',
    examples: [
      { zh: '向前看！', py: 'Xiàng qián kàn!', en: 'Look forward!' },
      { zh: '向他学习。', py: 'Xiàng tā xuéxí.', en: 'Learn from him.' },
      { zh: '向右走两百米。', py: 'Xiàng yòu zǒu liǎng bǎi mǐ.', en: 'Walk 200m to the right.' },
    ],
  },
  '离': {
    hsk: 2,
    function: 'How far from (离)',
    pattern: 'A + 离 + B + distance / adj',
    tip: '离 is the distance word: 家离学校很近. English “from” tempts people into 从 here — wrong tool. 从 is starting point of movement; 离 is how far A sits from B. Keep A 离 B, then the near/far.',
    examples: [
      { zh: '我家离学校很近。', py: 'Wǒ jiā lí xuéxiào hěn jìn.', en: 'My home is close to school.' },
      { zh: '这里离机场远吗？', py: 'Zhèlǐ lí jīchǎng yuǎn ma?', en: 'Is it far from the airport?' },
      { zh: '离开学还有一周。', py: 'Lí kāixué hái yǒu yī zhōu.', en: "There's still a week until school starts." },
    ],
  },
  '按照': {
    hsk: 3,
    function: 'According to (按照)',
    pattern: '按照 + rule / plan + verb',
    tip: '按照 introduces the standard you’re following: 按照计划, 按照老师说的. Formal cousin of 按. Put it before the action you’re aligning with the rule.',
    examples: [
      { zh: '按照计划进行。', py: 'Ànzhào jìhuà jìnxíng.', en: 'Proceed according to plan.' },
      { zh: '按照老师说的做。', py: 'Ànzhào lǎoshī shuō de zuò.', en: 'Do as the teacher said.' },
      { zh: '按照规定不可以。', py: 'Ànzhào guīdìng bù kěyǐ.', en: "It's not allowed according to regulations." },
    ],
  },
  '按': {
    hsk: 3,
    function: 'By / according to (按)',
    pattern: '按 + basis + verb',
    tip: '按 is the everyday “by / according to”: 按时间, 按顺序. Same job as 按照, shorter, more spoken.',
    examples: [
      { zh: '按时间排列。', py: 'Àn shíjiān páiliè.', en: 'Arrange by time.' },
      { zh: '按顺序来。', py: 'Àn shùnxù lái.', en: 'Come in order.' },
      { zh: '按要求完成。', py: 'Àn yāoqiú wánchéng.', en: 'Complete as required.' },
    ],
  },
  '直到': {
    hsk: 3,
    function: 'Until (直到)',
    pattern: '直到 + time / event',
    tip: '直到 stresses “all the way up to”: 直到现在. Stronger than bare 到 — it leans on the stretch of time, not just the endpoint.',
    examples: [
      { zh: '直到现在我还记得。', py: 'Zhídào xiànzài wǒ hái jìde.', en: 'I still remember even now.' },
      { zh: '他等到天黑。', py: 'Tā děng dào tiān hēi.', en: 'He waited until dark.' },
      { zh: '直到毕业才知道。', py: 'Zhídào bìyè cái zhīdào.', en: "Didn't know until graduation." },
    ],
  },
  '自从': {
    hsk: 3,
    function: 'Since then (自从)',
    pattern: '自从 + past event…',
    tip: '自从 opens a “since that past point” frame: 自从来了中国. Often pairs with 就 or 以来. English “since” of time, not “since” of because.',
    examples: [
      { zh: '自从来了中国，我很开心。', py: 'Zìcóng lái le Zhōngguó, wǒ hěn kāixīn.', en: "Since coming to China, I'm very happy." },
      { zh: '自从那以后…', py: 'Zìcóng nà yǐhòu...', en: 'Since then...' },
      { zh: '自从毕业就没见过。', py: 'Zìcóng bìyè jiù méi jiàn guò.', en: "Haven't seen each other since graduation." },
    ],
  },
  '当中': {
    hsk: 3,
    function: 'In the middle of (当中)',
    pattern: 'Group + 当中',
    tip: '当中 means “among / in the midst of”: 同学当中. It follows the group noun. Stronger flavor than a bare 中.',
    examples: [
      { zh: '同学当中他最好。', py: 'Tóngxué dāngzhōng tā zuì hǎo.', en: "He's the best among classmates." },
      { zh: '生活当中', py: 'shēnghuó dāngzhōng', en: 'in daily life' },
      { zh: '在讨论当中…', py: 'zài tǎolùn dāngzhōng...', en: 'in the middle of the discussion...' },
    ],
  },
  '由': {
    hsk: 3,
    function: 'By / up to (由)',
    pattern: '由 + agent + verb',
    tip: '由 assigns agency in a formal voice: 由我负责, 由你决定. Related to passive ideas, but it’s “this is handled by…” more than “victim of.”',
    examples: [
      { zh: '由我来负责。', py: 'Yóu wǒ lái fùzé.', en: "I'll be in charge." },
      { zh: '由此可见…', py: 'Yóu cǐ kějiàn...', en: 'From this we can see...' },
      { zh: '这个由你决定。', py: 'Zhège yóu nǐ juédìng.', en: 'You decide this.' },
    ],
  },
  '为了': {
    hsk: 2,
    function: 'In order to (为了)',
    pattern: '为了 + goal + verb',
    tip: '为了 states purpose up front: 为了学中文来中国. English “in order to / so as to” is the match. Put the goal in the 为了 phrase, then the action you take for it.',
    examples: [
      { zh: '为了学中文来中国。', py: 'Wèile xué Zhōngwén lái Zhōngguó.', en: 'Came to China to learn Chinese.' },
      { zh: '为了健康要运动。', py: 'Wèile jiànkāng yào yùndòng.', en: 'Exercise for health.' },
      { zh: '为了省钱走路去。', py: 'Wèile shěng qián zǒulù qù.', en: 'Walk there to save money.' },
    ],
  },
  '内': {
    hsk: 3,
    function: 'Within (内)',
    pattern: 'Scope + 内',
    tip: '内 is the formal “within”: 三天内, 国内. It follows the scope noun. Everyday speech often prefers 里; 内 shows up in notices and careful writing.',
    examples: [
      { zh: '三天内完成。', py: 'Sān tiān nèi wánchéng.', en: 'Complete within three days.' },
      { zh: '国内旅游', py: 'guónèi lǚyóu', en: 'domestic travel' },
      { zh: '范围内', py: 'fànwéi nèi', en: 'within the scope' },
    ],
  },
  '朝': {
    hsk: 3,
    function: 'Facing (朝)',
    pattern: '朝 + direction + verb',
    tip: '朝 emphasizes facing or orientation: 朝南, 朝前看. Close to 向 / 往, with a “turned toward” feel.',
    examples: [
      { zh: '朝前看。', py: 'Cháo qián kàn.', en: 'Look forward.' },
      { zh: '窗户朝南。', py: 'Chuānghù cháo nán.', en: 'The window faces south.' },
      { zh: '朝他笑了笑。', py: 'Cháo tā xiào le xiào.', en: 'Smiled at him.' },
    ],
  },
};

export default PREPOSITION_GRAMMAR;
