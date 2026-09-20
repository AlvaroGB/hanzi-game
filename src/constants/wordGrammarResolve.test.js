import { describe, expect, it } from 'vitest';
import { resolveWordGrammar, hasWordGrammar, normalizeGrammarRule, splitTeachingTip, annotateGrammarTip } from '../constants/wordGrammarResolve.js';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import PARTICLE_GRAMMAR from './particleGrammar.js';
import PREPOSITION_GRAMMAR from './prepositionGrammar.js';

describe('resolveWordGrammar', () => {
  it('pulls teaching tip from HSK Grammar for linked particles', () => {
    const g = resolveWordGrammar('吗');
    expect(g).toBeTruthy();
    expect(g.ruleId).toBe('yes_no_ma');
    expect(g.drillPrompt.question).toMatch(/Which little word/i);
    expect(g.drillPrompt.answer).toContain('吗');
    const rule = HSK_GRAMMAR.find((r) => r.id === 'yes_no_ma');
    expect(g.tip).toBe(rule.tip);
    expect(g.tip).toMatch(/English rebuilds/i);
    expect(g.tip).not.toMatch(/^Add 吗 to the end/);
  });

  it('pulls 了 from le_change teaching tip', () => {
    const g = resolveWordGrammar('了');
    expect(g.ruleId).toBe('le_change');
    expect(g.drillPrompt.question).toMatch(/Which little word/i);
    expect(g.drillPrompt.answer).toContain('了');
    expect(g.tip).toMatch(/isn.t a past tense/i);
  });

  it('pulls 吧 from ba_suggestion teaching tip', () => {
    const g = resolveWordGrammar('吧');
    expect(g.ruleId).toBe('ba_suggestion');
    expect(g.drillPrompt.question).toMatch(/suggestion|吧/i);
    expect(g.tip).toMatch(/edge|suggestion|吧/i);
    expect(g.tip.length).toBeGreaterThan(120);
  });

  it('resolves prepositions linked to HSK rules', () => {
    const g = resolveWordGrammar('把');
    expect(g.kind).toBe('preposition');
    expect(g.ruleId).toBe('ba_disposal');
    expect(g.tip).toBe(HSK_GRAMMAR.find((r) => r.id === 'ba_disposal').tip);
  });

  it('pulls 在 from the bounded HSK location prompt', () => {
    const g = resolveWordGrammar('在');
    expect(g.kind).toBe('preposition');
    expect(g.ruleId).toBe('zai_location');
    expect(g.drillPrompt.question).toMatch(/where/i);
    expect(g.drillPrompt.answer).toContain('在');
  });

  it('uses the polished local prompt for 外 instead of the fallback wording', () => {
    const g = resolveWordGrammar('外');
    expect(g.kind).toBe('preposition');
    expect(g.ruleId).toBeNull();
    expect(g.drillPrompt.question).toMatch(/Where does 外 go/i);
    expect(g.drillPrompt.question).not.toMatch(/helps you outside/i);
    expect(g.drillPrompt.answer).toContain('门外');
    expect(g.tip).toMatch(/position word/);
    expect(g.examples.map((ex) => ex.zh)).not.toContain('除此之外');
  });

  it('all grammar drill rules expose a bounded question and answer', () => {
    for (const rule of HSK_GRAMMAR) {
      const g = normalizeGrammarRule(rule, { kind: 'hsk' });
      expect(g.drillPrompt.question, rule.id).toBeTruthy();
      expect(g.drillPrompt.answer, rule.id).toBeTruthy();
    }
    for (const [hanzi, rule] of Object.entries(PARTICLE_GRAMMAR)) {
      const g = resolveWordGrammar(hanzi);
      expect(g.drillPrompt.question, hanzi).toBeTruthy();
      expect(g.drillPrompt.answer, hanzi).toBeTruthy();
      if (rule.ruleId) expect(g.ruleId).toBe(rule.ruleId);
    }
    for (const [hanzi, rule] of Object.entries(PREPOSITION_GRAMMAR)) {
      const g = resolveWordGrammar(hanzi);
      expect(g.drillPrompt.question, hanzi).toBeTruthy();
      expect(g.drillPrompt.answer, hanzi).toBeTruthy();
      if (rule.ruleId) expect(g.ruleId).toBe(rule.ruleId);
    }
  });

  it('local-only grammar points use polished prompts and substantive tips', () => {
    const localEntries = [
      ...Object.entries(PARTICLE_GRAMMAR).filter(([, rule]) => !rule.ruleId),
      ...Object.entries(PREPOSITION_GRAMMAR).filter(([, rule]) => !rule.ruleId),
    ];
    expect(localEntries.length).toBeGreaterThan(0);
    for (const [hanzi] of localEntries) {
      const g = resolveWordGrammar(hanzi);
      expect(g.drillPrompt.question, hanzi).not.toMatch(/helps you/i);
      expect(g.drillPrompt.question, hanzi).not.toMatch(/which word or pattern/i);
      expect(g.drillPrompt.question, hanzi).not.toMatch(/how do you use .+ here/i);
      expect(g.drillPrompt.question, hanzi).not.toMatch(/how does this .+ work/i);
      expect(g.drillPrompt.answer, hanzi).toBeTruthy();
      expect(g.tip.length, hanzi).toBeGreaterThan(180);
    }
  });

  it('pulls 给 from gei_for teaching tip', () => {
    const g = resolveWordGrammar('给');
    expect(g.ruleId).toBe('gei_for');
    expect(g.kind).toBe('preposition');
    expect(g.drillPrompt.question).toMatch(/receive|给|person/i);
    expect(g.drillPrompt.answer).toMatch(/给/);
    expect(g.tip).toMatch(/recipient|给/);
  });

  it('makes fallback grammar prompts answerable by naming the pattern boundary', () => {
    const g = resolveWordGrammar('外');
    expect(g.ruleId).toBeNull();
    expect(g.drillPrompt.question).toMatch(/外/);
    expect(g.drillPrompt.answer).toBeTruthy();
    expect(g.drillPrompt.question).not.toMatch(/helps you/i);
    expect(g.drillPrompt.answer).toMatch(/外|门外/);
  });

  it('gates unknown hanzi', () => {
    expect(hasWordGrammar('xyz')).toBe(false);
    expect(resolveWordGrammar('xyz')).toBeNull();
  });

  it('uses a short example in the 以后 prompt instead of Time / event', () => {
    const g = resolveWordGrammar('以后');
    expect(g.drillPrompt.question).toMatch(/以后/);
    expect(g.drillPrompt.question).not.toMatch(/Time\s*\/\s*event/i);
    expect(g.drillPrompt.answer).toMatch(/time or event/i);
    expect(g.drillPrompt.example?.zh).toMatch(/以后/);
    expect(g.pattern).not.toMatch(/Time\s*\/\s*event/i);
  });
});

describe('annotateGrammarTip', () => {
  it('adds pinyin and English after bare example phrases', () => {
    const g = resolveWordGrammar('以后');
    const out = annotateGrammarTip(g.tip, g.examples);
    expect(out).toMatch(/吃饭以后 \(/);
    expect(out).toMatch(/chīfàn|Chīfàn/i);
    expect(out).not.toMatch(/Time\s*\/\s*event/i);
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

  it('does not split quoted clause punctuation into a dangling comma', () => {
    const chunks = splitTeachingTip('If the phrase answers “where?”, put 在 before it. Without 在, it still names an area.');
    expect(chunks.join(' ')).toBe('If the phrase answers “where?”, put 在 before it. Without 在, it still names an area.');
    expect(chunks.some((chunk) => /^[,;:]/.test(chunk))).toBe(false);
  });
});
