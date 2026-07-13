import { describe, it, expect, beforeEach } from 'vitest';
import { diagnoseWordComponents } from './Study.jsx';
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
