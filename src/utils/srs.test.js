import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  newSrsCard,
  newMultiSrsEntry,
  updateSrsSkill,
  sm2Update,
  sm2UpdateTuned,
  healSrsIntervals,
  MAX_INTERVAL_DAYS,
  selectStudyCardsMulti,
  selectFocusedSession,
  DISCOVERY_PRIORITY_IDS,
  SKILL_SRS_PARAMS,
  isMultiEntry,
  getSkillCard,
  applyCrossWordBonus,
  comprehensibleInputScore,
  NEUTRAL_INPUT_SCORE,
  pickSentenceShadowSentence,
  pickComprehensibleSentence,
  orderComprehensibleSentences,
  rerollSentenceVariety,
  getSentenceVarietySalt,
  buildStudiedIdSet,
  applyExposureCredit,
  EXPOSURE_MAX_BONUS_DAYS,
} from './srs.js';
import { __setLoadedSentenceVocabForTest } from './sentenceVocab.js';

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
    // A real second rep follows a first Got it, so its gap is the initial one.
    entry.recall.interval = SKILL_SRS_PARAMS.recall.initialInterval;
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

// ---------------------------------------------------------------------------
// applyCrossWordBonus — cross-word (char + radical) nudge
// ---------------------------------------------------------------------------
describe('applyCrossWordBonus', () => {
  const DAY = 86400000;

  // A studied multi-entry with all skills due `future` days from now.
  // future > 0 → not yet due (nudgeable); future <= 0 → already due.
  function futureEntry(future = 5) {
    const entry = newMultiSrsEntry();
    const now = Date.now();
    ['recall', 'reading', 'listening', 'production'].forEach(s => {
      entry[s].lastSeen = now - DAY;
      entry[s].nextReview = now + future * DAY;
      entry[s].repetitions = 2;
      entry[s].interval = 5;
      entry[s].easeFactor = 2.5;
    });
    entry.lastSeen = now - DAY;
    return entry;
  }
  function unstudiedEntry() {
    return newMultiSrsEntry(); // lastSeen 0 everywhere
  }

  // Fixture: 学习 (answered) shares 学 with 学生 and 学校.
  // 河/海 share the water radical (氵) with nothing here; used for radical tests.
  const VOCAB = {
    xuexi:   { id: 'xuexi',   hanzi: '学习' },
    xuesheng:{ id: 'xuesheng',hanzi: '学生' },
    xuexiao: { id: 'xuexiao', hanzi: '学校' },
    chi:     { id: 'chi',     hanzi: '吃' },   // unrelated by char
  };
  const HANZI_TO_IDS = {
    '学习': ['xuexi'],
    '学生': ['xuesheng'],
    '学校': ['xuexiao'],
    '吃':   ['chi'],
  };
  // Minimal radical stub: 学习/学生/学校 all carry radical "child"; 吃 carries "mouth".
  // "child" is a small family (below threshold); "mouth" is ultra-common (above).
  const RADICAL_DEFS = {
    child: { chars: ['学', '字', '孩'] },                         // size 3 → allowed
    mouth: { chars: Array.from({ length: 30 }, (_, i) => `m${i}`) }, // size 30 → excluded
  };
  const CHAR_RADICALS = {
    '学': ['child'], '习': [], '生': ['child'], '校': ['child'],
    '吃': ['mouth'],
  };
  const getRadicalsForChar = (ch) => CHAR_RADICALS[ch] || [];

  const neighbourData = () => ({
    vocabById: VOCAB,
    hanziToIds: HANZI_TO_IDS,
    wordBreakdown: {},
    getRadicalsForChar,
    radicalDefs: RADICAL_DEFS,
  });

  it('is a no-op on a failed answer (quality < 3)', () => {
    const map = { xuexi: futureEntry(), xuesheng: futureEntry() };
    const before = map.xuesheng.recall.nextReview;
    const out = applyCrossWordBonus(map, 'xuexi', 2, null, null, null, neighbourData());
    expect(out.xuesheng.recall.nextReview).toBe(before);
  });

  it('nudges a studied shared-character neighbour earlier', () => {
    const map = { xuexi: futureEntry(), xuesheng: futureEntry(5) };
    const before = map.xuesheng.recall.nextReview;
    const out = applyCrossWordBonus(map, 'xuexi', 4, null, null, null, neighbourData());
    expect(out.xuesheng.recall.nextReview).toBeLessThan(before); // pulled earlier
    // 10% earlier on a 5-day horizon.
    const now = Date.now();
    const expected = now + Math.round((before - now) * 0.9);
    expect(Math.abs(out.xuesheng.recall.nextReview - expected)).toBeLessThan(2000);
  });

  it('does NOT nudge an unstudied word (lastSeen 0)', () => {
    const map = { xuexi: futureEntry(), xuesheng: unstudiedEntry() };
    const before = map.xuesheng.recall.nextReview; // 0
    const out = applyCrossWordBonus(map, 'xuexi', 4, null, null, null, neighbourData());
    expect(out.xuesheng.recall.nextReview).toBe(before);
  });

  it('does NOT nudge a card that is already due (nextReview in the past)', () => {
    const map = { xuexi: futureEntry(), xuesheng: futureEntry(-3) }; // 3 days overdue
    const before = map.xuesheng.recall.nextReview;
    const out = applyCrossWordBonus(map, 'xuexi', 4, null, null, null, neighbourData());
    expect(out.xuesheng.recall.nextReview).toBe(before); // untouched
  });

  it('caps orthographic fan-out at 4 neighbours', () => {
    // 8 studied compounds all sharing 学 with the answered word.
    const vocabById = { ...VOCAB };
    const hanziToIds = { ...HANZI_TO_IDS };
    const map = { xuexi: futureEntry() };
    for (let i = 0; i < 8; i++) {
      const id = `share${i}`;
      const hz = `学${i}`; // shares 学
      vocabById[id] = { id, hanzi: hz };
      hanziToIds[hz] = [id];
      map[id] = futureEntry(5);
    }
    const before = Object.fromEntries(
      Object.keys(map).map(id => [id, map[id].recall.nextReview])
    );
    const out = applyCrossWordBonus(map, 'xuexi', 4, null, null, null, {
      vocabById, hanziToIds, wordBreakdown: {}, getRadicalsForChar, radicalDefs: RADICAL_DEFS,
    });
    const nudged = Object.keys(before).filter(
      id => id !== 'xuexi' && out[id].recall.nextReview < before[id]
    );
    expect(nudged.length).toBe(4);
  });

  it('excludes ultra-common radicals (mouth 口, size > threshold)', () => {
    // 吃 and 喝 both carry the ultra-common "mouth" radical and share NO char.
    const vocabById = { ...VOCAB, he: { id: 'he', hanzi: '喝' } };
    const hanziToIds = { ...HANZI_TO_IDS, '喝': ['he'] };
    const charRadicals = { ...CHAR_RADICALS, '喝': ['mouth'] };
    const getRad = (ch) => charRadicals[ch] || [];
    const map = { chi: futureEntry(), he: futureEntry(5) };
    const before = map.he.recall.nextReview;
    const out = applyCrossWordBonus(map, 'chi', 4, null, null, null, {
      vocabById, hanziToIds, wordBreakdown: {}, getRadicalsForChar: getRad, radicalDefs: RADICAL_DEFS,
    });
    expect(out.he.recall.nextReview).toBe(before); // common radical → not nudged
  });

  it('nudges a shared-radical (non-common) neighbour more weakly than shared-char', () => {
    // 字 shares radical "child" with 学习 but shares NO full character.
    const vocabById = { ...VOCAB, zi: { id: 'zi', hanzi: '字' } };
    const hanziToIds = { ...HANZI_TO_IDS, '字': ['zi'] };
    const charRadicals = { ...CHAR_RADICALS, '字': ['child'] };
    const getRad = (ch) => charRadicals[ch] || [];
    const map = { xuexi: futureEntry(), zi: futureEntry(5) };
    const before = map.zi.recall.nextReview;
    const out = applyCrossWordBonus(map, 'xuexi', 4, null, null, null, {
      vocabById, hanziToIds, wordBreakdown: {}, getRadicalsForChar: getRad, radicalDefs: RADICAL_DEFS,
    });
    expect(out.zi.recall.nextReview).toBeLessThan(before); // nudged
    const now = Date.now();
    const expected = now + Math.round((before - now) * 0.95); // 5% weaker factor
    expect(Math.abs(out.zi.recall.nextReview - expected)).toBeLessThan(2000);
  });

  it('shared-character neighbours are prioritized over shared-radical under the cap', () => {
    // 4 char-sharing compounds + 1 radical-only neighbour. Cap is 4, so the
    // radical-only word must be squeezed out.
    const vocabById = { ...VOCAB, zi: { id: 'zi', hanzi: '字' } };
    const hanziToIds = { ...HANZI_TO_IDS };
    const charRadicals = { ...CHAR_RADICALS, '字': ['child'] };
    const getRad = (ch) => charRadicals[ch] || [];
    const map = { xuexi: futureEntry(), zi: futureEntry(5) };
    for (let i = 0; i < 4; i++) {
      const id = `c${i}`, hz = `学${i}`;
      vocabById[id] = { id, hanzi: hz };
      hanziToIds[hz] = [id];
      map[id] = futureEntry(5);
    }
    const before = map.zi.recall.nextReview;
    const out = applyCrossWordBonus(map, 'xuexi', 4, null, null, null, {
      vocabById, hanziToIds, wordBreakdown: {}, getRadicalsForChar: getRad, radicalDefs: RADICAL_DEFS,
    });
    // 4 char neighbours fill the cap → 字 (radical-only) untouched.
    expect(out.zi.recall.nextReview).toBe(before);
  });

  it('interval sanity: a nudge never pulls a card due now-or-earlier, and never inflates', () => {
    const map = { xuexi: futureEntry(), xuesheng: futureEntry(1) }; // 1 day out (small horizon)
    const now = Date.now();
    const out = applyCrossWordBonus(map, 'xuexi', 4, null, null, null, neighbourData());
    const nr = out.xuesheng.recall.nextReview;
    expect(nr).toBeGreaterThan(now);                 // never due immediately
    expect(nr).toBeLessThanOrEqual(map.xuesheng.recall.nextReview); // never inflated
  });

  it('preserves legacy behavior when neighbourData is omitted (semantic-only)', () => {
    const map = { a: futureEntry(), b: futureEntry(5) };
    const antonymMap = new Map([['a', ['b']]]);
    const before = map.b.recall.nextReview;
    const out = applyCrossWordBonus(map, 'a', 4, antonymMap, null, null); // no neighbourData
    expect(out.b.recall.nextReview).toBeLessThan(before); // curated nudge still applies
  });

  it('semantic (curated) nudges are NOT capped by the orthographic cap', () => {
    // 6 curated family members + orthographic neighbours; all 6 curated get nudged.
    const map = { a: futureEntry() };
    const members = [];
    for (let i = 0; i < 6; i++) {
      const id = `fam${i}`;
      map[id] = futureEntry(5);
      members.push(id);
    }
    const familyMap = new Map([['a', [{ members: ['a', ...members] }]]]);
    const before = Object.fromEntries(members.map(id => [id, map[id].recall.nextReview]));
    const out = applyCrossWordBonus(map, 'a', 4, null, null, familyMap);
    const nudged = members.filter(id => out[id].recall.nextReview < before[id]);
    expect(nudged.length).toBe(6); // all curated relatives nudged, cap does not apply
  });
});

