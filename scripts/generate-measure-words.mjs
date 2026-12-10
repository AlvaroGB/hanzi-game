/**
 * Generate measure word assignments for all nouns in the vocabulary.
 * Uses semantic patterns (English translations) + explicit overrides.
 * Output: src/constants/measureWords.js
 *
 * HAND EDITS ARE PRESERVED. measureWords.js is reviewed by hand after
 * generation (e.g. the 位 review: 位 only where it is the natural first
 * classifier, with NOUN_MW_ALSO_OK for nouns where it is merely acceptable).
 * By default the file is AUTHORITATIVE: every NOUN_MW / MW_DEFS entry in it is
 * kept as is, nouns the review deleted stay deleted, and everything after
 * NOUN_MW (NOUN_MW_ALSO_OK, …) is copied through verbatim. Generated entries
 * for ids missing from the file are only LISTED, for a human to review.
 *
 *   node scripts/generate-measure-words.mjs                 # keep file, list missing nouns
 *   node scripts/generate-measure-words.mjs --add-missing   # also add the listed nouns
 *   node scripts/generate-measure-words.mjs --fresh         # regenerate from scratch (drops hand edits)
 *   node scripts/generate-measure-words.mjs --out FILE      # write elsewhere (e.g. to diff)
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { pathToFileURL } from 'url';

const ARGS = process.argv.slice(2);
const FRESH = ARGS.includes('--fresh');
const ADD_MISSING = ARGS.includes('--add-missing');
const OUT_ARG = ARGS.indexOf('--out');
const TARGET = 'src/constants/measureWords.js';
const OUT = OUT_ARG >= 0 && ARGS[OUT_ARG + 1] ? ARGS[OUT_ARG + 1] : TARGET;

// The current file's hand-reviewed data, unless --fresh.
let existing = null;
let existingTail = '';
if (!FRESH && existsSync(TARGET)) {
  existing = await import(pathToFileURL(resolve(TARGET)).href);
  const text = readFileSync(TARGET, 'utf8');
  const start = text.indexOf('export const NOUN_MW = {');
  const end = start >= 0 ? text.indexOf('\n};\n', start) : -1;
  if (end >= 0) existingTail = text.slice(end + 4);
}

const data = JSON.parse(readFileSync('src/hsk-vocabulary.json', 'utf8'));
const nouns = data.filter(v => v.type === 'noun');

// ── Measure word definitions ──
const MW = {
  ge:    { hz: '个', py: 'gè',   en: 'general' },
  zhi3:  { hz: '只', py: 'zhī',  en: 'animals, one of a pair' },
  tiao:  { hz: '条', py: 'tiáo', en: 'long/thin things, roads, animals (fish/snake/dog)' },
  zhang: { hz: '张', py: 'zhāng', en: 'flat things (paper, tables, beds, photos, cards)' },
  ben:   { hz: '本', py: 'běn',  en: 'books, volumes' },
  ba:    { hz: '把', py: 'bǎ',   en: 'things with handles (chairs, knives, umbrellas, keys)' },
  jian4: { hz: '件', py: 'jiàn', en: 'matters, clothing, luggage' },
  bei:   { hz: '杯', py: 'bēi',  en: 'cups of drink' },
  ping:  { hz: '瓶', py: 'píng', en: 'bottles' },
  kuai:  { hz: '块', py: 'kuài', en: 'pieces, chunks, money' },
  shuang:{ hz: '双', py: 'shuāng', en: 'pairs (shoes, chopsticks, hands, eyes)' },
  liang: { hz: '辆', py: 'liàng', en: 'vehicles' },
  tai:   { hz: '台', py: 'tái',  en: 'machines, electronics' },
  wei:   { hz: '位', py: 'wèi',  en: 'people (polite/formal)' },
  jian1: { hz: '间', py: 'jiān', en: 'rooms' },
  suo:   { hz: '所', py: 'suǒ',  en: 'schools, hospitals, institutions' },
  jia:   { hz: '家', py: 'jiā',  en: 'families, companies, stores, restaurants' },
  zuo:   { hz: '座', py: 'zuò',  en: 'buildings, mountains, bridges, cities' },
  ke:    { hz: '棵', py: 'kē',   en: 'trees, plants' },
  duo:   { hz: '朵', py: 'duǒ',  en: 'flowers, clouds' },
  feng:  { hz: '封', py: 'fēng', en: 'letters, emails' },
  fen4:  { hz: '份', py: 'fèn',  en: 'copies, portions, servings, jobs' },
  zhi1:  { hz: '支', py: 'zhī',  en: 'pens, pencils, sticks, songs' },
  shou:  { hz: '首', py: 'shǒu', en: 'songs, poems' },
  pian:  { hz: '篇', py: 'piān', en: 'articles, essays' },
  bu4:   { hz: '部', py: 'bù',   en: 'movies, novels, machines, phones' },
  jia4:  { hz: '架', py: 'jià',  en: 'planes, pianos, cameras' },
  fu:    { hz: '幅', py: 'fú',   en: 'paintings, pictures, maps' },
  jie:   { hz: '节', py: 'jié',  en: 'classes, lessons, sections, batteries' },
  men2:  { hz: '门', py: 'mén',  en: 'courses, subjects, skills' },
  ceng:  { hz: '层', py: 'céng', en: 'floors, layers' },
  dun:   { hz: '顿', py: 'dùn', en: 'meals' },
  chang: { hz: '场', py: 'chǎng', en: 'performances, games, events, rain/snow' },
  tao:   { hz: '套', py: 'tào',  en: 'sets (clothes, rooms, series)' },
  pian4: { hz: '片', py: 'piàn', en: 'slices, areas, scenes' },
  ke4:   { hz: '颗', py: 'kē',   en: 'small round things (stars, hearts, teeth, gems)' },
  li:    { hz: '粒', py: 'lì',   en: 'grains, pills, tiny things' },
  duan:  { hz: '段', py: 'duàn', en: 'sections, periods of time, passages' },
  ding:  { hz: '顶', py: 'dǐng', en: 'hats, tents' },
  ci:    { hz: '次', py: 'cì',   en: 'times, occurrences' },
  pan:   { hz: '盘', py: 'pán',  en: 'plates of food, games (chess)' },
  wan:   { hz: '碗', py: 'wǎn',  en: 'bowls of food/drink' },
  dai:   { hz: '袋', py: 'dài',  en: 'bags of things' },
  he:    { hz: '盒', py: 'hé',   en: 'boxes of things' },
  suo3:  { hz: '把', py: 'bǎ',   en: 'locks, chairs' },
  shan:  { hz: '扇', py: 'shàn', en: 'doors, windows' },
  zhan:  { hz: '盏', py: 'zhǎn', en: 'lamps' },
  mian:  { hz: '面', py: 'miàn', en: 'walls, mirrors, flags' },
  kou:   { hz: '口', py: 'kǒu',  en: 'family members, wells' },
  tou:   { hz: '头', py: 'tóu',  en: 'large livestock (cows, elephants)' },
  pi:    { hz: '匹', py: 'pǐ',   en: 'horses' },
  suo2:  { hz: '所', py: 'suǒ',  en: 'houses, institutions' },
};

// ── Explicit overrides — hanzi → measure word key(s) ──
const EXPLICIT = {
  // People — 个 is standard, 位 for polite contexts
  '人': ['ge'], '孩子': ['ge'], '女孩儿': ['ge'], '男孩儿': ['ge'],
  '学生': ['ge', 'wei'], '中学生': ['ge', 'wei'], '小学生': ['ge', 'wei'],
  '老师': ['ge', 'wei'], '同学': ['ge', 'wei'], '朋友': ['ge', 'wei'],
  '医生': ['ge', 'wei'], '司机': ['ge', 'wei'], '服务员': ['ge', 'wei'],
  '经理': ['ge', 'wei'], '校长': ['ge', 'wei'], '教授': ['ge', 'wei'],
  '警察': ['ge', 'wei'], '律师': ['ge', 'wei'], '护士': ['ge', 'wei'],
  '记者': ['ge', 'wei'], '科学家': ['ge', 'wei'], '艺术家': ['ge', 'wei'],
  '作家': ['ge', 'wei'], '画家': ['ge', 'wei'], '运动员': ['ge', 'wei'],
  '导演': ['ge', 'wei'], '演员': ['ge', 'wei'], '歌手': ['ge', 'wei'],
  '厨师': ['ge', 'wei'], '工人': ['ge', 'wei'], '农民': ['ge', 'wei'],
  '商人': ['ge', 'wei'], '客人': ['ge', 'wei'], '邻居': ['ge', 'wei'],
  '丈夫': ['ge', 'wei'], '妻子': ['ge', 'wei'], '先生': ['ge', 'wei'],
  '女士': ['ge', 'wei'], '小姐': ['ge', 'wei'], '太太': ['ge', 'wei'],
  '姑娘': ['ge', 'wei'], '男人': ['ge'], '女人': ['ge'],
  '老人': ['ge', 'wei'], '年轻人': ['ge', 'wei'],
  '爸爸': ['ge', 'wei'], '妈妈': ['ge', 'wei'], '哥哥': ['ge', 'wei'],
  '姐姐': ['ge', 'wei'], '弟弟': ['ge', 'wei'], '妹妹': ['ge', 'wei'],
  '爷爷': ['ge', 'wei'], '奶奶': ['ge', 'wei'], '叔叔': ['ge', 'wei'],
  '阿姨': ['ge', 'wei'], '儿子': ['ge'], '女儿': ['ge'],
  '宝宝': ['ge'], '婴儿': ['ge'], '青年': ['ge', 'wei'],
  '观众': ['ge', 'wei'], '听众': ['ge', 'wei'],
  '英雄': ['ge', 'wei'], '天才': ['ge', 'wei'],

  // Animals
  '猫': ['zhi3'], '狗': ['zhi3', 'tiao'], '鸟': ['zhi3'],
  '鱼': ['tiao'], '鸡': ['zhi3'], '牛': ['tou'],
  '马': ['pi'], '羊': ['zhi3'], '猪': ['tou'],
  '龙': ['tiao'], '虎': ['zhi3'], '蛇': ['tiao'],
  '兔子': ['zhi3'], '老虎': ['zhi3'], '熊猫': ['zhi3'],
  '大象': ['tou'], '猴子': ['zhi3'], '老鼠': ['zhi3'],
  '蝴蝶': ['zhi3'], '蜜蜂': ['zhi3'], '虫子': ['zhi3', 'tiao'],
  '动物': ['zhi3', 'ge'], '宠物': ['zhi3', 'ge'],

  // Books & publications
  '书': ['ben'], '词典': ['ben'], '字典': ['ben'],
  '杂志': ['ben'], '日记': ['ben'], '小说': ['ben', 'bu4'],
  '故事': ['ge'], '报纸': ['zhang', 'fen4'],
  '文章': ['pian'], '作文': ['pian'],
  '诗': ['shou'], '歌': ['shou'], '歌曲': ['shou'],
  '音乐': ['shou', 'ge'], '曲子': ['shou'],

  // Flat things — 张
  '纸': ['zhang'], '照片': ['zhang'], '地图': ['zhang', 'fu'],
  '桌子': ['zhang'], '床': ['zhang'], '票': ['zhang'],
  '卡': ['zhang'], '名片': ['zhang'], '信用卡': ['zhang'],
  '脸': ['zhang'], '嘴': ['zhang'], '画': ['zhang', 'fu'],
  '图片': ['zhang'], '海报': ['zhang'], '椅子': ['ba'],

  // Vehicles — 辆
  '车': ['liang'], '汽车': ['liang'], '自行车': ['liang'],
  '公共汽车': ['liang'], '出租车': ['liang'], '火车': ['liang'],
  '卡车': ['liang'], '摩托车': ['liang'], '救护车': ['liang'],

  // Planes & cameras — 架
  '飞机': ['jia4'], '钢琴': ['jia4'], '照相机': ['jia4', 'bu4'],
  '相机': ['jia4', 'bu4'],

  // Machines & electronics — 台
  '电脑': ['tai'], '电视': ['tai'], '手机': ['bu4', 'ge'],
  '电话': ['bu4', 'ge'], '空调': ['tai'], '洗衣机': ['tai'],
  '冰箱': ['tai'], '电梯': ['bu4', 'tai'], '机器': ['tai'],
  '电视机': ['tai'], '收音机': ['tai'], '打印机': ['tai'],
  '电风扇': ['tai'],

  // Long/thin things — 条
  '路': ['tiao'], '河': ['tiao'], '街': ['tiao'],
  '裤子': ['tiao'], '领带': ['tiao'], '围巾': ['tiao'],
  '绳子': ['tiao'], '线': ['tiao'], '腿': ['tiao'],
  '胳膊': ['tiao'], '尾巴': ['tiao'], '消息': ['tiao', 'ge'],
  '新闻': ['tiao', 'ge'], '毛巾': ['tiao'], '被子': ['tiao', 'zhang'],
  '项链': ['tiao'], '短信': ['tiao'], '信息': ['tiao', 'ge'],
  '规则': ['tiao'], '法律': ['tiao'], '建议': ['tiao', 'ge'],
  '意见': ['tiao', 'ge'], '公路': ['tiao'],

  // Rooms — 间
  '房间': ['jian1'], '卧室': ['jian1'], '教室': ['jian1'],
  '办公室': ['jian1'], '厕所': ['jian1'], '客厅': ['jian1', 'ge'],
  '厨房': ['jian1'], '浴室': ['jian1'], '洗手间': ['jian1'],
  '卫生间': ['jian1'],

  // Buildings / large structures — 座
  '山': ['zuo'], '桥': ['zuo'], '城市': ['zuo', 'ge'],
  '楼': ['zuo'], '建筑': ['zuo'], '城堡': ['zuo'],
  '庙': ['zuo'], '塔': ['zuo'], '雕像': ['zuo'],
  '大楼': ['zuo'], '图书馆': ['zuo', 'ge'],

  // Institutions — 所/家
  '学校': ['suo2', 'ge'], '医院': ['suo2', 'jia'], '大学': ['suo2', 'ge'],
  '公司': ['jia'], '银行': ['jia'], '商店': ['jia'],
  '饭店': ['jia'], '餐厅': ['jia'], '超市': ['jia'],
  '工厂': ['jia'], '宾馆': ['jia'], '酒店': ['jia'],
  '咖啡馆': ['jia'], '理发店': ['jia'], '药店': ['jia'],
  '书店': ['jia'], '花店': ['jia'], '面包店': ['jia'],
  '便利店': ['jia'], '网吧': ['jia'], '酒吧': ['jia'],
  '博物馆': ['ge', 'jia'], '电影院': ['jia', 'ge'],
  '幼儿园': ['suo2', 'ge'], '小学': ['suo2', 'ge'],
  '中学': ['suo2', 'ge'],

  // Clothing — 件
  '衣服': ['jian4'], '外套': ['jian4'], '大衣': ['jian4'],
  '毛衣': ['jian4'], '衬衫': ['jian4'], '上衣': ['jian4'],
  '裙子': ['tiao'], '西装': ['tao', 'jian4'], '旗袍': ['jian4'],
  '行李': ['jian4'], '事情': ['jian4'], '事': ['jian4'],
  '礼物': ['jian4', 'ge'], '作品': ['jian4'], '工具': ['jian4', 'ge'],
  '乐器': ['jian4', 'ge'], '玩具': ['jian4', 'ge'],
  '家具': ['jian4'], '商品': ['jian4', 'ge'],

  // Shoes, socks, etc. — 双
  '鞋': ['shuang'], '鞋子': ['shuang'], '袜子': ['shuang'],
  '手套': ['shuang'], '筷子': ['shuang'], '眼睛': ['shuang'],
  '耳朵': ['zhi3', 'ge'], '手': ['shuang', 'zhi3'],

  // Doors/windows — 扇
  '门': ['shan'], '窗户': ['shan'],

  // Hats — 顶
  '帽子': ['ding'],

  // Trees — 棵
  '树': ['ke'], '草': ['ke', 'ge'],

  // Flowers — 朵
  '花': ['duo'], '云': ['duo'],

  // Small round things — 颗
  '星星': ['ke4'], '心': ['ke4'], '牙': ['ke4'],
  '牙齿': ['ke4'], '珠子': ['ke4'], '钻石': ['ke4'],
  '糖': ['ke4', 'kuai'], '球': ['ge'],

  // Letters & emails — 封
  '信': ['feng'], '邮件': ['feng'],

  // Copies/portions — 份
  '工作': ['fen4', 'ge'], '报告': ['fen4'], '合同': ['fen4'],
  '材料': ['fen4'], '文件': ['fen4'], '菜单': ['fen4'],
  '礼品': ['fen4'], '资料': ['fen4'],

  // Pens — 支
  '笔': ['zhi1'], '铅笔': ['zhi1'], '毛笔': ['zhi1'],
  '钢笔': ['zhi1'], '蜡烛': ['zhi1', 'ge'],

  // Cups of drink — 杯
  '茶': ['bei'], '咖啡': ['bei'], '水': ['bei', 'ge'],
  '牛奶': ['bei', 'ge'], '果汁': ['bei', 'ge'],
  '啤酒': ['bei', 'ping'], '酒': ['bei', 'ping'],
  '可乐': ['bei', 'ping'],

  // Bowls — 碗
  '饭': ['wan', 'dun'], '面条': ['wan', 'ge'], '米饭': ['wan', 'ge'],
  '粥': ['wan', 'ge'], '汤': ['wan', 'ge'],

  // Plates — 盘
  '菜': ['pan', 'ge'],

  // Pieces/chunks — 块
  '蛋糕': ['kuai', 'ge'], '肉': ['kuai'], '石头': ['kuai'],
  '地': ['kuai'], '面包': ['kuai', 'ge'], '饼干': ['kuai'],
  '巧克力': ['kuai'], '手表': ['kuai'], '表': ['kuai'],
  '橡皮': ['kuai'], '肥皂': ['kuai'], '布': ['kuai'],
  '糖果': ['kuai', 'ke4'],

  // Slices/areas — 片
  '叶子': ['pian4'], '面积': ['pian4'],

  // Movies / phones — 部
  '电影': ['bu4'], '手机': ['bu4', 'ge'],
  '小说': ['bu4', 'ben'], '电话': ['bu4', 'ge'],
  '法律': ['bu4', 'tiao'],

  // Meals — 顿
  '早饭': ['dun'], '午饭': ['dun'], '晚饭': ['dun'],
  '早餐': ['dun'], '午餐': ['dun'], '晚餐': ['dun'],
  '饭': ['dun', 'wan'],

  // Events/performances — 场
  '比赛': ['chang'], '考试': ['chang', 'ge'], '演出': ['chang'],
  '音乐会': ['chang'], '电影': ['bu4', 'chang'], '雨': ['chang'],
  '雪': ['chang'], '梦': ['chang', 'ge'], '战争': ['chang'],
  '婚礼': ['chang', 'ge'], '会议': ['chang', 'ge'],

  // Courses/subjects — 门
  '课': ['jie', 'men2'], '语言': ['men2', 'ge'], '科目': ['men2'],
  '技术': ['men2', 'ge'],

  // Classes/lessons — 节
  '课': ['jie', 'men2'],

  // Floors — 层
  '楼': ['ceng', 'zuo'],

  // Sets — 套
  '房子': ['tao', 'ge'], '邮票': ['tao', 'zhang'],

  // Sections/periods — 段
  '时间': ['duan'], '距离': ['duan'], '路': ['tiao', 'duan'],
  '历史': ['duan'], '感情': ['duan'],

  // Things with handles — 把
  '刀': ['ba'], '伞': ['ba'], '钥匙': ['ba'],
  '椅子': ['ba'], '扇子': ['ba'], '锁': ['ba'],
  '勺子': ['ba'], '梳子': ['ba'], '剪刀': ['ba'],
  '尺子': ['ba'],

  // Fruits — 个 (standard)
  '苹果': ['ge'], '香蕉': ['ge', 'tiao'], '橘子': ['ge'],
  '西瓜': ['ge'], '葡萄': ['ke4', 'ge'], '草莓': ['ge', 'ke4'],
  '桃': ['ge'], '梨': ['ge'], '芒果': ['ge'],
  '柠檬': ['ge'], '樱桃': ['ke4'],

  // Vegetables
  '白菜': ['ke', 'ge'], '萝卜': ['ge'], '土豆': ['ge'],
  '番茄': ['ge'], '洋葱': ['ge'], '黄瓜': ['tiao', 'ge'],
  '辣椒': ['ge'], '茄子': ['ge'],

  // Food items
  '鸡蛋': ['ge'], '饺子': ['ge'], '包子': ['ge'],
  '月饼': ['ge', 'kuai'], '粽子': ['ge'], '馒头': ['ge'],
  '饼': ['ge', 'zhang'], '面包': ['ge', 'kuai'],
  '三明治': ['ge'], '汉堡': ['ge'], '比萨': ['ge', 'kuai'],
  '寿司': ['ge'], '豆腐': ['kuai'], '巧克力': ['kuai', 'ge'],
  '冰淇淋': ['ge'], '水果': ['ge'],
  '蔬菜': ['ge'], '零食': ['ge', 'dai'],

  // Furniture — various
  '沙发': ['ge', 'zhang'], '柜子': ['ge'],
  '书架': ['ge'], '桌子': ['zhang'],

  // Body parts
  '头': ['ge'], '脚': ['zhi3', 'shuang'], '手指': ['ge', 'zhi3'],
  '鼻子': ['ge'], '嘴巴': ['zhang'], '肩膀': ['ge'],
  '肚子': ['ge'], '头发': ['ge'],
  '身体': ['ge'], '心脏': ['ke4', 'ge'],

  // Places
  '地方': ['ge'], '国家': ['ge'], '世界': ['ge'],
  '公园': ['ge'], '机场': ['ge'], '车站': ['ge'],
  '码头': ['ge'], '港口': ['ge'], '广场': ['ge'],
  '市场': ['ge'], '操场': ['ge'], '游泳池': ['ge'],
  '农场': ['ge'], '岛': ['ge', 'zuo'], '湖': ['ge'],
  '海': ['ge'], '沙漠': ['ge', 'pian4'],
  '森林': ['pian4', 'ge'], '草地': ['pian4', 'kuai'],

  // Time-related
  '小时': ['ge'], '分钟': ['ge'], '秒': ['ge'],
  '天': ['ge'], '星期': ['ge'], '月': ['ge'],
  '年': ['ge'], '世纪': ['ge'], '周末': ['ge'],
  '假期': ['ge'], '节日': ['ge'], '生日': ['ge'],
  '日子': ['ge'], '季节': ['ge'], '春天': ['ge'],
  '夏天': ['ge'], '秋天': ['ge'], '冬天': ['ge'],

  // Abstract — 个 (default) or specific
  '问题': ['ge'], '办法': ['ge'], '方法': ['ge'],
  '主意': ['ge'], '想法': ['ge'], '原因': ['ge'],
  '道理': ['ge'], '机会': ['ge'], '条件': ['ge'],
  '目标': ['ge'], '梦想': ['ge'], '希望': ['ge'],
  '计划': ['ge'], '决定': ['ge'], '选择': ['ge'],
  '习惯': ['ge'], '爱好': ['ge'], '特点': ['ge'],
  '优点': ['ge'], '缺点': ['ge'], '秘密': ['ge'],
  '故事': ['ge'], '笑话': ['ge'], '经验': ['ge', 'ci'],
  '教训': ['ge', 'ci'], '例子': ['ge'], '消息': ['ge', 'tiao'],
  '答案': ['ge'], '结果': ['ge'], '效果': ['ge'],
  '影响': ['ge'], '印象': ['ge'], '感觉': ['ge'],
  '心情': ['ge'], '态度': ['ge'], '性格': ['ge'],
  '能力': ['ge', 'ge'], '道歉': ['ge'],
  '错误': ['ge'], '困难': ['ge'],
  '成功': ['ge', 'ci'], '失败': ['ge', 'ci'],

  // Languages/words
  '字': ['ge'], '词': ['ge'], '句子': ['ge'],
  '名字': ['ge'], '号码': ['ge'], '地址': ['ge'],
  '电话号码': ['ge'], '密码': ['ge'],

  // Money-related
  '钱': ['kuai'], '价格': ['ge'],

  // Weather — no MW (mass nouns), but some have specific
  '风': ['chang', 'ge'], '太阳': ['ge'],
  '月亮': ['ge'],

  // Sports/games
  '足球': ['ge'], '篮球': ['ge'], '排球': ['ge'],
  '乒乓球': ['ge'], '羽毛球': ['ge'], '网球': ['ge'],
  '运动': ['ge'],

  // Technology
  '网站': ['ge'], '软件': ['ge'], '程序': ['ge'],
  '网络': ['ge'], '数据': ['ge'], '密码': ['ge'],
  '账号': ['ge'], '网页': ['ge'],

  // Walls, mirrors — 面
  '墙': ['mian'], '镜子': ['mian'],

  // Lamps — 盏
  '灯': ['zhan'],

  // ── Mistyped nouns (listed as verb/adj/etc but genuinely need MW) ──
  '奶': ['bei', 'ge'], '国': ['ge'], '油': ['ping', 'ge'],
  '药': ['ge', 'ping'], '市': ['ge', 'zuo'], '碗': ['ge'],
  '蛋': ['ge'], '钟': ['ge'], '证': ['ge', 'zhang'],
  '村': ['ge'], '皮': ['kuai', 'zhang'], '铁': ['kuai'],
  '环': ['ge'], '金': ['kuai'], '银': ['kuai'],
  '土': ['kuai'], '组': ['ge'], '团': ['ge'],
};

// ── Entries that should NEVER get measure words ──
// (adverbs, phrases, time expressions, verb-only entries misclassified as nouns)
const SKIP_IDS = new Set([
  // Adverbs / phrases wrongly typed as noun
  '一起', '一点儿', '有些', '真的', '一边', '还有', '重新', '平时',
  '从小', '不一定', '不如', '不太', '不要', '只能', '就要', '经常',
  '快要', '一定', '今后', '一般', '多久', '眼前', '只有', '如何',
  '通常', '实际上', '大概', '始终', '将近',
  // Locational phrases (not countable)
  '路上', '车上', '家里', '左边', '右边', '前边', '后边', '上边', '下边',
  '东边', '西边', '南边', '北边', '对面', '旁边', '附近', '中间',
  '里面', '外面', '上面', '下面', '前面', '后面', '左面', '右面',
  '楼上', '楼下', '底下', '背后',
  // Direction / scope / unit expressions — grammatical nouns sometimes, but
  // not useful classifier-drill targets.
  '中', '前', '左', '右', '最后', '国外', '零下', '公里', '前后',
  // Pure verbs misclassified as noun
  '听到', '回去', '看病', '记得', '忘记', '帮忙', '上班', '下班', '起床',
  // Time that can't take MW in usual sense
  '今年', '去年', '明年', '今天', '昨天', '明天', '现在', '以前', '以后',
  '后来', '刚才', '最近', '将来', '目前', '当时', '上午', '下午', '早上',
  '晚上', '中午', '半年',
  // Negatives / modals / conjunctions
  '没有', '没关系', '不用', '不过', '不但', '不仅', '不管', '不论',
  // Misc abstract non-countable
  '有时候', '到处', '有人', '各地', '一切', '各位',
  '大部分', '其中', '之间', '以来', '以内', '以外', '之前', '之后',
  '左右', '大约', '差不多', '至少', '甚至', '尤其', '另外', '此外',
]);

// ── Pattern-based assignment — fallback for nouns not in EXPLICIT ──
function assignByPattern(english, hanzi, id) {
  // Hard skip list takes priority
  if (SKIP_IDS.has(id) || SKIP_IDS.has(hanzi)) return null;

  const en = english.toLowerCase();

  // Skip non-countable / verb-like entries by pattern
  if (/^(to |go |get |see |come |make |take |do |have |be )/.test(en)) return null;
  if (/^(remember|forget|help|together|really|some|all|every|each|already|still|often|always|never|also|very|too|just|only|again|perhaps|maybe|probably|certainly|especially|suddenly|gradually|finally|actually|definitely|usually|generally|nearly|almost|quite|rather|pretty|fairly|extremely)/.test(en)) return null;
  if (/side$|^on |^at |^in |^from /.test(en)) return null;
  if (/^(not |don't|no |can |will |about to|how |this |that |since |if |but )/.test(en)) return null;

  // People
  if (/(person|people|man|woman|boy|girl|child|baby|student|teacher|doctor|nurse|driver|worker|manager|boss|chief|professor|officer|soldier|author|writer|artist|player|actor|singer|cook|lawyer|judge|guest|host|neighbor|relative|ancestor|thief|hero|king|queen|prince|princess|god|angel)/.test(en)) return ['ge', 'wei'];
  if (/(friend|husband|wife|father|mother|brother|sister|son|daughter|uncle|aunt|grandfather|grandmother|cousin|nephew|niece|partner)/.test(en)) return ['ge', 'wei'];

  // Animals
  if (/(cat|bird|chicken|hen|duck|goose|rabbit|mouse|rat|monkey|bear|panda|butterfly|bee|insect|bug|ant|spider|frog|turtle|wolf|fox|lion|tiger|elephant|pig|cow|sheep|goat|deer|camel)/.test(en)) return ['zhi3'];
  if (/(fish|snake|dragon|worm|eel)/.test(en)) return ['tiao'];
  if (/(horse)/.test(en)) return ['pi'];
  if (/(animal|pet)/.test(en)) return ['zhi3', 'ge'];

  // Vehicles
  if (/(car|bus|truck|taxi|train|bicycle|bike|motorcycle|ambulance|vehicle)/.test(en)) return ['liang'];
  if (/(plane|airplane|aircraft|helicopter)/.test(en)) return ['jia4'];
  if (/(boat|ship)/.test(en)) return ['tiao', 'ge'];

  // Books
  if (/(book|dictionary|textbook|novel|magazine|diary|journal|notebook|manual)/.test(en)) return ['ben'];

  // Flat things
  if (/(table|desk|bed|paper|ticket|card|photo|photograph|picture|map|poster|painting)/.test(en)) return ['zhang'];

  // Long things
  if (/(road|street|river|highway|path|trail|rope|thread|necklace|belt|towel|scarf|tie|pants|trousers|leg|arm|tail)/.test(en)) return ['tiao'];
  if (/(message|news|text|rule|law|suggestion|opinion|piece of advice)/.test(en)) return ['tiao', 'ge'];

  // Rooms
  if (/(room|bedroom|classroom|office|bathroom|kitchen|toilet|restroom)/.test(en)) return ['jian1'];

  // Large structures
  if (/(mountain|bridge|building|tower|statue|temple|castle|dam)/.test(en)) return ['zuo'];

  // Institutions
  if (/(school|hospital|university|college|kindergarten)/.test(en)) return ['suo2', 'ge'];
  if (/(company|bank|store|shop|restaurant|hotel|factory|bar|cafe|bakery|pharmacy)/.test(en)) return ['jia'];

  // Clothing
  if (/(shirt|jacket|coat|sweater|dress|suit|uniform|vest)/.test(en)) return ['jian4'];
  if (/(skirt)/.test(en)) return ['tiao'];
  if (/(shoe|sock|glove)/.test(en)) return ['shuang'];
  if (/(hat|cap)/.test(en)) return ['ding'];

  // Electronics/machines
  if (/(computer|tv|television|air conditioner|washing machine|refrigerator|fridge|elevator|machine|fan|radio|printer)/.test(en)) return ['tai'];
  if (/(phone|cell|mobile)/.test(en)) return ['bu4', 'ge'];
  if (/(movie|film)/.test(en)) return ['bu4'];

  // Furniture
  if (/(chair|umbrella|key|knife|scissors|spoon|lock|comb|ruler|fan)/.test(en)) return ['ba'];

  // Trees/plants
  if (/(tree|plant|grass|bush)/.test(en)) return ['ke'];

  // Flowers
  if (/(flower|cloud)/.test(en)) return ['duo'];

  // Stars/teeth/hearts
  if (/(star|tooth|teeth|heart|pearl|gem|diamond|seed|grain|bullet)/.test(en)) return ['ke4'];

  // Songs/poems
  if (/(song|poem|piece of music)/.test(en)) return ['shou'];

  // Letters/emails
  if (/^(letter|email|e-mail)$/.test(en) || /\b(letter|email)\b/.test(en)) return ['feng'];

  // Pens
  if (/(pen|pencil|brush|candle)/.test(en)) return ['zhi1'];

  // Articles/essays
  if (/(article|essay|composition)/.test(en)) return ['pian'];

  // Courses
  if (/(course|subject|class|lesson|skill|language|art)/.test(en) && !/room/.test(en)) return ['men2', 'ge'];

  // Meals
  if (/(breakfast|lunch|dinner|supper|meal)/.test(en)) return ['dun'];

  // Events
  if (/(game|match|competition|contest|performance|show|concert|ceremony|war|battle|exam|test|meeting|conference|wedding)/.test(en)) return ['chang', 'ge'];

  // Cups of drink
  if (/(tea|coffee|juice|milk|water|beer|wine|cola|soda|drink|beverage)/.test(en)) return ['bei'];

  // Bowls
  if (/(rice|noodle|soup|porridge|congee)/.test(en)) return ['wan'];

  // Pieces
  if (/(cake|bread|meat|stone|rock|soap|chocolate|cheese|butter|tofu|watch|eraser)/.test(en)) return ['kuai'];

  // Money
  if (/(money|cash|yuan|dollar|coin)/.test(en)) return ['kuai', 'ge'];

  // Fruit (default individual)
  if (/(apple|orange|banana|watermelon|grape|strawberry|peach|pear|mango|lemon|cherry|fruit|tomato|potato|onion|pepper|cucumber|eggplant|carrot|vegetable|egg|dumpling|bun|mooncake)/.test(en)) return ['ge'];

  // Time periods
  if (/(hour|minute|second|day|week|month|year|century|weekend|holiday|season|spring|summer|autumn|fall|winter|birthday|festival|vacation)/.test(en)) return ['ge'];

  // Places
  if (/(place|country|city|town|village|park|station|airport|harbor|port|square|market|playground|farm|island|lake|sea|ocean|desert|forest|garden|street|area|zone|district|province|continent)/.test(en)) return ['ge'];

  // Abstract — default to 个
  if (/(idea|thought|reason|problem|question|answer|result|effect|influence|impression|feeling|mood|attitude|character|personality|ability|habit|hobby|feature|advantage|disadvantage|secret|joke|experience|lesson|example|chance|opportunity|condition|goal|dream|hope|plan|decision|choice|mistake|error|difficulty|success|failure|method|way|style|type|kind|sort)/.test(en)) return ['ge'];

  // Default
  return ['ge'];
}

// ── Build the mapping ──
// Process nouns first, then also include ANY vocab entry that has an explicit override
// (many common nouns like 猫,书,路 are misclassified as verbs in the data)
const mapping = {};
let explicitCount = 0;
let patternCount = 0;
let skippedCount = 0;

for (const noun of nouns) {
  // Skip list takes priority over everything
  if (SKIP_IDS.has(noun.id) || SKIP_IDS.has(noun.hanzi)) {
    skippedCount++;
    continue;
  }
  // Check explicit override first
  if (EXPLICIT[noun.hanzi]) {
    mapping[noun.id] = EXPLICIT[noun.hanzi];
    explicitCount++;
  } else {
    const result = assignByPattern(noun.english, noun.hanzi, noun.id);
    if (result) {
      mapping[noun.id] = result;
      patternCount++;
    } else {
      // Skip non-countable entries (verb-like things misclassified as nouns)
      skippedCount++;
    }
  }
}

// Also add entries for non-noun vocab that has explicit MW overrides
// (handles misclassified entries like 猫="verb", 书="verb", etc.)
let crossTypeCount = 0;
for (const entry of data) {
  if (entry.type === 'noun') continue; // Already processed above
  if (mapping[entry.id]) continue; // Already assigned
  if (SKIP_IDS.has(entry.id) || SKIP_IDS.has(entry.hanzi)) continue;
  if (EXPLICIT[entry.hanzi]) {
    mapping[entry.id] = EXPLICIT[entry.hanzi];
    crossTypeCount++;
  }
}

// Hand-reviewed entries already in the file win (see header).
let preservedCount = 0;
if (existing?.NOUN_MW) {
  const missing = Object.keys(mapping).filter((id) => !(id in existing.NOUN_MW));
  if (missing.length) {
    console.log(`Generated but not in ${TARGET} (${ADD_MISSING ? 'adding' : 'review, then --add-missing'}):`);
    for (const id of missing) console.log(`  ${id}: [${mapping[id].join(', ')}]`);
  }
  const next = {};
  for (const [id, keys] of Object.entries(existing.NOUN_MW)) {
    next[id] = keys;
    preservedCount++;
  }
  if (ADD_MISSING) for (const id of missing) next[id] = mapping[id];
  for (const id of Object.keys(mapping)) delete mapping[id];
  Object.assign(mapping, next);
}
if (existing?.MW_DEFS) {
  for (const [key, def] of Object.entries(existing.MW_DEFS)) MW[key] = def;
}

console.log(`Preserved from ${TARGET}: ${preservedCount}${FRESH ? ' (--fresh: none)' : ''}`);
console.log(`Explicit overrides (nouns): ${explicitCount}`);
console.log(`Pattern-matched: ${patternCount}`);
console.log(`Cross-type explicit: ${crossTypeCount}`);
console.log(`Skipped (non-countable): ${skippedCount}`);
console.log(`Total assigned: ${Object.keys(mapping).length}`);

// ── Generate the output file ──
// Format: export as { mwDefs, nounMeasureWords }
let output = `// ── Measure word assignments for nouns ──
// Generated by scripts/generate-measure-words.mjs, then reviewed by hand.
// Re-running the script MERGES: existing entries and everything after NOUN_MW are kept.
// Each noun ID maps to an array of measure word keys (first = most common)

// Measure word definitions — shared reference
export const MW_DEFS = {\n`;

// Output measure word definitions
for (const [key, mw] of Object.entries(MW)) {
  output += `  ${key}: { hz: '${mw.hz}', py: '${mw.py}', en: '${mw.en}' },\n`;
}
output += `};\n\n`;

output += `// Noun → measure word key mapping\n`;
output += `// First key is the most common/standard choice\n`;
output += `export const NOUN_MW = {\n`;

// Sort by ID for readability
const sorted = Object.entries(mapping).sort((a, b) => a[0].localeCompare(b[0], 'zh'));
for (const [id, keys] of sorted) {
  output += `  '${id}': [${keys.map(k => `'${k}'`).join(', ')}],\n`;
}
output += `};\n`;
// Everything after NOUN_MW in the current file (NOUN_MW_ALSO_OK, …) is hand-written.
if (existingTail) output += existingTail;

writeFileSync(OUT, output);
console.log(`\nWritten to ${OUT}`);
