#!/usr/bin/env node
/**
 * assign-topics.mjs
 * Assigns semantic topic tags to every word in hsk-vocabulary.json
 * Run: node scripts/assign-topics.mjs
 */
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const vocabPath = join(__dirname, '..', 'src', 'hsk-vocabulary.json');
const vocab = JSON.parse(readFileSync(vocabPath, 'utf-8'));

// ============================================================
// TOPIC DEFINITIONS: id → { name, icon, description }
// ============================================================
const TOPIC_DEFS = {
  seasons:       { name: 'Seasons',               icon: '🌸' },
  weather:       { name: 'Weather & Climate',      icon: '🌤️' },
  nature:        { name: 'Nature & Landscape',     icon: '🌿' },
  animals:       { name: 'Animals',                icon: '🐾' },
  family:        { name: 'Family & Relatives',     icon: '👨‍👩‍👧‍👦' },
  people:        { name: 'People & Identity',      icon: '👤' },
  body:          { name: 'Body & Health',           icon: '🫀' },
  health:        { name: 'Health & Medicine',       icon: '🏥' },
  emotions:      { name: 'Emotions & Feelings',    icon: '💭' },
  colors:        { name: 'Colors',                 icon: '🎨' },
  numbers:       { name: 'Numbers & Counting',     icon: '🔢' },
  time:          { name: 'Time & Duration',         icon: '⏰' },
  calendar:      { name: 'Calendar & Dates',        icon: '📅' },
  food:          { name: 'Food & Cooking',          icon: '🍜' },
  drinks:        { name: 'Drinks & Beverages',      icon: '🍵' },
  school:        { name: 'School & Education',      icon: '🎓' },
  transport:     { name: 'Transportation',          icon: '🚗' },
  directions:    { name: 'Directions & Position',   icon: '🧭' },
  places:        { name: 'Places & Buildings',      icon: '🏛️' },
  home:          { name: 'Home & Furniture',        icon: '🏠' },
  jobs:          { name: 'Jobs & Professions',      icon: '💼' },
  sports:        { name: 'Sports & Exercise',       icon: '⚽' },
  clothing:      { name: 'Clothing & Accessories',  icon: '👔' },
  tech:          { name: 'Technology & Internet',    icon: '💻' },
  money:         { name: 'Money & Shopping',         icon: '💰' },
  communication: { name: 'Communication & Language', icon: '💬' },
  entertainment: { name: 'Arts & Entertainment',     icon: '🎭' },
  geography:     { name: 'Geography & Countries',    icon: '🌍' },
  travel:        { name: 'Travel & Tourism',         icon: '✈️' },
  work:          { name: 'Work & Business',          icon: '🏢' },
  society:       { name: 'Society & Government',     icon: '🏛️' },
  science:       { name: 'Science & Industry',       icon: '🔬' },
  'daily life':  { name: 'Daily Life',               icon: '🌅' },
  social:        { name: 'Social & Greetings',       icon: '🤝' },
  thinking:      { name: 'Thinking & Knowledge',     icon: '🧠' },
  movement:      { name: 'Movement & Action',        icon: '🏃' },
  descriptions:  { name: 'Descriptions & Properties', icon: '📝' },
  evaluation:    { name: 'Evaluation & Quality',     icon: '⭐' },
  change:        { name: 'Change & Process',         icon: '🔄' },
  quantity:      { name: 'Quantity & Degree',         icon: '📊' },
  'reading & writing': { name: 'Reading & Writing',  icon: '📖' },
  relationships: { name: 'Relationships',            icon: '💑' },
  competition:   { name: 'Competition & Success',    icon: '🏆' },
  life:          { name: 'Life & Existence',         icon: '🌱' },
  ability:       { name: 'Ability & Effort',         icon: '💪' },
};

// ============================================================
// WORD → TOPICS mapping (by vocab ID)
// ============================================================
const topicMap = {};

function assign(ids, topics) {
  if (typeof ids === 'string') ids = [ids];
  if (typeof topics === 'string') topics = [topics];
  for (const id of ids) {
    if (!topicMap[id]) topicMap[id] = [];
    for (const t of topics) {
      if (!topicMap[id].includes(t)) topicMap[id].push(t);
    }
  }
}

// ── Seasons ──
assign(['春天', '春节'], ['seasons', 'calendar']);
assign(['夏天'], ['seasons']);
assign(['秋天'], ['seasons']);
assign(['冬天'], ['seasons']);

