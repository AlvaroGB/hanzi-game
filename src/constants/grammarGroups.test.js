import { describe, expect, it } from 'vitest';
import HSK_GRAMMAR from './hskGrammar.js';
import {
  GRAMMAR_GROUPS,
  HSK_RULE_GROUP,
  attachGrammarGroups,
  grammarGroupIdFor,
  groupGrammarRules,
} from './grammarGroups.js';

describe('grammar pedagogical groups', () => {
  it('defines a stable ordered catalog', () => {
    expect(GRAMMAR_GROUPS.length).toBeGreaterThan(8);
    const ids = GRAMMAR_GROUPS.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (let i = 1; i < GRAMMAR_GROUPS.length; i++) {
      expect(GRAMMAR_GROUPS[i].order).toBeGreaterThanOrEqual(GRAMMAR_GROUPS[i - 1].order);
    }
  });

  it('assigns every HSK rule a known non-orphan group', () => {
    const known = new Set(GRAMMAR_GROUPS.map((g) => g.id));
    const missing = [];
    const orphan = [];
    for (const r of HSK_GRAMMAR) {
      const g = r.group || HSK_RULE_GROUP[r.id];
      if (!g) missing.push(r.id);
      else if (!known.has(g) || g === 'other') orphan.push(r.id);
    }
    expect(missing, `unmapped rules: ${missing.join(', ')}`).toEqual([]);
    expect(orphan, `fell through to other: ${orphan.join(', ')}`).toEqual([]);
  });

  it('attachGrammarGroups is idempotent and fills group', () => {
    const sample = [{ id: 'svo_order' }, { id: 'yes_no_ma', group: 'questions' }];
    attachGrammarGroups(sample);
    expect(sample[0].group).toBe('sentence-core');
    expect(sample[1].group).toBe('questions');
    attachGrammarGroups(sample);
    expect(sample[0].group).toBe('sentence-core');
  });

  it('groupGrammarRules sections by pedagogical order', () => {
    const sections = groupGrammarRules(HSK_GRAMMAR.slice(0, 20), 'en');
    expect(sections.length).toBeGreaterThan(1);
    expect(sections[0].label).toBeTruthy();
    expect(sections.every((s) => s.rules.length > 0)).toBe(true);
    // order should follow GRAMMAR_GROUPS
    for (let i = 1; i < sections.length; i++) {
      const a = GRAMMAR_GROUPS.find((g) => g.id === sections[i - 1].id);
      const b = GRAMMAR_GROUPS.find((g) => g.id === sections[i].id);
      expect(a.order).toBeLessThanOrEqual(b.order);
    }
  });

  it('grammarGroupIdFor handles hsk_ prefix and particle/preposition kinds', () => {
    expect(grammarGroupIdFor({ id: 'hsk_svo_order' }, 'hsk')).toBe('sentence-core');
    expect(grammarGroupIdFor({ id: 'particle_吗' }, 'particle')).toBe('particles');
    expect(grammarGroupIdFor({ id: 'prep_在' }, 'preposition')).toBe('prepositions');
  });
});
