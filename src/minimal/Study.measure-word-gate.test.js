/* @vitest-environment node */
import { describe, expect, it } from 'vitest';
import { ALL_VOCAB } from '../constants/vocabData.js';
import { NOUN_MW } from '../constants/measureWords.js';
import {
  canRenderStudyMode,
  isMeasureWordTarget,
  measureWordKeys,
} from './Study.jsx';

function byId(id) {
  return ALL_VOCAB.find((word) => word.id === id || word.hanzi === id);
}

describe('measure-word drill eligibility', () => {
  it('allows ordinary countable nouns that have classifier data', () => {
    for (const id of ['书', '人', '杯子', '楼', '学校']) {
      const word = byId(id);
      expect(word, id).toBeTruthy();
      expect(isMeasureWordTarget(word), id).toBe(true);
      expect(measureWordKeys(word).length, id).toBeGreaterThan(0);
      expect(canRenderStudyMode(word, 'measure-word'), id).toBe(true);
    }
  });

  it('rejects locatives, directions, units, and adverbial places', () => {
    for (const id of [
      '楼下',
      '楼上',
      '国外',
      '零下',
      '公里',
      '前',
      '左',
      '右',
      '中',
      '最后',
      '底下',
      '背后',
      '前后',
      '网上',
      '以上',
    ]) {
      const word = byId(id);
      expect(word, id).toBeTruthy();
      expect(isMeasureWordTarget(word), id).toBe(false);
      expect(measureWordKeys(word), id).toEqual([]);
      expect(canRenderStudyMode(word, 'measure-word'), id).toBe(false);
    }
  });

  it('keeps generated classifier data free of known false-positive targets', () => {
    for (const id of [
      '楼下',
      '楼上',
      '国外',
      '零下',
      '公里',
      '前',
      '左',
      '右',
      '中',
      '最后',
      '底下',
      '背后',
      '前后',
      '网上',
      '以上',
    ]) {
      expect(NOUN_MW[id], id).toBeUndefined();
    }
  });
});
