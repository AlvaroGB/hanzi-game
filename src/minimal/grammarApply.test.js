import { describe, expect, it } from 'vitest';
import {
  applyTargetHanzi,
  buildGrammarApplyItem,
  buildGrammarApplyCards,
} from './grammarApply.js';
import PREPOSITION_GRAMMAR from '../constants/prepositionGrammar.js';

const rng = () => 0.2;

function prepCard(hanzi) {
  return {
    id: `prep_${hanzi}`,
    hanzi,
    _grammarSrsId: `prep_${hanzi}`,
    _grammarRule: { data: PREPOSITION_GRAMMAR[hanzi] },
    examples: PREPOSITION_GRAMMAR[hanzi].examples,
  };
}

describe('grammar apply quiz', () => {
  it('blanks the headword in a teaching example', () => {
    const word = prepCard('以后');
    expect(applyTargetHanzi(word)).toBe('以后');
    const item = buildGrammarApplyItem(word, rng);
    expect(item).toBeTruthy();
    expect(item.blankZh).toContain('＿＿');
    expect(item.blankZh).not.toContain('以后');
    expect(item.options.some((o) => o.correct && o.hanzi === '以后')).toBe(true);
    expect(item.options.filter((o) => o.correct)).toHaveLength(1);
    expect(item.options.length).toBe(3);
  });

  it('builds a short quiz after taught cards', () => {
    const taught = [prepCard('以后'), prepCard('以前'), prepCard('后')];
    const cards = buildGrammarApplyCards(taught, 3, rng);
    expect(cards.length).toBeGreaterThanOrEqual(1);
    expect(cards.every((c) => c.mode === 'grammar-apply')).toBe(true);
    expect(cards.every((c) => c.word._grammarApply?.blankZh)).toBe(true);
  });
});

describe('grammar apply: repeated targets', () => {
  it('blanks every occurrence so the stem never leaks the answer', () => {
    const word = {
      _grammarSrsId: 'prep_又',
      _grammarRule: { data: { examples: [{ zh: '他又高又帅。', py: '', en: '' }] } },
    };
    const item = buildGrammarApplyItem(word, rng);
    expect(item).toBeTruthy();
    expect(item.target).toBe('又');
    expect(item.blankZh).toBe('他＿＿高＿＿帅。');
    expect(item.blankZh).not.toContain('又');
  });
});
