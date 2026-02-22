// ── Separable verbs (离合词): verb-object compounds that can be split ──
// e.g. 吃饭 → 吃了饭, 见面 → 见过面, 睡觉 → 睡不着觉
export const SEPARABLE_VERBS = new Set([
  '吃饭','睡觉','唱歌','跳舞','走路','跑步','说话','讲话',
  '上班','下班','上课','下课','起床','洗澡','游泳','打球',
  '见面','帮忙','请客','生气','放心','点头','握手',
  '结婚','离婚','排队','散步','理发','吵架',
  '开玩笑','生病','考试','报名',
]);
export const SEPARABLE_EXAMPLES = {
  '吃饭': [
    { zh: '吃了饭', py: 'chī le fàn', en: 'ate (a meal)' },
    { zh: '吃过饭了吗？', py: 'Chī guò fàn le ma?', en: 'Have you eaten yet?' },
    { zh: '吃一顿饭', py: 'chī yī dùn fàn', en: 'eat a meal' },
  ],
  '睡觉': [
    { zh: '睡不着觉', py: 'shuì bu zháo jiào', en: "can't fall asleep" },
    { zh: '睡了一个好觉', py: 'shuì le yī ge hǎo jiào', en: 'slept well' },
  ],
  '唱歌': [
    { zh: '唱一首歌', py: 'chàng yī shǒu gē', en: 'sing a song' },
    { zh: '唱了两首歌', py: 'chàng le liǎng shǒu gē', en: 'sang two songs' },
  ],
  '跳舞': [
    { zh: '跳了个舞', py: 'tiào le ge wǔ', en: 'did a dance' },
    { zh: '跳过舞吗？', py: 'Tiào guò wǔ ma?', en: 'Have you danced before?' },
  ],
  '走路': [
    { zh: '走了很长的路', py: 'zǒu le hěn cháng de lù', en: 'walked a long way' },
    { zh: '走过这条路', py: 'zǒu guò zhè tiáo lù', en: 'walked this road before' },
  ],
  '跑步': [
    { zh: '跑了步', py: 'pǎo le bù', en: 'went for a run' },
    { zh: '跑了三十分钟步', py: 'pǎo le sānshí fēnzhōng bù', en: 'ran for 30 minutes' },
  ],
  '说话': [
    { zh: '说过话', py: 'shuō guò huà', en: 'have spoken (before)' },
    { zh: '说了几句话', py: 'shuō le jǐ jù huà', en: 'said a few words' },
  ],
  '讲话': [
    { zh: '讲了几句话', py: 'jiǎng le jǐ jù huà', en: 'said a few words' },
    { zh: '讲了一个小时的话', py: 'jiǎng le yī ge xiǎoshí de huà', en: 'talked for an hour' },
  ],
  '上班': [
    { zh: '上了一天班', py: 'shàng le yī tiān bān', en: 'worked for a whole day' },
    { zh: '上不了班', py: 'shàng bu liǎo bān', en: "can't go to work" },
  ],
  '下班': [
    { zh: '下了班', py: 'xià le bān', en: 'got off work' },
  ],
  '上课': [
    { zh: '上了三节课', py: 'shàng le sān jié kè', en: 'attended three classes' },
    { zh: '上过这门课', py: 'shàng guò zhè mén kè', en: 'have taken this class' },
  ],
  '下课': [
    { zh: '下了课', py: 'xià le kè', en: 'class ended' },
  ],
  '起床': [
    { zh: '起不了床', py: 'qǐ bu liǎo chuáng', en: "can't get out of bed" },
    { zh: '起了个大早的床', py: 'qǐ le ge dà zǎo de chuáng', en: 'got up very early' },
  ],
  '洗澡': [
    { zh: '洗了个澡', py: 'xǐ le ge zǎo', en: 'took a bath/shower' },
    { zh: '洗了一个热水澡', py: 'xǐ le yī ge rè shuǐ zǎo', en: 'took a hot bath' },
  ],
  '游泳': [
    { zh: '游了泳', py: 'yóu le yǒng', en: 'went swimming' },
    { zh: '游了一个小时泳', py: 'yóu le yī ge xiǎoshí yǒng', en: 'swam for an hour' },
  ],
  '打球': [
    { zh: '打了一会儿球', py: 'dǎ le yīhuìr qiú', en: 'played ball for a bit' },
    { zh: '打过篮球吗？', py: 'Dǎ guò lánqiú ma?', en: 'Have you played basketball?' },
  ],
  '见面': [
    { zh: '见过面', py: 'jiàn guò miàn', en: 'have met (before)' },
    { zh: '见了一面', py: 'jiàn le yī miàn', en: 'met once' },
  ],
  '帮忙': [
    { zh: '帮了个忙', py: 'bāng le ge máng', en: 'did a favor' },
    { zh: '帮不了忙', py: 'bāng bu liǎo máng', en: "can't help" },
  ],
  '请客': [
    { zh: '请了客', py: 'qǐng le kè', en: 'treated (someone)' },
    { zh: '请了一顿客', py: 'qǐng le yī dùn kè', en: 'treated someone to a meal' },
  ],
  '生气': [
    { zh: '生他的气', py: 'shēng tā de qì', en: 'angry at him' },
    { zh: '别生我的气', py: 'bié shēng wǒ de qì', en: "don't be angry at me" },
  ],
  '放心': [
    { zh: '放不下心', py: 'fàng bu xià xīn', en: "can't stop worrying" },
    { zh: '放了心', py: 'fàng le xīn', en: 'felt relieved' },
  ],
  '点头': [
    { zh: '点了点头', py: 'diǎn le diǎn tóu', en: 'nodded' },
  ],
  '握手': [
    { zh: '握了手', py: 'wò le shǒu', en: 'shook hands' },
    { zh: '握了一下手', py: 'wò le yīxià shǒu', en: 'gave a handshake' },
  ],
  '结婚': [
    { zh: '结了婚', py: 'jié le hūn', en: 'got married' },
    { zh: '结过婚吗？', py: 'Jié guò hūn ma?', en: 'Have you been married?' },
  ],
  '离婚': [
    { zh: '离了婚', py: 'lí le hūn', en: 'got divorced' },
  ],
  '排队': [
    { zh: '排了很长的队', py: 'pái le hěn cháng de duì', en: 'waited in a long line' },
    { zh: '排了一个小时的队', py: 'pái le yī ge xiǎoshí de duì', en: 'queued for an hour' },
  ],
  '散步': [
    { zh: '散了一会儿步', py: 'sàn le yīhuìr bù', en: 'took a stroll' },
    { zh: '散了个步', py: 'sàn le ge bù', en: 'went for a walk' },
  ],
  '理发': [
    { zh: '理了发', py: 'lǐ le fà', en: 'got a haircut' },
  ],
  '吵架': [
    { zh: '吵了一架', py: 'chǎo le yī jià', en: 'had a fight/argument' },
    { zh: '吵过架吗？', py: 'Chǎo guò jià ma?', en: 'Have you had a fight?' },
  ],
  '开玩笑': [
    { zh: '开了个玩笑', py: 'kāi le ge wánxiào', en: 'cracked a joke' },
    { zh: '开我的玩笑', py: 'kāi wǒ de wánxiào', en: 'joke about me' },
  ],
  '生病': [
    { zh: '生了一场病', py: 'shēng le yī chǎng bìng', en: 'got (quite) sick' },
    { zh: '生过大病', py: 'shēng guò dà bìng', en: 'have been seriously ill' },
  ],
  '考试': [
    { zh: '考了试', py: 'kǎo le shì', en: 'took an exam' },
    { zh: '考了一次试', py: 'kǎo le yī cì shì', en: 'took one exam' },
  ],
  '报名': [
    { zh: '报了名', py: 'bào le míng', en: 'signed up' },
    { zh: '报过名了', py: 'bào guò míng le', en: 'have already registered' },
  ],
};
