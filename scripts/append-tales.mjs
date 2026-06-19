// One-shot: append the new medium/long tales to stories.json.
// Idempotent — skips any tale whose id is already present.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const path = join(root, 'src/stories.json');
const stories = JSON.parse(readFileSync(path, 'utf8'));

const L = (speaker, zh, py, en) => ({ speaker, zh, py, en });

const NEW = [
  {
    id: 'new-classmate',
    title: '新同学',
    titleEn: 'The New Classmate',
    hsk: 2,
    topic: 'friends',
    size: 'medium',
    sentences: [
      L('大海', '你好！你是新同学吗？', 'Nǐ hǎo! Nǐ shì xīn tóngxué ma?', 'Hi! Are you the new student?'),
      L('小红', '你好！对，今天是我第一天。', 'Nǐ hǎo! Duì, jīntiān shì wǒ dì-yī tiān.', 'Hi! Yes, today is my first day.'),
      L('大海', '欢迎你！我叫大海。', 'Huānyíng nǐ! Wǒ jiào Dàhǎi.', 'Welcome! My name is Dahai.'),
      L('小红', '认识你很高兴。我叫小红。', 'Rènshi nǐ hěn gāoxìng. Wǒ jiào Xiǎohóng.', 'Nice to meet you. I’m Xiaohong.'),
      L('大海', '你家离学校远吗？', 'Nǐ jiā lí xuéxiào yuǎn ma?', 'Is your home far from school?'),
      L('小红', '不远，就在学校旁边。', 'Bù yuǎn, jiù zài xuéxiào pángbiān.', 'Not far — it’s right next to the school.'),
      L('大海', '太好了，我家也很近。', 'Tài hǎo le, wǒ jiā yě hěn jìn.', 'Great — my home is close too.'),
      L('小红', '你平时喜欢做什么？', 'Nǐ píngshí xǐhuan zuò shénme?', 'What do you usually like to do?'),
      L('大海', '我喜欢打篮球，也喜欢看书。', 'Wǒ xǐhuan dǎ lánqiú, yě xǐhuan kàn shū.', 'I like playing basketball and reading.'),
      L('小红', '我喜欢听音乐和画画儿。', 'Wǒ xǐhuan tīng yīnyuè hé huà huàr.', 'I like listening to music and drawing.'),
      L('大海', '上课了，我们一起去教室吧。', 'Shàngkè le, wǒmen yìqǐ qù jiàoshì ba.', 'Class is starting — let’s head to the classroom together.'),
      L('小红', '好的，谢谢你！', 'Hǎo de, xièxie nǐ!', 'Sure — thank you!'),
    ],
    newWords: [],
    questions: [
      { q: 'What is special about today for Xiaohong?', options: ['It’s her first day at school', 'It’s her birthday', 'It’s a holiday', 'It’s her last day'], answerIndex: 0 },
      { q: 'Where is Xiaohong’s home?', options: ['Next to the school', 'Far from the city', 'Behind a park', 'In another town'], answerIndex: 0 },
      { q: 'What does Dahai like to do?', options: ['Play basketball and read', 'Cook and sing', 'Swim and draw', 'Dance and travel'], answerIndex: 0 },
    ],
    sceneImage: '/tales/new-classmate.webp',
  },
  {
    id: 'at-the-park',
    title: '在公园',
    titleEn: 'A Day at the Park',
    hsk: 2,
    topic: 'leisure',
    size: 'medium',
    sentences: [
      L('妈妈', '今天天气真好，我们去公园吧。', 'Jīntiān tiānqì zhēn hǎo, wǒmen qù gōngyuán ba.', 'The weather is lovely today — let’s go to the park.'),
      L('儿子', '好啊！我想去看小狗。', 'Hǎo a! Wǒ xiǎng qù kàn xiǎo gǒu.', 'Yes! I want to go see the dogs.'),
      L('妈妈', '公园里有很多人，也有很多花。', 'Gōngyuán lǐ yǒu hěn duō rén, yě yǒu hěn duō huā.', 'There are lots of people in the park, and lots of flowers too.'),
      L('儿子', '妈妈，你看，那只猫真漂亮！', 'Māma, nǐ kàn, nà zhī māo zhēn piàoliang!', 'Mom, look — that cat is so pretty!'),
      L('妈妈', '是啊，它在树下睡觉呢。', 'Shì a, tā zài shù xià shuìjiào ne.', 'It is — it’s sleeping under the tree.'),
      L('儿子', '妈妈，我有点儿饿，可以吃东西吗？', 'Māma, wǒ yǒudiǎnr è, kěyǐ chī dōngxi ma?', 'Mom, I’m a little hungry — can I have something to eat?'),
      L('妈妈', '可以，但是先喝点儿水。', 'Kěyǐ, dànshì xiān hē diǎnr shuǐ.', 'Sure, but drink some water first.'),
      L('儿子', '好的，谢谢妈妈。', 'Hǎo de, xièxie māma.', 'Okay, thanks Mom.'),
      L('妈妈', '你累不累？我们坐一会儿吧。', 'Nǐ lèi bu lèi? Wǒmen zuò yíhuìr ba.', 'Are you tired? Let’s sit for a while.'),
      L('儿子', '不累，我还想玩。', 'Bú lèi, wǒ hái xiǎng wán.', 'Not tired — I still want to play.'),
      L('妈妈', '那我们再玩一会儿就回家。', 'Nà wǒmen zài wán yíhuìr jiù huí jiā.', 'Then we’ll play a bit longer and head home.'),
      L('儿子', '好，今天我太高兴了！', 'Hǎo, jīntiān wǒ tài gāoxìng le!', 'Okay — I’m so happy today!'),
    ],
    newWords: [],
    questions: [
      { q: 'Why does the mother suggest going to the park?', options: ['The weather is nice', 'It’s the boy’s birthday', 'They are meeting friends', 'School is closed'], answerIndex: 0 },
      { q: 'What is the cat doing?', options: ['Sleeping under a tree', 'Chasing a dog', 'Eating', 'Climbing a tree'], answerIndex: 0 },
      { q: 'What must the boy do before eating?', options: ['Drink some water', 'Go home', 'Take a nap', 'Wash his hands'], answerIndex: 0 },
    ],
    sceneImage: '/tales/at-the-park.webp',
  },
  {
    id: 'find-apartment',
    title: '找房子',
    titleEn: 'Finding a Place',
    hsk: 3,
    topic: 'daily',
    size: 'medium',
    sentences: [
      L('小海', '你好，我想看看这间房子。', 'Nǐ hǎo, wǒ xiǎng kànkan zhè jiān fángzi.', 'Hello, I’d like to take a look at this apartment.'),
      L('房东', '欢迎！请进。这间房子不大，但是很干净。', 'Huānyíng! Qǐng jìn. Zhè jiān fángzi bú dà, dànshì hěn gānjìng.', 'Welcome! Come in. It’s not big, but it’s very clean.'),
      L('小海', '房间里有空调吗？', 'Fángjiān lǐ yǒu kōngtiáo ma?', 'Is there air conditioning in the room?'),
      L('房东', '有，空调、热水都有。这儿冬天也不冷。', 'Yǒu, kōngtiáo, rèshuǐ dōu yǒu. Zhèr dōngtiān yě bù lěng.', 'Yes — air conditioning and hot water both. It’s not cold here in winter either.'),
      L('小海', '房子离地铁站远不远？', 'Fángzi lí dìtiězhàn yuǎn bu yuǎn?', 'Is the place far from the subway station?'),
      L('房东', '很近，走路只要五分钟，很方便。', 'Hěn jìn, zǒulù zhǐ yào wǔ fēnzhōng, hěn fāngbiàn.', 'Very close — just a five-minute walk. Very convenient.'),
      L('小海', '周围安静吗？我晚上要看书。', 'Zhōuwéi ānjìng ma? Wǒ wǎnshang yào kàn shū.', 'Is the area quiet? I read in the evenings.'),
      L('房东', '很安静，旁边就是公园。', 'Hěn ānjìng, pángbiān jiùshì gōngyuán.', 'Very quiet — there’s a park right next door.'),
      L('小海', '一个月房租多少钱？', 'Yí ge yuè fángzū duōshao qián?', 'How much is the rent per month?'),
      L('房东', '两千五百块，水电费另外付。', 'Liǎngqiān wǔbǎi kuài, shuǐdiànfèi lìngwài fù.', 'Twenty-five hundred, with water and electricity paid separately.'),
      L('小海', '可以便宜一点儿吗？', 'Kěyǐ piányi yìdiǎnr ma?', 'Could it be a little cheaper?'),
      L('房东', '你要是住一年，我可以少要一点儿。', 'Nǐ yàoshi zhù yì nián, wǒ kěyǐ shǎo yào yìdiǎnr.', 'If you stay a year, I can take a bit less.'),
      L('小海', '好，我很喜欢这间房子。', 'Hǎo, wǒ hěn xǐhuan zhè jiān fángzi.', 'Great — I really like this place.'),
      L('房东', '那我们下午就决定，好吗？', 'Nà wǒmen xiàwǔ jiù juédìng, hǎo ma?', 'Then let’s decide this afternoon, all right?'),
      L('小海', '没问题，谢谢您！', 'Méi wèntí, xièxie nín!', 'No problem — thank you!'),
    ],
    newWords: [],
    questions: [
      { q: 'How far is the apartment from the subway station?', options: ['A five-minute walk', 'Half an hour by bus', 'Right next to it', 'Too far to walk'], answerIndex: 0 },
      { q: 'Why does the renter want a quiet area?', options: ['He reads in the evenings', 'He works night shifts', 'He has a baby', 'He doesn’t like neighbors'], answerIndex: 0 },
      { q: 'What does the landlord offer if he stays a year?', options: ['A lower price', 'Free water and electricity', 'A bigger room', 'Free furniture'], answerIndex: 0 },
    ],
    sceneImage: '/tales/find-apartment.webp',
  },
  {
    id: 'birthday-surprise',
    title: '生日',
    titleEn: 'A Birthday Surprise',
    hsk: 3,
    topic: 'friends',
    size: 'medium',
    sentences: [
      L('大海', '小美，今天你怎么这么高兴？', 'Xiǎoměi, jīntiān nǐ zěnme zhème gāoxìng?', 'Xiaomei, why are you so happy today?'),
      L('小美', '你忘了吗？今天是我的生日！', 'Nǐ wàng le ma? Jīntiān shì wǒ de shēngrì!', 'Did you forget? Today is my birthday!'),
      L('大海', '真的吗？生日快乐！我都不知道。', 'Zhēn de ma? Shēngrì kuàilè! Wǒ dōu bù zhīdào.', 'Really? Happy birthday! I had no idea.'),
      L('小美', '没关系，我也没告诉别人。', 'Méi guānxi, wǒ yě méi gàosu biérén.', 'It’s fine — I didn’t tell anyone either.'),
      L('大海', '那我们晚上一起庆祝，好不好？', 'Nà wǒmen wǎnshang yìqǐ qìngzhù, hǎo bu hǎo?', 'Then let’s celebrate together tonight, shall we?'),
      L('小美', '太好了！可是去哪儿呢？', 'Tài hǎo le! Kěshì qù nǎr ne?', 'Wonderful! But where should we go?'),
      L('大海', '我知道一家饭馆，菜很好吃，也不贵。', 'Wǒ zhīdào yì jiā fànguǎn, cài hěn hǎochī, yě bú guì.', 'I know a restaurant — the food is delicious and not expensive.'),
      L('小美', '听起来不错。还有别人去吗？', 'Tīng qǐlái búcuò. Hái yǒu biérén qù ma?', 'Sounds great. Is anyone else coming?'),
      L('大海', '我已经请了几个朋友，他们都想给你过生日。', 'Wǒ yǐjīng qǐng le jǐ ge péngyou, tāmen dōu xiǎng gěi nǐ guò shēngrì.', 'I’ve already invited a few friends — they all want to celebrate your birthday.'),
      L('小美', '你们对我太好了，谢谢！', 'Nǐmen duì wǒ tài hǎo le, xièxie!', 'You’re all so kind to me — thank you!'),
      L('大海', '晚上我们还可以一起唱歌、跳舞。', 'Wǎnshang wǒmen hái kěyǐ yìqǐ chànggē, tiàowǔ.', 'Tonight we can also sing and dance together.'),
      L('小美', '我好久没跳舞了，一定很有意思。', 'Wǒ hǎojiǔ méi tiàowǔ le, yídìng hěn yǒu yìsi.', 'I haven’t danced in ages — it’ll be so much fun.'),
      L('大海', '对了，你有什么愿望吗？', 'Duì le, nǐ yǒu shénme yuànwàng ma?', 'By the way, do you have a wish?'),
      L('小美', '我希望以后每年都能和朋友们在一起。', 'Wǒ xīwàng yǐhòu měi nián dōu néng hé péngyoumen zài yìqǐ.', 'I hope that every year from now on I can be together with my friends.'),
      L('大海', '一定会的。走吧，大家在等你！', 'Yídìng huì de. Zǒu ba, dàjiā zài děng nǐ!', 'You will be. Come on — everyone’s waiting for you!'),
    ],
    newWords: [],
    questions: [
      { q: 'Why is Xiaomei so happy?', options: ['It’s her birthday', 'She got a new job', 'She passed an exam', 'She’s going on a trip'], answerIndex: 0 },
      { q: 'What did Dahai already do?', options: ['Invited a few friends', 'Bought a cake', 'Booked a hotel', 'Cooked dinner'], answerIndex: 0 },
      { q: 'What is Xiaomei’s wish?', options: ['To be with her friends every year', 'To travel the world', 'To get rich', 'To learn to dance'], answerIndex: 0 },
    ],
    sceneImage: '/tales/birthday-surprise.webp',
  },
  {
    id: 'first-day-work',
    title: '第一天上班',
    titleEn: 'First Day at Work',
    hsk: 3,
    topic: 'work',
    size: 'long',
    sentences: [
      L('经理', '早上好，欢迎你来我们公司上班。', 'Zǎoshang hǎo, huānyíng nǐ lái wǒmen gōngsī shàngbān.', 'Good morning — welcome to your first day at our company.'),
      L('小海', '谢谢经理，我很高兴能在这里工作。', 'Xièxie jīnglǐ, wǒ hěn gāoxìng néng zài zhèlǐ gōngzuò.', 'Thank you, manager — I’m glad to be working here.'),
      L('经理', '别紧张，慢慢来。我先带你看看办公室。', 'Bié jǐnzhāng, mànmàn lái. Wǒ xiān dài nǐ kànkan bàngōngshì.', 'Don’t be nervous, take your time. Let me show you around the office first.'),
      L('小海', '好的，麻烦您了。', 'Hǎo de, máfan nín le.', 'Thank you — sorry for the trouble.'),
      L('经理', '这是你的桌子，电脑已经准备好了。', 'Zhè shì nǐ de zhuōzi, diànnǎo yǐjīng zhǔnbèi hǎo le.', 'This is your desk — the computer is all set up.'),
      L('小海', '太好了，这个桌子很干净。', 'Tài hǎo le, zhège zhuōzi hěn gānjìng.', 'Great — the desk is very clean.'),
      L('经理', '对面坐的是小红，她会帮助你。', 'Duìmiàn zuò de shì Xiǎohóng, tā huì bāngzhù nǐ.', 'Xiaohong sits across from you — she’ll help you out.'),
      L('小红', '你好！有问题随时可以问我。', 'Nǐ hǎo! Yǒu wèntí suíshí kěyǐ wèn wǒ.', 'Hi! Ask me anytime you have a question.'),
      L('小海', '谢谢你，我刚来，还有很多东西要学。', 'Xièxie nǐ, wǒ gāng lái, hái yǒu hěn duō dōngxi yào xué.', 'Thank you — I just started, and I still have a lot to learn.'),
      L('小红', '没关系，大家以前也都是这样。', 'Méi guānxi, dàjiā yǐqián yě dōu shì zhèyàng.', 'No worries — everyone was like that at first.'),
      L('经理', '上午十点我们有一个会议，你也参加吧。', 'Shàngwǔ shí diǎn wǒmen yǒu yí ge huìyì, nǐ yě cānjiā ba.', 'We have a meeting at ten this morning — join us.'),
      L('小海', '好的，我需要准备什么吗？', 'Hǎo de, wǒ xūyào zhǔnbèi shénme ma?', 'Sure — do I need to prepare anything?'),
      L('经理', '不用，你先听，了解一下我们的工作。', 'Búyòng, nǐ xiān tīng, liǎojiě yíxià wǒmen de gōngzuò.', 'No need — just listen and get a feel for what we do.'),
      L('小海', '明白了。', 'Míngbai le.', 'Understood.'),
      L('小红', '中午我们一起去吃饭，我介绍同事给你认识。', 'Zhōngwǔ wǒmen yìqǐ qù chīfàn, wǒ jièshào tóngshì gěi nǐ rènshi.', 'Let’s have lunch together — I’ll introduce you to your coworkers.'),
      L('小海', '那太好了，谢谢你！', 'Nà tài hǎo le, xièxie nǐ!', 'That’s wonderful — thank you!'),
      L('经理', '下午你可以先看看这些文件，有不懂的就问。', 'Xiàwǔ nǐ kěyǐ xiān kànkan zhèxiē wénjiàn, yǒu bù dǒng de jiù wèn.', 'This afternoon, look through these documents — ask if anything is unclear.'),
      L('小海', '好的，我会努力的。', 'Hǎo de, wǒ huì nǔlì de.', 'Okay — I’ll work hard.'),
      L('经理', '我相信你一定能做好这份工作。', 'Wǒ xiāngxìn nǐ yídìng néng zuò hǎo zhè fèn gōngzuò.', 'I’m sure you’ll do this job well.'),
      L('小海', '我一定会好好工作。', 'Wǒ yídìng huì hǎohǎo gōngzuò.', 'I’ll definitely give it my best.'),
      L('小红', '加油！第一天最重要的是开心。', 'Jiāyóu! Dì-yī tiān zuì zhòngyào de shì kāixīn.', 'You’ve got this! The most important thing on day one is to enjoy it.'),
      L('小海', '谢谢大家，我觉得这里就像我的家一样。', 'Xièxie dàjiā, wǒ juéde zhèlǐ jiù xiàng wǒ de jiā yíyàng.', 'Thank you, everyone — this place already feels like home.'),
    ],
    newWords: [],
    questions: [
      { q: 'What does the manager show the new employee first?', options: ['Around the office', 'The cafeteria', 'The parking lot', 'A training video'], answerIndex: 0 },
      { q: 'Who will help the new employee with questions?', options: ['Xiaohong, who sits across from him', 'The manager only', 'A computer manual', 'No one'], answerIndex: 0 },
      { q: 'What does the manager ask him to do in the afternoon?', options: ['Read through some documents', 'Lead a meeting', 'Call clients', 'Go home early'], answerIndex: 0 },
    ],
    sceneImage: '/tales/first-day-work.webp',
  },
];

const existing = new Set(stories.map(s => s.id));
const toAdd = NEW.filter(s => !existing.has(s.id));
for (const s of toAdd) stories.push(s);

writeFileSync(path, JSON.stringify(stories, null, 2) + '\n');
console.log(`Added ${toAdd.length} tales: ${toAdd.map(s => s.id).join(', ')}`);
console.log(`Total stories: ${stories.length}`);
