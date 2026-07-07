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

  it('clears the CURRENT drill-unlock counter, not just the retired one', () => {
    // Regression guard for the 2026-07-07 bug: PROGRESS_KEYS listed the retired
    // reps-based `hanzi_items_studied` but NOT the live words-based
    // `hanzi_words_studied` (STUDIED_KEY in data.js), so a fresh account on the
    // same device inherited the previous user's studied-word high-water mark and
    // every drill showed unlocked. Both the current and retired keys must clear.
    expect(PROGRESS_KEYS).toContain('hanzi_words_studied'); // current — the bug
    expect(PROGRESS_KEYS).toContain('hanzi_items_studied'); // retired predecessor
    localStorage.setItem('hanzi_words_studied', '300');
    clearAllProgress();
    expect(localStorage.getItem('hanzi_words_studied')).toBeNull();
  });

  it('clears the remaining notification / tales progress keys', () => {
    // These milestone-announce, notification-log, and per-tale keys previously
    // survived a clear, so a fresh account either re-fired or suppressed
    // celebrations and inherited the prior user's read/unlock state.
    ['hanzi_drills_new', 'hanzi_hsk_beaten_announced', 'hanzi_tales_rusty',
     'hanzi_notif_log', 'hanzi_tales_read_at', 'hanzi_tales_last_unlock']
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
