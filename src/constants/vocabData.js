import HSK_VOCABULARY from '../hsk-vocabulary.json';
import EXAMPLE_SENTENCES from '../example-sentences.json';
import TOPIC_DEFS from './topicDefs.js';
import FAMILY_DEFS from './familyDefs.js';

// ============================================================
// VOCABULARY DATA (HSK 1-3, loaded from generated JSON)
// ============================================================
const ALL_VOCAB = HSK_VOCABULARY;

// Lookup map: hanzi → array of IDs (for save migration of split entries)
const HANZI_TO_IDS = {};
ALL_VOCAB.forEach(v => { if (!HANZI_TO_IDS[v.hanzi]) HANZI_TO_IDS[v.hanzi] = []; HANZI_TO_IDS[v.hanzi].push(v.id); });

// Multi-meaning lookup: which hanzi have split entries
const MULTI_MEANING = new Set();
for (const [hanzi, ids] of Object.entries(HANZI_TO_IDS)) { if (ids.length > 1) MULTI_MEANING.add(hanzi); }

const VOCAB_BY_ID = {};
ALL_VOCAB.forEach(v => { VOCAB_BY_ID[v.id] = v; });

// ── Synonym pairs: short/long forms with the same meaning (the 牛奶 problem) ──
const SYNONYM_MAP = new Map(); // word ID → array of synonym IDs
(() => {
  const primaryMeaning = (en) => en.toLowerCase().replace(/\(.*?\)/g, '').split(/[;]/)[0].trim().replace(/^to /, '').replace(/^a /, '').replace(/^the /, '');
  const colorChars = new Set('红蓝绿黑白黄紫灰粉'.split(''));
  const dirChars = new Set('东西南北上下前后外里中'.split(''));
  const verbComplements = new Set('到出来去上下住得给过入'.split(''));
  for (const a of ALL_VOCAB) {
    for (const b of ALL_VOCAB) {
      if (a.hanzi === b.hanzi || a.hanzi.length >= b.hanzi.length) continue;
      if (b.hanzi.indexOf(a.hanzi) === -1) continue;
      if (primaryMeaning(a.english) !== primaryMeaning(b.english)) continue;
      // Only link words with the same grammar type — different types aren't interchangeable
      // (e.g. 帮 verb ≠ 帮忙 separable verb, 看 verb ≠ 看病 noun)
      if (a.type && b.type && a.type !== b.type) continue;
      const diff = b.hanzi.replace(a.hanzi, '');
      // Filter systematic patterns
      if (colorChars.has(a.hanzi) && diff.includes('色')) continue;
      if (dirChars.has(a.hanzi) && /[方部边面]/.test(diff)) continue;
      if (diff === '子' || diff === '儿' || diff === '们') continue;
      if (a.hanzi.length === 1 && b.hanzi.length === 2 && verbComplements.has(diff)) continue;
      if (a.hanzi.length === 1 && b.hanzi.length >= 3) {
        const suffix = b.hanzi.slice(b.hanzi.indexOf(a.hanzi) === 0 ? 1 : 0);
        if (['出来','出去','上来','上去','下来','下去','进来','进去'].includes(suffix)) continue;
      }
      // Store bidirectionally
      if (!SYNONYM_MAP.has(a.id)) SYNONYM_MAP.set(a.id, []);
      if (!SYNONYM_MAP.get(a.id).includes(b.id)) SYNONYM_MAP.get(a.id).push(b.id);
      if (!SYNONYM_MAP.has(b.id)) SYNONYM_MAP.set(b.id, []);
      if (!SYNONYM_MAP.get(b.id).includes(a.id)) SYNONYM_MAP.get(b.id).push(a.id);
    }
  }
  // Manual overrides: pairs that automatic filters wrongly exclude
  // (e.g. 记→记得 blocked by verb-complement filter on 得)
  const manualPairs = [['记', '记得'], ['星期天', '星期日']];
  for (const [aId, bId] of manualPairs) {
    if (VOCAB_BY_ID[aId] && VOCAB_BY_ID[bId]) {
      if (!SYNONYM_MAP.has(aId)) SYNONYM_MAP.set(aId, []);
      if (!SYNONYM_MAP.get(aId).includes(bId)) SYNONYM_MAP.get(aId).push(bId);
      if (!SYNONYM_MAP.has(bId)) SYNONYM_MAP.set(bId, []);
      if (!SYNONYM_MAP.get(bId).includes(aId)) SYNONYM_MAP.get(bId).push(aId);
    }
  }
})();

