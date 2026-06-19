// One-off: add common conversational words that were missing from the core
// vocabulary dataset (discovered via the Tea House word segmenter splitting 聊天
// into 聊 + 天). Idempotent — skips any hanzi already present. Run once:
//   node scripts/add-conversational-vocab.cjs
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'src', 'hsk-vocabulary.json');

// Field order matches the existing file: id, hanzi, pinyin, hsk, english, type,
// topics, [transitivity], spanish.
const mk = (hanzi, pinyin, hsk, english, type, topics, spanish, transitivity) => {
  const e = { id: hanzi, hanzi, pinyin, hsk, english, type, topics };
  if (transitivity) e.transitivity = transitivity;
  e.spanish = spanish;
  return e;
};

// 成都 (proper noun / city) and 麻辣烫 (niche regional dish) intentionally NOT added
// to the studiable course — they stay in src/minimal/teaHouseGlossary.js so Yun's
// chat still glosses them, but they aren't HSK vocabulary.
const NEW = [
  mk('聊天', 'liáotiān', 2, 'to chat', 'verb', ['communication', 'social'], 'charlar', 'vi'),
  mk('好玩', 'hǎowán', 2, 'fun; amusing', 'adjective', ['descriptions', 'entertainment'], 'divertido'),
  mk('火锅', 'huǒguō', 3, 'hot pot', 'noun', ['food'], 'olla caliente china'),
  mk('茶馆', 'cháguǎn', 3, 'tea house', 'noun', ['places'], 'casa de té'),
  mk('逛', 'guàng', 3, 'to stroll; to roam', 'verb', ['movement', 'daily life'], 'pasear', 'vt/vi'),
  mk('逛街', 'guàngjiē', 3, 'to go shopping; to window-shop', 'verb', ['daily life', 'entertainment'], 'ir de compras', 'vi'),
  mk('视频', 'shìpín', 3, 'video', 'noun', ['tech'], 'vídeo'),
  mk('寒假', 'hánjià', 3, 'winter vacation', 'noun', ['calendar', 'school'], 'vacaciones de invierno'),
  mk('暑假', 'shǔjià', 3, 'summer vacation', 'noun', ['calendar', 'school'], 'vacaciones de verano'),
  mk('辣', 'là', 3, 'spicy', 'adjective', ['food'], 'picante'),
  mk('酸', 'suān', 3, 'sour', 'adjective', ['food'], 'agrio'),
  mk('咸', 'xián', 3, 'salty', 'adjective', ['food'], 'salado'),
  mk('饮料', 'yǐnliào', 3, 'drink; beverage', 'noun', ['drinks'], 'bebida'),
  mk('蛋糕', 'dàngāo', 3, 'cake', 'noun', ['food'], 'pastel'),
  mk('蔬菜', 'shūcài', 3, 'vegetables', 'noun', ['food'], 'verduras'),
  mk('西瓜', 'xīguā', 3, 'watermelon', 'noun', ['food'], 'sandía'),
  mk('厉害', 'lìhai', 3, 'amazing; impressive', 'adjective', ['descriptions', 'evaluation'], 'impresionante'),
  mk('无聊', 'wúliáo', 3, 'boring; bored', 'adjective', ['emotions', 'descriptions'], 'aburrido'),
  mk('激动', 'jīdòng', 3, 'excited; thrilled', 'adjective', ['emotions'], 'emocionado'),
];

const vocab = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const existing = new Set(vocab.map(v => v.hanzi));
const existingIds = new Set(vocab.map(v => v.id));
const added = [];
for (const e of NEW) {
  if (existing.has(e.hanzi)) { console.log('skip (hanzi exists):', e.hanzi); continue; }
  if (existingIds.has(e.id)) { console.log('skip (id collision):', e.id); continue; }
  vocab.push(e);
  added.push(e.hanzi);
}
fs.writeFileSync(FILE, JSON.stringify(vocab, null, 2) + '\n');
console.log('added', added.length, ':', added.join(' '));
