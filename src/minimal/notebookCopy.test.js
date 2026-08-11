import { describe, it, expect } from 'vitest';
import {
  estimateStrokeCount,
  displayDurationMs,
  strokeAnimationSpeedFor,
  weightedShuffle,
  eligibleGlyphs,
  eligibleWords,
  allHanziKnown,
  buildNotebookSession,
  STATUS_TIME_FACTOR,
  MIN_ITEM_MS,
  MAX_ITEM_MS,
  CHAR_GATE,
  resolveNotebookVocabId,
  notebookItemMeta,
} from './notebookCopy.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { newMultiSrsEntry } from '../utils/srs.js';

describe('notebookCopy timing', () => {
  it('estimateStrokeCount returns a positive int for a single hanzi', () => {
    const n = estimateStrokeCount('好');
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(18);
  });

  it('estimateStrokeCount sums multi-char text', () => {
    const a = estimateStrokeCount('好');
    const b = estimateStrokeCount('人');
    expect(estimateStrokeCount('好人')).toBe(a + b);
  });

  it('estimateStrokeCount honours override', () => {
    expect(estimateStrokeCount('好', 12)).toBe(12);
  });

  it('displayDurationMs scales with strokes and status', () => {
    const learning = displayDurationMs({ strokes: 8, status: 'learning' });
    const exposed = displayDurationMs({ strokes: 8, status: 'exposed' });
    const learned = displayDurationMs({ strokes: 8, status: 'learned' });
    expect(exposed).toBeGreaterThan(learning);
    expect(learned).toBeLessThan(learning);
    expect(learning).toBeGreaterThanOrEqual(MIN_ITEM_MS);
    expect(learning).toBeLessThanOrEqual(MAX_ITEM_MS);
  });

  it('STATUS_TIME_FACTOR matches plan (exposed slow, learned fast)', () => {
    expect(STATUS_TIME_FACTOR.exposed).toBeGreaterThan(1);
    expect(STATUS_TIME_FACTOR.learned).toBeLessThan(1);
  });

  it('strokeAnimationSpeedFor is higher for shorter windows', () => {
    const fast = strokeAnimationSpeedFor(1600, 8);
    const slow = strokeAnimationSpeedFor(5000, 8);
    expect(fast).toBeGreaterThan(slow);
  });

  it('applyPace stretches slow and compresses fast', async () => {
    const { applyPace, holdAfterMs, HOLD_AFTER_MS } = await import('./notebookCopy.js');
    const base = 7000;
    expect(applyPace(base, 'slow')).toBeGreaterThan(base);
    expect(applyPace(base, 'normal')).toBe(base);
    expect(applyPace(base, 'fast')).toBeLessThan(base);
    // Slow hold is long enough to finish writing after ink completes.
    expect(holdAfterMs('slow')).toBeGreaterThan(HOLD_AFTER_MS);
    expect(holdAfterMs('slow')).toBeGreaterThan(3500);
  });

  it('gapBetweenCharsMs leaves a deliberate rest between multi-char ink', async () => {
    const { gapBetweenCharsMs } = await import('./notebookCopy.js');
    expect(gapBetweenCharsMs('normal')).toBeGreaterThanOrEqual(900);
    expect(gapBetweenCharsMs('slow')).toBeGreaterThan(gapBetweenCharsMs('normal'));
    expect(gapBetweenCharsMs('fast')).toBeLessThan(gapBetweenCharsMs('normal'));
    expect(gapBetweenCharsMs('fast')).toBeGreaterThanOrEqual(700);
  });

  it('handwriting windows are multi-second even for simple chars', () => {
    const simple = displayDurationMs({ strokes: 4, status: 'learning', level: 'char' });
    expect(simple).toBeGreaterThanOrEqual(MIN_ITEM_MS);
    expect(simple).toBeGreaterThanOrEqual(4500);
  });
});