// ── Antonym pairs for adjectives — bidirectional map (vocab ID → antonym vocab ID) ──
const ANTONYM_MAP = new Map();
(() => {
  const pairs = [
    // ── Core opposites (textbook antonyms) ──
    ['记得', '忘记'], ['记住', '忘记'], ['记', '忘'], ['记得', '忘'],
    ['大', '小'], ['高', '低'], ['快', '慢'], ['冷', '热'], ['远', '近'],
    ['新', '旧'], ['贵', '便宜'], ['长_long', '短'], ['难', '容易'], ['好', '坏'],
    ['多', '少_few'], ['轻', '重'], ['黑', '白'], ['饿', '饱'], ['干净', '脏'],
    ['安静', '吵'], ['简单', '复杂'], ['安全', '危险'], ['对_correct', '错'],
    ['男', '女'], ['早', '晚'], ['满_full', '空_empty'], ['亮', '黑'],
    // ── Emotions & feelings ──
    ['开心', '伤心'], ['高兴', '伤心'], ['快乐', '痛苦'], ['幸福', '痛苦'],
    ['舒服', '难受'], ['难过', '开心'], ['难过', '高兴'],
    ['欢乐', '痛苦'], ['乐_happy', '痛苦'],
    ['生气', '开心'], ['气_angry', '开心'],
    ['满意', '不满'], ['不安', '平安'],
    // ── Appearance & sound ──
    ['漂亮', '难看'], ['美丽', '难看'], ['好看', '难看'],
    ['好听', '难听'], ['响', '安静'], ['静', '吵'],
    // ── Temperature & weather ──
    ['热情', '冷'], ['暖和', '冷'], ['温暖', '冷'],
    ['凉快', '热'], ['凉', '热'], ['晴', '阴'],
    // ── Size, scope & degree ──
    ['广大', '小'], ['丰富', '少_few'],
    ['久', '短'], ['长期', '短期'],
    ['快速', '慢'], ['高速', '慢'],
    ['足够', '不够'], ['够', '不够'],
    // ── Quality & correctness ──
    ['正确', '错'], ['不对', '正确'], ['不对', '对_correct'],
    ['真', '假_fake'], ['真实', '假_fake'], ['真正', '假_fake'],
    ['完整', '破_broken'], ['不行', '行_ok'],
    // ── Character & attitude ──
    ['认真', '随便'], ['正式', '随便'],
    ['方便', '麻烦'], ['友好', '冷'], ['亲切', '冷'],
    ['年轻', '老'], ['古', '新'], ['成熟', '年轻'],
    ['活_alive', '死_dead'],
    // ── Level & status ──
    ['高级', '初级'], ['基本', '高级'],
    ['特别', '普通'], ['特别', '一般_ordinary'], ['有名', '普通'],
    ['重要', '一般_ordinary'], ['突出', '普通'],
    // ── Order & condition ──
    ['乱', '整齐'], ['齐', '乱'],
    ['正常', '奇怪'], ['自然', '奇怪'],
    ['顺利', '困难'], ['困难', '容易'],
    ['不同', '一样'], ['不同', '同样'], ['相似', '不同'],
    // ── Usefulness & effect ──
    ['有用', '没用'], ['有效', '没用'],
    ['可怕', '安全'], ['可靠', '危险'],
    ['痛', '舒服'], ['痛苦', '快乐'],
    // ── Health & state ──
    ['病_ill', '健康'], ['健康', '病_ill'],
    ['紧张', '舒服'], ['害怕', '安全'], ['怕', '安全'],
    // ── Intensity & depth ──
    ['强烈', '轻'], ['强', '轻'], ['强大', '轻'],
    ['深', '低'], ['重大', '一般_ordinary'],
    // ── Precision & quality ──
    ['准确', '错'], ['准_accurate', '错'], ['具体', '一般_ordinary'],
    ['清楚', '乱'], ['明确', '乱'], ['明显', '普通'],
    // ── Time & continuity ──
    ['连续', '断_broken'], ['先进', '旧'],
    // ── Evaluative ──
    ['不错', '差'], ['挺好', '差'], ['完美', '差'], ['美好', '坏'],
    ['光明', '黑'], ['美', '难看'],
    ['精彩', '普通'], ['伟大', '普通'], ['生动', '普通'],
    ['丰富', '空_empty'],
    // ── Sequence & position ──
    ['上_previous', '下_next'], ['上', '下_below'],
    ['近期', '长期'],
    // ── New multi-meaning antonyms ──
    ['少_young', '老'], ['生_raw', '熟_cooked'], ['生_raw', '熟_familiar'],
    ['差_poor', '好'], ['收_receive', '发'], ['送_deliver', '收_receive'],
    // ── Busy & free ──
    ['忙', '自由'], ['自由', '紧张'],
    // ── Cute & scary ──
    ['可爱', '可怕'],
    // ── Necessity & importance ──
    ['必要', '随便'], ['必然', '随便'], ['主要', '一般_ordinary'],
    // ── Warmth & enthusiasm ──
    ['热烈', '冷'],
    // ── Level & rank ──
    ['中级', '初级'], ['中级', '高级'], ['超级', '普通'], ['超级', '一般_ordinary'],
    ['专业_professional', '一般_ordinary'],
    // ── Common & special ──
    ['日常', '特别'], ['常见', '特别'], ['常见', '普通'],
    // ── Progress & development ──
    ['落后', '先进'], ['落后', '发达'], ['发达', '普通'],
    // ── Similarity ──
    ['类似', '不同'],
    // ── Emotional (additional) ──
    ['火_angry', '开心'], ['感动_touched', '冷'],
    ['动人', '普通'],
    // ── Tired & comfortable ──
    ['累', '舒服'],
    // ── Reasonable & fair ──
    ['合理', '奇怪'], ['合格', '差'],
    // ── Active & passive ──
    ['积极_active', '一般_ordinary'], ['主动', '随便'],
    // ── Optimistic ──
    ['乐观', '伤心'], ['乐观', '难过'],
    // ── Quantity (little vs much) ──
    ['一点儿', '非常'], ['一点儿', '多'], ['一点儿', '许多'],
    ['一点点', '非常'], ['一点点', '多'], ['一点点', '许多'],
    ['有点儿', '非常'],
    // ── Rise & fall ──
    ['起', '倒_fall'], ['起', '掉'], ['起来', '坐下'], ['起来', '下来'],
    ['起床', '睡觉'], ['起床', '睡'], ['起飞', '下来'],
    // ── Direction opposites (边 pairs) ──
    ['西边', '东边'], ['南边', '北边'], ['左边', '右边'],
    ['前边', '后边'], ['上边', '下边'], ['里边', '外边'],
    // ── Direction opposites (面 pairs) ──
    ['前面', '后面'], ['上面', '下面'], ['里面', '外面'],
    // ── Direction opposites (方 pairs) ──
    ['西方', '东方'], ['南方', '北方'],
  ];
  for (const [aId, bId] of pairs) {
    if (VOCAB_BY_ID[aId] && VOCAB_BY_ID[bId]) {
      if (!ANTONYM_MAP.has(aId)) ANTONYM_MAP.set(aId, []);
      if (!ANTONYM_MAP.get(aId).includes(bId)) ANTONYM_MAP.get(aId).push(bId);
      if (!ANTONYM_MAP.has(bId)) ANTONYM_MAP.set(bId, []);
      if (!ANTONYM_MAP.get(bId).includes(aId)) ANTONYM_MAP.get(bId).push(aId);
    }
  }
})();

// ── Topic reverse index: topic ID → array of vocab IDs ──
const TOPIC_MAP = {};
for (const topicId of Object.keys(TOPIC_DEFS)) { TOPIC_MAP[topicId] = []; }
ALL_VOCAB.forEach(v => {
  if (v.topics) v.topics.forEach(t => { if (TOPIC_MAP[t]) TOPIC_MAP[t].push(v.id); });
});

// ── Lexical family reverse index: vocab ID → array of family objects ──
const FAMILY_MAP = new Map();
for (const fam of FAMILY_DEFS) {
  for (const memberId of fam.members) {
    if (VOCAB_BY_ID[memberId]) {
      if (!FAMILY_MAP.has(memberId)) FAMILY_MAP.set(memberId, []);
      FAMILY_MAP.get(memberId).push(fam);
    }
  }
}

export { ALL_VOCAB, HANZI_TO_IDS, MULTI_MEANING, VOCAB_BY_ID, SYNONYM_MAP, ANTONYM_MAP, EXAMPLE_SENTENCES, TOPIC_DEFS, TOPIC_MAP, FAMILY_MAP };
