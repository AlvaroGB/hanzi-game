import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const vocabPath = path.join(root, 'src', 'hsk-vocabulary.json');
const examplesPath = path.join(root, 'src', 'example-sentences.json');
const cachePath = path.join(root, 'scripts', '.cache', 'spanish-machine-translations.json');

const WORD_OVERRIDES = {
  '会_can': 'saber',
  '会_will': 'probablemente',
  '会_meet': 'reunión',
  '打_hit': 'golpear',
  '打_play': 'jugar',
  '打_make': 'llamar',
  '要_want': 'querer',
  '要_will': 'ir a',
  '对_correct': 'correcto',
  '对_toward': 'hacia',
  '想_think': 'querer',
  '想_miss': 'echar de menos',
  '差_poor': 'malo',
  '教_religion': 'religión',
  '重_again': 'de nuevo',
  '少_young': 'joven',
  '着_touch': 'tocar',
  '爱_like_to': 'soler',
  '正_upright': 'recto',
  '白_in_vain': 'en vano',
  '好_easy_to': 'fácil de',
  '老_always': 'siempre',
  '关_about': 'sobre',
  '练习_practice_v': 'practicar',
  '练习_exercise': 'ejercicio',
  '感觉_feel': 'notar',
  '感觉_feeling': 'sensación',
  '习惯_habit': 'hábito',
  '习惯_accustomed': 'acostumbrado',
  '工作_do': 'trabajar',
  '工作_job': 'trabajo',
  '学习_study_v': 'estudiar',
  '学习_studies': 'estudios',
  '能_can': 'poder',
  '能_energy': 'energía',
  '病_illness': 'enfermedad',
  '病_ill': 'enfermo',
  '回答_answer_v': 'responder',
  '回答_answer_n': 'respuesta',
  '介绍_introduce': 'presentar',
  '介绍_introduction': 'presentación',
  '准备_prepare': 'preparar',
  '准备_preparation': 'preparación',
  '考试_take_exam': 'examinarse',
  '考试_exam': 'examen',
  '回_time': 'vez',
  '回_return': 'volver',
  '请_invite': 'invitar',
  '差': 'faltar',
  '这边': 'este lado',
  '北边': 'lado norte',
  '南边': 'lado sur',
  '东边': 'lado este',
  '西边': 'lado oeste',
  '我': 'yo',
  '他': 'él',
  '你们': 'ustedes',
  '什么': 'qué',
  '谁': 'quién',
  '哪儿': 'dónde',
  '哪里': 'dónde',
  '哪些': 'cuáles',
  '哪': 'qué',
  '老师': 'profesor',
  '球': 'pelota',
  '到_arrive': 'llegar',
  '休息_rest_v': 'descansar',
  '睡觉': 'dormir',
  '下雨': 'llover',
  '北京': 'Pekín',
  '班': 'clase [grupo]',
  '课程': 'curso',
  '字': 'carácter',
  '饭店': 'restaurante',
  '饭馆': 'restaurante',
  '饭': 'comida',
  '车站': 'estación',
  '站': 'estación',
  '票': 'billete',
  '门票': 'entrada',
  '地点': 'lugar',
  '地方': 'lugar',
  '例子': 'ejemplo',
  '这样': 'así',
  '表示_expression': 'expresión',
  '讨论_discussion': 'discusión',
  '结果_result': 'resultado',
  '只': 'solo',
  '只_mw': 'clasificador: animales',
  '米': 'metro',
  '面_mw': 'clasificador: superficies planas',
  '面_noodles': 'fideos',
  '天气': 'tiempo',
  '入口': 'entrada',
  '出口_exit': 'salida',
  '出口_export': 'exportación',
  '名称': 'nombre',
  '名字': 'nombre',
  '本子': 'cuaderno',
  '课本': 'libro de texto',
  '课': 'clase',
  '机场': 'aeropuerto',
  '图书馆': 'biblioteca',
  '方向': 'dirección',
  '方法': 'método',
  '地球': 'Tierra',
  '信号': 'señal',
  '活动_activity': 'actividad',
  '办法': 'manera',
  '网站': 'sitio web',
  '大小': 'tamaño',
  '大门': 'puerta principal',
  '分数': 'nota',
  '笔': 'bolígrafo',
  '名单': 'lista',
  '街': 'calle',
  '服务': 'servicio',
  '卡': 'tarjeta',
  '通知': 'aviso',
  '坏处': 'desventaja',
  '好处': 'ventaja',
  '科': 'materia',
  '球队': 'equipo',
  '菜单': 'menú',
  '交通': 'transporte',
  '短信': 'mensaje',
  '报纸': 'periódico',
  '角度': 'ángulo',
  '题': 'pregunta',
  '成绩': 'nota',
  '校园': 'campus',
  '目的': 'objetivo',
  '段': 'tramo',
  '级': 'nivel',
  '道理': 'razón',
  '特点': 'rasgo',
  '样子': 'aspecto',
  '公平': 'justo',
  '份': 'porción',
  '班长': 'delegado',
  '节目': 'programa',
  '计划': 'plan',
  '要求': 'requisito',
  '酒店': 'hotel',
  '打算': 'planear',
  '层': 'piso',
  '名': 'nombre',
  '队': 'equipo',
  '道': 'camino',
  '星期日': 'domingo',
  '星期天': 'domingo',
  '新年': 'año nuevo',
  '中国': 'China',
  '中文': 'chino',
  '汉语': 'chino',
  '英语': 'inglés',
  '西医': 'medicina occidental',
  '中医': 'medicina china',
  '节日': 'festividad',
  '春季节': 'Festival de Primavera',
};