// ---------------------------------------------------------------------------
// comprehensibleInputScore — Krashen i+1 sentence preference scorer
// ---------------------------------------------------------------------------
describe('comprehensibleInputScore (knownRatio)', () => {
  afterEach(() => __setLoadedSentenceVocabForTest(null));

  const studied = (...ids) => new Set(ids);

  it('is 1 when every non-target word is studied', () => {
    // target 学习; other words 我, 中文 both studied.
    const cov = { ids: ['我', '学习', '中文'], unknownCount: 0 };
    expect(comprehensibleInputScore(cov, studied('我', '中文'), '学习')).toBe(1);
  });

  it('is a partial ratio when some non-target words are unknown', () => {
    const cov = { ids: ['我', '学习', '中文', '书'], unknownCount: 0 };
    // others = 我, 中文, 书 (3); studied = 我, 中文 (2) → 2/3.
    const score = comprehensibleInputScore(cov, studied('我', '中文'), '学习');
    expect(score).toBeCloseTo(2 / 3, 10);
  });

  it('exempts the target word: an unstudied target does NOT lower the ratio', () => {
    const cov = { ids: ['我', '学习', '中文'], unknownCount: 0 };
    // Target 学习 not in studied set, but it is exempt → still 1 (我+中文 known).
    expect(comprehensibleInputScore(cov, studied('我', '中文'), '学习')).toBe(1);
  });

  it('counts a word as known if ANY of its sense-ids is studied (index over-includes)', () => {
    // 在 appears as two sense-ids; only one is studied → 在 counts as known.
    const cov = { ids: ['我', '在_be_at', '在_at', '这儿'], unknownCount: 0 };
    // others (target 我): 在_be_at, 在_at, 这儿. studied has 在_be_at + 这儿.
    // 在_at not studied, but that's a distinct id — ratio = 2/3 here because the
    // index lists each sense as its own id and both count individually.
    const score = comprehensibleInputScore(cov, studied('在_be_at', '这儿'), '我');
    expect(score).toBeCloseTo(2 / 3, 10);
    // If BOTH senses studied → fully known.
    const full = comprehensibleInputScore(cov, studied('在_be_at', '在_at', '这儿'), '我');
    expect(full).toBe(1);
  });

  it('penalizes unknownCount multiplicatively (out-of-vocab tokens hurt most)', () => {
    const base = { ids: ['我', '难'], unknownCount: 0 };
    const withUnknown = { ids: ['我', '难'], unknownCount: 2 };
    const s0 = comprehensibleInputScore(base, studied('我'), '难');       // ratio 1, no penalty
    const s2 = comprehensibleInputScore(withUnknown, studied('我'), '难'); // ratio 1, 2 penalties
    expect(s0).toBe(1);
    expect(s2).toBeCloseTo(Math.pow(1 - 0.35, 2), 10); // 0.65^2
    expect(s2).toBeLessThan(s0); // unknown tokens strictly reduce comprehensibility
  });

  it('never returns negative and never exceeds 1', () => {
    const cov = { ids: ['a', 'b', 'c'], unknownCount: 5 };
    const s = comprehensibleInputScore(cov, studied(), 'target');
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThanOrEqual(1);
  });

  it('treats a target-only sentence as maximally comprehensible', () => {
    const cov = { ids: ['学习'], unknownCount: 0 };
    expect(comprehensibleInputScore(cov, studied(), '学习')).toBe(1);
  });

  it('falls back to a NEUTRAL score when coverage is null (index unloaded)', () => {
    // getLoadedSentenceVocab returns null when not loaded → scorer must be neutral
    // so a stable sort leaves today\'s ordering untouched (no drill starvation).
    expect(comprehensibleInputScore(null, studied('我'), '学习')).toBe(NEUTRAL_INPUT_SCORE);
    expect(comprehensibleInputScore(undefined, studied(), 'x')).toBe(NEUTRAL_INPUT_SCORE);
    expect(comprehensibleInputScore({ unknownCount: 0 }, studied(), 'x')).toBe(NEUTRAL_INPUT_SCORE);
  });
});

