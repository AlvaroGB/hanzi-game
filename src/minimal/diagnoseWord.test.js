import { describe, it, expect, beforeEach } from 'vitest';
import {
  diagnoseWordComponents,
  phoneticKeysForWord,
  trainEarFocusForTonePair,
  trainEarFocusForWord,
  trainEarFocusForConfusion,
} from './Study.jsx';
import { recordTrialResult, elementStatus, takeSuggestions } from './phoneticsLedger.js';

// The Study → Tone Gym diagnosis bridge. When a word is missed in listening/
// phonetics, diagnoseWordComponents decomposes its pinyin and records a reinforce
// suggestion for any phonetic element the ledger currently rates 'weak'. These
// tests exercise the pure helper directly (no card render) against a seeded ledger.
beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
});

describe('diagnoseWordComponents', () => {
  it('records a reinforce suggestion for a weak contrast the word exercises', () => {
    // Make c:zh-z weak: 3 wrong trials → window all 0 → <60% accuracy → 'weak'.
    recordTrialResult('c:zh-z', false);
    recordTrialResult('c:zh-z', false);
    recordTrialResult('c:zh-z', false);
    expect(elementStatus('c:zh-z')).toBe('weak');

    // 中学 zhōngxué contains "zh" (zhong) → the zh-z contrast is involved.
    const out = diagnoseWordComponents({ id: 'zhongxue', pinyin: 'zhōngxué' });
    expect(out).toContain('c:zh-z');
    expect(takeSuggestions().some(s => s.key === 'c:zh-z' && s.wordId === 'zhongxue')).toBe(true);
  });

  it('records nothing when the involved contrast is not weak', () => {
    // 3 correct trials → 100% window → 'learning', not weak.
    recordTrialResult('c:zh-z', true);
    recordTrialResult('c:zh-z', true);
    recordTrialResult('c:zh-z', true);
    expect(elementStatus('c:zh-z')).not.toBe('weak');

    const out = diagnoseWordComponents({ id: 'zhongxue', pinyin: 'zhōngxué' });
    expect(out).not.toContain('c:zh-z');
    // No other element was seeded, so nothing else is weak either.
    expect(takeSuggestions().length).toBe(0);
  });

  it('returns [] for a word with no pinyin', () => {
    expect(diagnoseWordComponents({ id: 'x' })).toEqual([]);
    expect(diagnoseWordComponents(null)).toEqual([]);
  });
});

describe('train ear focus (contextual)', () => {
  it('tone-pair focus uses the tones that differ, not a random initial', () => {
    // nánbian vs nànbian — rising vs falling on the first syllable
    const focus = trainEarFocusForTonePair('nánbian', 'nànbian');
    expect(focus).toMatch(/^tone:[24]$/);
  });

  it('does not attach f vs b to a word that only has b', () => {
    const keys = phoneticKeysForWord({ id: 'bu', pinyin: 'bù', hanzi: '不' });
    expect(keys).not.toContain('c:f-b');
    expect(keys).toContain('c:b-p');
  });

  it('word focus prefers tones over weak initial contrasts on multi-syllable words', () => {
    // Seed f-b weak so the old path would pick it for any word containing b (边).
    for (let i = 0; i < 3; i++) recordTrialResult('c:f-b', false);
    expect(elementStatus('c:f-b')).toBe('weak');
    const focus = trainEarFocusForWord({ id: 'nanbian', pinyin: 'nánbian', hanzi: '南边' });
    expect(focus).toMatch(/^tone:/);
    expect(focus).not.toBe('c:f-b');
  });

  it('confusion focus picks a contrast that involves both differing initials', () => {
    // dà vs tà style — if we have d and t differing, prefer d-t over random
    const focus = trainEarFocusForConfusion(
      { id: 'da', pinyin: 'dà', hanzi: '大' },
      { id: 'ta', pinyin: 'tà', hanzi: '踏' },
    );
    expect(focus).toBe('c:d-t');
  });
});

