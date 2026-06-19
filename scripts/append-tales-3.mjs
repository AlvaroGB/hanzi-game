// Batch 3 of the tales expansion. Priority this round: HSK1 medium/long tales
// (free users only had HSK1 shorts) + more long tales, keeping setting variety.
// Embedded validator: aborts (writes nothing) on any out-of-vocab char, and
// prints each tale's computed maxHSK so HSK1-only tales can be confirmed.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const path = join(root, 'src/stories.json');
const stories = JSON.parse(readFileSync(path, 'utf8'));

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
    id: 'call-home', title: '给妈妈打电话', titleEn: 'A Call Home', hsk: 1, topic: 'family', size: 'medium',
    sentences: [
      L('女儿', '妈妈，是我。你好吗？', 'Māma, shì wǒ. Nǐ hǎo ma?', 'Mom, it’s me. How are you?'),
      L('妈妈', '我很好。你今天忙不忙？', 'Wǒ hěn hǎo. Nǐ jīntiān máng bu máng?', 'I’m well. Are you busy today?'),
      L('女儿', '有一点儿忙，工作很多。', 'Yǒu yìdiǎnr máng, gōngzuò hěn duō.', 'A little busy — lots of work.'),
      L('妈妈', '要记得吃饭，别太累了。', 'Yào jìde chīfàn, bié tài lèi le.', 'Remember to eat — don’t get too tired.'),
      L('女儿', '我知道。爸爸在家吗？', 'Wǒ zhīdào. Bàba zài jiā ma?', 'I know. Is Dad home?'),
      L('妈妈', '他在家，正在看电视呢。', 'Tā zài jiā, zhèngzài kàn diànshì ne.', 'He’s home, watching TV.'),
      L('女儿', '这个星期天我想回家看你们。', 'Zhège xīngqītiān wǒ xiǎng huí jiā kàn nǐmen.', 'I’d like to come home and see you this Sunday.'),
      L('妈妈', '太好了！你想吃什么？我做给你。', 'Tài hǎo le! Nǐ xiǎng chī shénme? Wǒ zuò gěi nǐ.', 'Wonderful! What would you like to eat? I’ll make it for you.'),
      L('女儿', '我想吃你做的菜。', 'Wǒ xiǎng chī nǐ zuò de cài.', 'I want to eat the food you cook.'),
      L('妈妈', '好，你几点到家？', 'Hǎo, nǐ jǐ diǎn dào jiā?', 'Okay — what time will you get here?'),
      L('女儿', '中午十二点。', 'Zhōngwǔ shí’èr diǎn.', 'Noon, twelve o’clock.'),
      L('妈妈', '好，我在家等你。', 'Hǎo, wǒ zài jiā děng nǐ.', 'Good — I’ll wait for you at home.'),
      L('女儿', '谢谢妈妈，再见！', 'Xièxie māma, zàijiàn!', 'Thanks, Mom — bye!'),
    ],
    questions: [
      { q: 'Why is the daughter a little busy?', options: ['She has a lot of work', 'She is sick', 'She is traveling', 'She is studying'], answerIndex: 0 },
      { q: 'What is Dad doing?', options: ['Watching TV', 'Cooking', 'Sleeping', 'Reading'], answerIndex: 0 },
      { q: 'When will she come home?', options: ['Sunday at noon', 'Saturday morning', 'Tonight', 'Next month'], answerIndex: 0 },
    ],
  },
  {
    id: 'weekend-home', title: '周末做什么', titleEn: 'What to Do on the Weekend', hsk: 1, topic: 'family', size: 'medium',
    sentences: [
      L('儿子', '爸爸，今天是星期六，我们做什么？', 'Bàba, jīntiān shì xīngqīliù, wǒmen zuò shénme?', 'Dad, it’s Saturday — what should we do?'),
      L('爸爸', '你想去哪儿？', 'Nǐ xiǎng qù nǎr?', 'Where do you want to go?'),
      L('儿子', '我想去商店买东西。', 'Wǒ xiǎng qù shāngdiàn mǎi dōngxi.', 'I want to go to the store and buy things.'),
      L('爸爸', '好，我们先去商店，再去吃饭。', 'Hǎo, wǒmen xiān qù shāngdiàn, zài qù chīfàn.', 'Okay — we’ll go to the store first, then eat.'),
      L('儿子', '妈妈也去吗？', 'Māma yě qù ma?', 'Is Mom coming too?'),
      L('爸爸', '她在家看书，不想出去。', 'Tā zài jiā kàn shū, bù xiǎng chūqù.', 'She’s reading at home — she doesn’t want to go out.'),
      L('儿子', '那姐姐呢？', 'Nà jiějie ne?', 'What about my sister?'),
      L('爸爸', '姐姐正在睡觉。', 'Jiějie zhèngzài shuìjiào.', 'Your sister is sleeping.'),
      L('儿子', '好吧，我们两个一起去。', 'Hǎo ba, wǒmen liǎng ge yìqǐ qù.', 'Okay, the two of us will go together then.'),
      L('爸爸', '你想买什么？', 'Nǐ xiǎng mǎi shénme?', 'What do you want to buy?'),
      L('儿子', '我想买一本书和一些水果。', 'Wǒ xiǎng mǎi yì běn shū hé yìxiē shuǐguǒ.', 'I want to buy a book and some fruit.'),
      L('爸爸', '好，天气很好，我们走路去吧。', 'Hǎo, tiānqì hěn hǎo, wǒmen zǒulù qù ba.', 'Sure — the weather’s nice, let’s walk there.'),
      L('儿子', '太好了！我很高兴。', 'Tài hǎo le! Wǒ hěn gāoxìng.', 'Great! I’m so happy.'),
    ],
    questions: [
      { q: 'Where do they decide to go first?', options: ['The store', 'A restaurant', 'The park', 'School'], answerIndex: 0 },
      { q: 'Why isn’t Mom coming?', options: ['She’s reading at home', 'She’s at work', 'She’s sick', 'She’s shopping'], answerIndex: 0 },
      { q: 'How will they get there?', options: ['Walking', 'By car', 'By bus', 'By train'], answerIndex: 0 },
    ],
  },
  {
    id: 'school-day', title: '在学校', titleEn: 'A Day at School', hsk: 1, topic: 'friends', size: 'long',
    sentences: [
      L('小红', '早上好！你今天很早！', 'Zǎoshang hǎo! Nǐ jīntiān hěn zǎo!', 'Good morning! You’re early today!'),
      L('大山', '早！我七点半就到学校了。', 'Zǎo! Wǒ qī diǎn bàn jiù dào xuéxiào le.', 'Morning! I got to school at seven thirty.'),
      L('小红', '你吃早饭了吗？', 'Nǐ chī zǎofàn le ma?', 'Did you have breakfast?'),
      L('大山', '吃了，在家吃的。你呢？', 'Chī le, zài jiā chī de. Nǐ ne?', 'I did, at home. And you?'),
      L('小红', '我也吃了。今天的课多吗？', 'Wǒ yě chī le. Jīntiān de kè duō ma?', 'Me too. Do we have a lot of classes today?'),
      L('大山', '上午多，下午少。', 'Shàngwǔ duō, xiàwǔ shǎo.', 'A lot in the morning, fewer in the afternoon.'),
      L('小红', '上午我们学什么？', 'Shàngwǔ wǒmen xué shénme?', 'What do we study this morning?'),
      L('大山', '先学汉语，再学唱歌。', 'Xiān xué Hànyǔ, zài xué chànggē.', 'First Chinese, then singing.'),
      L('小红', '我喜欢唱歌！老师好不好？', 'Wǒ xǐhuan chànggē! Lǎoshī hǎo bu hǎo?', 'I love singing! Is the teacher nice?'),
      L('大山', '老师很好，也很认真。', 'Lǎoshī hěn hǎo, yě hěn rènzhēn.', 'The teacher is kind and very serious.'),
      L('小红', '我们几点上课？', 'Wǒmen jǐ diǎn shàngkè?', 'What time does class start?'),
      L('大山', '八点。快走吧，要上课了。', 'Bā diǎn. Kuài zǒu ba, yào shàngkè le.', 'Eight o’clock. Let’s hurry — class is about to start.'),
      L('小红', '中午你想吃什么？', 'Zhōngwǔ nǐ xiǎng chī shénme?', 'What do you want to eat at noon?'),
      L('大山', '我想吃米饭和菜。', 'Wǒ xiǎng chī mǐfàn hé cài.', 'I want rice and vegetables.'),
      L('小红', '下午下课了，你做什么？', 'Xiàwǔ xiàkè le, nǐ zuò shénme?', 'After class this afternoon, what will you do?'),
      L('大山', '我想去打球。你去吗？', 'Wǒ xiǎng qù dǎqiú. Nǐ qù ma?', 'I want to go play ball. Are you coming?'),
      L('小红', '我不去，我要回家，妈妈在家等我。', 'Wǒ bú qù, wǒ yào huí jiā, māma zài jiā děng wǒ.', 'I can’t — I have to go home, my mom is waiting for me.'),
      L('大山', '好。那我们明天见！', 'Hǎo. Nà wǒmen míngtiān jiàn!', 'Okay. See you tomorrow then!'),
      L('小红', '明天见！上课了，快走。', 'Míngtiān jiàn! Shàngkè le, kuài zǒu.', 'See you tomorrow! Class is starting — let’s go.'),
    ],
    questions: [
      { q: 'What time did Dashan get to school?', options: ['Seven thirty', 'Eight o’clock', 'Nine o’clock', 'Noon'], answerIndex: 0 },
      { q: 'What does Xiaohong love?', options: ['Singing', 'Playing ball', 'Reading', 'Drawing'], answerIndex: 0 },
      { q: 'Why won’t Xiaohong play ball after class?', options: ['Her mom is waiting at home', 'She is tired', 'She has homework', 'She is sick'], answerIndex: 0 },
    ],
  },
  {
    id: 'first-flight', title: '第一次坐飞机', titleEn: 'First Flight', hsk: 3, topic: 'travel', size: 'long',
    sentences: [
      L('儿子', '妈妈，我们快到机场了吗？', 'Māma, wǒmen kuài dào jīchǎng le ma?', 'Mom, are we almost at the airport?'),
      L('妈妈', '快到了。这是你第一次坐飞机，高兴吗？', 'Kuài dào le. Zhè shì nǐ dì-yī cì zuò fēijī, gāoxìng ma?', 'Almost. This is your first time flying — are you excited?'),
      L('儿子', '高兴，可是我有一点儿紧张。', 'Gāoxìng, kěshì wǒ yǒu yìdiǎnr jǐnzhāng.', 'I am, but I’m a little nervous.'),
      L('妈妈', '别紧张，坐飞机很安全。', 'Bié jǐnzhāng, zuò fēijī hěn ānquán.', 'Don’t be nervous — flying is very safe.'),
      L('儿子', '我们的飞机几点起飞？', 'Wǒmen de fēijī jǐ diǎn qǐfēi?', 'What time does our plane take off?'),
      L('妈妈', '上午十点。我们还有时间。', 'Shàngwǔ shí diǎn. Wǒmen hái yǒu shíjiān.', 'Ten in the morning. We still have time.'),
      L('儿子', '到了机场要先做什么？', 'Dào le jīchǎng yào xiān zuò shénme?', 'What do we do first at the airport?'),
      L('妈妈', '先看看我们的机票，再找座位。', 'Xiān kànkan wǒmen de jīpiào, zài zhǎo zuòwèi.', 'First check our tickets, then find our seats.'),
      L('儿子', '我的行李太重了。', 'Wǒ de xíngli tài zhòng le.', 'My luggage is too heavy.'),
      L('妈妈', '没关系，我来帮你。', 'Méi guānxi, wǒ lái bāng nǐ.', 'No problem — let me help you.'),
      L('儿子', '飞机上能吃东西吗？', 'Fēijī shàng néng chī dōngxi ma?', 'Can we eat on the plane?'),
      L('妈妈', '能，他们会给我们饭和水。', 'Néng, tāmen huì gěi wǒmen fàn hé shuǐ.', 'Yes — they’ll give us food and water.'),
      L('儿子', '我想坐在外面，能看见云。', 'Wǒ xiǎng zuò zài wàimiàn, néng kànjiàn yún.', 'I want to sit by the outside so I can see the clouds.'),
      L('妈妈', '好，你坐那儿，我坐你旁边。', 'Hǎo, nǐ zuò nàr, wǒ zuò nǐ pángbiān.', 'Okay — you sit there, I’ll sit next to you.'),
      L('儿子', '飞机飞得高不高？', 'Fēijī fēi de gāo bu gāo?', 'Does the plane fly high?'),
      L('妈妈', '很高，比山还高。', 'Hěn gāo, bǐ shān hái gāo.', 'Very high — higher than the mountains.'),
      L('儿子', '那我们能看见很多东西。', 'Nà wǒmen néng kànjiàn hěn duō dōngxi.', 'Then we’ll be able to see lots of things.'),
      L('妈妈', '对，你看，飞机来了。', 'Duì, nǐ kàn, fēijī lái le.', 'Right — look, the plane is here.'),
      L('儿子', '我们快上去吧！', 'Wǒmen kuài shàngqù ba!', 'Let’s get on quickly!'),
      L('妈妈', '等一下，先准备好你的票。', 'Děng yíxià, xiān zhǔnbèi hǎo nǐ de piào.', 'Wait a moment — get your ticket ready first.'),
    ],
    questions: [
      { q: 'How does the boy feel about his first flight?', options: ['Excited but a little nervous', 'Bored', 'Angry', 'Sleepy'], answerIndex: 0 },
      { q: 'What does Mom say they do first at the airport?', options: ['Check tickets and find seats', 'Buy food', 'Call a taxi', 'Take photos'], answerIndex: 0 },
      { q: 'Why does the boy want to sit by the outside?', options: ['To see the clouds', 'To sleep', 'To be near the door', 'To talk to the pilot'], answerIndex: 0 },
    ],
  },
];

let bad = 0;
const report = [];
for (const s of NEW) {
  const r = analyze(s);
  const tagOk = r.maxHsk <= s.hsk;
  if (r.unknown.length) bad++;
  report.push(`${r.unknown.length ? '✗' : tagOk ? '✓' : '!'} ${s.id.padEnd(16)} HSK${s.hsk} ${String(s.sentences.length).padStart(2)}L ${String(r.uniqueWords).padStart(3)}w maxHSK=${r.maxHsk}` +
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
