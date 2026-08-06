import { describe, expect, it } from 'vitest';
import { resolveWordGrammar, hasWordGrammar, splitTeachingTip } from '../constants/wordGrammarResolve.js';
import HSK_GRAMMAR from '../constants/hskGrammar.js';

describe('resolveWordGrammar', () => {
  it('pulls teaching tip from HSK Grammar for linked particles', () => {
    const g = resolveWordGrammar('吗');
    expect(g).toBeTruthy();
    expect(g.ruleId).toBe('yes_no_ma');
    const rule = HSK_GRAMMAR.find((r) => r.id === 'yes_no_ma');
    expect(g.tip).toBe(rule.tip);
    expect(g.tip).toMatch(/English rebuilds/i);
    expect(g.tip).not.toMatch(/^Add 吗 to the end/);
  });

  it('pulls 了 from le_change teaching tip', () => {
    const g = resolveWordGrammar('了');
    expect(g.ruleId).toBe('le_change');
    expect(g.tip).toMatch(/isn.t a past tense/i);
  });

  it('keeps teaching-style local tip when no HSK rule', () => {
    const g = resolveWordGrammar('吧');
    expect(g.ruleId).toBeNull();
    expect(g.tip).toMatch(/sharp edge|suggestion/i);
    expect(g.tip.length).toBeGreaterThan(120);
  });

  it('resolves prepositions linked to HSK rules', () => {
    const g = resolveWordGrammar('把');
    expect(g.kind).toBe('preposition');
    expect(g.ruleId).toBe('ba_disposal');
    expect(g.tip).toBe(HSK_GRAMMAR.find((r) => r.id === 'ba_disposal').tip);
  });

  it('gates unknown hanzi', () => {
    expect(hasWordGrammar('xyz')).toBe(false);
    expect(resolveWordGrammar('xyz')).toBeNull();
  });
});

describe('splitTeachingTip', () => {
  it('breaks a long tip into several short paragraphs', () => {
    const tip = HSK_GRAMMAR.find((r) => r.id === 'yes_no_ma').tip;
    const chunks = splitTeachingTip(tip);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.join(' ').replace(/\s+/g, ' ')).toContain('English rebuilds');
    expect(chunks.every((c) => c.length > 20)).toBe(true);
    expect(Math.max(...chunks.map((c) => c.length))).toBeLessThan(tip.length);
  });

  it('returns empty for blank input', () => {
    expect(splitTeachingTip('')).toEqual([]);
    expect(splitTeachingTip(null)).toEqual([]);
  });
});