// ---------------------------------------------------------------------------
// pickSentenceShadowSentence — comprehensible-input preference + no-starvation.
// This directly exercises the sync-index → scorer → sort path used by the
// sentence-backed drill pools.
// ---------------------------------------------------------------------------
describe('pickSentenceShadowSentence comprehensible-input preference', () => {
  beforeEach(() => __setLoadedSentenceVocabForTest(null));
  afterEach(() => __setLoadedSentenceVocabForTest(null));

  // Target 学, two candidate sentences of EQUAL length (6), 学 exactly once each.
  // idx 0 contains an unstudied word 难; idx 1 is all-studied. With length equal,
  // only the comprehensible-input score can break the tie.
  const WORD = { id: '学', hanzi: '学', english: 'study', pinyin: 'xué', hsk: 1 };
  const EXAMPLE_SENTENCES = {
    '学': [
      { zh: '我学难书你我', py: '', en: '' }, // idx 0: has unstudied 难
      { zh: '我学书你我书', py: '', en: '' }, // idx 1: all studied
    ],
  };
  const studiedSet = new Set(['学', '我', '书', '你']); // 难 NOT studied

  it('picks the all-studied sentence when the index is loaded', () => {
    __setLoadedSentenceVocabForTest({
      '学|0': [['我', '学', '难', '书', '你'], 0], // ratio drops (难 unstudied)
      '学|1': [['我', '学', '书', '你'], 0],        // ratio 1
    });
    const pick = pickSentenceShadowSentence(WORD, EXAMPLE_SENTENCES, { studiedIds: studiedSet });
    expect(pick.zh).toBe('我学书你我书'); // the comprehensible one (idx 1)
  });

  it('penalizes out-of-vocab tokens: a sentence with unknownCount loses even if all vocab is studied', () => {
    __setLoadedSentenceVocabForTest({
      '学|0': [['我', '学', '书', '你'], 0], // clean → score 1
      '学|1': [['我', '学', '书', '你'], 3], // same vocab but 3 OOV tokens → penalized
    });
    const pick = pickSentenceShadowSentence(WORD, EXAMPLE_SENTENCES, { studiedIds: studiedSet });
    expect(pick.zh).toBe('我学难书你我'); // idx 0, the un-penalized sentence
  });

  it('still returns a candidate when the index is unloaded (no starvation)', () => {
    // Index null → neutral scores → nothing to rank on, so BOTH candidates are
    // comparable and the variety rotation decides. It must still be one of them,
    // never null: an unloaded index can't starve the drill.
    const pick = pickSentenceShadowSentence(WORD, EXAMPLE_SENTENCES, { studiedIds: studiedSet });
    expect(pick).toBeTruthy();
    expect(['我学难书你我', '我学书你我书']).toContain(pick.zh);
  });

  it('varies its pick across sessions when candidates are comparable', () => {
    // The anti-memorisation guarantee: equal-length, equal-score candidates must
    // not resolve to array index 0 forever. Sweep salts (a salt = one session).
    const seen = new Set();
    for (let salt = 0; salt < 64; salt++) {
      rerollSentenceVariety(salt);
      seen.add(pickSentenceShadowSentence(WORD, EXAMPLE_SENTENCES, { studiedIds: studiedSet }).zh);
    }
    expect(seen.size).toBe(2); // both candidates get served
  });

  it('is stable within a session — same salt, same pick, however often it is asked', () => {
    // buildBonusBatch calls this twice per word (filter, then map); the card that
    // renders the batch asks again. All three must agree.
    rerollSentenceVariety(12345);
    const first = pickSentenceShadowSentence(WORD, EXAMPLE_SENTENCES, { studiedIds: studiedSet });
    for (let i = 0; i < 5; i++) {
      expect(pickSentenceShadowSentence(WORD, EXAMPLE_SENTENCES, { studiedIds: studiedSet }).zh)
        .toBe(first.zh);
    }
  });

  it('behaves identically whether studiedIds is passed with a null index or omitted entirely', () => {
    const withNullIndex = pickSentenceShadowSentence(WORD, EXAMPLE_SENTENCES, { studiedIds: studiedSet });
    const withoutStudied = pickSentenceShadowSentence(WORD, EXAMPLE_SENTENCES, {});
    expect(withNullIndex.zh).toBe(withoutStudied.zh); // legacy path preserved
  });

  it('a learner with a tiny studied set still gets a sentence (never null)', () => {
    __setLoadedSentenceVocabForTest({
      '学|0': [['我', '学', '难', '书', '你'], 0],
      '学|1': [['我', '学', '书', '你'], 0],
    });
    const tiny = new Set(['学']); // only the target studied
    const pick = pickSentenceShadowSentence(WORD, EXAMPLE_SENTENCES, { studiedIds: tiny });
    expect(pick).toBeTruthy();
    expect(['我学难书你我', '我学书你我书']).toContain(pick.zh);
  });
});