// ── Weather & Climate ──
assign(['天气', '气温', '温度', '气候'], ['weather']);
assign(['雨', '下雨'], ['weather', 'nature']);
assign(['雪', '下雪'], ['weather', 'nature']);
assign(['风', '风险'], ['weather']);
assign(['晴', '晴天'], ['weather']);
assign(['阴', '阴天'], ['weather']);
assign(['云', '多云'], ['weather', 'nature']);
assign(['冷'], ['weather', 'emotions']);
assign(['热'], ['weather']);
assign(['暖和', '温暖'], ['weather']);
assign(['凉快', '凉', '凉水'], ['weather']);
assign(['预报'], ['weather']);
assign(['零下'], ['weather', 'numbers']);

// ── Nature & Landscape ──
assign(['山', '河', '湖', '海', '大海', '海边'], ['nature']);
assign(['树', '草', '草地'], ['nature']);
assign(['花_flower', '花园'], ['nature']);
assign(['天空', '天上'], ['nature']);
assign(['阳光', '太阳', '月亮', '星星'], ['nature']);
assign(['大自然', '地球'], ['nature']);
assign(['土', '沙子', '石头', '石油', '木头'], ['nature']);
assign(['火_fire', '水'], ['nature']);
assign(['空气'], ['nature']);
assign(['种子'], ['nature']);
assign(['景色'], ['nature', 'travel']);
assign(['光_light'], ['nature']);
assign(['光明'], ['nature']);
assign(['环境', '环保'], ['nature', 'society']);

// ── Animals ──
assign(['猫', '狗', '鸟', '鱼', '鸡', '牛', '羊', '猪', '马', '龙'], ['animals']);

// ── Family & Relatives ──
assign([
  '爸爸', '妈妈', '爷爷', '奶奶', '哥哥', '姐姐', '弟弟', '妹妹',
  '儿子', '女儿', '父亲', '母亲', '爱人', '家人', '全家', '家庭',
  '家长', '亲人', '子女', '家属', '父母', '太太', '先生',
  '男朋友', '女朋友', '老朋友'
], ['family']);

// ── People & Identity ──
assign([
  '人', '男人', '女人', '孩子', '小朋友', '小孩儿', '老人',
  '大人', '青年', '青少年', '少年', '人们', '老百姓', '人民',
  '人类', '人群', '人才', '人员', '人口', '人数',
  '男', '女', '男生', '女生', '男孩儿', '女孩儿',
  '男子', '女子', '老头儿', '老太太', '姑娘',
  '好人', '坏人', '别人', '个人', '华人', '公民',
  '中学生', '大学生', '小学生', '学生', '留学生',
], ['people']);

// ── Body Parts ──
assign([
  '手', '脚', '头_head', '眼睛', '眼', '嘴', '口', '脸', '腿',
  '背_back', '身体', '手指', '头发', '毛', '血', '心', '头脑',
  '皮', '全身', '身上'
], ['body']);

// ── Health & Medicine ──
assign([
  '看病', '医院', '医生', '大夫', '药', '药店', '药片', '药水',
  '生病', '病_illness', '病_ill', '病人', '住院', '出院',
  '检查', '感冒', '受伤', '健康', '营养', '卫生', '卫生间',
  '疼', '痛', '痛苦', '伤', '伤心',
  '中医', '西医',
], ['health']);

// ── Emotions & Feelings ──
assign([
  '开心', '高兴', '快乐', '伤心', '难过', '生气', '气_angry', '火_angry',
  '害怕', '怕', '紧张', '舒服', '难受', '幸福', '痛苦',
  '满意', '不满', '不安', '感动_touch_v', '感动_touched',
  '累', '困', '饿', '渴', '饱', '急_urgent', '急_anxious',
  '欢乐', '乐_happy', '乐观', '担心', '烦',
  '心情', '感觉_feel', '感觉_feeling', '感情', '感受', '情感',
  '爱', '爱情', '喜欢', '笑', '哭', '吵架',
  '可怕', '可爱', '麻烦', '奇怪', '好奇',
  '幸运', '孤单', '温暖',
  '激动', '愿望', '希望_hope_v', '希望_hope_n',
], ['emotions']);

// ── Colors ──
assign([
  '红', '蓝', '绿', '黑', '白', '黄',
  '红色', '蓝色', '绿色', '黑色', '白色', '黄色',
  '彩色', '颜色'
], ['colors']);

// ── Numbers & Counting ──
assign([
  '一', '二', '三', '四', '五', '六', '七', '八', '九', '十',
  '百', '千', '万', '亿', '零', '两', '半', '双', '第',
  '数字', '数_count', '数_number', '数量',
], ['numbers']);

