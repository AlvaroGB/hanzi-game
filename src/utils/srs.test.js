import { describe, it, expect } from 'vitest';
import {
  newSrsCard,
  newMultiSrsEntry,
  updateSrsSkill,
  selectStudyCardsMulti,
  selectFocusedSession,
  DISCOVERY_PRIORITY_IDS,
  SKILL_SRS_PARAMS,
  isMultiEntry,
  getSkillCard,
} from './srs.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Return a studied multi-entry where all skill cards are overdue by `overdueDays`.
 * Negative values put nextReview in the future.
 */
function studiedEntry(overdueDays = 1) {
  const entry = newMultiSrsEntry();
  const now = Date.now();
  ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'].forEach(s => {
    entry[s].lastSeen = now - 86400000;
    entry[s].nextReview = now - overdueDays * 86400000;
    entry[s].repetitions = 2;
    entry[s].easeFactor = 2.5;
    entry[s].interval = 4;
  });
  entry.lastSeen = now - 86400000;
  return entry;
}

// Distinct single-char vocab for writing eligibility tests
const SINGLE_CHAR_VOCAB = ['好', '大', '小', '中', '人', '水', '火', '山', '日', '月'].map(
  (hanzi, i) => ({ id: `sc${i}`, hanzi, english: 'word', pinyin: 'hǎo', hsk: 1 })
);

function makeVocab(count, hanziPrefix = '字') {
  return Array.from({ length: count }, (_, i) => ({
    id: `w${i}`,
    hanzi: `${hanziPrefix}${i}`,
    english: `word${i}`,
    pinyin: `zì${i}`,
    hsk: 1,
  }));
}

function makeSrsMap(vocabList, overdueDays = 1) {
  const map = {};
  for (const v of vocabList) {
    map[v.id] = studiedEntry(overdueDays);
  }
  return map;
}

function setCoreDueState(entry, { recall = true, reading = true, listening = true } = {}) {
  const now = Date.now();
  const setSkill = (skill, due) => {
    entry[skill].lastSeen = now - 86400000;
    entry[skill].nextReview = due ? now - 86400000 : now + 5 * 86400000;
    entry[skill].repetitions = 2;
    entry[skill].interval = 4;
  };
  setSkill('recall', recall);
  setSkill('reading', reading);
  setSkill('listening', listening);
  entry.lastSeen = now - 86400000;
  return entry;
}

const DISCOVERY_TYPE_BY_HANZI = {
  我: 'pronoun',
  你: 'pronoun',
  是: 'verb',
  不: 'adverb',
  人: 'noun',
  有: 'verb',
  这: 'pronoun',
  那: 'pronoun',
  好: 'adjective',
  吃: 'verb',
  喝: 'verb',
  看: 'verb',
  大: 'adjective',
  小: 'adjective',
  一: 'number',
  二: 'number',
  三: 'number',
  他: 'pronoun',
  她: 'pronoun',
  没: 'adverb',
  在: 'verb',
  吗: 'particle',
  谢谢: 'phrase',
  再见: 'phrase',
};

function makeDiscoveryVocab() {
  return DISCOVERY_PRIORITY_IDS.map((hanzi, index) => ({
    id: `d${index}`,
    hanzi,
    english: `word${index}`,
    pinyin: `p${index}`,
    hsk: index < 18 ? 1 : index < 22 ? 2 : 3,
    type: DISCOVERY_TYPE_BY_HANZI[hanzi] || 'noun',
  }));
}

// ---------------------------------------------------------------------------
// newMultiSrsEntry
// ---------------------------------------------------------------------------

