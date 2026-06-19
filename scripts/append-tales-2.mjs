// Batch 2 of the tales expansion: many more distinct tales, varied settings,
// varied vocabulary (so they unlock at different study stages), varied sizes.
// Validates every line against the shipped HSK 1–3 vocab BEFORE writing — aborts
// (writing nothing) if any out-of-vocab character is found, printing the
// offenders so the draft can be fixed. Idempotent: skips ids already present.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const path = join(root, 'src/stories.json');
const stories = JSON.parse(readFileSync(path, 'utf8'));

// ── embedded validator (mirrors scripts/validate-tale.mjs) ──
const VOCAB = JSON.parse(readFileSync(join(root, 'src/hsk-vocabulary.json'), 'utf8')).filter(v => v.hsk <= 3);
const H2I = {}, HSK = {};
for (const v of VOCAB) { (H2I[v.hanzi] ||= []).push(v.id); HSK[v.hanzi] = Math.min(HSK[v.hanzi] ?? 9, v.hsk); }
let MAXLEN = 1; for (const k of Object.keys(H2I)) MAXLEN = Math.max(MAXLEN, [...k].length);
const CJK = /[㐀-鿿豈-﫿]/;
function analyze(story) {
  const words = new Set(), unknown = new Set(); let maxHsk = 0;
  for (const line of story.sentences) {
    const chars = [...line.zh]; let i = 0;
    while (i < chars.length) {
      if (!CJK.test(chars[i])) { i++; continue; }
      let m = null;
      for (let len = Math.min(MAXLEN, chars.length - i); len >= 1; len--) {
        const s = chars.slice(i, i + len).join('');
        if (H2I[s]) { m = s; break; }
      }
      if (m) { words.add(m); maxHsk = Math.max(maxHsk, HSK[m] || 0); i += [...m].length; }
      else { unknown.add(chars[i]); i++; }
    }
  }
  return { uniqueWords: words.size, maxHsk, unknown: [...unknown] };
}

const L = (speaker, zh, py, en) => ({ speaker, zh, py, en });

