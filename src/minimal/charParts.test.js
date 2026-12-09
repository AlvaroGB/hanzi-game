import { describe, expect, it } from 'vitest';
import { CHAR_LIST } from '../constants/charFrequency.js';
import { charNavDirection, isTypingTarget } from './charNav.js';
import { partitionSharing, sheetParts, sharingCharacters } from './charParts.js';

function glyphs(char) {
  return sheetParts(char).map((part) => part.glyph);
}

describe('character sheet parts', () => {
  it('uses Make Me a Hanzi splits, including non-standalone forms', () => {
    expect(glyphs('打')).toEqual(['扌', '丁']);
    const hand = sheetParts('打').find((part) => part.glyph === '扌');
    expect(hand.full).toBe('手');
    expect(hand.meaning).toMatch(/hand/i);

    const water = sheetParts('汉').find((part) => part.glyph === '氵');
    expect(water.full).toBe('水');
    expect(water.meaning).toMatch(/water/i);
    expect(glyphs('汉')).toContain('又');

    expect(glyphs('好')).toEqual(['女', '子']);
    expect(glyphs('那')).toEqual(['阝']);
    expect(glyphs('家')).toEqual(['宀', '豕']);
    expect(glyphs('国')).toEqual(['囗', '玉']);
    expect(glyphs('很')).toEqual(['彳', '艮']);
  });

  it('lists characters that share a part, including one level deeper, and skips itself', () => {
    const shared = sharingCharacters('女', CHAR_LIST, '好').map((item) => item.char);
    expect(shared).toContain('妈');
    expect(shared).toContain('楼');
    expect(shared).not.toContain('好');
    expect(shared).not.toContain('女');

    const water = sharingCharacters('氵', CHAR_LIST, '汉').map((item) => item.char);
    expect(water).toContain('法');
    expect(water).not.toContain('汉');
  });

  it('splits sharers into characters the learner has met and the rest', () => {
    const status = new Map([['妈', 'learned'], ['姐', 'exposed']]);
    const { mine, rest } = partitionSharing('女', CHAR_LIST, '好', (char) => status.get(char));
    expect(mine.map((item) => item.char)).toEqual(['妈', '姐']);
    expect(rest).toBeGreaterThan(0);
    expect(mine.some((item) => item.char === '好')).toBe(false);
  });
});

describe('character sheet navigation gesture', () => {
  it('accepts a clear horizontal swipe and ignores vertical or short ones', () => {
    expect(charNavDirection(-80, 10)).toBe(1);
    expect(charNavDirection(80, 10)).toBe(-1);
    expect(charNavDirection(40, 0)).toBe(0);
    expect(charNavDirection(80, 70)).toBe(0);
    expect(charNavDirection(0, 90)).toBe(0);
  });

  it('treats form fields as typing', () => {
    expect(isTypingTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isTypingTarget({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isTypingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isTypingTarget({ tagName: 'BUTTON' })).toBe(false);
  });
});