describe('newMultiSrsEntry', () => {
  it('returns an object with all required skill tracks', () => {
    const entry = newMultiSrsEntry();
    for (const skill of ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing']) {
      expect(entry[skill]).toBeDefined();
    }
  });

  it('all skill cards start with interval 0, repetitions 0, and skill-specific easeFactor', () => {
    const entry = newMultiSrsEntry();
    for (const skill of ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing']) {
      expect(entry[skill].interval).toBe(0);
      expect(entry[skill].repetitions).toBe(0);
      expect(entry[skill].easeFactor).toBe(SKILL_SRS_PARAMS[skill].easeFactor);
      expect(entry[skill].nextReview).toBe(0);
      expect(entry[skill].lastSeen).toBe(0);
    }
  });

  it('top-level lastSeen starts at 0', () => {
    expect(newMultiSrsEntry().lastSeen).toBe(0);
  });

  it('context object has all counters at 0', () => {
    const { context } = newMultiSrsEntry();
    expect(context.isolationHits).toBe(0);
    expect(context.isolationMisses).toBe(0);
    expect(context.contextHits).toBe(0);
    expect(context.contextMisses).toBe(0);
  });

  it('isMultiEntry returns true for a fresh entry', () => {
    expect(isMultiEntry(newMultiSrsEntry())).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// updateSrsSkill — SM-2 core behaviour
// ---------------------------------------------------------------------------

describe('updateSrsSkill', () => {
  // --- Rating 0: Forgot ---
  it('rating 0 resets repetitions to 0', () => {
    const updated = updateSrsSkill(studiedEntry(), 'recall', 0);
    expect(updated.recall.repetitions).toBe(0);
  });

  it('rating 0 resets interval to 0', () => {
    const updated = updateSrsSkill(studiedEntry(), 'recall', 0);
    expect(updated.recall.interval).toBe(0);
  });

  it('rating 0 schedules nextReview for today (not the future)', () => {
    const updated = updateSrsSkill(studiedEntry(), 'recall', 0);
    expect(updated.recall.nextReview).toBeLessThanOrEqual(Date.now() + 1000);
  });

  // --- Rating 3: Barely ---
  it('rating 3 sets interval to 1 (come back tomorrow)', () => {
    const updated = updateSrsSkill(studiedEntry(), 'recall', 3);
    expect(updated.recall.interval).toBe(1);
  });

  it('rating 3 decreases ease factor by 0.15', () => {
    const entry = studiedEntry();
    entry.recall.easeFactor = 2.0;
    const updated = updateSrsSkill(entry, 'recall', 3);
    expect(updated.recall.easeFactor).toBeCloseTo(1.85, 5);
  });

  it('rating 3 respects easeFloor for recall (1.3)', () => {
    const entry = studiedEntry();
    entry.recall.easeFactor = 1.3; // already at floor
    const updated = updateSrsSkill(entry, 'recall', 3);
    expect(updated.recall.easeFactor).toBeGreaterThanOrEqual(SKILL_SRS_PARAMS.recall.easeFloor);
  });

  it('rating 3 does NOT increment repetitions', () => {
    const entry = studiedEntry();
    const repsBefore = entry.recall.repetitions;
    const updated = updateSrsSkill(entry, 'recall', 3);
    expect(updated.recall.repetitions).toBe(repsBefore);
  });

  // --- Rating 4: Got it ---
  it('rating 4 increments repetitions', () => {
    const entry = studiedEntry();
    const repsBefore = entry.recall.repetitions;
    const updated = updateSrsSkill(entry, 'recall', 4);
    expect(updated.recall.repetitions).toBe(repsBefore + 1);
  });

  it('rating 4 multiplies interval by easeFactor for reps > 1', () => {
    const entry = studiedEntry();
    entry.recall.repetitions = 2;
    entry.recall.interval = 4;
    entry.recall.easeFactor = 2.5;
    const updated = updateSrsSkill(entry, 'recall', 4);
    expect(updated.recall.interval).toBe(Math.round(4 * 2.5)); // 10
  });

  it('rating 4 uses initialInterval for first repetition (reps === 0)', () => {
    const entry = newMultiSrsEntry();
    entry.recall.repetitions = 0;
    const updated = updateSrsSkill(entry, 'recall', 4);
    expect(updated.recall.interval).toBe(SKILL_SRS_PARAMS.recall.initialInterval);
  });

  it('rating 4 uses initialInterval*3 for second repetition (reps === 1)', () => {
    const entry = studiedEntry();
    entry.recall.repetitions = 1;
    const updated = updateSrsSkill(entry, 'recall', 4);
    expect(updated.recall.interval).toBe(SKILL_SRS_PARAMS.recall.initialInterval * 3);
  });

  // --- Rating 5: Obvious ---
  it('rating 5 increments repetitions', () => {
    const entry = studiedEntry();
    const repsBefore = entry.recall.repetitions;
    const updated = updateSrsSkill(entry, 'recall', 5);
    expect(updated.recall.repetitions).toBe(repsBefore + 1);
  });

  it('rating 5 increases ease factor more than rating 4', () => {
    const makeEntry = () => { const e = studiedEntry(); e.recall.easeFactor = 2.5; return e; };
    const r4 = updateSrsSkill(makeEntry(), 'recall', 4);
    const r5 = updateSrsSkill(makeEntry(), 'recall', 5);
    expect(r5.recall.easeFactor).toBeGreaterThan(r4.recall.easeFactor);
  });

  it('rating 5 produces at least as large an interval as rating 4 for the same base card', () => {
    const makeEntry = () => {
      const e = studiedEntry();
      e.recall.repetitions = 2;
      e.recall.interval = 4;
      e.recall.easeFactor = 2.0;
      return e;
    };
    const r4 = updateSrsSkill(makeEntry(), 'recall', 4);
    const r5 = updateSrsSkill(makeEntry(), 'recall', 5);
    expect(r5.recall.interval).toBeGreaterThanOrEqual(r4.recall.interval);
  });

  // --- easeFloor ---
  it('easeFloor is respected for recall (1.3)', () => {
    const entry = studiedEntry();
    entry.recall.easeFactor = 1.3;
    const updated = updateSrsSkill(entry, 'recall', 4);
    expect(updated.recall.easeFactor).toBeGreaterThanOrEqual(SKILL_SRS_PARAMS.recall.easeFloor);
  });

  it('easeFloor is higher for reading (1.5) and is respected', () => {
    const entry = studiedEntry();
    entry.reading.easeFactor = 1.5;
    const updated = updateSrsSkill(entry, 'reading', 3);
    expect(updated.reading.easeFactor).toBeGreaterThanOrEqual(SKILL_SRS_PARAMS.reading.easeFloor);
  });

  // --- New entry (no prior data) ---
  it('passing null entry creates a fresh multi-entry and applies the update', () => {
    const updated = updateSrsSkill(null, 'recall', 4);
    expect(isMultiEntry(updated)).toBe(true);
    expect(updated.recall.repetitions).toBe(1);
  });

  // --- Top-level lastSeen ---
  it('updates top-level lastSeen after an update', () => {
    const entry = studiedEntry();
    const before = entry.lastSeen;
    const updated = updateSrsSkill(entry, 'recall', 4);
    expect(updated.lastSeen).toBeGreaterThanOrEqual(before);
  });

  // --- Per-skill initialInterval ---
  it('reading first rep uses initialInterval=2', () => {
    const entry = newMultiSrsEntry();
    entry.reading.repetitions = 0;
    const updated = updateSrsSkill(entry, 'reading', 4);
    expect(updated.reading.interval).toBe(SKILL_SRS_PARAMS.reading.initialInterval);
  });

  it('reading second rep uses initialInterval*3=6', () => {
    const entry = studiedEntry();
    entry.reading.repetitions = 1;
    const updated = updateSrsSkill(entry, 'reading', 4);
    expect(updated.reading.interval).toBe(SKILL_SRS_PARAMS.reading.initialInterval * 3);
  });
});

// ---------------------------------------------------------------------------
// newSrsCard
// ---------------------------------------------------------------------------

describe('newSrsCard', () => {
  it('returns correct default values', () => {
    const card = newSrsCard();
    expect(card.interval).toBe(0);
    expect(card.repetitions).toBe(0);
    expect(card.easeFactor).toBe(2.5);
    expect(card.nextReview).toBe(0);
    expect(card.lastSeen).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// getSkillCard
// ---------------------------------------------------------------------------

describe('getSkillCard', () => {
  it('returns a fresh card for null entry', () => {
    const card = getSkillCard(null, 'recall');
    expect(card.repetitions).toBe(0);
  });

  it('returns the skill sub-card for a multi-entry', () => {
    const entry = studiedEntry();
    entry.recall.repetitions = 7;
    const card = getSkillCard(entry, 'recall');
    expect(card.repetitions).toBe(7);
  });

  it('returns a copy (mutations do not affect original)', () => {
    const entry = studiedEntry();
    const card = getSkillCard(entry, 'recall');
    card.repetitions = 999;
    expect(entry.recall.repetitions).not.toBe(999);
  });
});

// ---------------------------------------------------------------------------
// selectStudyCardsMulti
// ---------------------------------------------------------------------------

describe('selectStudyCardsMulti', () => {
  it('caps the total Smart Train session size to count', () => {
    const vocabList = makeVocab(20);
    const result = selectStudyCardsMulti(vocabList, makeSrsMap(vocabList), 20, null, {});
    expect(result.cards.length).toBeLessThanOrEqual(20);
  });

  it('cold start introduces exactly 4 curated reading cards', () => {
    const vocabList = makeDiscoveryVocab();
    const result = selectStudyCardsMulti(vocabList, {}, 20);
    expect(result.recommendedMode).toBe('reading');
    expect(result.batches).toHaveLength(1);
    expect(result.batches[0].mode).toBe('reading');
    expect(result.cards).toHaveLength(4);
    expect(result.newWordCount).toBe(4);
    expect(result.cards.every(card => DISCOVERY_PRIORITY_IDS.includes(card.hanzi))).toBe(true);
    expect(result.cards.every(card => !card._introOnly)).toBe(true);
  });

  it('returns a recommendedMode string', () => {
    const vocabList = makeVocab(5);
    const result = selectStudyCardsMulti(vocabList, makeSrsMap(vocabList), 5);
    expect(typeof result.recommendedMode).toBe('string');
  });

  it('cold start uses discovery variety when the curated pool allows it', () => {
    const vocabList = makeDiscoveryVocab();
    const result = selectStudyCardsMulti(vocabList, {}, 20);
    const selectedTypes = result.cards.map(card => card.type);
    expect(new Set(selectedTypes).size).toBe(selectedTypes.length);
  });

  it('foundation sessions place 2 new meanings after a 5-card warm-up block', () => {
    const vocabList = [
      ...makeDiscoveryVocab(),
      ...makeVocab(6, 'studied'),
    ];
    const studiedOnly = vocabList.slice(-6);
    const srsMap = makeSrsMap(studiedOnly);
    const result = selectStudyCardsMulti(vocabList, srsMap, 20);
    expect(result.newWordCount).toBe(2);
    const newIds = new Set(result.batches.flatMap(batch => batch.cards).filter(card => card.id.startsWith('d')).map(card => card.id));
    expect(result.cards.slice(0, 5).every(card => !newIds.has(card.id))).toBe(true);
    expect(result.cards.slice(5, 7).every(card => newIds.has(card.id))).toBe(true);
    const newBatches = result.batches.filter(batch => batch.cards.some(card => newIds.has(card.id)));
    expect(newBatches).toHaveLength(1);
    expect(newBatches[0].mode).toBe('reading');
  });

  it('overdue cards are prioritised over not-yet-due cards in core drills', () => {
    // w0–w2: 1 day overdue; w3–w5: due 5 days from now (score ranges don't overlap)
    // Core batches (recall/reading/listening) must only contain w0–w2.
    // Bonus batches (e.g. writing) may legitimately include w3–w5.
    const vocabList = makeVocab(6);
    const srsMap = {};
    vocabList.forEach((v, i) => { srsMap[v.id] = studiedEntry(i < 3 ? 1 : -5); });
    const result = selectStudyCardsMulti(vocabList, srsMap, 3);
    const coreModes = ['activeRecall', 'reading', 'listening'];
    const coreBatches = (result.batches || []).filter(b => coreModes.includes(b.mode));
    coreBatches.forEach(b => b.cards.forEach(c => expect(['w0', 'w1', 'w2']).toContain(c.id)));
  });

  it('mature sessions add 2 new meanings when due backlog stays under the conservative threshold', () => {
    const vocabList = [
      ...makeDiscoveryVocab(),
      ...makeVocab(20, 'mature'),
    ];
    const studiedOnly = vocabList.slice(-20);
    const srsMap = {};
    studiedOnly.forEach((vocab, index) => {
      const entry = studiedEntry();
      setCoreDueState(entry, {
        recall: index < 5,
        reading: index < 5,
        listening: index < 5,
      });
      srsMap[vocab.id] = entry;
    });
    const result = selectStudyCardsMulti(vocabList, srsMap, 20);
    expect(result.newWordCount).toBe(2);
  });

  it('mature sessions add 0 new meanings when due backlog is heavy', () => {
    const vocabList = [
      ...makeDiscoveryVocab(),
      ...makeVocab(20, 'mature'),
    ];
    const studiedOnly = vocabList.slice(-20);
    const srsMap = makeSrsMap(studiedOnly);
    const result = selectStudyCardsMulti(vocabList, srsMap, 20);
    expect(result.newWordCount).toBe(0);
    expect(result.cards.some(card => card.id.startsWith('d'))).toBe(false);
  });

  it('automatic discovery never picks HSK 0 extras', () => {
    const extras = [
      { id: 'x0', hanzi: '欸', english: 'hey', pinyin: 'ei', hsk: 0, type: 'particle' },
      { id: 'x1', hanzi: '哇', english: 'wow', pinyin: 'wa', hsk: 0, type: 'particle' },
    ];
    const vocabList = [...extras, ...makeDiscoveryVocab()];
    const result = selectStudyCardsMulti(vocabList, {}, 20);
    expect(result.cards.every(card => card.hsk !== 0)).toBe(true);
  });

  it('new meanings stay in input-first reading batches for the first scored encounter', () => {
    const vocabList = [
      ...makeDiscoveryVocab(),
      ...makeVocab(6, 'studied'),
    ];
    const srsMap = makeSrsMap(vocabList.slice(-6));
    const result = selectStudyCardsMulti(vocabList, srsMap, 20);
    const newCards = result.batches.find(batch => batch.mode === 'reading' && batch.cards.some(card => card.id.startsWith('d')));
    expect(newCards).toBeDefined();
    expect(newCards.cards).toHaveLength(2);
  });

  // Writing bonus: count=0 keeps coreIds empty so every studied word is a writing candidate.
  // With only a writing batch, MIN_BATCH_SIZE filter is skipped (single-batch exception).
  it('includes a writing batch when drillData={} and eligible 1-char words exist', () => {
    const vocabList = SINGLE_CHAR_VOCAB.slice(0, 5);
    const result = selectStudyCardsMulti(vocabList, makeSrsMap(vocabList, 2), 0, null, {});
    const writingBatch = (result.batches || []).find(b => b.skill === 'writing');
    expect(writingBatch).toBeDefined();
    expect(writingBatch.cards.length).toBeGreaterThanOrEqual(1);
  });

  it('writing cards have _drillType "writing"', () => {
    const vocabList = SINGLE_CHAR_VOCAB.slice(0, 3);
    const result = selectStudyCardsMulti(vocabList, makeSrsMap(vocabList, 2), 0, null, {});
    const writingBatch = (result.batches || []).find(b => b.skill === 'writing');
    expect(writingBatch).toBeDefined();
    writingBatch.cards.forEach(c => expect(c._drillType).toBe('writing'));
  });

  it('can include a sentenceShadow batch when production is urgent and sentence data exists', () => {
    const vocab = [{ id: 'noun1', hanzi: '桌子', english: 'table', pinyin: 'zhuōzi', hsk: 1 }];
    const entry = studiedEntry(-3);
    entry.production.nextReview = Date.now() - 3 * 86400000;
    const result = selectStudyCardsMulti(vocab, { noun1: entry }, 0, null, {
      exampleSentences: {
        noun1: [{ zh: '这张桌子很大。', py: 'Zhè zhāng zhuōzi hěn dà.', en: 'This table is big.' }],
      },
    });
    const batch = (result.batches || []).find(b => b.mode === 'sentenceShadow');
    expect(batch).toBeDefined();
    expect(batch.cards[0]._drillType).toBe('sentenceShadow');
    expect(batch.cards[0]._sentence.zh).toBe('这张桌子很大。');
  });

  it('can include a classifierChunk batch when reading is urgent and measure-word data exists', () => {
    const vocab = [{ id: 'noun1', hanzi: '桌子', english: 'table', pinyin: 'zhuōzi', hsk: 1 }];
    const entry = studiedEntry(-3);
    entry.reading.nextReview = Date.now() - 2 * 86400000;
    const result = selectStudyCardsMulti(vocab, { noun1: entry }, 0, null, {
      nounMW: { 桌子: ['zhang'] },
      mwDefs: { zhang: { hz: '张', py: 'zhāng', en: 'flat things' } },
    });
    const batch = (result.batches || []).find(b => b.mode === 'classifierChunk');
    expect(batch).toBeDefined();
    expect(batch.cards[0]._drillType).toBe('classifierChunk');
    expect(batch.cards[0]._chunkHanzi).toMatch(/^[一两三]张桌子$/);
  });
});

// ---------------------------------------------------------------------------
// selectFocusedSession
// ---------------------------------------------------------------------------

describe('selectFocusedSession', () => {
  it('production sessions can include sentenceShadow drills', () => {
    const vocab = [
      { id: 'w0', hanzi: '桌子', english: 'table', pinyin: 'zhuōzi', hsk: 1 },
      { id: 'w1', hanzi: '杯子', english: 'cup', pinyin: 'bēizi', hsk: 1 },
    ];
    const srsMap = makeSrsMap(vocab, 2);
    const result = selectFocusedSession('production', vocab, srsMap, 6, {
      exampleSentences: {
        w0: [{ zh: '这张桌子很大。', py: 'Zhè zhāng zhuōzi hěn dà.', en: 'This table is big.' }],
        w1: [{ zh: '这个杯子很大。', py: 'Zhège bēizi hěn dà.', en: 'This cup is big.' }],
      },
    });
    const batch = (result.batches || []).find(b => b.mode === 'sentenceShadow');
    expect(batch).toBeDefined();
    expect(batch.cards.every(c => c._drillType === 'sentenceShadow')).toBe(true);
  });

  it('reading sessions can include classifierChunk drills', () => {
    const vocab = [
      { id: 'n1', hanzi: '桌子', english: 'table', pinyin: 'zhuōzi', hsk: 1 },
      { id: 'n2', hanzi: '学校', english: 'school', pinyin: 'xuéxiào', hsk: 1 },
      { id: 'n3', hanzi: '朋友', english: 'friend', pinyin: 'péngyou', hsk: 1 },
    ];
    const srsMap = makeSrsMap(vocab, -2);
    srsMap.n2.reading.nextReview = Date.now() - 3 * 86400000;
    srsMap.n3.reading.nextReview = Date.now() - 2 * 86400000;
    srsMap.n1.reading.nextReview = Date.now() + 5 * 86400000;
    const result = selectFocusedSession('reading', vocab, srsMap, 5, {
      nounMW: { 桌子: ['zhang'] },
      mwDefs: { zhang: { hz: '张', py: 'zhāng', en: 'flat things' } },
    });
    const batch = (result.batches || []).find(b => b.mode === 'classifierChunk');
    expect(batch).toBeDefined();
    expect(batch.cards.some(c => c.id === 'n1')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Writing eligibility edge cases
// ---------------------------------------------------------------------------

describe('writing eligibility', () => {
  // Using count=0 to keep coreIds empty; writing batch is the only batch and
  // survives the MIN_BATCH_SIZE filter (single-batch exception).

  it('1-char word is writing-eligible regardless of recall repetitions', () => {
    const v = { id: 'c1', hanzi: '好', english: 'good', pinyin: 'hǎo', hsk: 1 };
    const entry = newMultiSrsEntry();
    entry.lastSeen = Date.now() - 86400000;
    entry.recall.lastSeen = entry.lastSeen;
    entry.recall.repetitions = 0; // no recall reps — still eligible for 1-char

    const result = selectStudyCardsMulti([v], { c1: entry }, 0, null, {});
    const writingBatch = (result.batches || []).find(b => b.skill === 'writing');
    expect(writingBatch).toBeDefined();
    expect(writingBatch.cards.some(c => c.id === 'c1')).toBe(true);
  });

  it('2-char word is NOT writing-eligible with recall.repetitions < 2', () => {
    const v = { id: 'c2', hanzi: '你好', english: 'hello', pinyin: 'nǐ hǎo', hsk: 1 };
    const entry = newMultiSrsEntry();
    entry.lastSeen = Date.now() - 86400000;
    entry.recall.lastSeen = entry.lastSeen;
    entry.recall.repetitions = 1; // one short of threshold

    const result = selectStudyCardsMulti([v], { c2: entry }, 0, null, {});
    const writingIds = (result.batches || []).find(b => b.skill === 'writing')?.cards.map(c => c.id) ?? [];
    expect(writingIds).not.toContain('c2');
  });

  it('2-char word IS writing-eligible with recall.repetitions >= 2', () => {
    const v = { id: 'c2', hanzi: '你好', english: 'hello', pinyin: 'nǐ hǎo', hsk: 1 };
    const entry = newMultiSrsEntry();
    entry.lastSeen = Date.now() - 86400000;
    entry.recall.lastSeen = entry.lastSeen;
    entry.recall.repetitions = 2;

    const result = selectStudyCardsMulti([v], { c2: entry }, 0, null, {});
    const writingBatch = (result.batches || []).find(b => b.skill === 'writing');
    expect(writingBatch).toBeDefined();
    expect(writingBatch.cards.some(c => c.id === 'c2')).toBe(true);
  });

  it('3-char word is NOT writing-eligible with recall.repetitions < 3', () => {
    const v = { id: 'c3', hanzi: '中国人', english: 'Chinese person', pinyin: 'zhōngguórén', hsk: 2 };
    const entry = newMultiSrsEntry();
    entry.lastSeen = Date.now() - 86400000;
    entry.recall.lastSeen = entry.lastSeen;
    entry.recall.repetitions = 2; // one short

    const result = selectStudyCardsMulti([v], { c3: entry }, 0, null, {});
    const writingIds = (result.batches || []).find(b => b.skill === 'writing')?.cards.map(c => c.id) ?? [];
    expect(writingIds).not.toContain('c3');
  });

  it('3-char word IS writing-eligible with recall.repetitions >= 3', () => {
    const v = { id: 'c3', hanzi: '中国人', english: 'Chinese person', pinyin: 'zhōngguórén', hsk: 2 };
    const entry = newMultiSrsEntry();
    entry.lastSeen = Date.now() - 86400000;
    entry.recall.lastSeen = entry.lastSeen;
    entry.recall.repetitions = 3;

    const result = selectStudyCardsMulti([v], { c3: entry }, 0, null, {});
    const writingBatch = (result.batches || []).find(b => b.skill === 'writing');
    expect(writingBatch).toBeDefined();
    expect(writingBatch.cards.some(c => c.id === 'c3')).toBe(true);
  });
});

describe('writing rotation (least-recently-written first)', () => {
  // count=0 keeps coreIds empty, so the writing batch is the only batch and the
  // whole studied set is a writing candidate. We control each word's writing-track
  // lastSeen to assert the pool cycles across distinct hanzi rather than freezing
  // on the same chars every session.

  // A studied single-char entry whose writing track was last practised
  // `writtenDaysAgo` days ago (null = never written → first rep eligible).
  function writingEntry(writtenDaysAgo) {
    const entry = newMultiSrsEntry();
    const now = Date.now();
    entry.lastSeen = now - 86400000;
    entry.recall.lastSeen = entry.lastSeen;
    entry.recall.repetitions = 2; // satisfies eligibility for any word length used here
    if (writtenDaysAgo != null) {
      entry.writing.lastSeen = now - writtenDaysAgo * 86400000;
      entry.writing.repetitions = 1;
      entry.writing.nextReview = now - 86400000; // due
    }
    return entry;
  }

  it('serves a never-written hanzi (first writing rep) alongside written ones', () => {
    const vocabList = SINGLE_CHAR_VOCAB.slice(0, 6);
    const srsMap = {};
    // First 5 written recently; the 6th never written.
    vocabList.forEach((v, i) => { srsMap[v.id] = writingEntry(i < 5 ? 1 : null); });
    const result = selectStudyCardsMulti(vocabList, srsMap, 0, null, {});
    const writingBatch = (result.batches || []).find(b => b.skill === 'writing');
    expect(writingBatch).toBeDefined();
    const neverWritten = vocabList[5];
    expect(writingBatch.cards.some(c => c.id === neverWritten.id)).toBe(true);
  });

  it('prefers least-recently-written hanzi over many sessions', () => {
    // 10 single-char words: indices 5–9 are stale (written ~100 days ago),
    // 0–4 are fresh (written yesterday). The candidate pool is ordered
    // least-recently-written first; the batch builder applies a final card
    // shuffle, so we measure the bias statistically across many sessions. The
    // stale half should accumulate clearly more served cards than the fresh half.
    const vocabList = SINGLE_CHAR_VOCAB.slice(0, 10);
    const srsMap = {};
    vocabList.forEach((v, i) => { srsMap[v.id] = writingEntry(i < 5 ? 1 : 100); });

    const staleIds = new Set(vocabList.slice(5).map(v => v.id));
    const freshIds = new Set(vocabList.slice(0, 5).map(v => v.id));
    let staleHits = 0, freshHits = 0;
    for (let i = 0; i < 60; i++) {
      const result = selectStudyCardsMulti(vocabList, srsMap, 0, null, {});
      const batch = (result.batches || []).find(b => b.skill === 'writing');
      for (const c of batch.cards) {
        if (staleIds.has(c.id)) staleHits++;
        else if (freshIds.has(c.id)) freshHits++;
      }
    }
    // Clear bias toward the stale half (was the opposite under the old
    // complexity-ascending sort, which froze on the same simple chars).
    expect(staleHits).toBeGreaterThan(freshHits);
  });

  it('rotates to fresh hanzi after the stale ones are practised', () => {
    const vocabList = SINGLE_CHAR_VOCAB.slice(0, 10);
    // Session 1: indices 5–9 are stale (written long ago), 0–4 fresh.
    const srsMap = {};
    vocabList.forEach((v, i) => { srsMap[v.id] = writingEntry(i < 5 ? 1 : 100); });
    const s1 = selectStudyCardsMulti(vocabList, srsMap, 0, null, {});
    const served1 = new Set((s1.batches || []).find(b => b.skill === 'writing').cards.map(c => c.id));
    // The stale half should dominate session 1.
    const stale1 = vocabList.slice(5).filter(v => served1.has(v.id)).length;
    expect(stale1).toBeGreaterThan(0);

    // Now "practise" everything that was just served → mark their writing tracks
    // as just-written, flipping the previously-fresh chars into the stalest.
    const now = Date.now();
    for (const v of vocabList) {
      if (served1.has(v.id)) { srsMap[v.id].writing.lastSeen = now; }
    }
    const s2 = selectStudyCardsMulti(vocabList, srsMap, 0, null, {});
    const served2 = new Set((s2.batches || []).find(b => b.skill === 'writing').cards.map(c => c.id));
    // Session 2 must reach at least one hanzi that session 1 did not — the pool
    // cycled instead of re-serving the same chars.
    const fresh = [...served2].some(id => !served1.has(id));
    expect(fresh).toBe(true);
  });
});

describe('selectStudyCardsMulti discovery levels', () => {
  it('keeps brand-new learners inside HSK 1 discovery when restricted to HSK 1', () => {
    const vocab = [
      { id: 'good', hanzi: '好', english: 'good', pinyin: 'hǎo', hsk: 1, type: 'adjective' },
      { id: 'eat', hanzi: '吃', english: 'eat', pinyin: 'chī', hsk: 1, type: 'verb' },
      { id: 'easy', hanzi: '好', english: 'easy to (prefix)', pinyin: 'hǎo', hsk: 2, type: 'adverb' },
    ];

    const result = selectStudyCardsMulti(vocab, {}, 3, null, { allowedDiscoveryHskLevels: [1] });

    expect(result.cards.map((card) => card.id)).toEqual(['good', 'eat']);
    expect(result.cards.every((card) => card.hsk === 1)).toBe(true);
  });

  it('allows higher-HSK discovery only when those levels are explicitly enabled', () => {
    const vocab = [
      { id: 'good', hanzi: '好', english: 'good', pinyin: 'hǎo', hsk: 1, type: 'adjective' },
      { id: 'easy', hanzi: '好', english: 'easy to (prefix)', pinyin: 'hǎo', hsk: 2, type: 'adverb' },
    ];

    const restricted = selectStudyCardsMulti(vocab, {}, 2, null, { allowedDiscoveryHskLevels: [1] });
    const expanded = selectStudyCardsMulti(vocab, {}, 2, null, { allowedDiscoveryHskLevels: [1, 2] });

    expect(restricted.cards.map((card) => card.id)).toEqual(['good']);
    expect(expanded.cards.map((card) => card.id)).toEqual(['good', 'easy']);
  });
});

// ---------------------------------------------------------------------------
// SKILL_SRS_PARAMS sanity checks
// ---------------------------------------------------------------------------

describe('SKILL_SRS_PARAMS', () => {
  it('all skills have easeFloor defined', () => {
    for (const skill of ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing']) {
      expect(SKILL_SRS_PARAMS[skill].easeFloor).toBeGreaterThan(0);
    }
  });

  it('reading easeFloor is higher than recall easeFloor', () => {
    expect(SKILL_SRS_PARAMS.reading.easeFloor).toBeGreaterThan(SKILL_SRS_PARAMS.recall.easeFloor);
  });

  it('all skills have initialInterval defined as a positive number', () => {
    for (const skill of Object.keys(SKILL_SRS_PARAMS)) {
      expect(SKILL_SRS_PARAMS[skill].initialInterval).toBeGreaterThan(0);
    }
  });

  it('all skills have easeFactor defined', () => {
    for (const skill of Object.keys(SKILL_SRS_PARAMS)) {
      expect(SKILL_SRS_PARAMS[skill].easeFactor).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
// everCorrect — monotonic "ever learned" marker (backs the studied funnel)
// ---------------------------------------------------------------------------

describe('everCorrect marker', () => {
  it('is false on a fresh entry', () => {
    expect(newMultiSrsEntry().everCorrect).toBe(false);
  });

  it('becomes true after a correct grade (quality>=3)', () => {
    const entry = newMultiSrsEntry();
    const after = updateSrsSkill(entry, 'recall', 4);
    expect(after.everCorrect).toBe(true);
    expect(after.recall.repetitions).toBeGreaterThan(0);
  });

  it('STAYS true after a subsequent failing grade that resets repetitions to 0', () => {
    let entry = newMultiSrsEntry();
    entry = updateSrsSkill(entry, 'recall', 4); // learn it
    expect(entry.everCorrect).toBe(true);
    entry = updateSrsSkill(entry, 'recall', 1); // lapse — reps reset to 0
    expect(entry.recall.repetitions).toBe(0);
    expect(entry.everCorrect).toBe(true); // monotonic: never unset
  });

  it('does not flip true on a failing first grade (quality<3, no successful rep)', () => {
    const entry = newMultiSrsEntry();
    const after = updateSrsSkill(entry, 'recall', 1);
    expect(after.recall.repetitions).toBe(0);
    expect(after.everCorrect).toBe(false);
  });

  it('is carried forward across grades on OTHER skills (not dropped on rebuild)', () => {
    let entry = newMultiSrsEntry();
    entry = updateSrsSkill(entry, 'recall', 4);     // latches everCorrect
    entry = updateSrsSkill(entry, 'reading', 1);    // a different skill, failing
    expect(entry.everCorrect).toBe(true);           // still true after rebuild
  });
});