// ── Time & Duration ──
assign([
  '时间', '时候', '时', '时刻', '时代',
  '现在', '以前', '以后', '将来', '曾经', '永远', '从前',
  '马上', '立刻', '正在', '正', '已经', '已', '刚', '刚才', '刚刚',
  '一会儿', '一下儿', '小时', '分_minute', '分钟', '刻',
  '久', '一生', '长期', '短期', '近期', '早', '晚', '早已', '早就',
  '半天', '平时', '平常', '日常', '经常', '常常', '常', '常见', '常用',
  '有时候', '随时', '同时', '当时', '那时候', '这时候', '那会儿',
  '以来', '从来', '始终', '自从', '直到', '持续', '连续',
  '往往', '总是', '总', '老是', '一直', '不断',
  '后来', '原来', '今后', '从此',
  '最近', '不久', '目前', '眼前_now',
  '下次', '上次', '次',
  '工夫',
], ['time']);

// ── Calendar & Dates ──
assign([
  '今天', '明天', '昨天', '后天', '前天', '天', '日', '日期', '日子',
  '上午', '下午', '中午', '晚上', '早上', '早晨', '白天',
  '夜', '夜里', '半夜',
  '星期', '星期天', '星期日', '周', '周末', '上周', '下周', '周年',
  '月', '月份',
  '年', '今年', '明年', '去年', '半年', '前年', '后年', '全年',
  '年代', '年初', '年底', '世纪',
  '生日', '新年', '过年', '节日', '春节', '国庆',
  '假期', '假_vacation', '放假', '休假',
], ['calendar']);

// ── Food ──
assign([
  '饭', '吃饭', '菜', '肉', '米饭', '面条儿', '面_noodles',
  '鸡蛋', '蛋', '包子', '饺子', '面包', '水果',
  '快餐', '美食', '白菜', '苹果', '香蕉', '糖',
  '方便面', '食物', '食品',
  '早饭', '午饭', '晚饭', '早餐', '午餐', '晚餐',
  '菜单', '好吃', '味道', '甜', '香',
  '做饭', '西餐', '中餐', '外卖',
  '油', '碗', '筷子', '盘',
], ['food']);

// ── Drinks ──
assign([
  '茶', '水', '牛奶', '奶', '奶茶',
  '酒', '啤酒', '红酒', '咖啡', '果汁', '可乐',
  '绿茶', '红茶', '喝',
  '杯子', '杯', '瓶子', '瓶',
], ['drinks']);

// ── School & Education ──
assign([
  '学校', '学生', '老师', '教室', '课', '课本', '课文', '课堂', '课程',
  '作业', '作文', '功课',
  '考试_take_exam', '考试_exam', '考', '考生', '考验', '试题',
  '大学', '中学', '小学', '高中', '初中', '学院', '中小学',
  '大学生', '中学生', '小学生', '留学生',
  '班', '班级', '班长',
  '同学', '教', '教学', '教学楼', '教育_educate', '教育_education',
  '教师', '教材', '教练', '校长', '校园',
  '学期', '学费', '上课', '下课', '上学', '放学', '开学',
  '笔', '笔记', '笔记本', '本子', '书', '书包', '书店', '书架',
  '字典', '词典', '字', '汉字', '词', '词语', '句子', '句',
  '分数', '成绩', '题_question', '题目',
  '学', '学习_study_v', '学习_studies', '读', '读书', '读音',
  '听写', '写', '复习_review_v', '复习_review_n',
  '练', '练习_practice_v', '练习_exercise', '念', '预习',
  '留学', '知识', '科学', '科', '科技',
  '黑板', '打印', '纸', '页',
  '复印', '标题',
], ['school']);

// ── Transportation ──
assign([
  '车', '飞机', '火车', '汽车', '公交车', '公共汽车',
  '地铁', '出租车', '自行车', '船', '车辆',
  '机票', '车票', '门票', '票', '票价',
  '车站', '机场', '地铁站', '停车场',
  '路', '马路', '道路', '高速公路', '铁路', '公路', '路线', '桥',
  '开车', '骑车', '骑', '打车', '停车', '停',
  '上车', '下车', '起飞', '飞行',
  '路口', '路边', '交通', '交警',
  '车上', '路上', '司机',
], ['transport']);

// ── Directions & Position ──
assign([
  '东', '西', '南', '北', '左', '右', '前', '后', '上', '下', '里', '外', '中',
  '东边', '西边', '南边', '北边', '左边', '右边',
  '前边', '后边', '上边', '下边', '外边', '里边',
  '旁边', '对面', '中间',
  '东方', '西方', '南方', '北方',
  '东北', '东南', '西北', '西南',
  '东部', '西部', '南部', '北部', '中部',
  '方向', '前面', '后面', '上面', '下面', '外面', '里面', '里头',
  '这儿', '那儿', '哪儿', '这里', '那里', '哪里',
  '这边', '那边', '身边', '周围',
  '远', '近', '高', '低', '深',
  '地点', '地方', '地上', '底下', '背后',
], ['directions']);

