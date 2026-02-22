import HSK_VOCABULARY from '../hsk-vocabulary.json';
import EXAMPLE_SENTENCES from '../example-sentences.json';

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
  const manualPairs = [['记', '记得']];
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
    ['大', '小'], ['高', '低'], ['快', '慢'], ['冷', '热'], ['远', '近'],
    ['新', '旧'], ['贵', '便宜'], ['长_long', '短'], ['难', '容易'], ['好', '坏'],
    ['多', '少_few'], ['轻', '重'], ['黑', '白'], ['饿', '饱'], ['干净', '脏'],
    ['安静', '吵'], ['简单', '复杂'], ['安全', '危险'], ['开心', '伤心'],
    ['漂亮', '难看'], ['好听', '难听'], ['好看', '难看'], ['快乐', '痛苦'],
    ['对_correct', '错'], ['男', '女'], ['早', '晚'], ['满_full', '空_empty'],
    ['亮', '黑'], ['舒服', '难受'], ['高兴', '伤心'], ['热情', '冷'],
    ['美丽', '难看'], ['正确', '错'], ['幸福', '痛苦'],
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

export { ALL_VOCAB, HANZI_TO_IDS, MULTI_MEANING, VOCAB_BY_ID, SYNONYM_MAP, ANTONYM_MAP, EXAMPLE_SENTENCES };