// ---------------------------------------------------------------------------
// pickComprehensibleSentence — reading / listen-sentence render-time picker
// ---------------------------------------------------------------------------
describe('pickComprehensibleSentence', () => {
  beforeEach(() => __setLoadedSentenceVocabForTest(null));
  afterEach(() => __setLoadedSentenceVocabForTest(null));

  // headword 学, three candidate sentences (all contain 学 once here).
  const ENTRIES = [
    { zh: '我学难', py: '', en: '' },   // idx 0: has unstudied 难
    { zh: '我学书', py: '', en: '' },   // idx 1: all studied
    { zh: '你学我', py: '', en: '' },   // idx 2: all studied
  ];
  const studied = new Set(['学', '我', '书', '你']); // 难 unstudied

  it('returns null for an empty or non-array entry list', () => {
    expect(pickComprehensibleSentence([], { headword: '学', targetHanzi: '学' })).toBeNull();
    expect(pickComprehensibleSentence(null, { headword: '学', targetHanzi: '学' })).toBeNull();
    expect(pickComprehensibleSentence(undefined, {})).toBeNull();
  });

  it('reading fallback (index unloaded) still returns one of the word\'s sentences', () => {
    // No preferContains, index null → neutral scores → every candidate is
    // comparable, so the variety rotation picks among all three. Never null.
    const pick = pickComprehensibleSentence(ENTRIES, { headword: '学', targetHanzi: '学', studiedIds: studied });
    expect(ENTRIES.map(e => e.zh)).toContain(pick.zh);
  });

  it('reading: prefers the comprehensible sentence when the index is loaded', () => {
    __setLoadedSentenceVocabForTest({
      '学|0': [['我', '学', '难'], 0], // ratio 1/2 (难 unstudied)
      '学|1': [['我', '学', '书'], 0], // ratio 1
      '学|2': [['你', '学', '我'], 0], // ratio 1
    });
    // idx 1 and idx 2 tie on ratio, so either may lead — but the LESS
    // comprehensible idx 0 must never be promoted for variety's sake, at any salt.
    for (let salt = 0; salt < 32; salt++) {
      rerollSentenceVariety(salt);
      const pick = pickComprehensibleSentence(ENTRIES, { headword: '学', targetHanzi: '学', studiedIds: studied });
      expect(['我学书', '你学我']).toContain(pick.zh);
    }
  });

  it('varies among equally-comprehensible sentences across sessions', () => {
    // The bug this fixes: idx 1 and idx 2 score identically, and the old
    // `a.i - b.i` tiebreak served idx 1 every single time.
    __setLoadedSentenceVocabForTest({
      '学|0': [['我', '学', '难'], 0],
      '学|1': [['我', '学', '书'], 0],
      '学|2': [['你', '学', '我'], 0],
    });
    const seen = new Set();
    for (let salt = 0; salt < 64; salt++) {
      rerollSentenceVariety(salt);
      seen.add(pickComprehensibleSentence(ENTRIES, { headword: '学', targetHanzi: '学', studiedIds: studied }).zh);
    }
    expect(seen).toEqual(new Set(['我学书', '你学我'])); // both tied winners, never the weaker one
  });

  it('is deterministic within a session — same salt, same pick, across repeated calls', () => {
    // Load-bearing: the pool gate, the card and the runner\'s audio helper each
    // call this separately for one word and must land on the same sentence.
    __setLoadedSentenceVocabForTest({
      '学|0': [['我', '学', '难'], 0],
      '学|1': [['我', '学', '书'], 0],
      '学|2': [['你', '学', '我'], 0],
    });
    rerollSentenceVariety(7);
    const a = pickComprehensibleSentence(ENTRIES, { headword: '学', targetHanzi: '学', studiedIds: studied });
    const b = pickComprehensibleSentence(ENTRIES, { headword: '学', targetHanzi: '学', studiedIds: studied });
    expect(a.zh).toBe(b.zh);
    expect(getSentenceVarietySalt()).toBe(7); // reading the pick must not consume the salt
  });

  it('a different variety tag decorrelates two drills on the same word', () => {
    // Otherwise reading and cloze on the same word in the same session would
    // always lock onto the same example.
    rerollSentenceVariety(3);
    const tags = ['reading', 'cloze', 'example', 'sentence-shadow', 'sentence-builder'];
    const picks = new Set(tags.map(variety =>
      pickComprehensibleSentence(ENTRIES, { headword: '学', targetHanzi: '学', variety }).zh));
    expect(picks.size).toBeGreaterThan(1);
  });

  it('no studied words → every sentence is comparable, and one is always returned', () => {
    // The index loads atomically, so all three candidates are scored. With an
    // empty studied set every ratio is 0 → all comparable → rotation decides.
    __setLoadedSentenceVocabForTest({
      '学|0': [['我', '学', '难'], 0],
      '学|1': [['我', '学', '书'], 0],
      '学|2': [['你', '学', '我'], 0],
    });
    const pick = pickComprehensibleSentence(ENTRIES, { headword: '学', targetHanzi: '学', studiedIds: new Set() });
    expect(ENTRIES.map(e => e.zh)).toContain(pick.zh);
  });

  it('studiedIds=null (legacy path) scores everything neutrally — pure variety, never null', () => {
    __setLoadedSentenceVocabForTest({ '学|1': [['我', '学', '书'], 0] }); // even if loaded
    const seen = new Set();
    for (let salt = 0; salt < 64; salt++) {
      rerollSentenceVariety(salt);
      seen.add(pickComprehensibleSentence(ENTRIES, { headword: '学', targetHanzi: '学', studiedIds: null }).zh);
    }
    expect(seen).toEqual(new Set(ENTRIES.map(e => e.zh))); // all three get served
  });

  it('a single-sentence pool is unaffected by the rotation', () => {
    const ONE = [{ zh: '我学书', py: '', en: '' }];
    for (let salt = 0; salt < 8; salt++) {
      rerollSentenceVariety(salt);
      expect(pickComprehensibleSentence(ONE, { headword: '学', targetHanzi: '学' }).zh).toBe('我学书');
    }
  });

  it('orderComprehensibleSentences returns every candidate, best-first', () => {
    // Callers with a further constraint (cloze blanking, tile segmentation) walk
    // this list, so it must be a permutation of the input — nothing dropped.
    const ordered = orderComprehensibleSentences(ENTRIES, { headword: '学', targetHanzi: '学' });
    expect(ordered).toHaveLength(ENTRIES.length);
    expect(new Set(ordered.map(s => s.zh))).toEqual(new Set(ENTRIES.map(s => s.zh)));
    expect(ordered[0]).toBe(pickComprehensibleSentence(ENTRIES, { headword: '学', targetHanzi: '学' }));
  });

  describe('listen-sentence semantics (preferContains)', () => {
    // Mixed: idx 0 does NOT contain 学; idx 1 and 2 do.
    const MIXED = [
      { zh: '你好吗', py: '', en: '' },   // idx 0: no 学
      { zh: '我学难', py: '', en: '' },   // idx 1: has 学, unstudied 难
      { zh: '我学书', py: '', en: '' },   // idx 2: has 学, all studied
    ];

    it('unloaded index: always picks a CONTAINING sentence, never idx 0', () => {
      // The contains tier is HARD — the variety rotation stays inside it, so the
      // target word is genuinely heard in the audio at every salt.
      for (let salt = 0; salt < 32; salt++) {
        rerollSentenceVariety(salt);
        const pick = pickComprehensibleSentence(MIXED, { headword: '学', targetHanzi: '学', studiedIds: studied, preferContains: true });
        expect(pick.zh).toContain('学');
      }
    });

    it('rotates among the containing sentences rather than pinning the first', () => {
      const seen = new Set();
      for (let salt = 0; salt < 64; salt++) {
        rerollSentenceVariety(salt);
        seen.add(pickComprehensibleSentence(MIXED, { headword: '学', targetHanzi: '学', studiedIds: studied, preferContains: true }).zh);
      }
      expect(seen).toEqual(new Set(['我学难', '我学书'])); // both containing ones, never 你好吗
    });

    it('falls back to the non-containing pool when none contain the target', () => {
      const NONE = [ { zh: '你好吗', py: '', en: '' }, { zh: '早上好', py: '', en: '' } ];
      const pick = pickComprehensibleSentence(NONE, { headword: '学', targetHanzi: '学', studiedIds: studied, preferContains: true });
      expect(['你好吗', '早上好']).toContain(pick.zh); // never null — the drill isn't starved
    });

    it('loaded index: among CONTAINING sentences, prefers the comprehensible one', () => {
      __setLoadedSentenceVocabForTest({
        '学|1': [['我', '学', '难'], 0], // contains 学, ratio 1/2
        '学|2': [['我', '学', '书'], 0], // contains 学, ratio 1
      });
      const pick = pickComprehensibleSentence(MIXED, { headword: '学', targetHanzi: '学', studiedIds: studied, preferContains: true });
      expect(pick.zh).toBe('我学书'); // idx 2 wins on comprehensibility, still a containing sentence
    });

    it('a non-containing sentence never wins over a containing one, even if more comprehensible', () => {
      __setLoadedSentenceVocabForTest({
        '学|0': [['你', '好', '吗'], 0], // no 学, fully studied would-be ratio high
        '学|1': [['我', '学', '难'], 0], // contains 学 but has unstudied 难
      });
      const s2 = new Set(['你', '好', '吗', '我', '学']); // 难 still unstudied
      for (let salt = 0; salt < 32; salt++) {
        rerollSentenceVariety(salt);
        const pick = pickComprehensibleSentence(MIXED, { headword: '学', targetHanzi: '学', studiedIds: s2, preferContains: true });
        expect(pick.zh).not.toBe('你好吗'); // a containing sentence wins despite the lower ratio
        expect(pick.zh).toContain('学');
      }
    });
  });
});

