// Vocabulary bank + indexes.
//
// Boot loads HSK ≤1 only (~100 KB JSON). HSK 2/3 are dynamic imports via
// ensureHskLevels() so free / HSK1-first users don't download the full bank.
// Example sentences live in exampleSentences.js (not imported here) so Today
// does not pull ~1.2 MB of sentence JSON.
//
// Mutate-in-place: ALL_VOCAB / VOCAB_BY_ID / maps keep the same object identity
// so existing importers see newly merged levels without re-importing.
import HSK1 from '../data/vocab-hsk1.json';
import TOPIC_DEFS from './topicDefs.js';
import FAMILY_DEFS from './familyDefs.js';

/** Live bank — starts as HSK 0+1; ensureHskLevels appends 2/3. */
export const ALL_VOCAB = HSK1.filter((v) => (v.hsk ?? 0) <= 3);

export const HANZI_TO_IDS = {};
export const MULTI_MEANING = new Set();
export const VOCAB_BY_ID = {};
export const SYNONYM_MAP = new Map();
export const ANTONYM_MAP = new Map();
export const TOPIC_MAP = {};
export const FAMILY_MAP = new Map();

/** Levels present in ALL_VOCAB (0 and 1 share the hsk1 file). */
const loadedLevels = new Set([0, 1]);

/** Live per-level counts — refreshed in rebuildIndexes when packs merge. */
export const HSK_TOTALS = { 1: 0, 2: 0, 3: 0 };

function refreshHskTotals() {
  HSK_TOTALS[1] = 0;
  HSK_TOTALS[2] = 0;
  HSK_TOTALS[3] = 0;
  // Count unique ids (VOCAB_BY_ID), not ALL_VOCAB array length — packs must not
  // double-count if a level is merged more than once.
  for (const v of Object.values(VOCAB_BY_ID)) {
    if (HSK_TOTALS[v.hsk] != null) HSK_TOTALS[v.hsk] += 1;
  }
}

const ANTONYM_PAIRS = [
  ['记得', '忘记'], ['记住', '忘记'], ['记', '忘'], ['记得', '忘'],
  ['大', '小'], ['高', '低'], ['快', '慢'], ['冷', '热'], ['远', '近'],
  ['新', '旧'], ['贵', '便宜'], ['长_long', '短'], ['难', '容易'], ['好', '坏'],
  ['多', '少_few'], ['轻', '重'], ['黑', '白'], ['饿', '饱'], ['干净', '脏'],
  ['胖', '瘦'], ['强', '弱'], ['深', '浅_shallow'], ['聪明', '笨'],
  ['安静', '吵'], ['简单', '复杂'], ['安全', '危险'], ['对_correct', '错'],
  ['男', '女'], ['早', '晚'], ['满_full', '空_empty'], ['亮', '黑'],
  ['开心', '伤心'], ['高兴', '伤心'], ['快乐', '痛苦'], ['幸福', '痛苦'],
  ['舒服', '难受'], ['难过', '开心'], ['难过', '高兴'],
  ['欢乐', '痛苦'], ['乐_happy', '痛苦'],
  ['生气', '开心'], ['气_angry', '开心'],
  ['满意', '不满'], ['不安', '平安'],
  ['漂亮', '难看'], ['美丽', '难看'], ['好看', '难看'], ['美', '难看'],
  ['好听', '难听'], ['响', '安静'], ['静', '吵'],
  ['暖和', '冷'], ['温暖', '冷'],
  ['凉快', '热'], ['凉', '热'], ['晴', '阴'],
  ['广大', '小'], ['丰富', '少_few'],
  ['久', '短'], ['长期', '短期'],
  ['快速', '慢'], ['高速', '慢'],
  ['足够', '不够'], ['够', '不够'],
  ['正确', '错'], ['不对', '正确'], ['不对', '对_correct'],
  ['准确', '错'], ['准_accurate', '错'],
  ['真', '假_fake'], ['真实', '假_fake'], ['真正', '假_fake'],
  ['完整', '破_broken'], ['不行', '行_ok'],
  ['认真', '随便'], ['正式', '随便'],
  ['方便', '麻烦'],
  ['年轻', '老'], ['古', '新'], ['成熟', '年轻'],
  ['活_alive', '死_dead'],
  ['高级', '初级'], ['基本', '高级'],
  ['中级', '初级'], ['中级', '高级'],
  ['特别', '普通'], ['特别', '一般_ordinary'],
  ['乱', '整齐'], ['齐', '乱'],
  ['正常', '奇怪'],
  ['顺利', '困难'], ['困难', '容易'],
  ['不同', '一样'], ['不同', '同样'], ['相似', '不同'], ['类似', '不同'],
  ['有用', '没用'],
  ['痛', '舒服'], ['痛苦', '快乐'],
  ['病_ill', '健康'],
  ['不错', '差'], ['挺好', '差'], ['完美', '差'], ['合格', '差'],
  ['差_poor', '好'], ['美好', '坏'],
  ['连续', '断_broken'], ['近期', '长期'],
  ['日常', '特别'],
  ['落后', '先进'], ['落后', '发达'],
  ['上_previous', '下_next'], ['上', '下_below'],
  ['少_young', '老'], ['生_raw', '熟_cooked'], ['生_raw', '熟_familiar'],
  ['收_receive', '发'], ['送_deliver', '收_receive'],
  ['买', '卖'], ['推', '拉'], ['来', '去'], ['进', '出'],
  ['哭', '笑'], ['教', '学'], ['借', '还_return'],
  ['问', '回答_answer_v'], ['站_stand', '坐'],
  ['开_open', '关'], ['开始_start_v', '结束_end_v'],
  ['赢', '输'], ['出生', '死_die'],
  ['出现', '消失'], ['得到', '失去'],
  ['同意', '反对'], ['结婚', '离婚'],
  ['分开', '结合'], ['动', '停'],
  ['浪费', '省_save'], ['来到', '离开'],
  ['上班', '下班'], ['上课', '下课'], ['上车', '下车'],
  ['上学', '放学'], ['开机', '关机'],
  ['出去', '进来'], ['出来', '进去'],
  ['出院', '住院'], ['打开', '关上'],
  ['起', '倒_fall'], ['起', '掉'], ['起来', '坐下'], ['起来', '下来'],
  ['起床', '睡觉'], ['睡', '醒'], ['睡觉', '醒'],
  ['先', '后'], ['里', '外'], ['左', '右'],
  ['白天', '夜'],
  ['西边', '东边'], ['南边', '北边'], ['左边', '右边'],
  ['前边', '后边'], ['上边', '下边'], ['里边', '外边'],
  ['前面', '后面'], ['上面', '下面'], ['里面', '外面'],
  ['西方', '东方'], ['南方', '北方'],
];