const NEW = [
  {
    id: 'train-trip', title: '坐火车', titleEn: 'Taking the Train', hsk: 3, topic: 'travel', size: 'medium',
    sentences: [
      L('妹妹', '哥哥，火车几点出发？', 'Gēge, huǒchē jǐ diǎn chūfā?', 'Brother, what time does the train leave?'),
      L('哥哥', '九点，我们走快一点儿吧。', 'Jiǔ diǎn, wǒmen zǒu kuài yìdiǎnr ba.', 'Nine o’clock — let’s walk a bit faster.'),
      L('妹妹', '车站里人真多啊。', 'Chēzhàn lǐ rén zhēn duō a.', 'There are so many people in the station.'),
      L('哥哥', '是啊，大家都在排队买票。', 'Shì a, dàjiā dōu zài páiduì mǎi piào.', 'Yes — everyone’s lining up to buy tickets.'),
      L('妹妹', '我们的票买好了吗？', 'Wǒmen de piào mǎi hǎo le ma?', 'Did we already buy our tickets?'),
      L('哥哥', '买好了，座位是十二号。', 'Mǎi hǎo le, zuòwèi shì shí’èr hào.', 'Yes — our seats are number twelve.'),
      L('妹妹', '我的行李有点儿重。', 'Wǒ de xíngli yǒudiǎnr zhòng.', 'My luggage is a little heavy.'),
      L('哥哥', '我来帮你拿。', 'Wǒ lái bāng nǐ ná.', 'Let me carry it for you.'),
      L('妹妹', '谢谢哥哥！火车来了。', 'Xièxie gēge! Huǒchē lái le.', 'Thanks, brother! The train’s here.'),
      L('哥哥', '我们上车吧。', 'Wǒmen shàng chē ba.', 'Let’s get on.'),
      L('妹妹', '到北京要多长时间？', 'Dào Běijīng yào duō cháng shíjiān?', 'How long does it take to get to Beijing?'),
      L('哥哥', '要三个小时，你可以睡一会儿。', 'Yào sān ge xiǎoshí, nǐ kěyǐ shuì yíhuìr.', 'Three hours — you can sleep for a while.'),
      L('妹妹', '好，到了你叫我。', 'Hǎo, dào le nǐ jiào wǒ.', 'Okay — wake me when we arrive.'),
    ],
    questions: [
      { q: 'What time does the train leave?', options: ['Nine o’clock', 'Ten o’clock', 'Eight o’clock', 'Noon'], answerIndex: 0 },
      { q: 'Why is the sister struggling?', options: ['Her luggage is heavy', 'She lost her ticket', 'She’s tired', 'She’s late'], answerIndex: 0 },
      { q: 'How long is the trip to Beijing?', options: ['Three hours', 'One hour', 'All day', 'Thirty minutes'], answerIndex: 0 },
    ],
  },
  {
    id: 'our-cat', title: '我家的猫', titleEn: 'Our Cat', hsk: 2, topic: 'daily', size: 'medium',
    sentences: [
      L('女儿', '妈妈，我们家的猫又饿了。', 'Māma, wǒmen jiā de māo yòu è le.', 'Mom, our cat is hungry again.'),
      L('妈妈', '你喂它了吗？', 'Nǐ wèi tā le ma?', 'Did you feed it?'),
      L('女儿', '还没有，它一直在叫。', 'Hái méiyǒu, tā yìzhí zài jiào.', 'Not yet — it keeps meowing.'),
      L('妈妈', '那快去给它一些鱼。', 'Nà kuài qù gěi tā yìxiē yú.', 'Then go give it some fish.'),
      L('女儿', '好的。它真可爱，吃得很快。', 'Hǎo de. Tā zhēn kě’ài, chī de hěn kuài.', 'Okay. It’s so cute — it eats really fast.'),
      L('妈妈', '吃完它就喜欢睡觉。', 'Chī wán tā jiù xǐhuan shuìjiào.', 'After it eats, it likes to sleep.'),
      L('女儿', '对，它每天都睡很长时间。', 'Duì, tā měi tiān dōu shuì hěn cháng shíjiān.', 'Right — it sleeps for a long time every day.'),
      L('妈妈', '我们也该带它出去走走。', 'Wǒmen yě gāi dài tā chūqù zǒuzou.', 'We should take it out for a walk too.'),
      L('女儿', '猫不喜欢出门，它喜欢在家里玩。', 'Māo bù xǐhuan chūmén, tā xǐhuan zài jiā lǐ wán.', 'Cats don’t like going out — it likes playing at home.'),
      L('妈妈', '你说得对。它是我们家的好朋友。', 'Nǐ shuō de duì. Tā shì wǒmen jiā de hǎo péngyou.', 'You’re right. It’s a good friend of our family.'),
      L('女儿', '我太喜欢它了！', 'Wǒ tài xǐhuan tā le!', 'I love it so much!'),
    ],
    questions: [
      { q: 'Why is the cat meowing?', options: ['It’s hungry', 'It wants to go out', 'It’s sleepy', 'It’s sick'], answerIndex: 0 },
      { q: 'What does the cat do after eating?', options: ['Sleeps', 'Goes for a walk', 'Plays with fish', 'Cries'], answerIndex: 0 },
      { q: 'Where does the cat like to play?', options: ['At home', 'In the park', 'Outside', 'At school'], answerIndex: 0 },
    ],
  },
  {
    id: 'weekend-hike', title: '爬山', titleEn: 'Hiking the Mountain', hsk: 3, topic: 'leisure', size: 'medium',
    sentences: [
      L('小东', '今天天气真好，我们去爬山吧。', 'Jīntiān tiānqì zhēn hǎo, wǒmen qù páshān ba.', 'The weather’s great today — let’s go hiking.'),
      L('小美', '好啊！可是这座山高不高？', 'Hǎo a! Kěshì zhè zuò shān gāo bu gāo?', 'Sure! But is this mountain tall?'),
      L('小东', '不太高，我们慢慢走就行。', 'Bú tài gāo, wǒmen mànmàn zǒu jiù xíng.', 'Not too tall — we can just walk slowly.'),
      L('小美', '山上的树真多，空气也很好。', 'Shān shàng de shù zhēn duō, kōngqì yě hěn hǎo.', 'There are so many trees on the mountain, and the air is great.'),
      L('小东', '你看，那边有一条小河。', 'Nǐ kàn, nà biān yǒu yì tiáo xiǎo hé.', 'Look — there’s a little river over there.'),
      L('小美', '我们休息一下，喝点儿水。', 'Wǒmen xiūxi yíxià, hē diǎnr shuǐ.', 'Let’s rest for a bit and drink some water.'),
      L('小东', '好，我有点儿累了。', 'Hǎo, wǒ yǒudiǎnr lèi le.', 'Okay — I’m a little tired.'),
      L('小美', '快到上面了，再走一会儿吧。', 'Kuài dào shàngmiàn le, zài zǒu yíhuìr ba.', 'We’re almost at the top — let’s walk a little more.'),
      L('小东', '到了！这里太美了。', 'Dào le! Zhèlǐ tài měi le.', 'We made it! It’s so beautiful here.'),
      L('小美', '我们拍张照片吧！', 'Wǒmen pāi zhāng zhàopiàn ba!', 'Let’s take a photo!'),
      L('小东', '好主意！下次我们爬更高的山。', 'Hǎo zhǔyi! Xià cì wǒmen pá gèng gāo de shān.', 'Good idea! Next time let’s climb an even taller mountain.'),
    ],
    questions: [
      { q: 'What is the weather like?', options: ['Great', 'Rainy', 'Cold', 'Windy'], answerIndex: 0 },
      { q: 'What do they see on the way up?', options: ['A small river', 'A village', 'A lake', 'Some animals'], answerIndex: 0 },
      { q: 'What do they do at the top?', options: ['Take a photo', 'Eat lunch', 'Turn back', 'Go swimming'], answerIndex: 0 },
    ],
  },
  {
    id: 'at-the-bank', title: '在银行', titleEn: 'At the Bank', hsk: 3, topic: 'daily', size: 'medium',
    sentences: [
      L('小海', '你好，我想换一点儿钱。', 'Nǐ hǎo, wǒ xiǎng huàn yìdiǎnr qián.', 'Hello, I’d like to change some money.'),
      L('职员', '好的，您要换多少？', 'Hǎo de, nín yào huàn duōshao?', 'Sure — how much would you like to change?'),
      L('小海', '一千块，可以吗？', 'Yìqiān kuài, kěyǐ ma?', 'A thousand yuan — is that okay?'),
      L('职员', '没问题。请给我看一下您的护照。', 'Méi wèntí. Qǐng gěi wǒ kàn yíxià nín de hùzhào.', 'No problem. Please show me your passport.'),
      L('小海', '在这儿。我也想问一个问题。', 'Zài zhèr. Wǒ yě xiǎng wèn yí ge wèntí.', 'Here it is. I also have a question.'),
      L('职员', '您说，我帮您。', 'Nín shuō, wǒ bāng nín.', 'Go ahead — I’ll help you.'),
      L('小海', '我的银行卡好像坏了。', 'Wǒ de yínháng kǎ hǎoxiàng huài le.', 'My bank card seems to be broken.'),
      L('职员', '没关系，您可以重新办一张。', 'Méi guānxi, nín kěyǐ chóngxīn bàn yì zhāng.', 'It’s fine — you can apply for a new one.'),
      L('小海', '要等多长时间？', 'Yào děng duō cháng shíjiān?', 'How long will it take?'),
      L('职员', '一个星期左右。', 'Yí ge xīngqī zuǒyòu.', 'About a week.'),
      L('小海', '好，谢谢您的帮助！', 'Hǎo, xièxie nín de bāngzhù!', 'Okay — thank you for your help!'),
      L('职员', '不客气，这是您的钱，请数一下。', 'Bú kèqi, zhè shì nín de qián, qǐng shǔ yíxià.', 'You’re welcome — here’s your money, please count it.'),
    ],
    questions: [
      { q: 'What does the customer want to do first?', options: ['Change money', 'Open an account', 'Take a loan', 'Pay a bill'], answerIndex: 0 },
      { q: 'What problem does he have with his card?', options: ['It’s broken', 'He forgot the password', 'He lost it', 'It expired'], answerIndex: 0 },
      { q: 'How long will a new card take?', options: ['About a week', 'One day', 'A month', 'An hour'], answerIndex: 0 },
    ],
  },
  {
    id: 'cooking-dinner', title: '做晚饭', titleEn: 'Making Dinner', hsk: 3, topic: 'food', size: 'medium',
    sentences: [
      L('爸爸', '今天晚上我们自己做饭吧。', 'Jīntiān wǎnshang wǒmen zìjǐ zuò fàn ba.', 'Let’s cook dinner ourselves tonight.'),
      L('儿子', '好啊！我想吃鸡蛋和米饭。', 'Hǎo a! Wǒ xiǎng chī jīdàn hé mǐfàn.', 'Great! I want eggs and rice.'),
      L('爸爸', '那你帮我洗一下菜，好吗？', 'Nà nǐ bāng wǒ xǐ yíxià cài, hǎo ma?', 'Then can you help me wash the vegetables?'),
      L('儿子', '没问题。要放多少油？', 'Méi wèntí. Yào fàng duōshao yóu?', 'No problem. How much oil should I add?'),
      L('爸爸', '一点点就好，别太多。', 'Yìdiǎndiǎn jiù hǎo, bié tài duō.', 'Just a little — not too much.'),
      L('儿子', '爸爸，菜的味道真香！', 'Bàba, cài de wèidào zhēn xiāng!', 'Dad, the food smells delicious!'),
      L('爸爸', '快好了，你去拿两个碗。', 'Kuài hǎo le, nǐ qù ná liǎng ge wǎn.', 'It’s almost ready — go get two bowls.'),
      L('儿子', '碗在这儿。妈妈什么时候回来？', 'Wǎn zài zhèr. Māma shénme shíhou huílái?', 'Here are the bowls. When is Mom coming back?'),
      L('爸爸', '她六点回来，正好一起吃。', 'Tā liù diǎn huílái, zhènghǎo yìqǐ chī.', 'She’s back at six — just in time to eat together.'),
      L('儿子', '太好了，我们做的菜她一定喜欢。', 'Tài hǎo le, wǒmen zuò de cài tā yídìng xǐhuan.', 'Great — she’ll definitely like the food we made.'),
    ],
    questions: [
      { q: 'What does the son want to eat?', options: ['Eggs and rice', 'Noodles', 'Fish', 'Bread'], answerIndex: 0 },
      { q: 'How much oil should he add?', options: ['Just a little', 'A lot', 'None', 'Half a bottle'], answerIndex: 0 },
      { q: 'When is Mom coming home?', options: ['At six', 'At noon', 'At eight', 'Tomorrow'], answerIndex: 0 },
    ],
  },
  {
    id: 'movie-night', title: '看电影', titleEn: 'Movie Night', hsk: 3, topic: 'leisure', size: 'short',
    sentences: [
      L('小红', '周末有一部新电影，你想看吗？', 'Zhōumò yǒu yí bù xīn diànyǐng, nǐ xiǎng kàn ma?', 'There’s a new movie this weekend — want to see it?'),
      L('大海', '想啊！什么时候开始？', 'Xiǎng a! Shénme shíhou kāishǐ?', 'Yes! When does it start?'),
      L('小红', '晚上七点，我们先吃饭再去。', 'Wǎnshang qī diǎn, wǒmen xiān chīfàn zài qù.', 'Seven in the evening — let’s eat first, then go.'),
      L('大海', '好。票贵不贵？', 'Hǎo. Piào guì bu guì?', 'Okay. Are the tickets expensive?'),
      L('小红', '不贵，一张五十块。', 'Bú guì, yì zhāng wǔshí kuài.', 'Not expensive — fifty yuan each.'),
      L('大海', '听说这个电影的故事很好看。', 'Tīngshuō zhège diànyǐng de gùshi hěn hǎokàn.', 'I heard the story of this movie is really good.'),
      L('小红', '那我们快买票吧，别坐后面。', 'Nà wǒmen kuài mǎi piào ba, bié zuò hòumiàn.', 'Then let’s buy tickets quickly — let’s not sit in the back.'),
      L('大海', '好，我现在就买。', 'Hǎo, wǒ xiànzài jiù mǎi.', 'Okay — I’ll buy them right now.'),
    ],
    questions: [
      { q: 'When does the movie start?', options: ['Seven in the evening', 'Noon', 'Nine at night', 'In the morning'], answerIndex: 0 },
      { q: 'How much is one ticket?', options: ['Fifty yuan', 'Five yuan', 'A hundred yuan', 'It’s free'], answerIndex: 0 },
      { q: 'What do they want to do before the movie?', options: ['Eat dinner', 'Go shopping', 'Take a nap', 'Do homework'], answerIndex: 0 },
    ],
  },
  {
    id: 'lost-phone', title: '找不到手机', titleEn: 'The Missing Phone', hsk: 3, topic: 'daily', size: 'medium',
    sentences: [
      L('小美', '糟糕，我的手机找不到了！', 'Zāogāo, wǒ de shǒujī zhǎo bú dào le!', 'Oh no — I can’t find my phone!'),
      L('大海', '别着急，你最后在哪儿用的？', 'Bié zháojí, nǐ zuìhòu zài nǎr yòng de?', 'Don’t panic — where did you last use it?'),
      L('小美', '我记得在饭馆里还用过。', 'Wǒ jìde zài fànguǎn lǐ hái yòng guo.', 'I remember still using it in the restaurant.'),
      L('大海', '那可能放在桌子上忘了拿。', 'Nà kěnéng fàng zài zhuōzi shàng wàng le ná.', 'Then maybe you left it on the table and forgot it.'),
      L('小美', '怎么办？里面有很多重要的东西。', 'Zěnme bàn? Lǐmiàn yǒu hěn duō zhòngyào de dōngxi.', 'What do I do? There’s a lot of important stuff on it.'),
      L('大海', '我用我的手机给你打个电话。', 'Wǒ yòng wǒ de shǒujī gěi nǐ dǎ ge diànhuà.', 'Let me call it with my phone.'),
      L('小美', '好主意！你听，好像在响。', 'Hǎo zhǔyi! Nǐ tīng, hǎoxiàng zài xiǎng.', 'Good idea! Listen — it sounds like it’s ringing.'),
      L('大海', '声音在你的包里。', 'Shēngyīn zài nǐ de bāo lǐ.', 'The sound is coming from your bag.'),
      L('小美', '真的！它一直在我的包里！', 'Zhēn de! Tā yìzhí zài wǒ de bāo lǐ!', 'Really! It was in my bag the whole time!'),
      L('大海', '下次别那么着急了。', 'Xià cì bié nàme zháojí le.', 'Next time, don’t panic so much.'),
      L('小美', '哈哈，谢谢你帮我找到了。', 'Hāhā, xièxie nǐ bāng wǒ zhǎo dào le.', 'Haha — thanks for helping me find it.'),
    ],
    questions: [
      { q: 'Where did Xiaomei last remember using her phone?', options: ['In the restaurant', 'At school', 'On the bus', 'At home'], answerIndex: 0 },
      { q: 'How do they find the phone?', options: ['By calling it', 'By asking a waiter', 'By retracing steps', 'By using an app'], answerIndex: 0 },
      { q: 'Where was the phone all along?', options: ['In her bag', 'On the table', 'In her pocket', 'In the car'], answerIndex: 0 },
    ],
  },
  {
    id: 'spring-festival', title: '过春节', titleEn: 'Spring Festival', hsk: 3, topic: 'festival', size: 'long',
    sentences: [
      L('奶奶', '快过年了，今年你们都回家吗？', 'Kuài guònián le, jīnnián nǐmen dōu huí jiā ma?', 'New Year is almost here — are you all coming home this year?'),
      L('孙子', '回家！我最喜欢和您一起过春节。', 'Huí jiā! Wǒ zuì xǐhuan hé nín yìqǐ guò chūnjié.', 'Yes! I love spending Spring Festival with you most of all.'),
      L('奶奶', '太好了，我已经开始准备了。', 'Tài hǎo le, wǒ yǐjīng kāishǐ zhǔnbèi le.', 'Wonderful — I’ve already started getting ready.'),
      L('孙子', '需要我帮忙买东西吗？', 'Xūyào wǒ bāngmáng mǎi dōngxi ma?', 'Do you need help buying things?'),
      L('奶奶', '需要，我们要包很多饺子。', 'Xūyào, wǒmen yào bāo hěn duō jiǎozi.', 'Yes — we’re going to make a lot of dumplings.'),
      L('孙子', '我最爱吃您包的饺子了。', 'Wǒ zuì ài chī nín bāo de jiǎozi le.', 'I love the dumplings you make most of all.'),
      L('奶奶', '今年家里人多，一定很高兴。', 'Jīnnián jiā lǐ rén duō, yídìng hěn gāoxìng.', 'There are lots of people at home this year — it’ll be a happy one.'),
      L('孙子', '哥哥姐姐也回来吗？', 'Gēge jiějie yě huílái ma?', 'Are my older brother and sister coming back too?'),
      L('奶奶', '都回来，还有你的弟弟妹妹。', 'Dōu huílái, hái yǒu nǐ de dìdi mèimei.', 'Everyone’s coming back, including your little brother and sister.'),
      L('孙子', '我们晚上一起看电视、说话，多好啊。', 'Wǒmen wǎnshang yìqǐ kàn diànshì, shuōhuà, duō hǎo a.', 'We’ll watch TV and chat together in the evening — how nice.'),
      L('奶奶', '对了，别忘了跟大家说新年好。', 'Duì le, bié wàng le gēn dàjiā shuō xīnnián hǎo.', 'By the way, don’t forget to wish everyone a happy new year.'),
      L('孙子', '我记得，孩子们还能拿到钱呢。', 'Wǒ jìde, háizimen hái néng ná dào qián ne.', 'I remember — and the kids get money too.'),
      L('奶奶', '哈哈，是啊，这是我们的老习惯。', 'Hāhā, shì a, zhè shì wǒmen de lǎo xíguàn.', 'Haha — yes, it’s an old custom of ours.'),
      L('孙子', '奶奶，我真希望天天都像过年一样。', 'Nǎinai, wǒ zhēn xīwàng tiāntiān dōu xiàng guònián yíyàng.', 'Grandma, I really wish every day could be like New Year.'),
      L('奶奶', '只要一家人在一起，每天都是好日子。', 'Zhǐyào yì jiā rén zài yìqǐ, měi tiān dōu shì hǎo rìzi.', 'As long as the family is together, every day is a good day.'),
    ],
    questions: [
      { q: 'What food do they plan to make together?', options: ['Dumplings', 'Noodles', 'Cake', 'Fish'], answerIndex: 0 },
      { q: 'What does Grandma remind him not to forget?', options: ['To wish elders a happy new year', 'To buy fireworks', 'To clean the house', 'To call his friends'], answerIndex: 0 },
      { q: 'What does Grandma say makes every day a good day?', options: ['Being together as a family', 'Having lots of money', 'Eating well', 'Staying home'], answerIndex: 0 },
    ],
  },
];