const SENTENCE_OVERRIDES = {
  '车站在北边。': 'La estación está en el lado norte.',
  '北边的天气比较冷。': 'El tiempo en el norte es más frío.',
  '我认得这个地方，来过。': 'Reconozco este lugar. Ya he estado aquí antes.',
  '你的书在桌子上，我刚才看到了。': 'Tu libro está sobre la mesa. Lo acabo de ver.',
  '你累了，休息一下吧。': 'Estás cansado. Descansa un poco.',
  '你动作太慢了，我们要迟到了。': 'Te mueves demasiado despacio. Vamos a llegar tarde.',
  '这条路不好行，小心点。': 'Es difícil caminar por este camino. Ten cuidado.',
  '我们今天出行，要早点出发。': 'Hoy viajamos. Tenemos que salir temprano.',
  '他看起来很病，脸色很差。': 'Parece muy enfermo. Tiene mala cara.',
  '今天太晚了，我不能去你家了。': 'Hoy es demasiado tarde. No puedo ir a tu casa.',
  '冬天空气很干，要多喝水。': 'El aire en invierno es muy seco. Hay que beber más agua.',
  '他借了钱一直不还，我很生气。': 'Pidió dinero prestado y todavía no lo devuelve. Estoy muy enfadado.',
  '坐了一天了，出去活动一下对身体好。': 'Has estado sentado todo el día. Salir a moverte un poco es bueno para el cuerpo.',
  '他的知识面很广，可以说是样样精通。': 'Sus conocimientos son muy amplios. Se puede decir que domina de todo.',
  '这个数太大了，我算不出来。': 'Este número es demasiado grande. No consigo calcularlo.',
  '他没带伞，结果淋了一身雨。': 'No llevó paraguas. Como resultado, se empapó.',
  '她复习了整整一个月，结果考了全班第一。': 'Repasó durante un mes entero. Como resultado, sacó la mejor nota de la clase.',
  '别相信他，他说的全是假话。': 'No le creas. Todo lo que dice es mentira.',
  '停车场已经满了，找不到车位了。': 'El aparcamiento ya está lleno. No queda ningún sitio.',
  '外面在下雨，你就留在这里吃晚饭吧。': 'Está lloviendo fuera. Quédate aquí a cenar.',
  '你不要死记硬背，要理解意思。': 'No memorices sin entender. Tienes que comprender el significado.',
  '冰箱里空空的，我们去买点东西吧。': 'La nevera está vacía. Vamos a comprar algo.',
  '商店里有很多种面包，你想要哪种？': 'Hay muchos tipos de pan en la tienda. ¿Cuál quieres?',
  '雪已经开始化了，春天快来了。': 'La nieve ya ha empezado a derretirse. La primavera está por llegar.',
  '学习中文的时候，声调很重要，每个字都有自己的调。': 'Al estudiar chino, los tonos son muy importantes. Cada carácter tiene su propio tono.',
  '去不去旅行由天气决定，我们再看看吧。': 'Que viajemos o no depende del tiempo. Vamos viendo.',
  '把住栏杆，别摔倒。': 'Agárrate a la barandilla. No te caigas.',
  '断了的筷子不能用了，换一双吧。': 'Los palillos rotos ya no sirven. Cambiémoslos.',
  '请随我来，我带你去会议室。': 'Por favor, sígueme. Te llevo a la sala de reuniones.',
  '这些书你可以随意翻看，不用客气。': 'Puedes hojear estos libros libremente. No te cortes.',
  '人类的创造力是无穷的，每个时代都有新的创造。': 'La creatividad humana es infinita. Cada época trae nuevas creaciones.',
  '我很喜欢这款手机的设计，简洁又大方。': 'Me gusta mucho el diseño de este móvil. Es sencillo y elegante.',
  '他爱迟到，大家都习惯了。': 'Suele llegar tarde. Todo el mundo ya está acostumbrado.',
  '如果你现在没空也没事，我们明天再谈。': 'Si ahora no tienes tiempo, no pasa nada. Hablamos mañana.',
  '你刚才脸色突然变了，怎么了？': 'Te ha cambiado la cara de repente. ¿Qué pasa?',
  '嘿，别一个人走那么快，等等我。': 'Oye, no vayas tan rápido tú solo. Espérame.',
  '别担心啦，事情已经解决了。': 'No te preocupes. El asunto ya está resuelto.',
  '他第一次上台就这么稳，真的很棒。': 'Es la primera vez que sube al escenario y ya está así de seguro. Es impresionante.',
  '他并不讨厌这个人，只是不太喜欢跟他说话。': 'No odia a esa persona. Simplemente no le gusta mucho hablar con ella.',
  '你别太怪他，毕竟这是他第一次一个人负责这么大的项目。': 'No lo culpes demasiado. Al fin y al cabo, es la primera vez que lleva solo un proyecto tan grande.',
  '这部分我已经说完了，至于细节，等会儿再慢慢解释。': 'Esta parte ya la he terminado. En cuanto a los detalles, luego los explico con calma.',
  '这份工作工资不错，此外，离家也很近。': 'Este trabajo paga bien. Además, está muy cerca de casa.',
  '我不累，相反，我很精神。': 'No estoy cansado. Al contrario, me siento con energía.',
  '大家原以为他会拒绝，相反，他马上就答应了。': 'Todos pensaban que se negaría. Al contrario, aceptó enseguida.',
  '我们不能只凭感觉做决定，还是得先看数据。': 'No podemos decidir solo por sensaciones. Primero hay que mirar los datos.',
  '这道题没有标准答案，重点是你怎么说明自己的想法。': 'Esta pregunta no tiene una respuesta única. Lo importante es cómo explicas tu idea.',
};

