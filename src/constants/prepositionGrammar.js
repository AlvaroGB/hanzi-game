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
    tip: '后 is the little “after” word that comes after the landmark, which is exactly where English speakers want to put it least. English opens with “after dinner”; Chinese finishes the landmark first: 吃饭后. It can be an event, a class, a counted stretch of time, or a named moment: 下课后, 三天后. 以后 is the broader “later / from then on” cousin; 后 feels tighter, more attached to the concrete thing you just named.',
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
    tip: '对 points an attitude, judgement, or action at its target: 对我很好, 对他说, 对中文感兴趣. English lets the target drift after the verb or adjective — good to me, speak to him, interested in Chinese. Chinese often sets the target first with 对, then says what stance or action follows. Do not confuse this with 对 meaning “correct.” Same character, different job: one judges an answer, the other aims the sentence.',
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
    tip: '从 marks the starting point: where something begins, when it begins, or where someone comes from. English “from” is friendly here, but the order still matters: 从北京来, 从明天开始, 从早到晚. The 从 phrase usually comes before the action, because Chinese likes to set the route before moving along it. Pair it with 到 when you want the whole span: 从家到学校, from home to school.',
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
    tip: '里 is not “in” floating before a noun. It is the inside-tag that sticks after the place: 家里, 房间里, 书包里. English says “in the room”; Chinese builds “room-inside.” When the phrase answers where something is, 在 comes before the whole place phrase: 在房间里. This is the same shape as 外: the position word belongs after the noun, not in front of it.',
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
    tip: '跟 brings another person into the action before the action happens: 跟他一起去, 跟我说中文. English is happy to trail “with him” at the end; Chinese usually parks 跟 + person before the verb. It can also work like a casual “and” between nouns, but in sentence patterns its main job is companionship or interaction. If the person is someone you go, speak, study, or compare with, drag them forward with 跟.',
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
    tip: '给 marks the receiver, whether something is literally handed over or simply done for someone. 给我一杯水 is the give-job you expect; 给你打电话 is “call you,” with you as the person receiving the action. English splits this into “give,” “to,” and “for,” and often leaves the person at the end. Chinese wants the recipient made clear early, unless 给 comes after the verb in patterns like 送给我.',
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
    tip: '用 names the tool, language, or method before the action: 用筷子吃饭, 用中文说, 用手机拍照. English often tacks the instrument on the end — eat with chopsticks, say it in Chinese. Chinese sets the means first, then does the verb. A useful check: if the English phrase answers “with what?” or “by what method?”, it probably wants 用 before the action.',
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
    drillPrompt: {
      question: 'Where does 外 go when you mean outside a place?',
      answer: 'Put 外 after the place: 门外. Add 在 for a full location: 在门外.',
    },
    tip: '外 is a position word, not an English-style preposition before the noun. Chinese attaches it after the place: 门外, 窗外, 学校外. If the phrase answers “where?”, put 在 before the whole place phrase: 他在门外等. Without 在, place + 外 can still name the outside area, as in 窗外下雨了.',
    examples: [
      { zh: '他在门外等。', py: 'Tā zài mén wài děng.', en: 'He waits outside the door.' },
      { zh: '窗外下雨了。', py: 'Chuāng wài xiàyǔ le.', en: "It's raining outside the window." },
      { zh: '学校外有很多人。', py: 'Xuéxiào wài yǒu hěn duō rén.', en: 'There are many people outside the school.' },
    ],
  },
  '为': {
    hsk: 2,
    function: 'For a reason (为)',
    pattern: '为 + person / reason + verb',
    tip: '为 points at the person, cause, or reason behind a feeling or action: 为你高兴, 为人民服务. It is not the default answer for every English “for.” Many everyday “for someone” sentences want 给, and clear purpose often wants 为了. 为 is a little more formal and more abstract: it cares about the cause you stand for, the person you act on behalf of, or the reason a feeling rises.',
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
    tip: '靠 starts with the physical idea of leaning against something, and that explains both jobs. 靠窗 is “by the window,” close enough to lean that way. 靠自己 is “rely on yourself,” leaning on a person or resource instead of a wall. English splits location and dependence into different words; Chinese lets context decide whether 靠 is about where something sits or what support it depends on.',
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
    tip: '以前 points to the time before a landmark, and the landmark comes first: 三年以前, 来中国以前. English often opens with “before…” and then says the event; Chinese finishes naming the event or time, then tags it with 以前. Alone, 以前 means “before / in the past.” With a full event, it gives you a clean frame before the main action: 来中国以前，我没学过中文.',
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
    tip: '以下 draws a line and means “at or below / under this point”: 十八岁以下, 零度以下. The number or standard comes first, then 以下; don’t put it before the number like English “under 18.” Its opposite is 以上. In formal writing, 以下 can also point forward to “the following,” as in 以下内容, but in learner sentences the threshold meaning is the one to watch.',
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
    tip: '以后 is the broad “after that / later” marker. Like 以前, it follows the landmark: 吃饭以后, 毕业以后. English likes “after dinner” at the front; Chinese names the event first and then says 以后. Used alone, 以后 means the future from now: 以后再说. Compared with 后, it feels a little wider and more conversational, less like a precise counted endpoint.',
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
    tip: '经过 means passing through something, either literally through a place or figuratively through a process. 经过那个路口 is passing that intersection; 经过努力 is after going through effort. A bare 过 can simply mean “cross / pass”; 经过 makes the route or process matter. It often sits before the thing passed through, then the sentence tells what happened as a result.',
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
    tip: '往 aims an action in a direction: 往前走, 往左转. The direction comes right after 往, then the verb tells what you do. English can say “walk forward” with the direction after the verb; Chinese usually sets the direction first. 往 is very natural for physical movement. 向 is close, but often feels a bit more formal or abstract.',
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
    tip: '其中 only works after a group is already on the table. First you name the whole set, then 其中 zooms into part of it: 有五个人，其中三个是学生. English says “among them” or “of which.” It usually starts the second clause, because it needs something to point back to. Without a previous group, 其中 feels like “among what?”',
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
    tip: '通过 introduces the route, channel, or method that lets something happen: 通过朋友认识, 通过努力取得进步. English often uses “through” or “by means of.” Put 通过 before the method, then say the result or action. The same word can also mean “pass” a test or checkpoint, as in 通过考试; context tells you whether it is the method or the gate you got through.',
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
    tip: '当 frames the time when something happens, often with 的时候: 当我到的时候，他走了. It is a cleaner, slightly written-leaning “when” frame than just saying …的时候. The trap is that 当 has another job: 当老师 means “work as / be a teacher.” Time 当 points to a moment; role 当 points to what someone serves as.',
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
    tip: '向 points an action toward a direction or a person: 向前看, 向老师学习, 向他道歉. For movement directions it overlaps with 往, but 向 is also comfortable with people as targets of learning, speaking, apologising, and asking. Put 向 + target before the verb, because Chinese sets the direction of the action before the action itself.',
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
    tip: '离 is the distance word, and it does not behave like English “from.” 从 is where movement starts; 离 is how far one thing sits from another. That is why the order is A 离 B 很近 / 很远: 我家离学校很近. Think “my home, from school, is near,” not “near from school.” It can also count down to events: 离开学还有一周, one week left until school starts.',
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
    tip: '按照 puts the rule, plan, or instruction on the table before the action: 按照计划进行, 按照老师说的做. English can tuck “according to…” almost anywhere; Chinese usually sets the standard first, then follows it. It is a little fuller and more formal than 按, good when the source matters: a plan, regulation, recipe, teacher, or requirement.',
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
    tip: '按 is the compact “by / according to” word: 按时间排, 按顺序来, 按要求完成. It names the basis you are using, then the action follows. Compared with 按照, it feels shorter and more everyday; 按照 sounds more like you are obeying a named plan or rule. If English has “sort by,” “in order,” or “as required,” 按 is probably nearby.',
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
    tip: '直到 is “all the way until,” with weight on the stretch before the endpoint. 到 can simply mark arrival at a time; 直到 makes you feel the waiting, delay, or continuation: 直到现在我还记得. It often pairs with 才 when something finally happens late: 直到毕业才知道. If the point is just the endpoint, 到 may be enough. If the point is that it lasted that long, use 直到.',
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
    tip: '自从 opens a frame that starts in the past and keeps affecting now: 自从来了中国，我很开心. This is “since” in time, not “since” meaning “because.” The event after 自从 is the starting line; the main clause tells what has been true since then. It often teams with 就 or 以来, because Chinese likes to mark both the start and the continuing result.',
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
    tip: '当中 means “among / in the middle of,” and it follows the group or field you are looking inside: 同学当中, 生活当中. English puts “among” before the group; Chinese names the group first, then steps into the middle of it. It feels fuller than bare 中, so it is useful when you are selecting one part from a crowd or speaking a bit more formally.',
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
    tip: '由 assigns responsibility in a formal, tidy voice: 由我负责, 由你决定. It overlaps with English “by,” but it is not the same emotional territory as 被. 被 often spotlights what happened to someone; 由 calmly says who handles it, decides it, or causes it. You will see it in notices, plans, and explanations where the sentence wants an official-feeling owner.',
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
    tip: '为了 puts the purpose before the action: 为了学中文来中国. English can say “I came to China to study Chinese,” leaving the goal at the end. Chinese often states the reason first, then the thing done for that reason. The 为了 phrase can be a goal, a person, or a value: 为了健康, 为了孩子. It answers “what is this action for?”',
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
    tip: '内 is the formal “inside / within,” and it follows the scope: 三天内, 范围内, 国内. 里 is the everyday inside word; 内 sounds more written, official, or bounded. Use it when the sentence draws a limit: within three days, within a country, within a range. English puts “within” before the span; Chinese names the span first and then closes it with 内.',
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
    tip: '朝 is direction with the body or face turned that way: 朝南, 朝前看, 朝他笑了笑. 往 is often about where movement heads; 向 can aim an action more broadly; 朝 has a “facing toward” feel. That is why it works naturally with windows, doors, eyes, smiles, and gestures. Put 朝 + direction/person before the action it aims.',
    examples: [
      { zh: '朝前看。', py: 'Cháo qián kàn.', en: 'Look forward.' },
      { zh: '窗户朝南。', py: 'Chuānghù cháo nán.', en: 'The window faces south.' },
      { zh: '朝他笑了笑。', py: 'Cháo tā xiào le xiào.', en: 'Smiled at him.' },
    ],
  },
};

export default PREPOSITION_GRAMMAR;
