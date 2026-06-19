// One-off: example sentences for the conversational words added to the core
// vocabulary in add-conversational-vocab.cjs. Idempotent — only adds keys that
// aren't already present. Run: node scripts/add-conversational-sentences.cjs
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'src', 'example-sentences.json');

const s = (zh, py, en, spanish) => ({ zh, py, en, spanish });

const NEW = {
  聊天: [
    s('我喜欢和朋友聊天。', 'Wǒ xǐhuan hé péngyou liáotiān.', 'I like chatting with friends.', 'Me gusta charlar con amigos.'),
    s('我们聊天聊了很久。', 'Wǒmen liáotiān liáo le hěn jiǔ.', 'We chatted for a long time.', 'Charlamos durante mucho tiempo.'),
  ],
  好玩: [
    s('这个游戏很好玩。', 'Zhège yóuxì hěn hǎowán.', 'This game is fun.', 'Este juego es divertido.'),
    s('北京有很多好玩的地方。', 'Běijīng yǒu hěn duō hǎowán de dìfang.', 'Beijing has lots of fun places.', 'Pekín tiene muchos lugares divertidos.'),
  ],
  火锅: [
    s('我们晚上去吃火锅吧。', 'Wǒmen wǎnshang qù chī huǒguō ba.', "Let's go eat hot pot tonight.", 'Vamos a comer olla caliente esta noche.'),
    s('我最喜欢吃火锅。', 'Wǒ zuì xǐhuan chī huǒguō.', 'I love eating hot pot the most.', 'Lo que más me gusta es la olla caliente.'),
  ],
  茶馆: [
    s('她在茶馆工作。', 'Tā zài cháguǎn gōngzuò.', 'She works at a tea house.', 'Ella trabaja en una casa de té.'),
    s('这家茶馆的茶很好喝。', 'Zhè jiā cháguǎn de chá hěn hǎohē.', "This tea house's tea is delicious.", 'El té de esta casa de té está muy rico.'),
  ],
  逛: [
    s('我们去公园逛逛。', 'Wǒmen qù gōngyuán guàngguang.', "Let's go for a stroll in the park.", 'Vamos a pasear por el parque.'),
    s('周末我喜欢逛书店。', 'Zhōumò wǒ xǐhuan guàng shūdiàn.', 'On weekends I like to browse bookstores.', 'Los fines de semana me gusta recorrer librerías.'),
  ],
  逛街: [
    s('我和妈妈一起去逛街。', 'Wǒ hé māma yìqǐ qù guàngjiē.', 'I go shopping with my mom.', 'Voy de compras con mi mamá.'),
    s('你周末想去逛街吗？', 'Nǐ zhōumò xiǎng qù guàngjiē ma?', 'Do you want to go shopping this weekend?', '¿Quieres ir de compras este fin de semana?'),
  ],
  视频: [
    s('我们看个视频吧。', 'Wǒmen kàn ge shìpín ba.', "Let's watch a video.", 'Veamos un vídeo.'),
    s('他给我发了一个视频。', 'Tā gěi wǒ fā le yí ge shìpín.', 'He sent me a video.', 'Me envió un vídeo.'),
  ],
  寒假: [
    s('寒假我要回家。', 'Hánjià wǒ yào huíjiā.', "I'm going home during winter vacation.", 'En las vacaciones de invierno volveré a casa.'),
    s('你寒假打算做什么？', 'Nǐ hánjià dǎsuàn zuò shénme?', 'What do you plan to do over winter break?', '¿Qué planeas hacer en las vacaciones de invierno?'),
  ],
  暑假: [
    s('暑假我想去旅游。', 'Shǔjià wǒ xiǎng qù lǚyóu.', 'I want to travel during summer vacation.', 'Quiero viajar en las vacaciones de verano.'),
    s('暑假有两个月。', 'Shǔjià yǒu liǎng ge yuè.', 'Summer vacation is two months long.', 'Las vacaciones de verano duran dos meses.'),
  ],
  辣: [
    s('这个菜太辣了。', 'Zhège cài tài là le.', 'This dish is too spicy.', 'Este plato es demasiado picante.'),
    s('我喜欢吃辣的。', 'Wǒ xǐhuan chī là de.', 'I like eating spicy food.', 'Me gusta la comida picante.'),
  ],
  酸: [
    s('这个苹果有点儿酸。', 'Zhège píngguǒ yǒudiǎnr suān.', 'This apple is a bit sour.', 'Esta manzana está un poco agria.'),
    s('我不太喜欢酸的。', 'Wǒ bú tài xǐhuan suān de.', "I don't really like sour things.", 'No me gustan mucho las cosas agrias.'),
  ],
  咸: [
    s('这个菜太咸了。', 'Zhège cài tài xián le.', 'This dish is too salty.', 'Este plato está demasiado salado.'),
    s('你觉得咸不咸？', 'Nǐ juéde xián bu xián?', 'Do you think it tastes salty?', '¿Te parece que está salado?'),
  ],
  饮料: [
    s('你想喝什么饮料？', 'Nǐ xiǎng hē shénme yǐnliào?', 'What drink would you like?', '¿Qué bebida quieres?'),
    s('这种饮料很甜。', 'Zhè zhǒng yǐnliào hěn tián.', 'This kind of drink is very sweet.', 'Este tipo de bebida es muy dulce.'),
  ],
  蛋糕: [
    s('这个蛋糕真好吃。', 'Zhège dàngāo zhēn hǎochī.', 'This cake is really delicious.', 'Este pastel está muy rico.'),
    s('我给你买了一个蛋糕。', 'Wǒ gěi nǐ mǎi le yí ge dàngāo.', 'I bought you a cake.', 'Te compré un pastel.'),
  ],
  蔬菜: [
    s('多吃蔬菜对身体好。', 'Duō chī shūcài duì shēntǐ hǎo.', 'Eating more vegetables is good for your health.', 'Comer más verduras es bueno para la salud.'),
    s('我每天都吃蔬菜。', 'Wǒ měitiān dōu chī shūcài.', 'I eat vegetables every day.', 'Como verduras todos los días.'),
  ],
  西瓜: [
    s('夏天我喜欢吃西瓜。', 'Xiàtiān wǒ xǐhuan chī xīguā.', 'In summer I like to eat watermelon.', 'En verano me gusta comer sandía.'),
    s('这个西瓜很甜。', 'Zhège xīguā hěn tián.', 'This watermelon is very sweet.', 'Esta sandía es muy dulce.'),
  ],
  厉害: [
    s('你的中文真厉害！', 'Nǐ de Zhōngwén zhēn lìhai!', 'Your Chinese is really impressive!', '¡Tu chino es impresionante!'),
    s('他踢足球很厉害。', 'Tā tī zúqiú hěn lìhai.', "He's really good at soccer.", 'Es muy bueno jugando al fútbol.'),
  ],
  无聊: [
    s('今天太无聊了。', 'Jīntiān tài wúliáo le.', 'Today is so boring.', 'Hoy es muy aburrido.'),
    s('没事做的时候我很无聊。', 'Méi shì zuò de shíhou wǒ hěn wúliáo.', 'When I have nothing to do I get bored.', 'Cuando no tengo nada que hacer me aburro.'),
  ],
  激动: [
    s('他听到这个消息很激动。', 'Tā tīng dào zhège xiāoxi hěn jīdòng.', 'He was excited to hear the news.', 'Se emocionó al oír la noticia.'),
    s('别太激动。', 'Bié tài jīdòng.', "Don't get too excited.", 'No te emociones demasiado.'),
  ],
};

const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const added = [];
for (const [k, v] of Object.entries(NEW)) {
  if (data[k]) { console.log('skip (exists):', k); continue; }
  data[k] = v;
  added.push(k);
}
fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n');
console.log('added sentences for', added.length, 'words:', added.join(' '));
