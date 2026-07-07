// ============================================================
// RADICAL / COMPONENT DATA — Wave 1: Radical Recognition
// Maps ~40 high-frequency radicals to their HSK 1-3 characters.
//
// Structure per entry:
//   hz        — the standalone radical character
//   form      — modified "inside-word" form (e.g. 心→忄, 人→亻); null if same
//   meaning   — English gloss
//   mnemonic  — one-line memory hook
//   chars     — array of HSK 1-3 hanzi that contain this radical
// ============================================================

const RADICAL_DEFS = {

  // ── Water / liquid ──────────────────────────────────────────
  water: {
    hz: '水', form: '氵', meaning: 'water / liquid',
    mnemonic: 'Three drops on the left = anything to do with water.',
    chars: ['海', '河', '湖', '汉', '游', '泳', '洗', '法', '没', '活', '流', '深', '温', '清', '满', '油', '汤', '泡', '浪', '浮', '沙', '演', '酒', '渴', '派'],
  },

  // ── Fire ────────────────────────────────────────────────────
  fire: {
    hz: '火', form: '灬', meaning: 'fire / heat',
    mnemonic: 'Under a pot → four dots at the bottom (灬) = fire below.',
    chars: ['热', '然', '点', '烧', '煮', '焦', '照', '熟'],
  },

  // ── Wood / tree ─────────────────────────────────────────────
  wood: {
    hz: '木', form: null, meaning: 'wood / tree',
    mnemonic: 'A tree: trunk down the middle, roots below, branches left/right.',
    chars: ['树', '桌', '椅', '果', '条', '机', '林', '森', '来', '末', '本', '根', '村', '校', '楼', '杯', '棒', '桥', '板'],
  },

  // ── Person ──────────────────────────────────────────────────
  person: {
    hz: '人', form: '亻', meaning: 'person',
    mnemonic: 'A person standing — two legs. On the left side = 亻.',
    chars: ['你', '他', '们', '什', '位', '住', '做', '休', '但', '很', '件', '候', '借', '人', '会', '从', '介', '今', '以', '众'],
  },

  // ── Woman / female ──────────────────────────────────────────
  woman: {
    hz: '女', form: null, meaning: 'woman / female',
    mnemonic: 'A figure with arms crossed — woman.',
    chars: ['她', '妈', '姐', '妹', '好', '姓', '奶', '婆', '妻', '嫁', '媳', '要', '安'],
  },

  // ── Mouth ───────────────────────────────────────────────────
  mouth: {
    hz: '口', form: null, meaning: 'mouth / opening',
    mnemonic: 'A square mouth — anything relating to speaking, eating, openings.',
    chars: ['吃', '喝', '唱', '叫', '吗', '呢', '吧', '啊', '哦', '哈', '哪', '嗯', '哥', '品', '告', '只', '回', '员', '后', '和', '号', '听', '呀', '啦', '嘴', '喊'],
  },

  // ── Sun / day ───────────────────────────────────────────────
  sun: {
    hz: '日', form: null, meaning: 'sun / day',
    mnemonic: 'A box with a line through it = the sun.',
    chars: ['明', '时', '早', '晚', '晴', '昨', '春', '星', '是', '景', '暖', '最', '映', '旧', '量'],
  },

  // ── Moon / month ────────────────────────────────────────────
  moon: {
    hz: '月', form: null, meaning: 'moon / month',
    mnemonic: 'The moon — curved, with lines for craters. Also the "flesh" radical on body-part characters.',
    chars: ['朋', '期', '月', '明', '服', '胖', '脸', '背', '肚', '胸', '脑', '肉', '有', '脚', '腿', '脏'],
  },

  // ── Heart / emotion ─────────────────────────────────────────
  heart: {
    hz: '心', form: '忄', meaning: 'heart / feeling',
    mnemonic: 'On the left (忄) or at the bottom (心) = emotion, thinking, mind.',
    chars: ['想', '忘', '忙', '您', '怕', '快', '情', '思', '忽', '怀', '恨', '感', '慢', '惊', '意', '急', '念', '性', '懂'],
  },

  // ── Hand ────────────────────────────────────────────────────
  hand: {
    hz: '手', form: '扌', meaning: 'hand / action',
    mnemonic: 'The bent finger on the left (扌) = using your hands.',
    chars: ['打', '找', '拿', '把', '提', '接', '推', '拉', '换', '挂', '搬', '掌', '握', '扔', '救', '按', '排', '拍', '指', '抓', '掉'],
  },

  // ── Foot / walking ──────────────────────────────────────────
  foot: {
    hz: '足', form: '⻊', meaning: 'foot / movement on foot',
    mnemonic: 'A leg with a foot at the bottom → movement, running, kicking.',
    chars: ['走', '路', '跑', '跳', '踢', '跟', '距', '踩'],
  },

  // ── Speech ──────────────────────────────────────────────────
  speech: {
    hz: '言', form: '讠', meaning: 'speech / language',
    mnemonic: 'A mouth with words coming out — on the left in simplified Chinese.',
    chars: ['说', '话', '语', '请', '谢', '读', '谁', '该', '认', '记', '议', '诉', '词', '评', '诗', '课', '讲', '试', '让', '谈', '调', '证', '订'],
  },

  // ── Earth / ground ──────────────────────────────────────────
  earth: {
    hz: '土', form: null, meaning: 'earth / ground',
    mnemonic: 'A cross on a horizontal base = earth you can stand on.',
    chars: ['地', '坐', '场', '城', '坏', '块', '坡', '基', '堂', '填', '增', '在', '土', '墙', '脏'],
  },

  // ── Metal / money ───────────────────────────────────────────
  metal: {
    hz: '金', form: '钅', meaning: 'metal / gold / money',
    mnemonic: 'In simplified, looks like 钅 on the left — anything metallic or financial.',
    chars: ['钱', '银', '钟', '铅', '错', '镜', '铁', '钢', '锁', '键', '灯'],
  },

  // ── Thread / cloth ──────────────────────────────────────────
  thread: {
    hz: '糸', form: '纟', meaning: 'thread / silk / fabric',
    mnemonic: 'Twisted threads — related to cloth, color, connection.',
    chars: ['红', '绿', '给', '经', '级', '系', '织', '结', '练', '终', '纸', '细', '组', '线', '约'],
  },

  // ── Plant / grass ───────────────────────────────────────────
  grass: {
    hz: '草', form: '艹', meaning: 'grass / plant',
    mnemonic: 'Two sprouts on top (艹) = anything from the plant kingdom.',
    chars: ['花', '草', '菜', '茶', '药', '落', '著', '葡', '萄', '苦', '莫', '荒', '蓝', '节'],
  },

  // ── Rain ────────────────────────────────────────────────────
  rain: {
    hz: '雨', form: null, meaning: 'rain / weather',
    mnemonic: 'A cloud with rain drops underneath.',
    chars: ['雪', '雨', '云', '雷', '霜', '雾', '需', '露', '零'],
  },

  // ── Eye / sight ─────────────────────────────────────────────
  eye: {
    hz: '目', form: null, meaning: 'eye / sight / watch',
    mnemonic: 'A vertical eye — seeing and watching.',
    chars: ['看', '睡', '眼', '眉', '睁', '瞎', '盲', '相', '省'],
  },

  // ── Mountain ────────────────────────────────────────────────
  mountain: {
    hz: '山', form: null, meaning: 'mountain / hill',
    mnemonic: 'Three peaks — the center one tallest.',
    chars: ['山', '出', '岁', '岛', '峰', '崖', '岩'],
  },

  // ── Food ────────────────────────────────────────────────────
  food: {
    hz: '食', form: '饣', meaning: 'food / eat',
    mnemonic: 'On the left (饣) = related to food and eating.',
    chars: ['饿', '饭', '饮', '饼', '馒', '饺', '饱', '饲'],
  },

  // ── Ice / cold ──────────────────────────────────────────────
  ice: {
    hz: '冰', form: '冫', meaning: 'ice / cold',
    mnemonic: 'Two drops of ice crystals on the left.',
    chars: ['冷', '冰', '冻', '准', '净', '凉'],
  },

  // ── Roof / shelter ──────────────────────────────────────────
  roof: {
    hz: '宀', form: null, meaning: 'roof / home / shelter',
    mnemonic: 'A pointed roof — everything under a shelter.',
    chars: ['家', '安', '室', '宿', '客', '官', '定', '宝', '害', '字', '宽', '宫'],
  },

  // ── Child / small ───────────────────────────────────────────
  child: {
    hz: '子', form: null, meaning: 'child / offspring',
    mnemonic: 'A small person with arms stretched wide.',
    chars: ['孩', '字', '学', '孙', '孤', '存', '孟', '教', '子'],
  },

  // ── Gate / door ─────────────────────────────────────────────
  gate: {
    hz: '门', form: null, meaning: 'gate / door',
    mnemonic: 'Two vertical doors side by side.',
    chars: ['问', '间', '们', '闻', '开', '关', '闭', '阅', '闹'],
  },

  // ── Field / rice paddy ──────────────────────────────────────
  field: {
    hz: '田', form: null, meaning: 'field / grid',
    mnemonic: 'A field divided into four plots.',
    chars: ['男', '田', '番', '界', '累', '留', '申', '由'],
  },

  // ── Small ───────────────────────────────────────────────────
  small: {
    hz: '小', form: null, meaning: 'small / little',
    mnemonic: 'A dot in the middle with two smaller dots = tiny.',
    chars: ['少', '小', '尖', '尘', '省', '尝'],
  },

  // ── Bird (traditional) ──────────────────────────────────────
  bird: {
    hz: '鸟', form: null, meaning: 'bird',
    mnemonic: 'A bird shape — beak, body, tail feathers.',
    chars: ['鸡', '鸭', '鸟', '鸣', '鸽', '鹅', '鹦'],
  },

  // ── Fish ────────────────────────────────────────────────────
  fish: {
    hz: '鱼', form: null, meaning: 'fish',
    mnemonic: 'A fish with scales.',
    chars: ['鱼', '鲜', '鲤', '鲸'],
  },

  // ── Horse ───────────────────────────────────────────────────
  horse: {
    hz: '马', form: null, meaning: 'horse',
    mnemonic: 'A horse in profile — simplified into 马.',
    chars: ['马', '妈', '骑', '骗', '驾', '验'],
  },

  // ── Cow / ox ────────────────────────────────────────────────
  cow: {
    hz: '牛', form: '牜', meaning: 'cow / ox',
    mnemonic: 'Horns above, body below — a bovine.',
    chars: ['牛', '物', '特', '牧', '犁'],
  },

  // ── Knife / cut ─────────────────────────────────────────────
  knife: {
    hz: '刀', form: '刂', meaning: 'knife / cut / divide',
    mnemonic: 'A blade on the right side (刂) = cutting or dividing.',
    chars: ['分', '切', '则', '别', '到', '前', '制', '刚', '刷', '删'],
  },

  // ── Power / strength ────────────────────────────────────────
  strength: {
    hz: '力', form: null, meaning: 'strength / power / effort',
    mnemonic: 'An arm flexing — strength and exertion.',
    chars: ['男', '功', '加', '努', '劳', '助', '动', '务', '力', '办'],
  },

  // ── Movement / walking (walk radical) ───────────────────────
  movement: {
    hz: '辶', form: null, meaning: 'movement / go / walk',
    mnemonic: 'A road sweeping along the bottom-left — anything you travel, cross, or pass.',
    chars: ['送', '过', '还', '这', '远', '近', '连', '边', '道', '进', '运', '逛', '迎', '通', '速', '退', '追', '遍', '选', '适'],
  },

  // ── Jade / king ─────────────────────────────────────────────
  jade: {
    hz: '玉', form: '王', meaning: 'jade / precious',
    mnemonic: 'Three jade discs strung on a cord — on the left (王) it means precious, polished things.',
    chars: ['球', '班', '玩', '现', '理', '环'],
  },

  // ── Shelter / dwelling ──────────────────────────────────────
  shelter: {
    hz: '广', form: null, meaning: 'building / shelter',
    mnemonic: 'A wide roof leaning against a wall — a building open on one side.',
    chars: ['床', '店', '座', '应', '度', '庭', '康', '广', '底'],
  },

  // ── Strike / tap (rap radical) ──────────────────────────────
  strike: {
    hz: '攴', form: '攵', meaning: 'strike / action / cause',
    mnemonic: 'A hand raising a stick on the right (攵) — tapping, teaching, making something happen.',
    chars: ['放', '教', '收', '故', '数', '敢', '散', '改'],
  },

  // ── Grain / cereal ──────────────────────────────────────────
  grain: {
    hz: '禾', form: null, meaning: 'grain / cereal crop',
    mnemonic: 'A stalk of grain drooping with a heavy ripe head — crops and harvest.',
    chars: ['和', '秋', '种', '科', '程', '积', '香'],
  },

  // ── Yawn / lack (open-mouth radical) ────────────────────────
  yawn: {
    hz: '欠', form: null, meaning: 'lack / open mouth / breath',
    mnemonic: 'A person leaning back with mouth wide open on the right — yawning, singing, wanting more.',
    chars: ['歌', '欢', '次', '吹'],
  },

  // ── Wrap / bundle ───────────────────────────────────────────
  wrap: {
    hz: '勹', form: null, meaning: 'wrap / enclose',
    mnemonic: 'An arm curving over to wrap something up.',
    chars: ['包', '句', '够'],
  },

  // ── Spear / halberd ─────────────────────────────────────────
  spear: {
    hz: '戈', form: null, meaning: 'spear / halberd / weapon',
    mnemonic: 'A long-handled blade with a slash — the ancient dagger-axe.',
    chars: ['我', '或', '成', '找', '戏'],
  },

  // ── Wind ────────────────────────────────────────────────────
  wind: {
    hz: '风', form: null, meaning: 'wind',
    mnemonic: 'Picture a gust curling round something small caught inside it — wind.',
    chars: ['风'],
  },

  // ── Lid / top (tou radical) ─────────────────────────────────
  lid: {
    hz: '亠', form: null, meaning: 'lid / top marker',
    mnemonic: 'A dot with a line under it, sitting like a lid on the head of a character.',
    chars: ['六', '市', '高', '京', '交', '立', '商', '充', '亮'],
  },

};

// ── Reverse map: hanzi → array of radical keys ────────────────────────────
// Built automatically from RADICAL_DEFS
const CHAR_TO_RADICALS = new Map();
for (const [key, def] of Object.entries(RADICAL_DEFS)) {
  for (const ch of def.chars) {
    if (!CHAR_TO_RADICALS.has(ch)) CHAR_TO_RADICALS.set(ch, []);
    CHAR_TO_RADICALS.get(ch).push(key);
  }
}

export { RADICAL_DEFS, CHAR_TO_RADICALS };

// Get all radical keys for a given hanzi (returns [] if none mapped)
export const getRadicalsForChar = (hanzi) =>
  CHAR_TO_RADICALS.get(hanzi) || [];

// How many chars in `knownHanziSet` contain this radical?
// knownHanziSet: Set<string>
export const countKnownWithRadical = (radicalKey, knownHanziSet) => {
  const def = RADICAL_DEFS[radicalKey];
  if (!def) return 0;
  return def.chars.filter(ch => knownHanziSet.has(ch)).length;
};

export default RADICAL_DEFS;
