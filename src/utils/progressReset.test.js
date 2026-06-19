import { describe, it, expect, beforeEach } from 'vitest';
import { clearAllProgress, clearOnSignOut, PROGRESS_KEYS, ACCOUNT_KEYS } from './progressReset.js';

// In-memory localStorage (vitest runs in node, which has no localStorage).
beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
    get _store() { return store; },
  };
});

describe('clearAllProgress', () => {
  it('removes every progress key', () => {
    PROGRESS_KEYS.forEach(k => localStorage.setItem(k, 'x'));
    clearAllProgress();
    PROGRESS_KEYS.forEach(k => expect(localStorage.getItem(k)).toBeNull());
  });

  it('preserves device preferences (theme, onboarding, pinyin toggle, goals)', () => {
    const preserved = ['hanzi_theme', 'hanzi_onboarded', 'hanzi_tales_pinyin', 'hanzi_daily_word_goal'];
    preserved.forEach(k => localStorage.setItem(k, 'keep'));
    localStorage.setItem('hanziSamurai_save', 'progress');
    clearAllProgress();
    preserved.forEach(k => expect(localStorage.getItem(k)).toBe('keep'));
    expect(localStorage.getItem('hanziSamurai_save')).toBeNull();
  });

  it('covers the SRS save plus all auxiliary key families', () => {
    // Guards against the original bug: auxiliary keys surviving a clear.
    ['hanziSamurai_save', 'hanziSamurai_streak', 'hanzi_items_studied',
     'hanzi_blooms', 'hanzi_samurai_grammar_srs', 'hanzi_tales_unlocked',
     'hanzi_yun_memory', 'hanzi_samurai_error_pairs', 'hanzi_milestones']
      .forEach(k => expect(PROGRESS_KEYS).toContain(k));
  });

  it('leaves account-scoped keys alone (Pro survives a progress reset)', () => {
    ACCOUNT_KEYS.forEach(k => localStorage.setItem(k, 'keep'));
    localStorage.setItem('hanziSamurai_save', 'progress');
    clearAllProgress();
    ACCOUNT_KEYS.forEach(k => expect(localStorage.getItem(k)).toBe('keep'));
    // ...and they are never accidentally listed as progress keys.
    ACCOUNT_KEYS.forEach(k => expect(PROGRESS_KEYS).not.toContain(k));
  });

  it('never throws when storage rejects', () => {
    globalThis.localStorage = {
      removeItem: () => { throw new Error('storage disabled'); },
    };
    expect(() => clearAllProgress()).not.toThrow();
  });
});

describe('clearOnSignOut', () => {
  it('removes progress AND account-scoped keys', () => {
    [...PROGRESS_KEYS, ...ACCOUNT_KEYS].forEach(k => localStorage.setItem(k, 'x'));
    clearOnSignOut();
    [...PROGRESS_KEYS, ...ACCOUNT_KEYS].forEach(k => expect(localStorage.getItem(k)).toBeNull());
  });

  it('preserves device preferences (theme, onboarding)', () => {
    ['hanzi_theme', 'hanzi_onboarded'].forEach(k => localStorage.setItem(k, 'keep'));
    clearOnSignOut();
    ['hanzi_theme', 'hanzi_onboarded'].forEach(k => expect(localStorage.getItem(k)).toBe('keep'));
  });

  it('never throws when storage rejects', () => {
    globalThis.localStorage = {
      removeItem: () => { throw new Error('storage disabled'); },
    };
    expect(() => clearOnSignOut()).not.toThrow();
  });
});