const BATCH_SIZE = 24;
const REQUEST_DELAY_MS = 120;
const ENTRY_PREFIX = 'ZZZSEP';
const ENTRY_BREAK = 'ZZZBREAKZZZ';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const readJson = async (targetPath) => JSON.parse(await fs.readFile(targetPath, 'utf8'));
const writeJson = async (targetPath, value) => fs.writeFile(targetPath, `${JSON.stringify(value, null, 2)}\n`);

const normalizeTranslation = (translated, source) => {
  let value = String(translated || '').trim();
  if (!value) return value;
  value = value.replace(/\s+/g, ' ');
  value = value.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  value = value.replace(/\(([^)]+)\)/g, '[$1]');
  value = value.replace(/\s+([.,;:!?])/g, '$1');
  value = value.replace(/\s*ZZZSEP\d+ZZZ/g, '');
  value = value.replace(/ZZZSEP\d+/g, '');
  value = value.replace(/\s*ZZZBREAKZZZ/g, '');
  if (source.startsWith('to ') && value.startsWith('para ')) value = value.slice(5).trim();
  if (source.startsWith('to ') && value.startsWith('a ')) value = value.slice(2).trim();
  value = value.replace(/^el hecho de /i, '');
  return value;
};

const preserveCase = new Set(['Pekín', 'China', 'Tierra']);

const toSentenceCaseSpanish = (value) => {
  if (!value || preserveCase.has(value)) return value;
  return value.charAt(0).toLowerCase() + value.slice(1);
};