// Validate everything first.
let bad = 0;
const report = [];
for (const s of NEW) {
  const r = analyze(s);
  const lines = s.sentences.length;
  const tagOk = r.maxHsk <= s.hsk;
  if (r.unknown.length) bad++;
  report.push(`${r.unknown.length ? '✗' : tagOk ? '✓' : '!'} ${s.id.padEnd(16)} HSK${s.hsk} ${String(lines).padStart(2)}L ${String(r.uniqueWords).padStart(3)}w maxHSK=${r.maxHsk}` +
    (r.unknown.length ? `  OOV: ${r.unknown.join(' ')}` : '') +
    (!tagOk && !r.unknown.length ? `  (uses HSK${r.maxHsk} — bump tag)` : ''));
}
console.log(report.join('\n'));
if (bad) { console.error(`\nABORT: ${bad} tale(s) have out-of-vocab characters. Nothing written.`); process.exit(1); }

const existing = new Set(stories.map(s => s.id));
const toAdd = NEW.filter(s => !existing.has(s.id)).map(s => ({ ...s, newWords: [], sceneImage: `/tales/${s.id}.webp` }));
for (const s of toAdd) stories.push(s);
writeFileSync(path, JSON.stringify(stories, null, 2) + '\n');
console.log(`\nAdded ${toAdd.length} tales. Total stories: ${stories.length}`);
