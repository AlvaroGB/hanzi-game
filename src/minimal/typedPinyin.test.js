import { describe, expect, it } from 'vitest';
import { gradeTypedPinyin, parseTypedPinyin, markSyllable } from './typedPinyin.js';

const g = (input, target) => gradeTypedPinyin(input, target)?.grade;

describe('gradeTypedPinyin', () => {
  it('exact match in any accepted spelling is good', () => {
    for (const input of ['nǐhǎo', 'nǐ hǎo', 'NI3HAO3', 'ni3 hao3', 'Ni3hao3', '  ni3   hao3 ']) {
      expect(g(input, 'nǐhǎo'), input).toBe('good');
    }
    expect(g('nv3er2', "nǚ'ér")).toBe('good');
    expect(g('nu:3 er2', "nǚ'ér")).toBe('good');
    expect(g('nǚ ér', "nǚ'ér")).toBe('good');
    expect(g('xie4xie', 'xièxie')).toBe('good');
    expect(g('xie4 xie5', 'xièxie')).toBe('good');
    expect(g('xie4 xie0', 'xièxie')).toBe('good');
    expect(g('qu4', 'qù')).toBe('good');
    expect(g('yi1dian3r', 'yīdiǎnr')).toBe('good');
    expect(g('yi1 dian3 r', 'yīdiǎnr')).toBe('good');
  });

  it('right syllables with a wrong or missing tone is hard, naming which', () => {
    const r = gradeTypedPinyin('ni2 hao3', 'nǐhǎo');
    expect(r.grade).toBe('hard');
    expect(r.toneDiff).toEqual([0]);
    expect(g('nihao', 'nǐhǎo')).toBe('hard'); // no tones typed
    expect(g('liú', 'liù')).toBe('hard');
    expect(gradeTypedPinyin('xie4 xie4', 'xièxie').toneDiff).toEqual([1]);
  });

  it('wrong syllables are again', () => {
    expect(g('ni3 hao', 'nǐmen')).toBe('again');
    expect(g('lu4', 'lǜ')).toBe('again'); // ü after l must be v / ü
    expect(g('ni3', 'nǐhǎo')).toBe('again');
    expect(g('zhong1guo2ren2', 'zhōngguó')).toBe('again');
  });

  it('nothing typed is no answer', () => {
    expect(gradeTypedPinyin('   ', 'nǐhǎo')).toBeNull();
  });
});

describe('helpers', () => {
  it('parses numbered input with a bare tail', () => {
    expect(parseTypedPinyin('nihao3')).toEqual([{ base: 'ni', tone: 0 }, { base: 'hao', tone: 3 }]);
  });
  it('marks syllables by the standard rule', () => {
    expect(markSyllable('hao', 3)).toBe('hǎo');
    expect(markSyllable('gou', 3)).toBe('gǒu');
    expect(markSyllable('liu', 4)).toBe('liù');
    expect(markSyllable('lü', 4)).toBe('lǜ');
    expect(markSyllable('ma', 0)).toBe('ma');
  });
});
