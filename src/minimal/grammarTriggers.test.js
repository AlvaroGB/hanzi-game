// Grammar opens on first meeting: a rule with `triggers` unlocks once any trigger
// word has been met or studied, still inside the learner's HSK levels.
import { beforeEach, describe, expect, it } from 'vitest';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import {
  isGrammarRuleUnlocked, metHanziSet, ruleTriggerMet, resetGrammarTriggerCache,
} from './grammarTruth.js';
import { saveGame, defaultStats } from '../utils/saveLoad.js';

const rule = (over) => ({ id: 'x', hsk: 1, wordsRequired: 80, ...over });
const met = (ids, extra = {}) => Object.fromEntries(ids.map((id) => [id, { introduced: true, lastSeen: Date.now(), ...extra }]));

beforeEach(() => {
  try { localStorage.clear(); } catch { /* */ }
  resetGrammarTriggerCache();
});

describe('metHanziSet', () => {
  it('collects met / studied hanzi; ignores untouched entries', () => {
    const set = metHanziSet({
      也: { introduced: true },
      很: { lastSeen: 5 },
      吗: { recall: { repetitions: 1 } },
      呢: { recall: { repetitions: 0, lastSeen: 0 } },
      打_play: { lastSeen: 3 },
    });
    expect([...set].sort()).toEqual(['也', '吗', '很', '打'].sort());
  });
});

describe('isGrammarRuleUnlocked with triggers', () => {
  const ye = rule({ triggers: ['也'] });

  it('opens once a trigger word is met, long before its word count', () => {
    expect(isGrammarRuleUnlocked(ye, 3, [1], { srsMap: {} })).toBe(false);
    expect(isGrammarRuleUnlocked(ye, 3, [1], { srsMap: met(['也']) })).toBe(true);
  });

  it('any one trigger is enough', () => {
    const qw = rule({ triggers: ['什么', '谁'] });
    expect(isGrammarRuleUnlocked(qw, 0, [1], { srsMap: met(['谁']) })).toBe(true);
  });

  it('still respects the learner HSK levels', () => {
    const hsk2 = rule({ hsk: 2, triggers: ['也'] });
    expect(isGrammarRuleUnlocked(hsk2, 3, [1], { srsMap: met(['也']) })).toBe(false);
    expect(isGrammarRuleUnlocked(hsk2, 3, [1, 2], { srsMap: met(['也']) })).toBe(true);
  });

  it('rules without triggers behave as before', () => {
    const plain = rule({});
    expect(isGrammarRuleUnlocked(plain, 3, [1], { srsMap: met(['也']) })).toBe(false);
    expect(isGrammarRuleUnlocked(plain, 80, [1], { srsMap: {} })).toBe(true);
  });

  it('without an srsMap it reads the save (GrammarRules screen path)', () => {
    saveGame(met(['也']), defaultStats(), [1]);
    resetGrammarTriggerCache();
    expect(ruleTriggerMet(ye)).toBe(true);
    expect(isGrammarRuleUnlocked(ye, 0, [1])).toBe(true);
  });

  it('real data: a curated trigger opens its rule at first meeting', () => {
    const shi = HSK_GRAMMAR.find((r) => Array.isArray(r.triggers) && r.triggers.length && r.wordsRequired > 0);
    expect(shi).toBeTruthy();
    expect(isGrammarRuleUnlocked(shi, 0, [shi.hsk], { srsMap: {} })).toBe(false);
    expect(isGrammarRuleUnlocked(shi, 0, [shi.hsk], { srsMap: met([shi.triggers[0]]) })).toBe(true);
  });
});