describe('buildStudiedIdSet', () => {
  it('includes only ids with lastSeen > 0', () => {
    const now = Date.now();
    const map = {
      a: { lastSeen: now - 1000 },
      b: { lastSeen: 0 },
      c: { lastSeen: now },
      d: {},
    };
    const set = buildStudiedIdSet(map);
    expect(set.has('a')).toBe(true);
    expect(set.has('c')).toBe(true);
    expect(set.has('b')).toBe(false);
    expect(set.has('d')).toBe(false);
    expect(set.size).toBe(2);
  });

  it('returns an empty set for an empty or missing map', () => {
    expect(buildStudiedIdSet({}).size).toBe(0);
    expect(buildStudiedIdSet(undefined === undefined ? {} : undefined).size).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Interval cap — nextReview can never explode
// ---------------------------------------------------------------------------
describe('interval cap (MAX_INTERVAL_DAYS)', () => {
  it('sm2UpdateTuned holds interval at the ceiling after many easy grades', () => {
    let card = newSrsCard('reading');
    const params = SKILL_SRS_PARAMS.reading;
    for (let i = 0; i < 60; i++) card = sm2UpdateTuned(card, 5, params);
    expect(card.interval).toBeLessThanOrEqual(MAX_INTERVAL_DAYS);
    // nextReview stays bounded to ~now + one year (never balloons to a huge value)
    expect(card.nextReview).toBeLessThanOrEqual(Date.now() + MAX_INTERVAL_DAYS * 86400000 + 1000);
  });

  it('legacy sm2Update also caps interval after many good grades', () => {
    let card = newSrsCard();
    for (let i = 0; i < 60; i++) card = sm2Update(card, 5);
    expect(card.interval).toBeLessThanOrEqual(MAX_INTERVAL_DAYS);
    expect(card.nextReview).toBeLessThanOrEqual(Date.now() + MAX_INTERVAL_DAYS * 86400000 + 1000);
  });

  it('early-rep schedule is unchanged by the clamp (still well below the ceiling)', () => {
    const params = SKILL_SRS_PARAMS.reading; // initialInterval 2
    // Got it (quality 4) walks the step table; Easy jumps ahead (srs.easy.test.js).
    let card = sm2UpdateTuned(newSrsCard('reading'), 4, params);
    expect(card.interval).toBe(2);            // rep 0 → initialInterval
    card = sm2UpdateTuned(card, 4, params);
    expect(card.interval).toBe(6);            // rep 1 → initialInterval * 3
  });
});

// ---------------------------------------------------------------------------
// Load-time healing of corrupt intervals
// ---------------------------------------------------------------------------
describe('healSrsIntervals', () => {
  it('clamps a corrupt stored interval/nextReview down to the ceiling', () => {
    const now = Date.now();
    const entry = newMultiSrsEntry();
    entry.reading.interval = 2032836337029475;
    entry.reading.nextReview = now + 2032836337029475 * 86400000;
    entry.reading.repetitions = 9;
    const changed = healSrsIntervals({ x: entry }, now);
    expect(changed).toBe(true);
    expect(entry.reading.interval).toBe(MAX_INTERVAL_DAYS);
    expect(entry.reading.nextReview).toBeLessThanOrEqual(now + MAX_INTERVAL_DAYS * 86400000);
  });

  it('repairs NaN / negative interval and nextReview', () => {
    const now = Date.now();
    const entry = newMultiSrsEntry();
    entry.recall.interval = NaN;
    entry.recall.nextReview = -5;
    const changed = healSrsIntervals({ x: entry }, now);
    expect(changed).toBe(true);
    expect(entry.recall.interval).toBe(0);
    expect(entry.recall.nextReview).toBe(0);
  });

  it('leaves well-formed data unchanged and is idempotent', () => {
    const now = Date.now();
    const map = { x: studiedEntry(1) }; // interval 4, nextReview in the recent past
    const before = JSON.stringify(map);
    const changed = healSrsIntervals(map, now);
    expect(changed).toBe(false);
    expect(JSON.stringify(map)).toBe(before);
    // second pass is a no-op too
    expect(healSrsIntervals(map, now + 1000)).toBe(false);
  });

  it('handles empty / missing maps without throwing', () => {
    expect(healSrsIntervals({})).toBe(false);
    expect(healSrsIntervals(undefined)).toBe(false);
    expect(healSrsIntervals(null)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// applyExposureCredit — Sentence Bloom light passive-exposure nudge
// ---------------------------------------------------------------------------
describe('applyExposureCredit', () => {
  const DAY = 86400000;

  // A studied word with a graded reading track due `overdueDays` from now.
  function readingStudied({ readingReps = 3, interval = 4, overdueDays = -5, ease = 2.5 } = {}) {
    const now = Date.now();
    const e = newMultiSrsEntry();
    e.reading.repetitions = readingReps;
    e.reading.interval = interval;
    e.reading.easeFactor = ease;
    e.reading.lastSeen = now - 10 * DAY;
    e.reading.nextReview = now - overdueDays * DAY; // overdueDays<0 → future
    // make it a "known" word via recall too
    e.recall.repetitions = 2;
    e.recall.lastSeen = now - 10 * DAY;
    e.lastSeen = now - 10 * DAY;
    return e;
  }

  it('does NOT increment repetitions or change easeFactor (no mastery inflation)', () => {
    const before = readingStudied();
    const beforeReps = before.reading.repetitions;
    const beforeEase = before.reading.easeFactor;
    const after = applyExposureCredit(before, 'reading');
    expect(after.reading.repetitions).toBe(beforeReps);
    expect(after.reading.easeFactor).toBe(beforeEase);
    // every OTHER skill's reps untouched too
    for (const s of ['recall', 'listening', 'production', 'phonetics', 'writing']) {
      expect(after[s].repetitions).toBe(before[s].repetitions);
    }
  });

  it('stamps lastSeen on the credited skill and rolls it up', () => {
    const before = readingStudied();
    const now = Date.now();
    const after = applyExposureCredit(before, 'reading', now);
    expect(after.reading.lastSeen).toBe(now);
    expect(after.lastSeen).toBe(now);
  });

  it('creates NO state for an unknown / never-studied word', () => {
    const fresh = newMultiSrsEntry(); // all reps 0
    const after = applyExposureCredit(fresh, 'reading');
    expect(after).toBe(fresh); // returned unchanged (same reference)
  });

  it('returns non-multi entries unchanged', () => {
    expect(applyExposureCredit(null)).toBe(null);
    expect(applyExposureCredit(undefined)).toBe(undefined);
    const flat = { interval: 3, repetitions: 2 };
    expect(applyExposureCredit(flat)).toBe(flat);
  });

  it('slides a FUTURE due-date a little later, bounded by the day cap', () => {
    const now = Date.now();
    const before = readingStudied({ interval: 4, overdueDays: -5 }); // due in 5 days
    const beforeNext = before.reading.nextReview;
    const after = applyExposureCredit(before, 'reading', now);
    expect(after.reading.nextReview).toBeGreaterThan(beforeNext); // pushed later
    // bonus = min(2, 4*0.2=0.8) = 0.8 day
    expect(after.reading.nextReview - beforeNext).toBeCloseTo(0.8 * DAY, -3);
    expect(after.reading.nextReview - beforeNext).toBeLessThanOrEqual(EXPOSURE_MAX_BONUS_DAYS * DAY + 1);
  });

  it('caps the slide at EXPOSURE_MAX_BONUS_DAYS for long intervals', () => {
    const now = Date.now();
    const before = readingStudied({ interval: 100, overdueDays: -50 });
    const beforeNext = before.reading.nextReview;
    const after = applyExposureCredit(before, 'reading', now);
    // 100*0.2 = 20 days, capped to EXPOSURE_MAX_BONUS_DAYS (2)
    expect(after.reading.nextReview - beforeNext).toBeCloseTo(EXPOSURE_MAX_BONUS_DAYS * DAY, -3);
  });

  it('does NOT clear the debt of an overdue card (keeps it overdue)', () => {
    const now = Date.now();
    const before = readingStudied({ interval: 4, overdueDays: 10 }); // 10 days overdue
    const after = applyExposureCredit(before, 'reading', now);
    // still due in the past — a passive glimpse cannot erase a real review
    expect(after.reading.nextReview).toBeLessThan(now);
    // slid by at most the bounded bonus
    expect(after.reading.nextReview - before.reading.nextReview)
      .toBeLessThanOrEqual(EXPOSURE_MAX_BONUS_DAYS * DAY + 1);
  });

  it('never pushes nextReview past a real "good" review\'s reach', () => {
    const now = Date.now();
    // Tiny interval, wildly-overdue: unclamped slide could exceed a real review.
    const before = readingStudied({ interval: 1, ease: 2.5, overdueDays: 0.4 });
    const after = applyExposureCredit(before, 'reading', now);
    const realReviewReach = now + Math.min(365, 1 * 2.5) * DAY;
    expect(after.reading.nextReview).toBeLessThanOrEqual(realReviewReach);
  });

  it('records only lastSeen (no fabricated schedule) when the reading track is ungraded', () => {
    const now = Date.now();
    const e = newMultiSrsEntry();
    // known via recall, but reading has never been graded (reps 0, nextReview 0)
    e.recall.repetitions = 2;
    e.recall.lastSeen = now - 5 * DAY;
    const after = applyExposureCredit(e, 'reading', now);
    expect(after.reading.lastSeen).toBe(now);       // exposure recorded
    expect(after.reading.repetitions).toBe(0);       // still ungraded
    expect(after.reading.nextReview).toBe(0);        // no invented due-date
  });

  it('is idempotent-ish: re-applying slides by at most the same bounded step', () => {
    const now = Date.now();
    const first = applyExposureCredit(readingStudied({ interval: 4, overdueDays: -5 }), 'reading', now);
    const second = applyExposureCredit(first, 'reading', now);
    const step = second.reading.nextReview - first.reading.nextReview;
    expect(step).toBeGreaterThanOrEqual(0);
    expect(step).toBeLessThanOrEqual(EXPOSURE_MAX_BONUS_DAYS * DAY + 1);
    expect(second.reading.repetitions).toBe(first.reading.repetitions); // never grows reps
  });
});
