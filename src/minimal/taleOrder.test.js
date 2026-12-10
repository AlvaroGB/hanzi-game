import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closestLockedTales, taleLedFreshRank, keepNewcomerOnHsk1 } from './taleOrder.js';
import { pickPool } from './Study.jsx';
import { preloadSentenceVocab } from '../utils/sentenceVocab.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { STARTER_WORD_IDS } from '../constants/starterWords.js';

beforeAll(async () => { await preloadSentenceVocab(); });
beforeEach(() => { try { localStorage.clear(); } catch { /* */ } });

const seen = (ids) => Object.fromEntries(ids.map((id) => [id, { introduced: true, lastSeen: 1 }]));
// Two toy tales whose sentences segment into real HSK 1 words.
const TALES = [
  { id: 'a', hsk: 1, sentences: [{ zh: '我喝茶。' }, { zh: '你喝水。' }] },
  { id: 'b', hsk: 1, sentences: [{ zh: '他是老师。' }, { zh: '我是学生。' }] },
  { id: 'c', hsk: 2, sentences: [{ zh: '我喝茶。' }] },
];

describe('closestLockedTales / taleLedFreshRank', () => {
  it('orders locked tales by share known, and ranks the closest tale\'s missing words first', () => {
    const srsMap = seen(['我', '喝']);
    const order = closestLockedTales(srsMap, { levels: [1], stories: TALES }).map((r) => r.story.id);
    expect(order).toEqual(['a', 'b']);
    const rank = taleLedFreshRank(srsMap, { levels: [1], stories: TALES, isFresh: (id) => !srsMap[id] });
    const first = [...rank.entries()].sort((x, y) => x[1] - y[1]).map(([id]) => VOCAB_BY_ID[id]?.hanzi || id);
    // tale a's missing words (茶, 你, 水) before tale b's (他, 是, 老师, 学生)
    expect(first.slice(0, 3).sort()).toEqual(['你', '水', '茶'].sort());
    expect(first).toContain('老师');
    expect(rank.size).toBe(new Set(first).size);
  });

  it('skips unlocked tales and tales outside the levels', () => {
    const srsMap = seen(['我', '喝', '茶', '你', '水']);
    const ids = closestLockedTales(srsMap, { levels: [1], stories: TALES }).map((r) => r.story.id);
    expect(ids).toEqual(['b']);
  });
});

describe('keepNewcomerOnHsk1', () => {
  it('only with HSK 1 plus higher levels selected, while a newcomer or starters remain', () => {
    expect(keepNewcomerOnHsk1([1], {}, 0, { starterIds: STARTER_WORD_IDS })).toBe(false);
    expect(keepNewcomerOnHsk1([2, 3], {}, 0, { starterIds: STARTER_WORD_IDS })).toBe(false);
    expect(keepNewcomerOnHsk1([1, 2, 3], {}, 0, { starterIds: STARTER_WORD_IDS })).toBe(true);
    const allStarters = seen(STARTER_WORD_IDS);
    expect(keepNewcomerOnHsk1([1, 2, 3], allStarters, 46, { starterIds: STARTER_WORD_IDS })).toBe(false);
  });

  it('a zero account on HSK 1–3 meets HSK 1 starters, in list order', () => {
    for (let t = 0; t < 5; t++) {
      const pool = pickPool([1, 2, 3], {}, 12).filter((c) => c.mode !== 'bloom-taste');
      expect(pool.length).toBeGreaterThan(0);
      pool.forEach((c) => expect(c.word.hsk).toBe(1));
      expect(pool.map((c) => c.word.id)).toEqual(STARTER_WORD_IDS.slice(0, pool.length));
    }
  });
});

describe('after the starter list, new words follow the closest tale', () => {
  it('the first fresh words past the starters all belong to the closest locked tale', () => {
    const srsMap = {};
    for (const id of STARTER_WORD_IDS) {
      srsMap[id] = { introduced: true, lastSeen: 1, knowledgeEvidence: { learnedAt: 1 }, recall: { repetitions: 1, interval: 1, easeFactor: 2.5, nextReview: Date.now() + 86400000, lastSeen: 1 } };
    }
    const closest = closestLockedTales(srsMap, { levels: [1] })[0];
    const rank = taleLedFreshRank(srsMap, { levels: [1], isFresh: (id) => !srsMap[id] && VOCAB_BY_ID[id]?.hsk === 1 });
    const pool = pickPool([1], srsMap, 12);
    const fresh = pool.filter((c) => c.mode !== 'bloom-taste' && !srsMap[c.word.id]);
    expect(fresh.length).toBeGreaterThan(0);
    const closestIds = new Set([...rank.entries()].filter(([, r]) => r < 50).map(([id]) => id));
    fresh.forEach((c) => expect(closestIds.has(c.word.id), `${c.word.id} not from ${closest.story.id}`).toBe(true));
  });
});
