#!/usr/bin/env node
/**
 * generate-breakdowns.mjs — Auto-generate WORD_BREAKDOWN map for multi-char vocab.
 *
 * Uses HSK single-character meanings + a curated supplement for common components.
 * Output: a JS object mapping hanzi → [{char, meaning}, ...] for each multi-char word.
 *
 * Usage:
 *   node scripts/generate-breakdowns.mjs > /tmp/breakdowns.js
 *   node scripts/generate-breakdowns.mjs --fresh > /tmp/breakdowns.js   # ignore curated entries
 *
 * IMPORTANT: src/constants/wordBreakdown.js is hand-curated. Each component is
 * glossed in the sense it carries IN THAT WORD (没关系: 系 = "relate", not
 * "department"; 头发: 发 = "hair", not "send"; 放假: 假 = "holiday", not "fake").
 * One meaning per character can't express that, so by default this script KEEPS
 * every existing curated entry and only auto-generates breakdowns for words that
 * don't have one yet. Review those new entries by hand before committing them.
 */

import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const vocab = JSON.parse(readFileSync(resolve(ROOT, 'src/hsk-vocabulary.json'), 'utf-8'));

// Curated per-word breakdowns (source of truth for existing words).
const FRESH = process.argv.includes('--fresh');
const CURATED = FRESH ? {} : (await import(resolve(ROOT, 'src/constants/wordBreakdown.js'))).default;

// ── Step 1: Build char→meaning map from single-character HSK entries ──
const charMeanings = {};
vocab.forEach(w => {
  if (w.hanzi.length === 1 && !charMeanings[w.hanzi]) {
    // Take the first concise meaning
    let eng = w.english.split(/[;,]/)[0].trim();
    // Shorten common patterns
    eng = eng.replace(/^to /, '').replace(/^\(.*?\)\s*/, '');
    if (eng.length > 18) eng = eng.slice(0, 18);
    charMeanings[w.hanzi] = eng;
  }
});

