import { describe, expect, it } from 'vitest';
import { getVocabDetailNeighbors } from './vocabDetail.js';

describe('getVocabDetailNeighbors', () => {
  const list = [
    { id: 'a', hanzi: '我' },
    { id: 'b', hanzi: '你' },
    { id: 'c', hanzi: '他' },
  ];

  it('returns previous and next words for a middle item', () => {
    expect(getVocabDetailNeighbors('b', list)).toEqual({
      currentIndex: 1,
      previousWord: list[0],
      nextWord: list[2],
    });
  });

  it('returns null neighbors for a missing or malformed list', () => {
    expect(getVocabDetailNeighbors('b', null)).toEqual({
      currentIndex: -1,
      previousWord: null,
      nextWord: null,
    });
    expect(getVocabDetailNeighbors('b', undefined)).toEqual({
      currentIndex: -1,
      previousWord: null,
      nextWord: null,
    });
  });

  it('ignores holes and safely handles unknown ids', () => {
    expect(getVocabDetailNeighbors('z', [list[0], null, list[2]])).toEqual({
      currentIndex: -1,
      previousWord: null,
      nextWord: null,
    });
  });
});