// ── Places & Buildings ──
assign([
  '医院', '银行', '商店', '商场', '图书馆', '公园',
  '饭店', '饭馆', '书店', '电影院', '超市',
  '体育馆', '体育场', '动物园', '药店',
  '广场', '花园', '酒店', '旅馆', '剧场',
  '市场', '工厂', '厂', '实验室',
  '办公室', '教学楼', '教室', '课堂',
  '大使馆', '海关',
  '入口', '出口_exit', '门口', '大门',
  '停车场', '球场',
  '站', '店',
], ['places']);

// ── Home & Furniture ──
assign([
  '家', '家里', '在家', '回家', '房间', '房子', '屋子', '房屋',
  '房东', '房租', '住', '住房', '搬家', '搬',
  '门', '墙', '窗', '床', '桌子', '椅子', '沙发',
  '楼', '楼上', '楼下', '层',
  '院子', '卫生间', '洗手间',
  '空调', '灯', '钟', '钟_bell',
  '书架', '家具', '衣架', '被子', '被_quilt',
  '洗衣机', '洗', '洗澡',
], ['home']);

// ── Jobs & Professions ──
assign([
  '医生', '大夫', '老师', '教师', '教练', '司机',
  '工人', '警察', '记者', '作家', '画家', '歌手',
  '演员', '导演', '工程师', '农民',
  '经理', '商人', '公务员', '志愿者',
  '员工', '职工', '保安', '厨师',
  '主任', '部长', '市长', '院长', '校长', '所长', '队长', '组长', '班长',
  '领导', '老板', '作者', '读者', '选手',
  '职业', '专家', '人才',
], ['jobs']);

// ── Sports & Exercise ──
assign([
  '足球', '篮球', '排球', '网球', '乒乓球',
  '跑步', '跑', '游泳', '游', '跳舞', '跳',
  '跳远', '跳高', '武术', '功夫', '划船', '散步',
  '比赛_compete', '比赛_competition', '运动_exercise_v', '运动_sports',
  '体育', '球', '打球', '球场', '球队', '球鞋', '球迷',
  '决赛', '选手', '金牌', '银牌', '得分',
  '世界杯', '赢', '输', '胜', '胜利',
  '爬山', '爬', '排名',
  '教练', '训练_train_v', '训练_training',
  '队', '队员', '乐队',
], ['sports']);

// ── Clothing ──
assign([
  '衣服', '鞋', '裤子', '裙子', '衬衣', '衬衫',
  '上衣', '短裤', '球鞋', '服装',
  '穿', '大衣', '皮包', '包',
  '洗衣机',
], ['clothing']);

// ── Technology & Internet ──
assign([
  '电脑', '手机', '电话', '电视', '电视机', '电', '电台', '电视台',
  '互联网', '网站', '网', '网上', '上网', '网友',
  '计算机', '电子邮件', '邮箱', '邮件',
  '打印', '直播', '信号', '收音机',
  '打电话', '短信', '信息',
  '开机', '关机', '机器',
  '播放', '播出', '录音', '录_record_v',
  '自动', '人工',
], ['tech']);

// ── Money & Shopping ──
assign([
  '钱', '块_mw', '元', '毛_mw', '人民币', '美元',
  '价格', '价钱', '价值', '贵', '便宜',
  '买', '卖', '付', '支付', '交费', '收费', '费', '费用',
  '现金', '银行', '银行卡', '信用卡', '钱包',
  '收入', '工资', '资金',
  '商店', '商场', '超市', '商品', '商业',
  '花_spend', '租', '借', '收', '存',
], ['money']);

// ── Communication & Language ──
assign([
  '说', '说话', '讲', '讲话', '谈', '谈话',
  '问', '回答_answer_v', '回答_answer_n', '告诉', '叫',
  '对话', '打电话', '发', '发送',
  '信_letter', '邮件', '短信', '通知_notify', '通知_notice',
  '声音', '语言', '文字', '文章', '文件',
  '汉语', '中文', '英语', '英文', '外语', '普通话',
  '写', '读', '念', '翻译',
  '通信_communicate', '通信_communication',
  '表达_express_v', '表达_expression_n',
  '发言_speak_v', '发言_speech',
  '联系_contact_v', '联系_connection',
  '广播_broadcast_v', '广播_broadcast_n',
  '报纸', '日报', '晚报', '杂志', '新闻', '报道_report_v', '报道_report_n',
  '媒体',
], ['communication']);