// ── Step 1b: Override HSK meanings that are too literal for compound breakdowns ──
const OVERRIDES = {
  '生': 'life', '得': 'get', '上': 'on', '下': 'off',
  '里': 'inside', '到': 'reach', '看': 'see', '说': 'speak',
  '走': 'walk', '出': 'out', '回': 'return', '来': 'come',
  '去': 'go', '进': 'enter', '过': 'pass', '起': 'rise',
  '开': 'open', '关': 'close', '放': 'put', '打': 'do',
  '做': 'do', '让': 'let', '给': 'give', '找': 'find',
  '用': 'use', '请': 'please', '问': 'ask', '听': 'listen',
  '写': 'write', '读': 'read', '学': 'study', '教': 'teach',
  '买': 'buy', '卖': 'sell', '送': 'send', '收': 'receive',
  '接': 'receive', '帮': 'help', '选': 'choose', '试': 'try',
  '记': 'remember', '想': 'think', '知': 'know', '觉': 'feel',
  '认': 'recognize', '信': 'trust', '爱': 'love', '感': 'feel',
  '提': 'raise', '带': 'bring', '拿': 'take', '吃': 'eat',
  '喝': 'drink', '穿': 'wear', '住': 'live', '坐': 'sit',
  '站': 'stand', '睡': 'sleep', '跑': 'run', '跳': 'jump',
  '飞': 'fly', '停': 'stop', '变': 'change', '换': 'swap',
  '洗': 'wash', '推': 'push', '拉': 'pull', '抓': 'grab',
  '碰': 'bump', '笑': 'laugh', '哭': 'cry', '叫': 'call',
  '唱': 'sing', '骑': 'ride', '爬': 'climb', '举': 'lift',
  '掉': 'drop', '丢': 'lose', '拍': 'pat', '摸': 'touch',
  '快': 'fast', '慢': 'slow', '大': 'big', '小': 'small',
  '多': 'many', '少': 'few', '长': 'long', '高': 'tall',
  '远': 'far', '近': 'near', '早': 'early', '晚': 'late',
  '好': 'good', '坏': 'bad', '真': 'true', '对': 'right',
  '错': 'wrong', '难': 'hard', '新': 'new', '老': 'old',
  '热': 'hot', '冷': 'cold', '干': 'dry', '满': 'full',
  '红': 'red', '黑': 'black', '白': 'white', '明': 'bright',
  '清': 'clear', '重': 'heavy', '轻': 'light', '深': 'deep',
  '平': 'level', '正': 'correct', '整': 'whole', '全': 'all',
  '半': 'half', '第': '(ordinal)', '最': 'most', '更': 'more',
  '太': 'too', '很': 'very', '非': 'not', '不': 'not',
  '没': 'not', '别': "don't", '还': 'still', '也': 'also',
  '都': 'all', '只': 'only', '就': 'then', '才': 'only then',
  '但': 'but', '如': 'like', '虽': 'although', '因': 'because',
  '可': 'can', '会': 'can', '能': 'can', '应': 'should',
  '该': 'should', '必': 'must', '将': 'will', '再': 'again',
  '已': 'already', '正': 'just', '在': 'at', '是': 'be',
  '有': 'have', '的': '(possessive)', '地': 'ground', '着': '(-ing)',
  '了': '(done)', '吗': '(question)', '呢': '(particle)',
  '们': '(plural)', '子': 'child', '儿': '(suffix)', '头': 'head',
  '手': 'hand', '心': 'heart', '口': 'mouth', '目': 'eye',
  '耳': 'ear', '足': 'foot', '身': 'body', '面': 'face',
  '家': 'home', '国': 'country', '人': 'person', '民': 'people',
  '门': 'door', '路': 'road', '车': 'vehicle', '机': 'machine',
  '电': 'electric', '水': 'water', '火': 'fire', '风': 'wind',
  '花': 'flower', '树': 'tree', '鱼': 'fish', '鸟': 'bird',
  '山': 'mountain', '河': 'river', '海': 'sea', '天': 'sky',
  '日': 'day', '月': 'month', '年': 'year', '时': 'time',
  '分': 'minute', '点': 'point', '钟': 'clock', '号': 'number',
  '字': 'character', '词': 'word', '话': 'speech', '文': 'writing',
  '书': 'book', '笔': 'pen', '课': 'lesson', '题': 'topic',
  '名': 'name', '数': 'number', '色': 'color', '声': 'sound',
  '光': 'light', '气': 'air', '力': 'force', '法': 'law',
  '理': 'reason', '道': 'way', '事': 'matter', '物': 'thing',
  '情': 'feeling', '意': 'meaning', '思': 'thought', '见': 'see',
  '工': 'work', '业': 'business', '经': 'pass', '动': 'move',
  '行': 'go', '通': 'through', '运': 'transport', '活': 'live',
};
// Defaults for NEW words only: pick the sense a character most often carries
// inside compounds (HSK single-char glosses like 系 "department", 假 "fake",
// 会 "can", 表 "watch" mislead in 关系 / 放假 / 开会 / 表示).
Object.assign(OVERRIDES, {
  '系': 'relate', '假': 'holiday', '会': 'meeting', '天': 'day',
  '子': '(noun suffix)', '下': 'down', '别': 'other', '表': 'show',
  '合': 'combine', '分': 'divide', '处': 'place', '法': 'method',
  '性': 'nature', '本': 'root', '领': 'lead', '接': 'connect',
  '高': 'high', '代': 'era', '元': 'unit', '乐': 'joy', '调': 'adjust',
  '条': 'strip', '次': 'time', '个': 'individual', '利': 'benefit',
  '格': 'pattern', '发': 'emit', '长': 'long', '少': 'few',
});
Object.assign(charMeanings, OVERRIDES);

