import { describe, expect, it } from 'vitest';
import { toneMarkArrow, toneName, pairMarks, TONE_KEY } from './toneNotation.js';

describe('tone notation', () => {
  it('pairs each contour arrow with its pinyin mark', () => {
    expect([1, 2, 3, 4, 0].map(toneMarkArrow)).toEqual(['ā →', 'á ↗', 'ǎ ↺', 'à ↘', 'a ·']);
  });

  it('names tones by ordinal and contour', () => {
    expect(toneName(1)).toBe('1st · high');
    expect(toneName(3)).toBe('3rd · dipping');
    expect(toneName(0)).toBe('neutral');
  });

  it('gives pair patterns their marks, with spoken sandhi for 3-3', () => {
    expect(pairMarks('4-2')).toBe('à á');
    expect(pairMarks('1-0')).toBe('ā a');
    expect(pairMarks('3-3')).toBe('ǎ ǎ');
    expect(pairMarks('3-3', { spoken: true })).toBe('á ǎ');
    expect(pairMarks('x')).toBe('');
  });

  it('builds the key in tone order', () => {
    expect(TONE_KEY.map((k) => `${k.mark} ${k.name}`)).toEqual([
      'ā → 1st · high', 'á ↗ 2nd · rising', 'ǎ ↺ 3rd · dipping', 'à ↘ 4th · falling', 'a · neutral',
    ]);
  });
});
