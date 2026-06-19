// Derive tale scene visuals directly from story dialogue — always coherent with text.
import { topicMeta } from './tales.js';

/** @type {Record<string, { icon: string, label: string }>} */
const VISUAL_TERMS = {
  包子: { icon: '🥟', label: '包子' },
  牛奶: { icon: '🥛', label: '牛奶' },
  米饭: { icon: '🍚', label: '米饭' },
  鱼: { icon: '🐟', label: '鱼' },
  茶: { icon: '🍵', label: '茶' },
  水: { icon: '💧', label: '水' },
  杯子: { icon: '☕', label: '杯子' },
  商店: { icon: '🏪', label: '商店' },
  公园: { icon: '🌳', label: '公园' },
  电影: { icon: '🎬', label: '电影' },
  电视: { icon: '📺', label: '电视' },
  饭馆: { icon: '🍽️', label: '饭馆' },
  北京: { icon: '🏯', label: '北京' },
  长城: { icon: '🧱', label: '长城' },
  火车: { icon: '🚄', label: '火车' },
  飞机: { icon: '✈️', label: '飞机' },
  车票: { icon: '🎫', label: '车票' },
  机票: { icon: '🎫', label: '机票' },
  医院: { icon: '🏥', label: '医院' },
  医生: { icon: '👨‍⚕️', label: '医生' },
  药: { icon: '💊', label: '药' },
  感冒: { icon: '🤧', label: '感冒' },
  书包: { icon: '🎒', label: '书包' },
  学校: { icon: '🏫', label: '学校' },
  教室: { icon: '📚', label: '教室' },
  雨: { icon: '🌧️', label: '雨' },
  天气: { icon: '🌤️', label: '天气' },
  手机: { icon: '📱', label: '手机' },
  球: { icon: '🏀', label: '球' },
  衣服: { icon: '👕', label: '衣服' },
  地铁: { icon: '🚇', label: '地铁' },
  地铁站: { icon: '🚇', label: '地铁站' },
  工作: { icon: '💼', label: '工作' },
  公司: { icon: '🏢', label: '公司' },
  汤: { icon: '🍲', label: '汤' },
  猫: { icon: '🐱', label: '猫' },
  狗: { icon: '🐕', label: '狗' },
  山: { icon: '⛰️', label: '山' },
  银行: { icon: '🏦', label: '银行' },
  鸡蛋: { icon: '🥚', label: '鸡蛋' },
  菜: { icon: '🥬', label: '菜' },
  饺子: { icon: '🥟', label: '饺子' },
  春节: { icon: '🧧', label: '春节' },
  生日: { icon: '🎂', label: '生日' },
  机场: { icon: '🛫', label: '机场' },
  水果: { icon: '🍎', label: '水果' },
  书: { icon: '📖', label: '书' },
  云: { icon: '☁️', label: '云' },
  行李: { icon: '🧳', label: '行李' },
  饭店: { icon: '🍜', label: '饭店' },
  唱歌: { icon: '🎤', label: '唱歌' },
  照片: { icon: '📷', label: '照片' },
  房子: { icon: '🏠', label: '房子' },
  空调: { icon: '❄️', label: '空调' },
};

const TOPIC_BG = {
  food:     ['#3d2817', '#6b4423', '#c4a574'],
  shopping: ['#2a2438', '#4a3f6b', '#9b8ec4'],
  leisure:  ['#1a3328', '#2d5a45', '#7cb89a'],
  travel:   ['#1a2840', '#2e4a6e', '#7aa3d4'],
  health:   ['#1f3330', '#3d6b63', '#8ec4b8'],
  daily:    ['#2a2218', '#5c4a32', '#c9a96e'],
  weather:  ['#1e2a38', '#3d5568', '#8eb4d4'],
  friends:  ['#2a2038', '#5a4070', '#b898d4'],
  plans:    ['#282038', '#504070', '#a890d0'],
  city:     ['#1a2230', '#3a4a60', '#8aa0c0'],
  work:     ['#1c2430', '#3a4a5c', '#90a8c0'],
  festival: ['#3a1818', '#6b2828', '#d4a050'],
  family:   ['#2a2018', '#5c4030', '#d4a878'],
};

const PLACE = /park|shop|store|school|home|kitchen|restaurant|hospital|clinic|office|station|airport|bank|café|cafe|apartment|classroom|mountain|train|plane|street|subway|hotel/i;
const OBJECT = /cup|fish|rice|tea|milk|bun|ticket|phone|ball|basketball|cat|dog|soup|medicine|backpack|luggage|cake|dumpling|book|fruit|clothes|jacket|map|computer|desk|umbrella|rain|cloud/i;
const ACTION = /eat|drink|cook|buy|shop|study|walk|drive|fly|call|interview|sleep|play|hike|photo|direction|bargain|wait|help|carry|plan|travel|celebrate|feed/i;

function scoreLine(en) {
  let s = 0;
  if (PLACE.test(en)) s += 3;
  if (OBJECT.test(en)) s += 2;
  if (ACTION.test(en)) s += 2;
  return s;
}

/** @param {{ sentences: {speaker:string, en:string, zh:string}[] }} story */
export function taleSpeakers(story) {
  return [...new Set(story.sentences.map(s => s.speaker))];
}

/** @param {{ sentences: {speaker:string, en:string, zh:string}[] }} story */
export function taleSceneCaption(story) {
  let best = story.sentences[0];
  let bestScore = -1;
  for (const line of story.sentences) {
    const sc = scoreLine(line.en);
    if (sc > bestScore) { bestScore = sc; best = line; }
  }
  return best;
}

/** @param {{ sentences: {speaker:string, en:string, zh:string}[] }} story */
export function taleSceneProps(story) {
  const zh = story.sentences.map(s => s.zh).join('');
  const found = [];
  for (const [term, meta] of Object.entries(VISUAL_TERMS)) {
    if (zh.includes(term)) found.push({ term, ...meta });
  }
  found.sort((a, b) => b.term.length - a.term.length);
  const unique = [];
  for (const item of found) {
    if (unique.some(u => u.term.includes(item.term) && u.term !== item.term)) continue;
    unique.push(item);
  }
  return unique.slice(0, 5);
}

export function taleSceneBackground(topic) {
  const colors = TOPIC_BG[topic] || TOPIC_BG.daily;
  return `linear-gradient(145deg, ${colors[0]} 0%, ${colors[1]} 42%, ${colors[2]} 100%)`;
}

/** @param {import('../stories.json')[number]} story */
export function buildTaleSceneArt(story) {
  const tm = topicMeta(story.topic);
  const speakers = taleSpeakers(story);
  const caption = taleSceneCaption(story);
  const props = taleSceneProps(story);
  return {
    title: story.title,
    titleEn: story.titleEn,
    topicEmoji: tm.emoji,
    topicLabel: tm.label,
    speakers,
    captionZh: caption.zh,
    captionEn: caption.en,
    props,
    background: taleSceneBackground(story.topic),
  };
}