const refineWordTranslation = (entry, translated) => {
  let value = normalizeTranslation(translated, entry.english || '');
  if (!value) return value;
  value = value.replace(/^MW:\s*/i, 'clasificador: ');
  value = value.replace(/^palabra de medida\s*/i, 'clasificador ');
  value = value.replace(/^clasificador\s+\[/i, 'clasificador: [');
  value = value.replace(/\s+de$/i, '');
  value = value.replace(/^a le gusta esto$/i, 'así');
  value = value.replace(/^ubicación$/i, 'lugar');
  value = value.replace(/^medidor$/i, 'metro');
  value = value.replace(/^solo$/i, 'solo');
  value = value.replace(/\s{2,}/g, ' ').trim();
  return toSentenceCaseSpanish(value);
};

const refineSentenceTranslation = (sentence) => {
  let value = normalizeTranslation(sentence, '');
  if (!value) return value;
  value = value.replace(/\s*;\s*/g, '. ');
  value = value.replace(/\.\s*\./g, '.');
  value = value.replace(/\s{2,}/g, ' ').trim();
  if (!/[.!?…]$/.test(value)) value += '.';
  return value.charAt(0).toUpperCase() + value.slice(1);
};

const extractTranslatedText = (payload) => {
  if (!Array.isArray(payload?.[0])) return '';
  return payload[0].map((part) => part?.[0] || '').join('');
};

const translateBatch = async (texts, cache, label) => {
  const pending = texts.filter((text) => !cache[text]);
  if (pending.length === 0) return;
  const totalBatches = Math.ceil(pending.length / BATCH_SIZE);
  for (let start = 0; start < pending.length; start += BATCH_SIZE) {
    const batch = pending.slice(start, start + BATCH_SIZE);
    const batchNumber = Math.floor(start / BATCH_SIZE) + 1;
    const joined = batch.map((text, index) => `${ENTRY_PREFIX}${index}ZZZ ${text}`).join(`\n${ENTRY_BREAK}\n`);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=es&dt=t&q=${encodeURIComponent(joined)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Translation request failed: ${response.status}`);
    const payload = JSON.parse(await response.text());
    const combined = extractTranslatedText(payload);
    const pieces = combined
      .split(ENTRY_BREAK)
      .map((piece) => piece.trim())
      .filter(Boolean);
    if (pieces.length !== batch.length) {
      throw new Error(`Unexpected translation batch size. Expected ${batch.length}, got ${pieces.length}`);
    }
    pieces.forEach((piece, index) => {
      cache[batch[index]] = normalizeTranslation(piece.replace(new RegExp(`^${ENTRY_PREFIX}\\d+ZZZ\\s*`), ''), batch[index]);
    });
    await fs.writeFile(cachePath, `${JSON.stringify(cache, null, 2)}\n`);
    if (batchNumber === 1 || batchNumber === totalBatches || batchNumber % 20 === 0) {
      console.log(`[${label}] batch ${batchNumber}/${totalBatches}`);
    }
    await sleep(REQUEST_DELAY_MS);
  }
};

const ensureCache = async () => {
  try {
    return JSON.parse(await fs.readFile(cachePath, 'utf8'));
  } catch {
    await fs.mkdir(path.dirname(cachePath), { recursive: true });
    return {};
  }
};

const main = async () => {
  const vocab = await readJson(vocabPath);
  const examples = await readJson(examplesPath);
  const cache = await ensureCache();

  const uniqueGlosses = [...new Set(vocab.map((entry) => entry.english).filter(Boolean))];
  const uniqueSentenceTranslations = [...new Set(
    Object.values(examples).flatMap((items) => items.map((item) => item.en).filter(Boolean))
  )];

  console.log(`Translating ${uniqueGlosses.length} vocab glosses and ${uniqueSentenceTranslations.length} example sentences...`);
  await translateBatch(uniqueGlosses, cache, 'vocab');
  await translateBatch(uniqueSentenceTranslations, cache, 'sentences');
  await fs.writeFile(cachePath, `${JSON.stringify(cache, null, 2)}\n`);

  const nextVocab = vocab.map((entry) => {
    const machine = cache[entry.english] ? refineWordTranslation(entry, cache[entry.english]) : refineWordTranslation(entry, entry.spanish || '');
    return {
      ...entry,
      spanish: WORD_OVERRIDES[entry.id] || machine,
    };
  });

  const nextExamples = Object.fromEntries(Object.entries(examples).map(([key, items]) => [
    key,
    items.map((item) => ({
      ...item,
      spanish: refineSentenceTranslation(SENTENCE_OVERRIDES[item.zh] || cache[item.en] || item.spanish || item.es || item.en),
    })),
  ]));

  await writeJson(vocabPath, nextVocab);
  await writeJson(examplesPath, nextExamples);

  const semicolonCount = nextVocab.filter((entry) => /;/.test(entry.spanish || '')).length;
  console.log(`Done. Remaining semicolon glosses: ${semicolonCount}`);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