function rebuildIndexes() {
  // Clear object maps in place (keep identity)
  for (const k of Object.keys(HANZI_TO_IDS)) delete HANZI_TO_IDS[k];
  for (const k of Object.keys(VOCAB_BY_ID)) delete VOCAB_BY_ID[k];
  MULTI_MEANING.clear();
  SYNONYM_MAP.clear();
  ANTONYM_MAP.clear();
  for (const k of Object.keys(TOPIC_MAP)) delete TOPIC_MAP[k];
  FAMILY_MAP.clear();

  for (const v of ALL_VOCAB) {
    VOCAB_BY_ID[v.id] = v;
    if (!HANZI_TO_IDS[v.hanzi]) HANZI_TO_IDS[v.hanzi] = [];
    HANZI_TO_IDS[v.hanzi].push(v.id);
  }
  for (const [hanzi, ids] of Object.entries(HANZI_TO_IDS)) {
    if (ids.length > 1) MULTI_MEANING.add(hanzi);
  }

  // Synonym pairs (short/long forms)
  const primaryMeaning = (en) => String(en || '').toLowerCase().replace(/\(.*?\)/g, '').split(/[;,/]/)[0].trim().replace(/^to /, '').replace(/^a /, '').replace(/^the /, '');
  const colorChars = new Set('红蓝绿黑白黄紫灰粉'.split(''));
  const dirChars = new Set('东西南北上下前后外里中'.split(''));
  const verbComplements = new Set('到出来去上下住得给过入'.split(''));
  for (const a of ALL_VOCAB) {
    for (const b of ALL_VOCAB) {
      if (a.hanzi === b.hanzi || a.hanzi.length >= b.hanzi.length) continue;
      if (b.hanzi.indexOf(a.hanzi) === -1) continue;
      if (primaryMeaning(a.english) !== primaryMeaning(b.english)) continue;
      if (a.type && b.type && a.type !== b.type) continue;
      const diff = b.hanzi.replace(a.hanzi, '');
      if (colorChars.has(a.hanzi) && diff.includes('色')) continue;
      if (dirChars.has(a.hanzi) && /[方部边面]/.test(diff)) continue;
      if (diff === '子' || diff === '儿' || diff === '们') continue;
      if (a.hanzi.length === 1 && b.hanzi.length === 2 && verbComplements.has(diff)) continue;
      if (a.hanzi.length === 1 && b.hanzi.length >= 3) {
        const suffix = b.hanzi.slice(b.hanzi.indexOf(a.hanzi) === 0 ? 1 : 0);
        if (['出来', '出去', '上来', '上去', '下来', '下去', '进来', '进去'].includes(suffix)) continue;
      }
      if (!SYNONYM_MAP.has(a.id)) SYNONYM_MAP.set(a.id, []);
      if (!SYNONYM_MAP.get(a.id).includes(b.id)) SYNONYM_MAP.get(a.id).push(b.id);
      if (!SYNONYM_MAP.has(b.id)) SYNONYM_MAP.set(b.id, []);
      if (!SYNONYM_MAP.get(b.id).includes(a.id)) SYNONYM_MAP.get(b.id).push(a.id);
    }
  }
  for (const [aId, bId] of [['记', '记得'], ['星期天', '星期日']]) {
    if (VOCAB_BY_ID[aId] && VOCAB_BY_ID[bId]) {
      if (!SYNONYM_MAP.has(aId)) SYNONYM_MAP.set(aId, []);
      if (!SYNONYM_MAP.get(aId).includes(bId)) SYNONYM_MAP.get(aId).push(bId);
      if (!SYNONYM_MAP.has(bId)) SYNONYM_MAP.set(bId, []);
      if (!SYNONYM_MAP.get(bId).includes(aId)) SYNONYM_MAP.get(bId).push(aId);
    }
  }

  for (const [aId, bId] of ANTONYM_PAIRS) {
    if (VOCAB_BY_ID[aId] && VOCAB_BY_ID[bId]) {
      if (!ANTONYM_MAP.has(aId)) ANTONYM_MAP.set(aId, []);
      if (!ANTONYM_MAP.get(aId).includes(bId)) ANTONYM_MAP.get(aId).push(bId);
      if (!ANTONYM_MAP.has(bId)) ANTONYM_MAP.set(bId, []);
      if (!ANTONYM_MAP.get(bId).includes(aId)) ANTONYM_MAP.get(bId).push(aId);
    }
  }

  for (const topicId of Object.keys(TOPIC_DEFS)) TOPIC_MAP[topicId] = [];
  for (const v of ALL_VOCAB) {
    if (v.topics) v.topics.forEach((t) => { if (TOPIC_MAP[t]) TOPIC_MAP[t].push(v.id); });
  }

  for (const fam of FAMILY_DEFS) {
    for (const memberId of fam.members) {
      if (VOCAB_BY_ID[memberId]) {
        if (!FAMILY_MAP.has(memberId)) FAMILY_MAP.set(memberId, []);
        FAMILY_MAP.get(memberId).push(fam);
      }
    }
  }

  refreshHskTotals();
}

