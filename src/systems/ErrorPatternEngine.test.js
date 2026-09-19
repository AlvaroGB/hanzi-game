/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ERROR_PAIRS_KEY,
  PAIR_MIN_COUNT,
  recordErrorPair,
  getLearnedPairs,
  collectLearnedPairs,
  nemesisPartnerIds,
  errorPairBoost,
  pairKey,
  invalidateErrorPairsCache,
  _resetErrorPairsForTests,
} from './ErrorPatternEngine.js';

beforeEach(() => {
  _resetErrorPairsForTests();
});

describe('ErrorPatternEngine', () => {
  it('does not treat a single miss as a learned pair', () => {
    recordErrorPair('买', '卖');
    expect(getLearnedPairs()).toEqual([]);
    expect(nemesisPartnerIds('买')).toEqual([]);
  });

  it(`learns a pair after ${PAIR_MIN_COUNT} misses and persists to localStorage`, () => {
    recordErrorPair('买', '卖');
    recordErrorPair('卖', '买');
    const pairs = getLearnedPairs();
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({
      wordIdA: pairKey('买', '卖').split('|')[0],
      wordIdB: pairKey('买', '卖').split('|')[1],
      count: 2,
    });
    expect(nemesisPartnerIds('买')).toEqual(['卖']);
    expect(JSON.parse(localStorage.getItem(ERROR_PAIRS_KEY))[pairKey('买', '卖')]).toBe(2);
  });

  it('boosts scores for learned-pair members only', () => {
    recordErrorPair('买', '卖');
    recordErrorPair('买', '卖');
    expect(errorPairBoost('买', 1)).toBe(6);
    expect(errorPairBoost('你', 1)).toBe(1);
  });

  it('collectLearnedPairs fills gaps from srsMap.confusedWith without double-counting', () => {
    recordErrorPair('买', '卖');
    recordErrorPair('买', '卖');
    const srsMap = {
      买: { confusedWith: { 卖: 9 } },
      人: { confusedWith: { 入: 3 } },
    };
    const pairs = collectLearnedPairs(srsMap);
    const buy = pairs.find((p) => p.wordIdA === '买' || p.wordIdB === '买');
    expect(buy.count).toBe(2); // engine wins; no 2+9
    const people = pairs.find((p) => p.wordIdA === '人' || p.wordIdB === '人');
    expect(people.count).toBe(3);
  });

  it('invalidateErrorPairsCache reloads hydrated localStorage', () => {
    recordErrorPair('买', '卖');
    recordErrorPair('买', '卖');
    localStorage.setItem(ERROR_PAIRS_KEY, JSON.stringify({ [pairKey('大', '太')]: 4 }));
    expect(nemesisPartnerIds('买')).toEqual(['卖']); // stale memory
    invalidateErrorPairsCache();
    expect(nemesisPartnerIds('大')).toEqual(['太']);
    expect(nemesisPartnerIds('买')).toEqual([]);
  });
});
