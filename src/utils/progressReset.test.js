import { describe, it, expect, beforeEach } from 'vitest';
import { clearAllProgress, clearOnSignOut, clearOrphanDeviceSideStores, claimDeviceSideStoresForAccount, orphanMuseumStoresOccupied, srsMapHasMeaningEvidence, scrubGhostSrsEntries, SIDE_OWNER_KEY, PROGRESS_KEYS, ACCOUNT_KEYS } from './progressReset.js';

// In-memory localStorage (vitest runs in node, which has no localStorage).
// Modelled so `Object.keys(localStorage)` returns the STORED keys — matching the
// real browser, where entries live as enumerable own properties — because the
// prefix-aware clear iterates `Object.keys(localStorage)`. Stored values live on
// a backing `data` object; the API methods are served by the Proxy's `get` so
// they never show up as enumerable keys.
beforeEach(() => {
  const data = Object.create(null);
  const api = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
    clear: () => { for (const k of Object.keys(data)) delete data[k]; },
  };
  globalThis.localStorage = new Proxy(data, {
    get: (target, prop) => (prop in api ? api[prop] : target[prop]),
    has: (target, prop) => prop in api || prop in target,
  });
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
     'hanzi_notif_log', 'hanzi_tales_read_at', 'hanzi_tales_last_unlock',
     // Ever-practised drill ids (NEW-badge suppression) and the first-run
     // welcome announce-once flag also survived a reset: the next life never
     // saw NEW badges or its welcome nudge.
     'hanzi_drills_practised', 'hanzi_welcome_announced']
      .forEach(k => expect(PROGRESS_KEYS).toContain(k));
  });

  it('clears the first-run welcome and drills-practised flags so a reset restores the newcomer experience', () => {
    // Regression guard: `hanzi_welcome_announced` (WELCOME_ANNOUNCED_KEY) and
    // `hanzi_drills_practised` (PRACTISED_KEY) survived a clear, so a reset user
    // never re-saw the "Begin your first round" welcome nudge and re-unlocked
    // drills never re-flagged as "New".
    expect(PROGRESS_KEYS).toContain('hanzi_welcome_announced');
    expect(PROGRESS_KEYS).toContain('hanzi_drills_practised');
    expect(PROGRESS_KEYS).toContain('hanzi_char_ledger');
    expect(PROGRESS_KEYS).toContain('hanzi_meaning_overrides');
    expect(PROGRESS_KEYS).toContain('hanzi_phonetics_ledger');
    localStorage.setItem('hanzi_welcome_announced', '1');
    localStorage.setItem('hanzi_drills_practised', JSON.stringify(['recall']));
    clearAllProgress();
    expect(localStorage.getItem('hanzi_welcome_announced')).toBeNull();
    expect(localStorage.getItem('hanzi_drills_practised')).toBeNull();
  });

  it('leaves account-scoped keys alone (Pro survives a progress reset)', () => {
    ACCOUNT_KEYS.forEach(k => localStorage.setItem(k, 'keep'));
    localStorage.setItem('hanziSamurai_save', 'progress');
    clearAllProgress();
    ACCOUNT_KEYS.forEach(k => expect(localStorage.getItem(k)).toBe('keep'));
    // ...and they are never accidentally listed as progress keys.
    ACCOUNT_KEYS.forEach(k => expect(PROGRESS_KEYS).not.toContain(k));
  });

  it('removes per-account SCOPED variants of progress keys', () => {
    // Regression guard for the 2026-07-07 bug: saveLoad.js / streak.js write some
    // progress under `${base}__${saveKey}` (getScopedStorageKey) and yunMemory.js
    // writes Tea House memory under `${base}__${uid}` (uid falls back to 'local').
    // Clearing only the base names left these per-account variants behind, so a
    // fresh account on the same device inherited them.
    const scoped = [
      'hanziSamurai_streak__abc',
      'hanziSamurai_studyActivity__u1',
      'hanziSamurai_daily_words__u1',
      'hanzi_yun_facts_v1__uid123',
      'hanzi_yun_chat_v1__local',
      'hanzi_yun_events_v1__uid123',
    ];
    scoped.forEach(k => localStorage.setItem(k, 'x'));
    clearAllProgress();
    scoped.forEach(k => expect(localStorage.getItem(k)).toBeNull());
  });

  it('removes the per-account SAVE blob (single-underscore _guest / _user_ scheme)', () => {
    // Regression guard: the SRS save lives at `${SAVE}_guest` and
    // `${SAVE}_user_<uid>` (getGuestSaveKey / getUserSaveKey), NOT the `__` scoped
    // scheme. The old matcher only saw `__` children and the bare base, so the
    // active save survived a clear and re-hydrated (and re-uploaded to the cloud)
    // on the next load — the exact bug the clear-progress fix targets. These are
    // the REAL key shapes, so a fabricated `${SAVE}__u1` can't give false comfort.
    localStorage.setItem('hanziSamurai_save', 'legacy');           // bare legacy
    localStorage.setItem('hanziSamurai_save_guest', 'guest srs');  // guest scope
    localStorage.setItem('hanziSamurai_save_user_abc123', 'user srs'); // signed-in scope
    clearAllProgress();
    expect(localStorage.getItem('hanziSamurai_save')).toBeNull();
    expect(localStorage.getItem('hanziSamurai_save_guest')).toBeNull();
    expect(localStorage.getItem('hanziSamurai_save_user_abc123')).toBeNull();
  });

  it('lists the current per-user Tea House memory keys, not just the retired one', () => {
    // The old single-key `hanzi_yun_memory` was already listed; the live `_v1`
    // per-user keys (facts / chat / events) were missing entirely.
    ['hanzi_yun_facts_v1', 'hanzi_yun_chat_v1', 'hanzi_yun_events_v1']
      .forEach(k => expect(PROGRESS_KEYS).toContain(k));
  });

  it('preserves settings that merely SHARE a prefix without the __ separator', () => {
    // The `__` separator is load-bearing: a bare startsWith(base) would also wipe
    // the daily-goal setting and its own scoped variant, which must survive.
    localStorage.setItem('hanzi_daily_goal_minutes', 'keep');
    localStorage.setItem('hanzi_daily_goal_minutes__u1', 'keep');
    // A key that shares text with a listed base but has no `__` child boundary
    // (e.g. the DAILY base `hanzi_daily` vs. this longer, unlisted key).
    localStorage.setItem('hanzi_daily_goal_whatever', 'keep');
    localStorage.setItem('hanziSamurai_save', 'progress');
    clearAllProgress();
    expect(localStorage.getItem('hanzi_daily_goal_minutes')).toBe('keep');
    expect(localStorage.getItem('hanzi_daily_goal_minutes__u1')).toBe('keep');
    expect(localStorage.getItem('hanzi_daily_goal_whatever')).toBe('keep');
    expect(localStorage.getItem('hanziSamurai_save')).toBeNull();
  });

  it('leaves scoped ACCOUNT_KEYS variants alone (Pro survives a progress reset)', () => {
    // clearAllProgress must not touch account identity, scoped or not.
    localStorage.setItem('hanzi_plan__u1', 'keep');
    localStorage.setItem('hanziSamurai_save', 'progress');
    clearAllProgress();
    expect(localStorage.getItem('hanzi_plan__u1')).toBe('keep');
    expect(localStorage.getItem('hanziSamurai_save')).toBeNull();
  });

  it('never throws when storage rejects', () => {
    globalThis.localStorage = {
      removeItem: () => { throw new Error('storage disabled'); },
    };
    expect(() => clearAllProgress()).not.toThrow();
  });

  it('never throws when reading the key list is unavailable', () => {
    // Object.keys(localStorage) itself can throw when storage is disabled.
    globalThis.localStorage = new Proxy({}, {
      ownKeys() { throw new Error('storage disabled'); },
      getOwnPropertyDescriptor() { throw new Error('storage disabled'); },
    });
    expect(() => clearAllProgress()).not.toThrow();
  });

  it('clears date-keyed path progress and belt/mode-mix keys', () => {
    localStorage.setItem('hanzi_path_done_2026-08-01', '["study"]');
    localStorage.setItem('hanzi_path_progress_2026-08-01', '{"study":3}');
    localStorage.setItem('hanzi_belt_wins', '{"recall":9}');
    localStorage.setItem('hanzi_mode_mix_meta', '{"modes":{}}');
    clearAllProgress();
    expect(localStorage.getItem('hanzi_path_done_2026-08-01')).toBeNull();
    expect(localStorage.getItem('hanzi_path_progress_2026-08-01')).toBeNull();
    expect(localStorage.getItem('hanzi_belt_wins')).toBeNull();
    expect(localStorage.getItem('hanzi_mode_mix_meta')).toBeNull();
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

describe('clearOrphanDeviceSideStores', () => {
  it('wipes ledgers and unlocks but keeps the account save blob', () => {
    localStorage.setItem('hanziSamurai_save_user_new', JSON.stringify({ srsMap: {} }));
    localStorage.setItem('hanzi_char_ledger', JSON.stringify({ version: 1, chars: { 中: { status: 'learning' } } }));
    localStorage.setItem('hanzi_samurai_grammar_srs', JSON.stringify({ hsk_1: { repetitions: 4 } }));
    localStorage.setItem('hanzi_tales_unlocked', JSON.stringify(['breakfast']));
    localStorage.setItem('hanzi_words_studied', '80');
    localStorage.setItem('hanzi_onboarded', '1');
    clearOrphanDeviceSideStores();
    expect(localStorage.getItem('hanziSamurai_save_user_new')).toBeTruthy();
    expect(localStorage.getItem('hanzi_char_ledger')).toBeNull();
    expect(localStorage.getItem('hanzi_samurai_grammar_srs')).toBeNull();
    expect(localStorage.getItem('hanzi_tales_unlocked')).toBeNull();
    expect(localStorage.getItem('hanzi_words_studied')).toBeNull();
    expect(localStorage.getItem('hanzi_onboarded')).toBe('1');
  });
});

describe('srsMapHasMeaningEvidence', () => {
  it('ignores empty maps and ghost / writing-only stubs', () => {
    expect(srsMapHasMeaningEvidence(null)).toBe(false);
    expect(srsMapHasMeaningEvidence({ 中: {} })).toBe(false);
    expect(srsMapHasMeaningEvidence({ 中: { writing: { lastSeen: 1, repetitions: 0 } } })).toBe(false);
    expect(srsMapHasMeaningEvidence({ 我: { lastSeen: 4 } })).toBe(true);
  });

  it('accepts a real meaning meeting', () => {
    expect(srsMapHasMeaningEvidence({ 我: { everCorrect: true } })).toBe(true);
    expect(srsMapHasMeaningEvidence({ 我: { recall: { lastSeen: 9 } } })).toBe(true);
  });
});

describe('scrubGhostSrsEntries', () => {
  it('clears a map that is only writing-stamp leftovers', () => {
    const { map, removed } = scrubGhostSrsEntries({
      中: { writing: { lastSeen: 1, repetitions: 0 } },
      人: {},
    });
    expect(removed).toBe(2);
    expect(map).toEqual({});
  });
});

describe('claimDeviceSideStoresForAccount', () => {
  it('wipes leftovers for an empty new uid', () => {
    localStorage.setItem('hanzi_char_ledger', '{"version":1,"chars":{"中":{"status":"learning"}}}');
    localStorage.setItem('hanzi_tales_unlocked', '["breakfast"]');
    const first = claimDeviceSideStoresForAccount('uid-new', { hasSrs: false });
    expect(first.wiped).toBe(true);
    expect(localStorage.getItem('hanzi_char_ledger')).toBeNull();
    expect(localStorage.getItem('hanzi_tales_unlocked')).toBeNull();
    expect(localStorage.getItem(SIDE_OWNER_KEY)).toBe('uid-new');
  });

  it('scrubs again when the same empty uid still has museum leftovers', () => {
    localStorage.setItem(SIDE_OWNER_KEY, 'uid-new');
    localStorage.setItem('hanzi_char_ledger', '{"version":1,"chars":{"你":{"status":"learning"}}}');
    localStorage.setItem('hanzi_samurai_grammar_srs', '{"hsk_1":{"repetitions":2}}');
    expect(orphanMuseumStoresOccupied()).toBe(true);
    const again = claimDeviceSideStoresForAccount('uid-new', { hasSrs: false });
    expect(again.wiped).toBe(true);
    expect(localStorage.getItem('hanzi_char_ledger')).toBeNull();
    expect(localStorage.getItem('hanzi_samurai_grammar_srs')).toBeNull();
  });

  it('leaves Tone Gym / path-only stores alone on a clean empty revisit', () => {
    localStorage.setItem(SIDE_OWNER_KEY, 'uid-new');
    localStorage.setItem('hanzi_phonetics_ledger', '{"shi":{"status":"learning"}}');
    localStorage.setItem('hanzi_path_done_2026-08-13', '["tone-gym"]');
    expect(orphanMuseumStoresOccupied()).toBe(false);
    const again = claimDeviceSideStoresForAccount('uid-new', { hasSrs: false });
    expect(again.wiped).toBe(false);
    expect(localStorage.getItem('hanzi_phonetics_ledger')).toBeTruthy();
    expect(localStorage.getItem('hanzi_path_done_2026-08-13')).toBeTruthy();
  });

  it('keeps stores when adopting guest study', () => {
    localStorage.setItem('hanzi_char_ledger', '{"version":1,"chars":{"中":{"status":"learning"}}}');
    const r = claimDeviceSideStoresForAccount('uid-g', { hasSrs: false, adoptedGuest: true });
    expect(r.wiped).toBe(false);
    expect(localStorage.getItem('hanzi_char_ledger')).toBeTruthy();
  });

  it('keeps museum stores once the account has real meaning evidence', () => {
    localStorage.setItem(SIDE_OWNER_KEY, 'uid-old');
    localStorage.setItem('hanzi_char_ledger', '{"version":1,"chars":{"中":{"status":"learning"}}}');
    const r = claimDeviceSideStoresForAccount('uid-old', { meaningsMet: true });
    expect(r.wiped).toBe(false);
    expect(localStorage.getItem('hanzi_char_ledger')).toBeTruthy();
  });

  it('wipes museum leftovers even when ghost SRS keys made hasSrs look true', () => {
    localStorage.setItem(SIDE_OWNER_KEY, 'uid-ghost');
    localStorage.setItem('hanzi_char_ledger', '{"version":1,"chars":{"中":{"status":"learning"}}}');
    localStorage.setItem('hanzi_samurai_grammar_srs', '{"hsk_1":{"repetitions":2}}');
    const r = claimDeviceSideStoresForAccount('uid-ghost', { hasSrs: true, meaningsMet: false });
    expect(r.wiped).toBe(true);
    expect(localStorage.getItem('hanzi_char_ledger')).toBeNull();
    expect(localStorage.getItem('hanzi_samurai_grammar_srs')).toBeNull();
  });
});

describe('pinned drills hygiene', () => {
  it('sign-out clears bare and per-account pinned drill keys', () => {
    localStorage.setItem('hanzi_pinned_drills', '["recall"]');
    localStorage.setItem('hanzi_pinned_drills__hanziSamurai_save_user_a', '{"ids":["recall"],"updatedAt":1}');
    localStorage.setItem('hanzi_pinned_drills__hanziSamurai_save_guest', '{"ids":["listening"],"updatedAt":2}');
    clearOnSignOut();
    expect(localStorage.getItem('hanzi_pinned_drills')).toBeNull();
    expect(localStorage.getItem('hanzi_pinned_drills__hanziSamurai_save_user_a')).toBeNull();
    expect(localStorage.getItem('hanzi_pinned_drills__hanziSamurai_save_guest')).toBeNull();
  });
});