// ── Arts & Entertainment ──
assign([
  '电影', '电影院', '音乐', '音乐会', '歌', '唱歌', '唱',
  '跳舞', '画', '画儿', '画家', '图画',
  '故事', '小说', '游戏', '节目',
  '演出_perform_v', '演出_show', '演唱会', '演唱', '演', '演员',
  '连续剧', '电视剧', '话剧', '京剧', '影片', '影视',
  '艺术', '文化', '文学', '美术',
  '导演', '歌手', '歌声', '歌迷', '舞台',
  '照片', '照相', '相机',
  '玩儿', '好玩儿',
  '传说',
  '笑话儿', '笑话', '开玩笑',
  '作品', '创作_compose', '创作_work',
], ['entertainment']);

// ── Geography & Countries ──
assign([
  '中国', '北京', '世界', '国家', '外国', '国外', '国际', '国内', '全国',
  '城市', '城', '市', '首都', '长城',
  '联合国', '地区', '省_province', '区', '村',
  '东方', '西方', '南方', '北方',
  '东部', '西部', '南部', '北部', '中部',
  '当地', '各地', '外地',
  '中华民族', '民族', '民间',
  '全球', '地球',
  '社会', '人民',
], ['geography']);

// ── Travel & Tourism ──
assign([
  '旅行', '旅游', '旅客', '旅馆', '旅行社',
  '游客', '参观', '景色', '酒店',
  '出国', '回国', '出发', '到达', '前往',
  '护照', '身份证', '行李', '签证',
  '出租', '出租车', '订', '预报',
  '一路平安', '一路顺风',
  '地图',
], ['travel']);

// ── Work & Business ──
assign([
  '工作_do', '工作_job', '上班', '下班',
  '办公室', '公司', '单位_workplace', '单位_unit',
  '开会', '会议', '会员',
  '经理', '老板', '员工', '职工', '同事',
  '工资', '收入', '就业', '退休',
  '事业', '创业', '商业', '生意',
  '管理_manage', '管理_management',
  '计划_plan_v', '计划_plan_n',
  '任务', '项目', '报告_report_v', '报告_report_n',
  '经营', '交易_trade_v', '交易_trade_n',
  '合作', '努力', '加班', '打工',
  '领导', '部门',
  '制度', '规定', '规范',
  '工业', '农业', '工厂', '厂',
  '生产', '制造', '制作', '加工',
  '经济', '发展_develop', '发展_development',
  '市场', '竞争',
  '广告', '宣传_promote', '宣传_promotion',
], ['work']);

// ── Society & Government ──
assign([
  '社会', '政府', '国家', '人民', '法律', '合法',
  '警察', '规定', '规范', '制度',
  '公民', '公务员', '公共', '公开', '公平', '公布',
  '领导', '部长', '市长', '主任',
  '和平', '安全', '危险', '环保', '环境',
  '文明', '文化', '传统',
  '联合国', '国际', '外交',
  '责任', '权利', '自由', '平等',
  '代表_represent', '代表_representative', '代表团',
  '宣布', '反对', '支持_support_v', '支持_support_n',
  '国庆', '民族', '中华民族',
  '人口', '人群',
  '老百姓', '人民币',
], ['society']);

// ── Science & Industry ──
assign([
  '科学', '科技', '技术', '实验', '实验室',
  '试验_test_v', '试验_experiment',
  '发明_invent', '发明_invention',
  '创新_innovate', '创新_innovation',
  '研究', '发现', '理论',
  '计算', '计算机', '数据', '数量',
  '机器', '设备', '工具', '功能',
  '设计_design_v', '设计_design_n',
  '石油', '铁', '金', '银',
  '电', '能_energy',
  '工业', '农业', '工程师',
  '自动', '人工',
  '应用_apply', '应用_application',
], ['science']);

// ── MORE: Food & Drinks (missed items) ──
assign(['汤', '油', '碗', '筷子'], ['food']);
assign(['动物', '动物园'], ['animals']);

// ── Daily Life / Daily Actions ──
assign([
  '起床', '睡觉', '睡', '休息_rest_v', '休息_rest_n',
  '吃饭', '吃', '喝', '做饭',
  '洗', '洗澡', '洗手间', '洗衣机',
  '穿', '换',
  '出去', '出来', '出', '出门', '回家', '回来', '回去', '回_return',
  '走路', '走', '坐下', '坐',
  '开_open', '关', '关上', '打开',
  '放', '拿', '拿出', '放下', '挂',
  '送', '送给', '送到', '借', '还_return',
  '干净', '脏', '干_dry',
], ['daily life']);

