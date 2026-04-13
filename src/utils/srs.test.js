import { describe, it, expect, beforeEach } from 'vitest';
import {
  newSrsCard,
  newMultiSrsEntry,
  updateSrsSkill,
  selectStudyCardsMulti,
  selectFocusedSession,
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
  it('seeds a beginner reading batch when no vocab has been studied', () => {
    const result = selectStudyCardsMulti(makeVocab(5), {}, 5);
    expect(result.recommendedMode).toBe('reading');
    expect(result.batches).toHaveLength(1);
    expect(result.batches[0].mode).toBe('reading');
    expect(result.cards).toHaveLength(5);
    expect(result.cards.every(card => !card._introOnly)).toBe(true);
  });

  it('total cards ≤ studied words × 3 core drills when no drillData', () => {
    // Each word can appear in up to 3 core batches (recall, reading, listening)
    const vocabList = makeVocab(3);
    const result = selectStudyCardsMulti(vocabList, makeSrsMap(vocabList), 20);
    expect(result.cards.length).toBeLessThanOrEqual(9); // 3 words × 3 core drills
  });

  it('count parameter caps each individual batch', () => {
    const vocabList = makeVocab(20);
    const result = selectStudyCardsMulti(vocabList, makeSrsMap(vocabList), 5);
    result.batches.forEach(b => expect(b.cards.length).toBeLessThanOrEqual(5));
  });

  it('returns a recommendedMode string', () => {
    const vocabList = makeVocab(5);
    const result = selectStudyCardsMulti(vocabList, makeSrsMap(vocabList), 5);
    expect(typeof result.recommendedMode).toBe('string');
  });

  it('unseen vocab is introduced in a dedicated leading reading batch before regular drills', () => {
    const vocabList = makeVocab(5);
    const srsMap = makeSrsMap(vocabList.slice(0, 2)); // only w0, w1 studied
    const result = selectStudyCardsMulti(vocabList, srsMap, 10);
    expect(result.batches[0].mode).toBe('reading');
    expect(result.batches[0].skill).toBe('reading');
    expect(result.batches[0].cards.every(card => !card._introOnly)).toBe(true);
    const coreNonRecall = (result.batches || [])
      .filter((b, idx) => idx !== 0)
      .flatMap(b => b.cards);
    const unexpected = coreNonRecall.filter(c => !['w0', 'w1'].includes(c.id));
    expect(unexpected).toHaveLength(0);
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
