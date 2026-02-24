// ── Grammar explanations for Chinese prepositions (介词) ──
// Each preposition gets a short functional explanation, usage pattern, and examples.
// Special attention to word order patterns unique to Chinese prepositions.

const PREPOSITION_GRAMMAR = {
  '在': {
    hsk: 1,
    function: 'Location / time marker',
    pattern: '在 + Place/Time + Verb',
    tip: 'Place comes BEFORE the verb in Chinese: 在家吃饭 (eat at home). For "on/above/inside" locations, the position word comes AFTER the noun: 在桌子上 (on the table).',
    examples: [
      { zh: '我在家吃饭。', py: 'Wǒ zài jiā chīfàn.', en: 'I eat at home.' },
      { zh: '书在桌子上。', py: 'Shū zài zhuōzi shàng.', en: 'The book is on the table.' },
      { zh: '他在北京工作。', py: 'Tā zài Běijīng gōngzuò.', en: 'He works in Beijing.' },
    ],
  },
  '到': {
    hsk: 1,
    function: 'Destination / endpoint',
    pattern: 'Verb + 到 + Place  or  到 + Place + Verb',
    tip: 'As a destination: 到学校 (to the school). As a result complement after a verb: 走到学校 (walk to the school). Also means "until": 到明天 (until tomorrow).',
    examples: [
      { zh: '我走到学校。', py: 'Wǒ zǒu dào xuéxiào.', en: 'I walked to school.' },
      { zh: '到北京了！', py: 'Dào Běijīng le!', en: 'Arrived in Beijing!' },
      { zh: '从早到晚', py: 'cóng zǎo dào wǎn', en: 'from morning to night' },
    ],
  },
  '后': {
    hsk: 1,
    function: 'After (time/sequence)',
    pattern: 'Event/Time + 后',
    tip: 'Comes AFTER the time reference: 吃饭后 (after eating). Can also combine: 三天后 (after three days). Different from 以后 which is more general.',
    examples: [
      { zh: '吃饭后去散步。', py: 'Chīfàn hòu qù sànbù.', en: 'Take a walk after eating.' },
      { zh: '三天后见。', py: 'Sān tiān hòu jiàn.', en: 'See you in three days.' },
      { zh: '下课后做什么？', py: 'Xiàkè hòu zuò shénme?', en: 'What do you do after class?' },
    ],
  },
  '对': {
    hsk: 2,
    function: 'Toward / regarding (people)',
    pattern: '对 + Person/Thing + Verb/Adj',
    tip: 'Introduces the target of an action or feeling: 对他说 (say to him), 对我很好 (treats me well). Often used for attitudes and speech directed at someone.',
    examples: [
      { zh: '他对我很好。', py: 'Tā duì wǒ hěn hǎo.', en: 'He treats me well.' },
      { zh: '对不起。', py: 'Duìbuqǐ.', en: "I'm sorry. (lit: can't face you)" },
      { zh: '我对中文很感兴趣。', py: 'Wǒ duì Zhōngwén hěn gǎn xìngqù.', en: "I'm interested in Chinese." },
    ],
  },
  '从': {
    hsk: 1,
    function: 'Starting point (place/time)',
    pattern: '从 + Start + (到 + End)',
    tip: 'Marks where/when something starts: 从北京 (from Beijing), 从明天 (from tomorrow). Often paired with 到: 从…到… (from…to…).',
    examples: [
      { zh: '我从中国来。', py: 'Wǒ cóng Zhōngguó lái.', en: 'I come from China.' },
      { zh: '从早到晚都在学习。', py: 'Cóng zǎo dào wǎn dōu zài xuéxí.', en: 'Study from morning to night.' },
      { zh: '从这里走。', py: 'Cóng zhèlǐ zǒu.', en: 'Go from here.' },
    ],
  },
  '里': {
    hsk: 1,
    function: 'Inside / within',
    pattern: 'Place + 里',
    tip: 'Position word that comes AFTER the noun: 家里 (inside the home), 书里 (in the book). Can combine with 在: 在房间里 (in the room).',
    examples: [
      { zh: '他在房间里。', py: 'Tā zài fángjiān lǐ.', en: 'He is in the room.' },
      { zh: '书包里有什么？', py: 'Shūbāo lǐ yǒu shénme?', en: "What's in the backpack?" },
      { zh: '心里很高兴。', py: 'Xīnlǐ hěn gāoxìng.', en: 'Happy in the heart.' },
    ],
  },
  '跟': {
    hsk: 2,
    function: 'With / and (accompaniment)',
    pattern: '跟 + Person + Verb',
    tip: 'Introduces a companion for the action: 跟他一起 (together with him). Also means "and" connecting nouns in casual speech. Placed BEFORE the verb.',
    examples: [
      { zh: '我跟他一起去。', py: 'Wǒ gēn tā yīqǐ qù.', en: 'I go with him.' },
      { zh: '跟我说中文。', py: 'Gēn wǒ shuō Zhōngwén.', en: 'Speak Chinese with me.' },
      { zh: '这个跟那个不一样。', py: 'Zhège gēn nàge bù yīyàng.', en: 'This one is different from that one.' },
    ],
  },
  '给': {
    hsk: 1,
    function: 'For / to (recipient)',
    pattern: '给 + Person + Verb  or  Verb + 给 + Person',
    tip: 'Introduces who receives the action: 给你买 (buy for you), 给我看 (show me). Can come before or after the verb depending on construction.',
    examples: [
      { zh: '我给你打电话。', py: 'Wǒ gěi nǐ dǎ diànhuà.', en: "I'll call you." },
      { zh: '请给我一杯水。', py: 'Qǐng gěi wǒ yī bēi shuǐ.', en: 'Please give me a glass of water.' },
      { zh: '他送给我一本书。', py: 'Tā sòng gěi wǒ yī běn shū.', en: 'He gave me a book.' },
    ],
  },
  '用': {
    hsk: 2,
    function: 'Using / with (instrument)',
    pattern: '用 + Tool/Method + Verb',
    tip: 'Introduces the tool or means: 用筷子吃 (eat with chopsticks), 用中文说 (say in Chinese). Placed BEFORE the verb.',
    examples: [
      { zh: '用筷子吃饭。', py: 'Yòng kuàizi chīfàn.', en: 'Eat with chopsticks.' },
      { zh: '请用中文说。', py: 'Qǐng yòng Zhōngwén shuō.', en: 'Please say it in Chinese.' },
      { zh: '用手机拍照。', py: 'Yòng shǒujī pāizhào.', en: 'Take photos with a phone.' },
    ],
  },
  '比': {
    hsk: 2,
    function: 'Comparison marker',
    pattern: 'A + 比 + B + Adjective',
    tip: 'The core comparison structure. A 比 B + adj = "A is more adj than B". Do NOT use 很 with 比. For "much more", add 多了 or a specific amount.',
    examples: [
      { zh: '他比我高。', py: 'Tā bǐ wǒ gāo.', en: 'He is taller than me.' },
      { zh: '今天比昨天冷。', py: 'Jīntiān bǐ zuótiān lěng.', en: 'Today is colder than yesterday.' },
      { zh: '中文比英文难多了。', py: 'Zhōngwén bǐ Yīngwén nán duō le.', en: 'Chinese is much harder than English.' },
    ],
  },
  '外': {
    hsk: 1,
    function: 'Outside / beyond',
    pattern: 'Place + 外',
    tip: 'Position word that comes AFTER the noun: 门外 (outside the door), 国外 (abroad). Often combined with 在: 在门外 (outside the door).',
    examples: [
      { zh: '他在门外等。', py: 'Tā zài mén wài děng.', en: 'He waits outside the door.' },
      { zh: '窗外下雨了。', py: 'Chuāng wài xiàyǔ le.', en: "It's raining outside the window." },
      { zh: '除此之外', py: 'chú cǐ zhī wài', en: 'besides this' },
    ],
  },
  '为': {
    hsk: 2,
    function: 'For (purpose/cause)',
    pattern: '为 + Person/Reason + Verb',
    tip: 'Introduces purpose or cause: 为你高兴 (happy for you). More formal than 给. Often combined: 为了 (in order to), 因为 (because).',
    examples: [
      { zh: '我为你高兴。', py: 'Wǒ wèi nǐ gāoxìng.', en: "I'm happy for you." },
      { zh: '为人民服务。', py: 'Wèi rénmín fúwù.', en: 'Serve the people.' },
      { zh: '这是为什么？', py: 'Zhè shì wèishénme?', en: 'Why is this?' },
    ],
  },
  '靠': {
    hsk: 3,
    function: 'Near / relying on',
    pattern: '靠 + Place/Person',
    tip: 'Means "close to" (physically) or "rely on": 靠窗 (by the window), 靠自己 (rely on oneself). Placed BEFORE the noun.',
    examples: [
      { zh: '靠窗的位子', py: 'kào chuāng de wèizi', en: 'the seat by the window' },
      { zh: '靠自己努力。', py: 'Kào zìjǐ nǔlì.', en: 'Rely on your own effort.' },
      { zh: '你家靠近学校吗？', py: 'Nǐ jiā kàojìn xuéxiào ma?', en: 'Is your home near the school?' },
    ],
  },
  '以前': {
    hsk: 2,
    function: 'Before (time)',
    pattern: 'Time/Event + 以前',
    tip: 'Comes AFTER the time reference: 三年以前 (three years ago), 吃饭以前 (before eating). More formal and general than 前.',
    examples: [
      { zh: '三年以前我住在北京。', py: 'Sān nián yǐqián wǒ zhù zài Běijīng.', en: 'Three years ago I lived in Beijing.' },
      { zh: '来中国以前', py: 'lái Zhōngguó yǐqián', en: 'before coming to China' },
      { zh: '以前没学过。', py: 'Yǐqián méi xué guò.', en: "Haven't studied it before." },
    ],
  },
  '以下': {
    hsk: 3,
    function: 'Below / under (threshold)',
    pattern: 'Number/Standard + 以下',
    tip: 'Means "below" a threshold: 十度以下 (below 10 degrees). Comes AFTER the reference. Opposite of 以上 (above).',
    examples: [
      { zh: '零度以下', py: 'líng dù yǐxià', en: 'below zero degrees' },
      { zh: '十八岁以下', py: 'shíbā suì yǐxià', en: 'under 18 years old' },
      { zh: '以下内容很重要。', py: 'Yǐxià nèiróng hěn zhòngyào.', en: 'The following content is important.' },
    ],
  },
  '以后': {
    hsk: 2,
    function: 'After (time)',
    pattern: 'Time/Event + 以后',
    tip: 'Comes AFTER the time reference: 吃饭以后 (after eating). Can also stand alone: 以后再说 (talk about it later). More general than 后.',
    examples: [
      { zh: '吃饭以后去散步。', py: 'Chīfàn yǐhòu qù sànbù.', en: 'Take a walk after eating.' },
      { zh: '以后再说吧。', py: 'Yǐhòu zài shuō ba.', en: "Let's talk about it later." },
      { zh: '毕业以后工作。', py: 'Bìyè yǐhòu gōngzuò.', en: 'Work after graduation.' },
    ],
  },
  '经过': {
    hsk: 3,
    function: 'After / through (process)',
    pattern: '经过 + Process/Place',
    tip: 'Emphasizes going through a process or place: 经过努力 (through hard work), 经过公园 (pass through the park). More formal than just 过.',
    examples: [
      { zh: '经过努力，他成功了。', py: 'Jīngguò nǔlì, tā chénggōng le.', en: 'Through hard work, he succeeded.' },
      { zh: '经过那个路口小心。', py: 'Jīngguò nàge lùkǒu xiǎoxīn.', en: 'Be careful passing that intersection.' },
      { zh: '经过讨论决定的。', py: 'Jīngguò tǎolùn juédìng de.', en: 'Decided after discussion.' },
    ],
  },
  '往': {
    hsk: 2,
    function: 'Toward (direction)',
    pattern: '往 + Direction + Verb',
    tip: 'Indicates direction of movement: 往前走 (walk forward), 往左转 (turn left). Placed BEFORE the direction. Similar to 向 but more common in spoken Chinese.',
    examples: [
      { zh: '往前走。', py: 'Wǎng qián zǒu.', en: 'Walk forward.' },
      { zh: '往左转。', py: 'Wǎng zuǒ zhuǎn.', en: 'Turn left.' },
      { zh: '往南开。', py: 'Wǎng nán kāi.', en: 'Drive south.' },
    ],
  },
  '其中': {
    hsk: 3,
    function: 'Among (within a group)',
    pattern: '其中 + Number/Part',
    tip: 'Means "among which" or "of those": 三个人其中两个 (of the three people, two of them). Usually at the start of a clause.',
    examples: [
      { zh: '有五个人，其中三个是学生。', py: 'Yǒu wǔ gè rén, qízhōng sān gè shì xuéshēng.', en: 'There are five people, three of whom are students.' },
      { zh: '其中一个是我的。', py: 'Qízhōng yī gè shì wǒ de.', en: 'One of them is mine.' },
      { zh: '其中包括…', py: 'Qízhōng bāokuò...', en: 'Among them, including...' },
    ],
  },
  '通过': {
    hsk: 3,
    function: 'Through / by means of',
    pattern: '通过 + Method/Channel + Verb',
    tip: 'Introduces the means or channel: 通过努力 (through effort), 通过考试 (pass an exam). Both "through" (method) and "pass through" (place/test).',
    examples: [
      { zh: '通过努力学习进步了。', py: 'Tōngguò nǔlì xuéxí jìnbù le.', en: 'Improved through hard study.' },
      { zh: '他通过了考试。', py: 'Tā tōngguò le kǎoshì.', en: 'He passed the exam.' },
      { zh: '通过朋友认识的。', py: 'Tōngguò péngyou rènshi de.', en: 'Met through a friend.' },
    ],
  },
  '当': {
    hsk: 3,
    function: 'When / at the time of',
    pattern: '当 + Event + 时',
    tip: 'Introduces a time clause: 当我到的时候 (when I arrived). Often paired with 时候: 当…的时候. More literary than just 的时候 alone.',
    examples: [
      { zh: '当我到的时候，他走了。', py: 'Dāng wǒ dào de shíhou, tā zǒu le.', en: 'When I arrived, he had left.' },
      { zh: '当时不知道。', py: 'Dāngshí bù zhīdào.', en: "Didn't know at the time." },
      { zh: '当老师很辛苦。', py: 'Dāng lǎoshī hěn xīnkǔ.', en: 'Being a teacher is hard.' },
    ],
  },
  '向': {
    hsk: 2,
    function: 'Toward / in the direction of',
    pattern: '向 + Direction/Person + Verb',
    tip: 'Points the action toward someone/somewhere: 向前看 (look forward), 向他学习 (learn from him). More formal than 往 for directions.',
    examples: [
      { zh: '向前看！', py: 'Xiàng qián kàn!', en: 'Look forward!' },
      { zh: '向他学习。', py: 'Xiàng tā xuéxí.', en: 'Learn from him.' },
      { zh: '向右走两百米。', py: 'Xiàng yòu zǒu liǎng bǎi mǐ.', en: 'Walk 200m to the right.' },
    ],
  },
  '离': {
    hsk: 2,
    function: 'Distance from',
    pattern: 'A + 离 + B + Adj/Distance',
    tip: 'Expresses distance between two things: 家离学校很近 (home is close to school). A离B + adj. Do NOT use 从 for distance — use 离.',
    examples: [
      { zh: '我家离学校很近。', py: 'Wǒ jiā lí xuéxiào hěn jìn.', en: 'My home is close to school.' },
      { zh: '这里离机场远吗？', py: 'Zhèlǐ lí jīchǎng yuǎn ma?', en: 'Is it far from the airport?' },
      { zh: '离开学还有一周。', py: 'Lí kāixué hái yǒu yī zhōu.', en: "There's still a week until school starts." },
    ],
  },
  '被': {
    hsk: 2,
    function: 'Passive voice marker',
    pattern: 'Subject + 被 + (Agent) + Verb',
    tip: 'Creates passive sentences: 被打了 (was hit), 被老师批评了 (was criticized by the teacher). Often implies something negative happened. Agent is optional.',
    examples: [
      { zh: '蛋糕被吃了。', py: 'Dàngāo bèi chī le.', en: 'The cake was eaten.' },
      { zh: '他被老师批评了。', py: 'Tā bèi lǎoshī pīpíng le.', en: 'He was criticized by the teacher.' },
      { zh: '自行车被偷了。', py: 'Zìxíngchē bèi tōu le.', en: 'The bicycle was stolen.' },
    ],
  },
  '按照': {
    hsk: 3,
    function: 'According to',
    pattern: '按照 + Standard/Rule + Verb',
    tip: 'Introduces a standard or basis: 按照规定 (according to regulations). More formal than 按. Placed BEFORE the verb phrase.',
    examples: [
      { zh: '按照计划进行。', py: 'Ànzhào jìhuà jìnxíng.', en: 'Proceed according to plan.' },
      { zh: '按照老师说的做。', py: 'Ànzhào lǎoshī shuō de zuò.', en: 'Do as the teacher said.' },
      { zh: '按照规定不可以。', py: 'Ànzhào guīdìng bù kěyǐ.', en: "It's not allowed according to regulations." },
    ],
  },
  '按': {
    hsk: 3,
    function: 'According to / by',
    pattern: '按 + Basis + Verb',
    tip: 'Casual version of 按照: 按时间 (by time), 按顺序 (in order). Shorter and more common in speech.',
    examples: [
      { zh: '按时间排列。', py: 'Àn shíjiān páiliè.', en: 'Arrange by time.' },
      { zh: '按顺序来。', py: 'Àn shùnxù lái.', en: 'Come in order.' },
      { zh: '按要求完成。', py: 'Àn yāoqiú wánchéng.', en: 'Complete as required.' },
    ],
  },
  '直到': {
    hsk: 3,
    function: 'Until (endpoint)',
    pattern: '直到 + Time/Event',
    tip: 'Emphasizes continuation up to a point: 直到现在 (until now). Stronger than 到 alone — stresses the duration or persistence.',
    examples: [
      { zh: '直到现在我还记得。', py: 'Zhídào xiànzài wǒ hái jìde.', en: 'I still remember until now.' },
      { zh: '他等直到天黑。', py: 'Tā děng zhídào tiān hēi.', en: 'He waited until dark.' },
      { zh: '直到毕业才知道。', py: 'Zhídào bìyè cái zhīdào.', en: "Didn't know until graduation." },
    ],
  },
  '自从': {
    hsk: 3,
    function: 'Since (point in time)',
    pattern: '自从 + Past Event + 以来/就',
    tip: 'Marks a starting point in the past that continues to now: 自从来了中国 (since coming to China). Often paired with 就 or 以来.',
    examples: [
      { zh: '自从来了中国，我很开心。', py: 'Zìcóng lái le Zhōngguó, wǒ hěn kāixīn.', en: "Since coming to China, I'm very happy." },
      { zh: '自从那以后…', py: 'Zìcóng nà yǐhòu...', en: 'Since then...' },
      { zh: '自从毕业就没见过。', py: 'Zìcóng bìyè jiù méi jiàn guò.', en: "Haven't seen each other since graduation." },
    ],
  },
  '当中': {
    hsk: 3,
    function: 'Among / in the middle of',
    pattern: 'Group + 当中',
    tip: 'Means "among" a group or "in the midst of": 同学当中 (among classmates). More emphatic than 中 alone. Comes AFTER the noun.',
    examples: [
      { zh: '同学当中他最好。', py: 'Tóngxué dāngzhōng tā zuì hǎo.', en: "He's the best among classmates." },
      { zh: '生活当中', py: 'shēnghuó dāngzhōng', en: 'in daily life' },
      { zh: '其中一个人在当中说…', py: 'Qízhōng yī gè rén zài dāngzhōng shuō...', en: 'One person among them said...' },
    ],
  },
  '由': {
    hsk: 3,
    function: 'By / from / due to',
    pattern: '由 + Agent/Cause + Verb',
    tip: 'Indicates the agent or cause in formal contexts: 由我负责 (handled by me), 由此可见 (from this we can see). More formal than 被 for agency.',
    examples: [
      { zh: '由我来负责。', py: 'Yóu wǒ lái fùzé.', en: "I'll be in charge." },
      { zh: '由此可见…', py: 'Yóu cǐ kějiàn...', en: 'From this we can see...' },
      { zh: '这个由你决定。', py: 'Zhège yóu nǐ juédìng.', en: 'You decide this.' },
    ],
  },
  '为了': {
    hsk: 2,
    function: 'In order to (purpose)',
    pattern: '为了 + Goal + Verb',
    tip: 'States purpose clearly: 为了学中文 (in order to learn Chinese). Placed at the start of the reason clause. More purposeful than 为.',
    examples: [
      { zh: '为了学中文来中国。', py: 'Wèile xué Zhōngwén lái Zhōngguó.', en: 'Came to China to learn Chinese.' },
      { zh: '为了健康要运动。', py: 'Wèile jiànkāng yào yùndòng.', en: 'Exercise for health.' },
      { zh: '为了省钱走路去。', py: 'Wèile shěng qián zǒulù qù.', en: 'Walk there to save money.' },
    ],
  },
  '内': {
    hsk: 3,
    function: 'Within / inside',
    pattern: 'Scope + 内',
    tip: 'Formal version of 里: 三天内 (within three days), 校内 (on campus). Comes AFTER the scope. Common in written and formal Chinese.',
    examples: [
      { zh: '三天内完成。', py: 'Sān tiān nèi wánchéng.', en: 'Complete within three days.' },
      { zh: '国内旅游', py: 'guónèi lǚyóu', en: 'domestic travel' },
      { zh: '范围内', py: 'fànwéi nèi', en: 'within the scope' },
    ],
  },
  '把': {
    hsk: 2,
    function: 'BA construction (disposal)',
    pattern: 'Subject + 把 + Object + Verb + Result',
    tip: 'Moves the object BEFORE the verb to emphasize what happens to it: 把门关上 (close the door). The verb MUST have a result/completion — you cannot say 把书看 alone, say 把书看完.',
    examples: [
      { zh: '请把门关上。', py: 'Qǐng bǎ mén guānshàng.', en: 'Please close the door.' },
      { zh: '我把作业做完了。', py: 'Wǒ bǎ zuòyè zuòwán le.', en: 'I finished the homework.' },
      { zh: '把这个字写一遍。', py: 'Bǎ zhège zì xiě yī biàn.', en: 'Write this character once.' },
    ],
  },
  '朝': {
    hsk: 3,
    function: 'Facing / toward',
    pattern: '朝 + Direction + Verb',
    tip: 'Indicates facing direction: 朝南 (facing south), 朝他走 (walk toward him). Similar to 向 but emphasizes facing orientation.',
    examples: [
      { zh: '朝前看。', py: 'Cháo qián kàn.', en: 'Look forward.' },
      { zh: '窗户朝南。', py: 'Chuānghù cháo nán.', en: 'The window faces south.' },
      { zh: '朝他笑了笑。', py: 'Cháo tā xiào le xiào.', en: 'Smiled at him.' },
    ],
  },
};

export default PREPOSITION_GRAMMAR;