// ── Social & Greetings ──
assign([
  '请坐', '请进', '谢谢', '对不起', '不客气', '再见',
  '没关系', '没什么', '没事儿', '不好意思',
  '干杯', '晚安', '欢迎', '迎接',
  '请问', '请假', '请客', '请教', '请求',
  '礼物', '客人', '顾客', '做客', '朋友', '网友',
  '介绍_introduce', '介绍_introduction',
  '名字', '姓名', '姓', '名', '名称',
  '见面', '见', '约', '交朋友',
  '帮忙', '帮', '帮助_help_v', '帮助_help_n',
], ['social']);

// ── Thinking & Knowledge ──
assign([
  '想_think', '想到', '想起', '想法', '想_miss',
  '觉得', '认为', '以为', '认识', '认得', '认出',
  '知道', '知识', '了解',
  '记得', '记住', '记', '忘记', '忘',
  '明白', '理解', '懂', '懂得',
  '发现', '相信', '信_believe', '信任',
  '观点', '看法', '意见', '印象',
  '概念', '观念', '思想', '理论', '理想',
  '判断_judge_v', '判断_judgment',
  '确定', '确实', '确保',
  '注意', '关注', '关心',
  '决定_decide', '决定_decision', '决心',
  '目的', '目标', '目前',
], ['thinking']);

// ── Movement & Position verbs ──
assign([
  '来', '去', '回_return', '到_arrive', '来到', '回到',
  '走', '跑', '飞', '跳', '爬',
  '进', '进来', '进去', '进入', '走进',
  '出', '出去', '出来', '出门',
  '上', '上来', '上去', '上升',
  '下_below', '下来', '下去',
  '起', '起来', '起床',
  '过_pass', '走过', '经过_pass_through', '通_pass_through', '通过_pass',
  '动', '动作_move', '动作_action', '活动_move', '活动_activity',
  '推', '拉', '拿', '放', '拍', '打_hit',
  '接_pick_up', '掉', '倒_fall', '摔',
  '站', '站住', '坐', '坐下', '停', '停止',
  '开_drive', '转', '追', '赶',
], ['movement']);

// ── Descriptions & Appearance ──
assign([
  '大', '小', '高', '低', '长_long', '短', '远', '近',
  '快', '慢', '轻', '重', '新', '旧', '老',
  '好', '坏', '对_correct', '错', '难', '容易',
  '多', '少_few', '好看', '漂亮', '美丽', '美', '难看',
  '大小', '个子', '胖', '形状', '样子', '形象',
  '干净', '脏', '乱', '整齐', '齐',
  '亮', '黑', '响', '安静', '静', '吵',
  '平', '直', '深', '空_empty', '满_full',
  '简单', '复杂', '清楚',
  '漂亮', '难看', '好听', '难听', '好吃',
  '真', '假_fake', '普通', '特别',
  '完整', '破_broken', '旧', '新',
], ['descriptions']);

// ── Evaluative / Quality adjectives ──
assign([
  '好', '坏', '不错', '挺好', '差', '完美', '精彩',
  '重要', '主要', '有用', '没用', '有效', '有利',
  '正确', '准确', '准_accurate', '合理', '合适', '合格',
  '安全', '危险', '可靠', '可怕',
  '方便', '麻烦', '容易', '困难',
  '特别', '普通', '一般_ordinary', '正常', '奇怪',
  '认真', '随便', '正式',
  '伟大', '突出', '优势', '优点', '缺点',
  '好处', '坏处', '长处', '短处',
  '丰富', '简单', '复杂',
  '必要', '必然', '足够', '够', '不够',
], ['evaluation']);

// ── Change & Process ──
assign([
  '变', '变成', '变化_change_v', '变化_change_n', '变为',
  '改变', '改', '改造', '改进', '修改',
  '发展_develop', '发展_development', '发达',
  '进步_improve', '进步_progress',
  '提高', '增长', '增加', '加强', '加快',
  '成为', '成长', '成功_succeed', '成功_success', '成熟',
  '完善', '完成', '完', '结束_end_v', '结束_end_n',
  '开始_start_v', '开始_beginning',
  '出现', '消失', '产生', '造成',
  '保持', '持续', '继续', '下去',
], ['change']);

