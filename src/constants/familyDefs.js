// ── Lexical Family Definitions ──
// Small, curated groups of words that naturally go together for complementary learning.
// Each family has: id (stable key), name (display), icon (emoji), members (vocab IDs).
// Member order is intentional and preserved at render time.

const FAMILY_DEFS = [
  {
    id: 'four_seasons',
    name: 'Four Seasons',
    icon: '🌸',
    members: ['春天', '夏天', '秋天', '冬天'],
  },
  {
    id: 'compass_points',
    name: 'Compass Points',
    icon: '🧭',
    members: ['东', '西', '南', '北'],
  },
  {
    id: 'compass_sides',
    name: 'Compass Sides',
    icon: '🧭',
    members: ['东边', '西边', '南边', '北边'],
  },
  {
    id: 'relative_days',
    name: 'Relative Days',
    icon: '📅',
    members: ['前天', '昨天', '今天', '明天', '后天'],
  },
  {
    id: 'relative_years',
    name: 'Relative Years',
    icon: '🗓',
    members: ['去年', '今年', '明年'],
  },
  {
    id: 'times_of_day',
    name: 'Times of Day',
    icon: '🌅',
    members: ['早上', '上午', '中午', '下午', '晚上'],
  },
  {
    id: 'basic_colors',
    name: 'Basic Colors',
    icon: '🎨',
    members: ['红', '蓝', '绿', '黑', '白', '黄'],
  },
  {
    id: 'color_words',
    name: 'Color Words',
    icon: '🎨',
    members: ['红色', '蓝色', '绿色', '黑色', '白色', '黄色'],
  },
  {
    id: 'family_members',
    name: 'Family Members',
    icon: '👨‍👩‍👧‍👦',
    members: ['爸爸', '妈妈', '父亲', '母亲', '哥哥', '姐姐', '弟弟', '妹妹', '爷爷', '奶奶', '儿子', '女儿', '孩子', '家人', '亲人', '先生', '太太', '家庭'],
  },
  {
    id: 'three_meals',
    name: 'Three Meals',
    icon: '🍽',
    members: ['早饭', '午饭', '晚饭'],
  },
  {
    id: 'common_drinks',
    name: 'Common Drinks',
    icon: '🥤',
    members: ['茶', '水', '牛奶', '咖啡', '果汁', '可乐'],
  },
  {
    id: 'common_animals',
    name: 'Common Animals',
    icon: '🐾',
    members: ['猫', '狗', '鱼', '鸟', '鸡', '羊', '牛', '猪', '马'],
  },
  {
    id: 'weather',
    name: 'Weather',
    icon: '☁',
    members: ['晴', '阴', '雨', '雪', '风', '云'],
  },
  {
    id: 'body_parts',
    name: 'Body Parts',
    icon: '🦴',
    members: ['眼睛', '嘴', '脸', '头_head', '口', '手', '脚', '腿', '背_back', '身体', '心', '头发'],
  },
  {
    id: 'vehicles',
    name: 'Vehicles',
    icon: '🚗',
    members: ['车', '汽车', '火车', '飞机', '自行车', '公共汽车', '出租车', '地铁', '船'],
  },
  {
    id: 'sports',
    name: 'Sports',
    icon: '⚽',
    members: ['篮球', '足球', '排球', '网球', '打球', '游泳', '跑步', '跳', '体育'],
  },
  {
    id: 'position_sides',
    name: 'Position Sides',
    icon: '↕',
    members: ['左边', '右边', '前边', '后边', '上边', '下边', '里边', '外边'],
  },
  {
    id: 'position_mian',
    name: 'Position (面)',
    icon: '↕',
    members: ['前面', '后面', '上面', '下面', '里面', '外面'],
  },
  {
    id: 'temperature',
    name: 'Temperature',
    icon: '🌡',
    members: ['冷', '热', '暖和', '凉快'],
  },
  {
    id: 'happy_feelings',
    name: 'Happy Feelings',
    icon: '😊',
    members: ['开心', '高兴', '快乐', '幸福'],
  },
  {
    id: 'sad_feelings',
    name: 'Sad Feelings',
    icon: '😢',
    members: ['伤心', '难过', '痛苦', '难受'],
  },
  {
    id: 'celestial',
    name: 'Celestial',
    icon: '🌙',
    members: ['月', '月亮', '太阳', '星星'],
  },
  {
    id: 'materials',
    name: 'Materials',
    icon: '🪨',
    members: ['金', '银', '铁', '石头', '木头'],
  },
];

export default FAMILY_DEFS;