// ── Step 2: Supplement with common characters not in HSK single-char vocab ──
// These are characters that appear in multi-char words but aren't standalone HSK entries
const SUPPLEMENT = {
  // Common radicals & components
  '儿': '(suffix)', '子': 'child', '们': '(plural)', '些': 'some',
  '什': 'what', '么': '(particle)', '怎': 'how', '谁': 'who',
  // Nature & body
  '阳': 'sun', '阴': 'cloudy', '雪': 'snow', '雨': 'rain', '云': 'cloud',
  '脸': 'face', '腿': 'leg', '嘴': 'mouth', '肉': 'meat', '骨': 'bone',
  '脏': 'dirty', '疼': 'ache', '病': 'sick', '药': 'medicine', '医': 'doctor',
  '牙': 'tooth', '背': 'back', '胖': 'fat', '瘦': 'thin', '饱': 'full',
  '饿': 'hungry', '渴': 'thirsty', '累': 'tired', '困': 'sleepy',
  // Time & dates
  '晨': 'morning', '午': 'noon', '晚': 'evening', '夜': 'night',
  '春': 'spring', '夏': 'summer', '秋': 'autumn', '冬': 'winter',
  '昨': 'yesterday', '今': 'today', '明': 'bright', '期': 'period',
  '刻': 'quarter', '份': 'portion', '初': 'beginning', '末': 'end',
  '代': 'era', '纪': 'record', '永': 'eternal', '曾': 'once',
  // Colors
  '红': 'red', '绿': 'green', '蓝': 'blue', '黄': 'yellow',
  '黑': 'black', '白': 'white', '灰': 'gray', '彩': 'colorful',
  // Directions & places
  '东': 'east', '西': 'west', '南': 'south', '北': 'north',
  '左': 'left', '右': 'right', '前': 'front', '后': 'back',
  '上': 'up', '下': 'down', '里': 'inside', '外': 'outside',
  '边': 'side', '旁': 'beside', '中': 'middle', '间': 'between',
  '城': 'city', '村': 'village', '街': 'street', '路': 'road',
  '站': 'station', '场': 'field', '园': 'garden', '馆': 'hall',
  '店': 'shop', '厂': 'factory', '院': 'yard', '楼': 'building',
  '房': 'room', '门': 'door', '窗': 'window', '墙': 'wall',
  '桥': 'bridge', '港': 'harbor', '岛': 'island', '洲': 'continent',
  // People & relations
  '爷': 'grandpa', '奶': 'grandma', '爸': 'dad', '妈': 'mom',
  '哥': 'older brother', '姐': 'older sister', '弟': 'younger brother', '妹': 'younger sister',
  '叔': 'uncle', '姑': 'aunt', '婆': 'grandma', '公': 'public',
  '夫': 'husband', '妻': 'wife', '朋': 'friend', '友': 'friend',
  '师': 'teacher', '生': 'student', '客': 'guest', '民': 'people',
  '王': 'king', '官': 'official', '兵': 'soldier', '警': 'police',
  '商': 'merchant', '农': 'farmer', '工': 'worker', '军': 'army',
  '组': 'group', '队': 'team', '团': 'group', '班': 'class',
  '亲': 'kin', '族': 'clan', '姓': 'surname', '娘': 'lady',
  // Actions
  '吃': 'eat', '喝': 'drink', '穿': 'wear', '住': 'live',
  '走': 'walk', '跑': 'run', '跳': 'jump', '飞': 'fly',
  '坐': 'sit', '站': 'stand', '躺': 'lie down', '睡': 'sleep',
  '说': 'speak', '听': 'listen', '看': 'look', '读': 'read',
  '写': 'write', '画': 'draw', '唱': 'sing', '打': 'hit',
  '拿': 'take', '放': 'put', '开': 'open', '关': 'close',
  '买': 'buy', '卖': 'sell', '送': 'send', '收': 'receive',
  '给': 'give', '找': 'find', '换': 'change', '借': 'borrow',
  '帮': 'help', '教': 'teach', '学': 'study', '练': 'practice',
  '做': 'do', '用': 'use', '试': 'try', '选': 'choose',
  '洗': 'wash', '切': 'cut', '烧': 'burn', '煮': 'boil',
  '搬': 'move', '推': 'push', '拉': 'pull', '抓': 'grab',
  '扔': 'throw', '接': 'receive', '拍': 'pat', '摸': 'touch',
  '碰': 'bump', '踢': 'kick', '叫': 'call', '喊': 'shout',
  '哭': 'cry', '笑': 'laugh', '骑': 'ride', '游': 'swim',
  '爬': 'climb', '举': 'lift', '掉': 'fall', '倒': 'fall',
  '停': 'stop', '变': 'change', '换': 'swap', '转': 'turn',
  '记': 'remember', '忘': 'forget', '想': 'think', '觉': 'feel',
  '懂': 'understand', '认': 'recognize', '知': 'know', '信': 'believe',
  '爱': 'love', '恨': 'hate', '怕': 'fear', '急': 'anxious',
  '感': 'feel', '愿': 'willing', '希': 'hope', '望': 'gaze',
  '猜': 'guess', '算': 'calculate', '比': 'compare', '配': 'match',
  '存': 'store', '留': 'stay', '保': 'protect', '护': 'guard',
  '救': 'rescue', '治': 'cure', '修': 'repair', '建': 'build',
  '造': 'create', '设': 'set up', '装': 'install', '拆': 'dismantle',
  '传': 'pass on', '播': 'broadcast', '印': 'print', '录': 'record',
  '拨': 'dial', '按': 'press', '查': 'check', '搜': 'search',
  '参': 'participate', '加': 'add', '减': 'subtract', '乘': 'multiply',
  '除': 'divide', '提': 'raise', '降': 'lower', '增': 'increase',
  '争': 'compete', '战': 'battle', '攻': 'attack', '防': 'defend',
  '赢': 'win', '输': 'lose', '败': 'defeat', '胜': 'victory',
  '占': 'occupy', '控': 'control', '管': 'manage', '领': 'lead',
  '导': 'guide', '指': 'point', '带': 'bring', '取': 'take',
  '消': 'disappear', '失': 'lose', '落': 'fall', '破': 'break',
  '坏': 'bad', '废': 'waste', '缺': 'lack', '满': 'full',
  '充': 'fill', '够': 'enough', '超': 'exceed', '达': 'reach',
  '过': 'pass', '经': 'pass through', '通': 'through', '连': 'connect',
  '续': 'continue', '持': 'hold', '继': 'inherit', '跟': 'follow',
  '追': 'chase', '赶': 'hurry', '逃': 'escape', '避': 'avoid',
  '迎': 'welcome', '送': 'see off', '访': 'visit', '请': 'invite',
  '答': 'answer', '问': 'ask', '告': 'tell', '诉': 'complain',
  '讲': 'speak', '谈': 'talk', '论': 'discuss', '议': 'discuss',
  '评': 'comment', '批': 'criticize', '赞': 'praise', '夸': 'boast',
  '骗': 'deceive', '偷': 'steal', '抢': 'rob', '罚': 'punish',
  '判': 'judge', '证': 'prove', '决': 'decide', '定': 'settle',
  '选': 'select', '择': 'choose', '采': 'pick', '集': 'gather',
  '散': 'scatter', '排': 'arrange', '列': 'list', '摆': 'place',
  '挂': 'hang', '贴': 'paste', '包': 'wrap', '封': 'seal',
  '盖': 'cover', '藏': 'hide', '暴': 'violent', '露': 'expose',
  '显': 'show', '示': 'show', '表': 'show', '现': 'appear',
  '发': 'emit', '出': 'exit', '进': 'enter', '入': 'enter',
  '回': 'return', '来': 'come', '去': 'go', '起': 'rise',
  '到': 'arrive', '离': 'leave', '往': 'toward', '向': 'toward',
  // Descriptors
  '大': 'big', '小': 'small', '多': 'many', '少': 'few',
  '长': 'long', '短': 'short', '高': 'high', '低': 'low',
  '快': 'fast', '慢': 'slow', '新': 'new', '旧': 'old',
  '好': 'good', '坏': 'bad', '美': 'beautiful', '丑': 'ugly',
  '真': 'true', '假': 'fake', '对': 'correct', '错': 'wrong',
  '难': 'hard', '易': 'easy', '轻': 'light', '重': 'heavy',
  '热': 'hot', '冷': 'cold', '凉': 'cool', '暖': 'warm',
  '亮': 'bright', '暗': 'dark', '深': 'deep', '浅': 'shallow',
  '厚': 'thick', '薄': 'thin', '宽': 'wide', '窄': 'narrow',
  '干': 'dry', '湿': 'wet', '空': 'empty', '满': 'full',
  '穷': 'poor', '富': 'rich', '贵': 'expensive', '便': 'cheap',
  '忙': 'busy', '闲': 'idle', '紧': 'tight', '松': 'loose',
  '整': 'whole', '半': 'half', '全': 'complete', '部': 'part',
  '安': 'safe', '危': 'danger', '正': 'correct', '反': 'opposite',
  '强': 'strong', '弱': 'weak', '刚': 'just', '柔': 'soft',
  '远': 'far', '近': 'near', '早': 'early', '晚': 'late',
  '老': 'old', '少': 'young', '男': 'male', '女': 'female',
  '清': 'clear', '浊': 'murky', '甜': 'sweet', '苦': 'bitter',
  '酸': 'sour', '辣': 'spicy', '咸': 'salty', '香': 'fragrant',
  '臭': 'stinky', '静': 'quiet', '闹': 'noisy', '乱': 'messy',
  '平': 'flat', '直': 'straight', '弯': 'curved', '圆': 'round',
  '简': 'simple', '复': 'complex', '单': 'single', '双': 'double',
  '普': 'common', '特': 'special', '奇': 'strange', '怪': 'weird',
  '漂': 'float', '亮': 'bright', '丽': 'beautiful', '妙': 'wonderful',
  '精': 'refined', '粗': 'rough', '细': 'fine', '巨': 'huge',
  '伟': 'great', '优': 'excellent', '劣': 'inferior', '良': 'good',
  '幸': 'fortunate', '运': 'fortune', '福': 'blessing', '祸': 'disaster',
  '确': 'certain', '实': 'real', '虚': 'empty', '明': 'bright',
  // Things & concepts
  '书': 'book', '笔': 'pen', '纸': 'paper', '字': 'character',
  '词': 'word', '句': 'sentence', '文': 'writing', '语': 'language',
  '话': 'speech', '音': 'sound', '声': 'voice', '歌': 'song',
  '舞': 'dance', '剧': 'drama', '影': 'shadow', '片': 'piece',
  '图': 'picture', '色': 'color', '形': 'shape', '状': 'state',
  '钱': 'money', '币': 'currency', '价': 'price', '费': 'fee',
  '税': 'tax', '利': 'profit', '本': 'origin', '金': 'gold',
  '银': 'silver', '铁': 'iron', '铜': 'copper', '钢': 'steel',
  '石': 'stone', '木': 'wood', '竹': 'bamboo', '草': 'grass',
  '花': 'flower', '树': 'tree', '叶': 'leaf', '果': 'fruit',
  '菜': 'vegetable', '米': 'rice', '面': 'noodle', '饭': 'meal',
  '汤': 'soup', '茶': 'tea', '酒': 'wine', '水': 'water',
  '油': 'oil', '盐': 'salt', '糖': 'sugar', '醋': 'vinegar',
  '鸡': 'chicken', '鱼': 'fish', '牛': 'cow', '羊': 'sheep',
  '猪': 'pig', '马': 'horse', '狗': 'dog', '猫': 'cat',
  '鸟': 'bird', '虫': 'bug', '蛇': 'snake', '龙': 'dragon',
  '车': 'vehicle', '船': 'boat', '机': 'machine', '器': 'device',
  '电': 'electric', '灯': 'lamp', '火': 'fire', '风': 'wind',
  '气': 'air', '力': 'force', '能': 'energy', '功': 'merit',
  '法': 'law', '制': 'system', '度': 'degree', '则': 'rule',
  '权': 'right', '利': 'benefit', '义': 'justice', '理': 'reason',
  '德': 'virtue', '善': 'kind', '恶': 'evil', '美': 'beauty',
  '艺': 'art', '术': 'skill', '技': 'skill', '科': 'science',
  '数': 'number', '量': 'measure', '质': 'quality', '速': 'speed',
  '物': 'thing', '品': 'product', '材': 'material', '料': 'material',
  '具': 'tool', '件': 'item', '份': 'portion', '条': 'strip',
  '项': 'item', '种': 'type', '类': 'category', '级': 'level',
  '步': 'step', '段': 'section', '层': 'layer', '面': 'face',
  '界': 'boundary', '区': 'area', '域': 'domain', '处': 'place',
  '点': 'point', '位': 'position', '座': 'seat', '所': 'place',
  '心': 'heart', '意': 'meaning', '思': 'think', '情': 'feeling',
  '性': 'nature', '格': 'grid', '态': 'state', '势': 'trend',
  '景': 'scene', '象': 'image', '念': 'thought', '观': 'view',
  '题': 'topic', '目': 'eye', '标': 'mark', '号': 'number',
  '名': 'name', '称': 'name', '牌': 'card', '章': 'chapter',
  '报': 'newspaper', '志': 'aspire', '刊': 'publication', '册': 'volume',
  '国': 'country', '家': 'home', '社': 'society', '会': 'meet',
  '政': 'politics', '府': 'government', '党': 'party', '局': 'bureau',
  '部': 'department', '司': 'department', '署': 'office', '处': 'handle',
  '长': 'chief', '员': 'member', '者': 'person', '手': 'hand',
  '式': 'style', '型': 'model', '样': 'kind', '案': 'plan',
  '验': 'test', '试': 'try', '考': 'test', '查': 'check',
  '究': 'research', '析': 'analyze', '论': 'theory', '证': 'evidence',
  '划': 'plan', '策': 'plan', '方': 'direction', '案': 'plan',
  '任': 'duty', '务': 'affairs', '业': 'business', '事': 'matter',
  '活': 'live', '动': 'move', '运': 'transport', '行': 'go',
  '容': 'contain', '易': 'easy', '适': 'suitable', '合': 'fit',
  '需': 'need', '要': 'want', '求': 'seek', '供': 'supply',
  '效': 'effect', '果': 'result', '因': 'cause', '由': 'reason',
  '根': 'root', '源': 'source', '基': 'base', '础': 'foundation',
  '范': 'model', '围': 'surround', '限': 'limit', '界': 'boundary',
  '规': 'rule', '律': 'law', '约': 'restrict', '束': 'bind',
  '资': 'resource', '源': 'source', '材': 'material', '富': 'rich',
  '丰': 'abundant', '余': 'surplus', '剩': 'remain', '缺': 'lack',
  '完': 'complete', '成': 'become', '终': 'end', '始': 'begin',
  '继': 'continue', '续': 'continue', '断': 'break', '绝': 'absolute',
  '健': 'healthy', '康': 'well', '舒': 'comfortable', '服': 'clothing',
  '温': 'warm', '暖': 'warm', '热': 'hot', '冷': 'cold',
  '顺': 'smooth', '利': 'sharp', '困': 'difficult', '难': 'hard',
  '险': 'danger', '危': 'danger', '害': 'harm', '损': 'damage',
  '负': 'carry', '责': 'duty', '担': 'carry', '承': 'bear',
  '创': 'create', '造': 'make', '产': 'produce', '制': 'make',
  '营': 'camp', '养': 'nourish', '育': 'educate', '培': 'cultivate',
  '训': 'train', '练': 'practice', '习': 'practice', '学': 'learn',
  '教': 'teach', '导': 'guide', '引': 'lead', '领': 'lead',
  '究': 'investigate', '研': 'grind', '发': 'develop', '展': 'unfold',
  '改': 'change', '革': 'reform', '新': 'new', '旧': 'old',
  '光': 'light', '明': 'bright', '暗': 'dark', '黑': 'black',
  '宣': 'declare', '布': 'cloth', '告': 'tell', '知': 'know',
  '通': 'through', '过': 'pass', '经': 'pass', '历': 'experience',
  '志': 'will', '愿': 'wish', '望': 'hope', '盼': 'hope',
  '满': 'full', '足': 'foot', '意': 'meaning', '满': 'satisfied',
  '喜': 'happy', '欢': 'joy', '乐': 'joy', '悲': 'sad',
  '怒': 'angry', '惊': 'surprise', '恐': 'fear', '惧': 'fear',
  '痛': 'pain', '苦': 'bitter', '伤': 'wound', '悲': 'grief',
  '幸': 'fortune', '福': 'blessing', '吉': 'lucky', '祥': 'auspicious',
  '尊': 'respect', '敬': 'respect', '礼': 'courtesy', '仪': 'ceremony',
  '筷': 'chopstick', '碗': 'bowl', '盘': 'plate', '杯': 'cup',
  '瓶': 'bottle', '袋': 'bag', '箱': 'box', '包': 'bag',
  '伞': 'umbrella', '鞋': 'shoe', '帽': 'hat', '衣': 'clothes',
  '裤': 'pants', '裙': 'skirt', '衫': 'shirt', '套': 'set',
  '棉': 'cotton', '丝': 'silk', '皮': 'leather', '毛': 'hair',
  '球': 'ball', '赛': 'race', '跳': 'jump', '举': 'lift',
  '共': 'common', '同': 'same', '各': 'each', '别': 'other',
  '另': 'another', '其': 'its', '某': 'certain', '每': 'every',
  '最': 'most', '更': 'more', '很': 'very', '太': 'too',
  '非': 'not', '常': 'often', '已': 'already', '又': 'again',
  '再': 'again', '还': 'still', '也': 'also', '都': 'all',
  '只': 'only', '就': 'then', '才': 'only then', '便': 'then',
  '却': 'but', '而': 'and', '且': 'moreover', '并': 'and',
  '但': 'but', '虽': 'although', '然': 'so', '因': 'because',
  '所': 'place', '以': 'by', '为': 'for', '于': 'at',
  '与': 'and', '跟': 'with', '和': 'and', '同': 'with',
  '把': 'hold', '被': 'by', '让': 'let', '使': 'make',
  '得': 'obtain', '着': '(-ing)', '了': '(completed)', '过': '(past)',
  '呢': '(particle)', '吧': '(particle)', '吗': '(question)',
  '啊': '(excl.)', '嘛': '(particle)', '哈': 'ha',
  '的': '(possessive)', '地': '(-ly)', '是': 'be', '有': 'have',
  '在': 'at', '不': 'not', '没': 'not', '别': "don't",
  '无': 'without', '未': 'not yet', '非': 'non-',
  // Measure words & misc
  '个': '(MW)', '只': '(MW)', '件': '(MW)', '把': '(MW)',
  '双': 'pair', '套': 'set', '张': '(MW)', '本': '(MW)',
  '篇': '(MW)', '首': 'head', '万': 'ten thousand', '亿': 'hundred million',
  '千': 'thousand', '百': 'hundred', '十': 'ten', '零': 'zero',
  '第': 'ordinal', '仅': 'only', '极': 'extreme', '至': 'reach',
  '及': 'reach', '越': 'surpass', '尽': 'exhaust', '毕': 'finish',
  '另': 'another', '其': 'its', '此': 'this', '该': 'this',
  '若': 'if', '如': 'like', '似': 'resemble', '像': 'resemble',
  '据': 'according to', '凭': 'rely on', '靠': 'lean on', '依': 'rely',
  '仍': 'still', '依': 'still', '尚': 'yet', '即': 'namely',
  '概': 'general', '约': 'about', '估': 'estimate', '猜': 'guess',
  '将': 'will', '能': 'can', '可': 'can', '应': 'should',
  '须': 'must', '必': 'must', '当': 'should', '该': 'should',
  '敢': 'dare', '肯': 'willing', '值': 'worth', '配': 'match',
  // ── Characters needed for 100% multi-char word coverage ──
  // Body & health
  '体': 'body', '脑': 'brain',
  // People & identity
  '孩': 'child', '己': 'self', '自': 'self', '汉': 'Chinese',
  '华': 'splendid', '京': 'capital', '英': 'brave', '父': 'father',
  '母': 'mother', '众': 'crowd', '青': 'youth',
  // Education & knowledge
  '校': 'school', '识': 'knowledge', '堂': 'hall', '介': 'introduce',
  '绍': 'continue', '例': 'example', '典': 'canon', '绩': 'achievement',
  '园': 'garden', '习': 'practice', '育': 'educate',
  // Time & frequency
  '候': 'time', '星': 'star', '忽': 'sudden', '午': 'noon',
  // Actions & states
  '作': 'make', '玩': 'play', '休': 'rest', '息': 'breath',
  '谢': 'thank', '许': 'allow', '原': 'original', '顾': 'look after',
  '待': 'wait', '解': 'untie', '持': 'hold', '设': 'set up',
  '结': 'tie', '联': 'connect', '预': 'advance', '计': 'count',
  '注': 'pour', '握': 'grip', '止': 'stop', '立': 'stand',
  '讨': 'discuss', '检': 'inspect', '助': 'aid', '创': 'create',
  '制': 'make', '努': 'exert', '泳': 'swim', '互': 'mutual',
  '支': 'support', '察': 'inspect', '冒': 'risk',
  // Descriptions
  '相': 'mutual', '主': 'main', '坚': 'firm', '突': 'sudden',
  '否': 'deny', '般': 'sort', '净': 'clean', '宜': 'suitable',
  '惯': 'accustom', '烈': 'intense', '杂': 'mixed', '兴': 'joy',
  '楚': 'clear', '同': 'same',
  // Places & things
  '广': 'wide', '旅': 'travel', '餐': 'meal', '邮': 'mail',
  '馆': 'hall', '桌': 'table', '椅': 'chair', '沙': 'sand',
  '卫': 'guard', '屋': 'house', '乡': 'village', '庭': 'court',
  '境': 'boundary', '庆': 'celebrate',
  // Food & drink
  '饺': 'dumpling', '咖': 'coffee', '啡': 'coffee', '啤': 'beer',
  '蕉': 'banana', '苹': 'apple', '汁': 'juice',
  // Technology & media
  '视': 'view', '机': 'machine', '备': 'prepare', '汽': 'steam',
  '辆': '(MW:vehicle)', '媒': 'media', '播': 'broadcast',
  '戏': 'play', '剧': 'drama', '验': 'test',
  // Society & work
  '际': 'border', '业': 'business', '专': 'special', '程': 'process',
  '职': 'duty', '积': 'accumulate', '济': 'aid', '社': 'society',
  // Abstract concepts
  '然': 'so', '故': 'old', '世': 'world', '食': 'food',
  '果': 'fruit', '实': 'real', '意': 'meaning', '底': 'bottom',
  '决': 'decide', '命': 'life', '况': 'condition', '何': 'what',
  '颜': 'face', '色': 'color', '味': 'flavor', '道': 'way',
  '言': 'speech', '语': 'language', '衬': 'lining', '衫': 'shirt',
  '婚': 'marry', '具': 'tool', '件': 'item', '品': 'product',
  '武': 'martial', '器': 'device', '术': 'skill', '浪': 'wave',
  '纪': 'record', '箱': 'box', '志': 'aspire', '状': 'state',
  '警': 'alert', '集': 'gather', '房': 'room', '极': 'extreme',
  '消': 'vanish', '影': 'shadow', '精': 'essence', '神': 'spirit',
  '误': 'mistake', '告': 'tell', '篮': 'basket', '睛': 'eye',
  '澡': 'bathe', '划': 'plan', '公': 'public', '共': 'common',
  '衣': 'clothes', '民': 'people', '族': 'clan', '现': 'appear',
  '过': 'pass', '间': 'between', '定': 'settle', '师': 'teacher',
  '觉': 'feel', '似': 'resemble', '麻': 'hemp', '烦': 'annoyed',
  '李': 'plum', '经': 'pass', '张': 'stretch', '运': 'transport',
  '理': 'reason', '情': 'feeling', '复': 'repeat', '把': 'hold',
  '如': 'like', '因': 'cause', '知': 'know', '认': 'recognize',
  '感': 'feel', '文': 'writing', '界': 'boundary', '观': 'view',
  '客': 'guest', '便': 'convenient', '明': 'bright', '清': 'clear',
  '工': 'work', '身': 'body', '汉': 'Chinese',
  // Components for the conversational words added 2026-06 (聊天, 火锅, 视频, …)
  '聊': 'chat', '锅': 'pot', '视': 'look', '频': 'frequency',
  '寒': 'cold', '暑': 'heat', '假': 'holiday', '饮': 'drink',
  '料': 'material', '蛋': 'egg', '糕': 'cake', '蔬': 'vegetable',
  '瓜': 'melon', '厉': 'stern', '害': 'harm', '激': 'stir',
  '动': 'move', '无': 'without',
};