// ── Quantity & Degree ──
assign([
  '多', '少_few', '很', '非常', '太', '十分', '极了',
  '最', '最好', '更', '更加', '越', '越来越',
  '比较_relatively', '较', '相当',
  '一点儿', '一些', '有些', '一半', '一部分', '大部分',
  '全', '全部', '所有', '都', '一切', '整', '整个',
  '大多数', '多数', '少数', '大量', '不少', '好多', '许多',
  '差不多', '大约', '大概', '左右', '将近',
  '足够', '够', '不够', '只', '仅', '仅仅',
  '完全', '根本', '简直', '绝对',
], ['quantity']);

// ── Reading & Writing (as distinct from school) ──
assign([
  '文章', '文件', '文字', '文学',
  '书', '小说', '杂志', '报纸', '新闻',
  '作文', '写作_write_v', '写作_writing', '作品', '作者', '读者',
  '标题', '题目', '话题', '内容',
  '记录_record_v', '记录_record_n',
  '报告_report_v', '报告_report_n',
  '纪录', '信_letter', '信封', '邮票',
], ['reading & writing']);

// ── Relationships & Social life ──
assign([
  '朋友', '老朋友', '网友', '同学', '同事', '邻居',
  '关系', '相互', '互相', '交往', '交流_exchange_v', '交流_exchange_n',
  '结婚', '离婚', '爱', '爱情', '爱人',
  '男朋友', '女朋友', '熟人',
], ['relationships']);

// ── Competition & Success ──
assign([
  '比赛_compete', '比赛_competition', '赢', '输', '胜', '胜利',
  '竞争', '争', '对手', '对方', '双方',
  '成功_succeed', '成功_success', '失去', '失败',
  '排名', '得分', '金牌', '银牌', '决赛',
  '努力', '坚持', '克服',
], ['competition']);

// ── Life & Existence ──
assign([
  '生活', '生命', '人生', '一生',
  '生', '出生', '去世', '死_die', '死_dead',
  '生长', '长大', '成长', '成熟',
  '生存', '存在',
  '命运', '幸福', '快乐', '痛苦',
  '年轻', '老', '年纪', '中年', '老年', '少年', '青年', '青少年',
  '小时候', '童年',
], ['life']);

// ── Ability & Effort ──
assign([
  '能力', '才能', '本事', '本领', '力量', '力', '实力',
  '能_can', '能够', '可以', '会_can',
  '努力', '坚持', '认真',
  '经验_experience_v', '经验_experience_n',
  '水平', '程度', '标准',
], ['ability']);

// ── MORE: Missed words → existing topics ──

// More body
assign(['指_finger'], ['body']);

// More food/drinks
assign(['午睡'], ['daily life']);

// More places
assign(['街', '道', '场', '场合', '场所', '室', '院_courtyard', '院_institution'], ['places']);

// More geography
assign(['农村', '家乡', '故乡', '古代', '现代', '时代', '年代'], ['geography']);

// More people/identity
assign(['性别', '性格', '个性', '小姐', '主人', '小组', '团体', '团', '群', '组', '集体'], ['people']);

// More emotions
assign(['压力', '爱心', '信心', '精神', '态度', '心中', '心里', '内心', '感谢_thank_v', '感谢_gratitude'], ['emotions']);
assign(['性格', '个性', '习惯_get_used_to', '习惯_habit'], ['emotions']);

// More communication
assign(['消息', '听力', '听众', '观众', '问题', '提问', '提出', '提到', '说明_explain', '说明_explanation'], ['communication']);
assign(['表示_express', '表示_expression', '声明_declare', '声明_statement'], ['communication']);
assign(['讨论_discuss', '讨论_discussion', '商量', '谈判_negotiate', '谈判_negotiation'], ['communication']);

// More work/business
assign(['办', '办理', '办法', '方法', '方式', '做法', '手续'], ['work']);
assign(['条件', '要求_require', '要求_requirement', '任务', '效果', '结果_result', '作用'], ['work']);
assign(['实习_intern_v', '实习_internship', '报名', '报到'], ['work']);
assign(['事', '事情', '事件', '事故', '情况', '状况', '状态', '过程'], ['work']);
assign(['保险'], ['money']);
assign(['出口_export'], ['money', 'work']);

// More school/education
assign(['生词', '问题', '难题', '题_topic', '例子'], ['school']);

