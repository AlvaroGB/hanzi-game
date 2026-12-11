// Knowledge → Grammar "Practise this pattern": a one-rule grammar sitting.
import { beforeEach, describe, expect, it } from 'vitest';

import { pickPool } from './Study.jsx';
import {
  buildGrammarRuleSession, grammarRuleSessionLabel, GRAMMAR_RULE_MIN_CARDS, GRAMMAR_RULE_SESSION_MAX,
} from './grammarRuleSession.js';
import { rateGrammarEvidence } from './grammarTruth.js';
import { getGrammarCard, loadGrammarSrs } from '../systems/GrammarSrs.js';
import { armGrammarRule, peekGrammarRule, clearGrammarRule } from './grammarRuleHandoff.js';
import { ensureHskLevels } from '../constants/vocabData.js';

await ensureHskLevels([1, 2, 3]);

const ownId = (rule) => `hsk_${rule}`;

beforeEach(() => { localStorage.clear(); clearGrammarRule(); });

describe('single-rule grammar session', () => {
  it('a pool with ruleId holds only that rule’s cards when the rule has enough material', () => {
    const pool = pickPool([1, 2, 3], {}, 20, null, false, null, 'grammar', false, { ruleId: 'ye_also' });
    expect(pool.length).toBeGreaterThanOrEqual(GRAMMAR_RULE_MIN_CARDS);
    expect(pool.length).toBeLessThanOrEqual(GRAMMAR_RULE_SESSION_MAX);
    expect(pool.every((c) => c.word._grammarSrsId === ownId('ye_also'))).toBe(true);
    expect(pool[0].mode).toBe('grammar');
    const apply = pool.filter((c) => c.mode === 'grammar-apply');
    expect(apply.length).toBeGreaterThan(0);
    // One Apply-it per distinct example sentence.
    expect(new Set(apply.map((c) => c.word._grammarApply.example.zh)).size).toBe(apply.length);
    expect(apply.every((c) => c.word._grammarApply.target === '也')).toBe(true);
  });

  it('a short rule borrows at most two related rules, interleaved after its question', () => {
    const pool = buildGrammarRuleSession('svo_order', { studiedWordCount: 2000, allowedHsk: [1, 2, 3] });
    const own = pool.filter((c) => c.word._grammarSrsId === ownId('svo_order'));
    const fillers = pool.filter((c) => c.word._grammarSrsId !== ownId('svo_order'));
    expect(own.length).toBeLessThan(GRAMMAR_RULE_MIN_CARDS);
    expect(pool[0].word._grammarSrsId).toBe(ownId('svo_order'));
    expect(fillers.length).toBeGreaterThan(0);
    expect(fillers.length).toBeLessThanOrEqual(2);
    expect(fillers.every((c) => c.mode === 'grammar')).toBe(true);
  });

  it('a rule with enough cards gets no fillers', () => {
    const pool = buildGrammarRuleSession('ye_also', { studiedWordCount: 2000, allowedHsk: [1, 2, 3] });
    expect(pool.every((c) => c.word._grammarSrsId === ownId('ye_also'))).toBe(true);
  });

  it('grading the rule card writes GrammarSrs for that rule (same path as the grammar drill)', () => {
    const pool = pickPool([1, 2, 3], {}, 20, null, false, null, 'grammar', false, { ruleId: 'ye_also' });
    const teach = pool.find((c) => c.mode === 'grammar');
    expect(getGrammarCard(ownId('ye_also')).lastSeen).toBeFalsy();
    rateGrammarEvidence(teach.word, 'good', { countDailyCard: true });
    const card = loadGrammarSrs()[ownId('ye_also')];
    expect(card?.lastSeen).toBeTruthy();
    expect(card.repetitions).toBe(1);
  });

  it('unknown rule ids fall back to an empty pool (Study shows its not-ready state)', () => {
    expect(pickPool([1], {}, 20, null, false, null, 'grammar', false, { ruleId: 'nope' })).toEqual([]);
  });

  it('names the rule for the crest', () => {
    expect(grammarRuleSessionLabel('ye_also')).toBe('也 — Me too');
  });

  it('the handoff is read once and expires', () => {
    armGrammarRule('ye_also', 1000);
    expect(peekGrammarRule(2000)).toBe('ye_also');
    expect(peekGrammarRule(1000 + 31_000)).toBe(null);
    clearGrammarRule();
    expect(peekGrammarRule(2000)).toBe(null);
  });
});