// Merge: HSK single-char meanings take priority, supplement fills gaps
for (const [ch, meaning] of Object.entries(SUPPLEMENT)) {
  if (!charMeanings[ch]) charMeanings[ch] = meaning;
}

// ── Step 3: Generate breakdowns for all multi-char words ──
const multiCharWords = vocab.filter(w => w.hanzi.length >= 2);
const breakdowns = {};

for (const w of multiCharWords) {
  // Keep the hand-curated entry when one exists and still matches the word.
  const cur = CURATED[w.hanzi];
  if (Array.isArray(cur) && cur.map(p => p.char).join('') === w.hanzi) {
    breakdowns[w.hanzi] = cur;
    continue;
  }
  const chars = [...w.hanzi];
  const parts = [];
  let allKnown = true;

  for (const ch of chars) {
    if (ch === '儿' && parts.length > 0) {
      // 儿 suffix — common in Chinese words
      parts.push({ char: '儿', meaning: '(suffix)' });
    } else if (charMeanings[ch]) {
      parts.push({ char: ch, meaning: charMeanings[ch] });
    } else {
      allKnown = false;
      break;
    }
  }

  // Only include words where ALL characters can be explained
  if (allKnown && parts.length >= 2) {
    breakdowns[w.hanzi] = parts;
  }
}

// ── Step 4: Output as JavaScript ──
const lines = ['const WORD_BREAKDOWN = {'];
for (const [hanzi, parts] of Object.entries(breakdowns)) {
  const partsStr = parts.map(p => `{ char: '${p.char}', meaning: '${p.meaning.replace(/'/g, "\\'")}' }`).join(', ');
  lines.push(`  '${hanzi}': [${partsStr}],`);
}
lines.push('};');

console.log(lines.join('\n'));
console.error(`\nGenerated ${Object.keys(breakdowns).length} breakdowns out of ${multiCharWords.length} multi-char words`);
console.error(`Coverage: ${(Object.keys(breakdowns).length / multiCharWords.length * 100).toFixed(1)}%`);