// More descriptions
assign(['有名', '有意思', '忙', '同样', '一样', '不同', '不对', '不行',
        '正好', '热情', '友好', '亲切', '坚强', '强', '强大', '强烈',
        '熟_familiar', '熟_cooked', '实在', '实际', '流利',
        '高级', '初级', '中级', '先进', '快速', '高速',
        '具体', '明确', '明显', '正式', '专业_professional',
        '动人', '生动', '精彩', '伟大',
        '自然', '自主', '相关', '相似', '类似',
        '全面', '基本', '深入', '深刻', '真实', '真正',
        '紧_urgent', '紧_tight', '紧急', '重大', '广大',
        '积极', '积极_active', '主动', '超级',
        '各种', '古', '现代', '适用',
        '巧_skillful', '巧_coincidental', '断_broken',
        '活_alive', '迷_lost', '富', '热烈',
        '平安', '顺利', '值', '美好',
], ['descriptions']);

// More entertainment
assign(['玩具', '迷_fan', '歌迷', '球迷', '观众', '听众'], ['entertainment']);

// More money
assign(['价格', '价钱', '价值', '消费_consume', '消费_consumption'], ['money']);

// More transport
assign(['事故', '速度'], ['transport']);

// More home
assign(['衣架', '表', '手表', '钟'], ['home']);

// More daily life
assign(['习惯_get_used_to', '习惯_habit', '休息_rest_v', '休息_rest_n',
        '午睡', '散步', '理发', '照顾',
        '整理', '打扫', '洗', '洗澡',
], ['daily life']);

// More thinking
assign(['问题', '难题', '原因', '道理', '理由',
        '方法', '方式', '方面', '办法',
        '态度', '观点', '看法', '意见',
        '经验_experience_v', '经验_experience_n',
        '比较_compare', '选', '影响_affect', '影响_influence',
], ['thinking']);

// More health
assign(['烟', '胖'], ['health']);

// More clothing
assign(['手表', '表'], ['clothing']);

// More nature
assign(['农村'], ['nature']);

// More reading & writing
assign(['消息', '报_newspaper', '报道_report_v', '报道_report_n'], ['reading & writing']);

// More life
assign(['事业', '爱好', '性格', '个性', '性别', '压力', '成就', '成果',
        '经历_undergo', '经历_experience', '体验',
], ['life']);

// More society
assign(['法律', '事件', '事故', '保险', '保护_protect', '保护_protection'], ['society']);

// More change
assign(['调整', '调_adjust', '适应', '适合', '形成',
        '建设_build', '建设_construction', '建立', '建成', '建', '造', '造成',
        '修_repair', '修_build', '修改',
], ['change']);

// More competition
assign(['选手', '比较_compare', '排名', '训练_train_v', '训练_training'], ['competition']);

// ============================================================
// Apply topics to vocabulary
// ============================================================
let assigned = 0;
let unassigned = 0;
const topicCounts = {};

for (const word of vocab) {
  const topics = topicMap[word.id] || [];
  word.topics = topics;
  if (topics.length > 0) {
    assigned++;
    for (const t of topics) {
      topicCounts[t] = (topicCounts[t] || 0) + 1;
    }
  } else {
    unassigned++;
  }
}

// ============================================================
// Write updated vocabulary
// ============================================================
writeFileSync(vocabPath, JSON.stringify(vocab, null, 2) + '\n', 'utf-8');

// ============================================================
// Write topic definitions for use in the app
// ============================================================
const topicDefsPath = join(__dirname, '..', 'src', 'constants', 'topicDefs.js');
const topicDefsContent = `// Auto-generated by scripts/assign-topics.mjs
// Topic metadata: id → { name, icon }
const TOPIC_DEFS = ${JSON.stringify(TOPIC_DEFS, null, 2)};

export default TOPIC_DEFS;
`;
writeFileSync(topicDefsPath, topicDefsContent, 'utf-8');

// ============================================================
// Report
// ============================================================
console.log('\n=== Topic Assignment Report ===\n');
console.log(`Total words: ${vocab.length}`);
console.log(`Words with topics: ${assigned} (${(assigned/vocab.length*100).toFixed(1)}%)`);
console.log(`Words without topics: ${unassigned} (${(unassigned/vocab.length*100).toFixed(1)}%)`);
console.log('\nTopic distribution:');

const sorted = Object.entries(topicCounts).sort((a, b) => b[1] - a[1]);
for (const [topic, count] of sorted) {
  const def = TOPIC_DEFS[topic];
  console.log(`  ${def.icon} ${def.name.padEnd(28)} ${String(count).padStart(4)} words`);
}

// Show some unassigned words
const unassignedWords = vocab.filter(w => w.topics.length === 0);
if (unassignedWords.length > 0) {
  console.log(`\nSample unassigned words (first 50):`);
  for (const w of unassignedWords.slice(0, 50)) {
    console.log(`  ${w.id} (${w.english}) [${w.type}]`);
  }
}