describe('notebookCopy pool', () => {
  it('weightedShuffle is deterministic with a fixed rng', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    let i = 0;
    const seq = [0.1, 0.5, 0.9, 0.2, 0.4, 0.8];
    const rng = () => seq[i++ % seq.length];
    const a = weightedShuffle(items, () => 1, rng).map((x) => x.id);
    i = 0;
    const b = weightedShuffle(items, () => 1, rng).map((x) => x.id);
    expect(a).toEqual(b);
  });

  it('eligibleGlyphs keeps only Learning (no discovery of exposed/unknown)', () => {
    const map = new Map([
      ['我', 'learning'],
      ['你', 'unknown'],
      ['好', 'exposed'],
      ['的', 'learned'],
    ]);
    const el = eligibleGlyphs(map);
    expect(el.map((g) => g.char)).toEqual(['我']);
  });

  it('buildNotebookSession returns empty when nothing is Learning', () => {
    const statusMap = new Map();
    statusMap.set('我', 'unknown');
    statusMap.set('你', 'exposed');
    statusMap.set('的', 'learned');
    const { items, empty } = buildNotebookSession({}, { statusMap, rng: () => 0.5 });
    expect(empty).toBe(true);
    expect(items).toEqual([]);
  });

  it('buildNotebookSession yields Learning char items only (never exposed/learned)', () => {
    const statusMap = new Map();
    const learning = ['的', '是', '一', '不', '有', '了', '人', '我', '在', '大', '就', '上'];
    learning.forEach((c) => statusMap.set(c, 'learning'));
    statusMap.set('中', 'exposed');
    statusMap.set('国', 'learned');
    const { items, empty } = buildNotebookSession({}, { statusMap, rng: () => 0.42 });
    expect(empty).toBe(false);
    expect(items.some((i) => i.level === 'char')).toBe(true);
    for (const it of items.filter((i) => i.level === 'char')) {
      expect(it.text).toHaveLength(1);
      expect(it.status).toBe('learning');
      expect(it.text).not.toBe('中');
      expect(it.text).not.toBe('国');
      expect(it.durationMs).toBeGreaterThanOrEqual(MIN_ITEM_MS);
    }
  });

  it('works with a short Learning set below CHAR_GATE', () => {
    const statusMap = new Map([
      ['的', 'learning'],
      ['是', 'learning'],
      ['一', 'learning'],
      ['不', 'exposed'],
    ]);
    const { items, empty, focusStatuses } = buildNotebookSession({}, {
      statusMap,
      rng: () => 0.3,
    });
    expect(empty).toBe(false);
    expect(focusStatuses).toEqual(['learning']);
    const chars = items.filter((i) => i.level === 'char');
    expect(chars.length).toBeGreaterThan(0);
    expect(chars.length).toBeLessThanOrEqual(3);
    for (const it of chars) {
      expect(it.status).toBe('learning');
      expect(['的', '是', '一']).toContain(it.text);
    }
  });

  it('resolveNotebookVocabId prefers wordId then single-char bank', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => {
      const w = VOCAB_BY_ID[k];
      return w.hsk === 1 && w.hanzi?.length === 1;
    });
    expect(id).toBeTruthy();
    const hanzi = VOCAB_BY_ID[id].hanzi;
    expect(resolveNotebookVocabId({ wordId: id, text: hanzi })).toBe(id);
    expect(resolveNotebookVocabId({ text: hanzi, level: 'char' })).toBeTruthy();
    expect(resolveNotebookVocabId({ text: '' })).toBe(null);
    expect(resolveNotebookVocabId(null)).toBe(null);
  });

  it('allHanziKnown requires every character in the known set', () => {
    const known = new Set(['我', '是', '学', '生']);
    expect(allHanziKnown('我是学生。', known)).toBe(true);
    expect(allHanziKnown('我是老师。', known)).toBe(false);
  });

  it('eligibleWords requires studied meaning AND fully known glyphs', () => {
    const word = Object.values(VOCAB_BY_ID).find((w) => (
      w.hsk === 1 && w.hanzi?.length >= 2 && [...w.hanzi].every((c) => /[\u4e00-\u9fff]/.test(c))
    ));
    expect(word).toBeTruthy();
    const chars = [...word.hanzi];
    const knownPartial = new Set(chars.slice(0, Math.max(1, chars.length - 1)));
    const knownAll = new Set(chars);
    const studied = { [word.id]: (() => {
      const e = newMultiSrsEntry();
      e.recall.repetitions = 1;
      return e;
    })() };

    expect(eligibleWords(studied, knownPartial).some((x) => x.word.id === word.id)).toBe(false);
    expect(eligibleWords({}, knownAll).some((x) => x.word.id === word.id)).toBe(false);
    expect(eligibleWords(studied, knownAll).some((x) => x.word.id === word.id)).toBe(true);
  });

  it('notebookItemMeta prefers item fields then vocab', () => {
    expect(notebookItemMeta({ text: '你好', pinyin: 'nǐ hǎo', english: 'hello' }))
      .toEqual({ pinyin: 'nǐ hǎo', english: 'hello' });
  });
});