rebuildIndexes();

let pending = null;

/**
 * Ensure entries for the given HSK levels are in ALL_VOCAB (and indexes rebuilt).
 * Safe to call repeatedly; concurrent calls share one in-flight promise.
 * @param {number[]} levels e.g. [1] or [1,2,3]
 */
export async function ensureHskLevels(levels = [1]) {
  const want = new Set((levels || [1]).map(Number).filter((n) => n >= 1 && n <= 4));
  const need2 = want.has(2) && !loadedLevels.has(2);
  const need3 = (want.has(3) || want.has(4)) && !loadedLevels.has(3);
  if (!need2 && !need3) return { loaded: [...loadedLevels] };

  // Await an in-flight load, then re-check — a concurrent caller may have asked
  // for a smaller level set than we need (e.g. [2] while we want [2,3]).
  if (pending) {
    await pending;
    return ensureHskLevels(levels);
  }

  pending = (async () => {
    const jobs = [];
    if (need2) {
      jobs.push(import('../data/vocab-hsk2.json').then((m) => {
        ALL_VOCAB.push(...m.default);
        loadedLevels.add(2);
      }));
    }
    if (need3) {
      jobs.push(import('../data/vocab-hsk3.json').then((m) => {
        ALL_VOCAB.push(...m.default);
        loadedLevels.add(3);
      }));
    }
    await Promise.all(jobs);
    rebuildIndexes();
    return { loaded: [...loadedLevels] };
  })().finally(() => { pending = null; });

  return pending;
}

/** Load the full HSK 1–3 bank (Pro / library browse / paywall off). */
export async function ensureFullVocab() {
  return ensureHskLevels([1, 2, 3]);
}

export function getLoadedHskLevels() {
  return [...loadedLevels];
}

export function isHskLevelLoaded(level) {
  const n = Number(level);
  if (n <= 1) return true;
  if (n === 4) return loadedLevels.has(3);
  return loadedLevels.has(n);
}

export { TOPIC_DEFS, FAMILY_DEFS };
