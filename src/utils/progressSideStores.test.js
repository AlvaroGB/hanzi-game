import { beforeEach, describe, expect, it } from 'vitest';
import {
  collectSideProgress,
  hydrateSideProgress,
  mergeSideProgress,
  sideProgressHasData,
  PINNED_DRILLS_KEY,
  mergePinnedDrills,
  normalizePinnedDrillsRecord,
  readPinnedDrillsRecord,
  writePinnedDrillsRecord,
} from './progressSideStores.js';
import { getScopedStorageKey, setActiveSaveScope } from './saveLoad.js';
import { syllableStatus } from '../minimal/phoneticsLedger.js';

const createStorage = () => {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
    clear: () => { store.clear(); },
    get length() { return store.size; },
    key: (i) => [...store.keys()][i] ?? null,
  };
};

describe('progressSideStores', () => {
  beforeEach(() => {
    global.localStorage = createStorage();
  });

  it('merges dailyWords by same day max, never across days onto one date', () => {
    // The regression: maxNumberMaps turned { date: today, count: 0 } +
    // { date: yesterday, count: 830 } into { date: today, count: 830 } → Dragon.
    const today = '2026-08-12';
    const yesterday = '2026-08-11';
    const m = mergeSideProgress(
      {
        dailyWords: { date: today, count: 1 },
        studyActivity: { [today]: 1 },
      },
      {
        dailyWords: { date: yesterday, count: 830 },
        studyActivity: { [yesterday]: 830 },
      },
    );
    expect(m.dailyWords).toEqual({ date: today, count: 1 });

    const sameDay = mergeSideProgress(
      {
        dailyWords: { date: today, count: 3 },
        studyActivity: { [today]: 12 },
      },
      {
        dailyWords: { date: today, count: 12 },
        studyActivity: { [today]: 12 },
      },
    );
    expect(sameDay.dailyWords).toEqual({ date: today, count: 12 });
  });

  it('clamps a same-day inflated dailyWords to studyActivity (cross-device sync)', () => {
    const today = '2026-08-12';
    // Mac honest 0; laptop cloud bag still has fake Dragon count.
    const m = mergeSideProgress(
      {
        dailyWords: { date: today, count: 0 },
        studyActivity: { [today]: 0 },
      },
      {
        dailyWords: { date: today, count: 838 },
        studyActivity: { [today]: 0 },
      },
    );
    expect(m.dailyWords).toEqual({ date: today, count: 0 });
  });

  it('collectSideProgress does not re-upload an inflated dailyWords', () => {
    const today = (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
    localStorage.setItem('hanziSamurai_daily_words', JSON.stringify({ date: today, count: 838 }));
    localStorage.setItem('hanziSamurai_studyActivity', JSON.stringify({ [today]: 2 }));
    const bag = collectSideProgress();
    expect(bag.dailyWords).toEqual({ date: today, count: 2 });
  });

  it('collects phonetics, belts, and path keys from localStorage', () => {
    localStorage.setItem('hanzi_phonetics_ledger', JSON.stringify({
      version: 1,
      elements: { d: { window: [true, true], passedAt: 10 } },
      suggestions: [],
      syllables: {},
    }));
    localStorage.setItem('hanzi_belt_wins', JSON.stringify({ recall: 12 }));
    localStorage.setItem('hanzi_path_done_2026-08-01', JSON.stringify(['study', 'tone']));
    localStorage.setItem('hanzi_path_progress_2026-08-01', JSON.stringify({ study: 5 }));
    localStorage.setItem('hanzi_words_studied', '42');

    const bag = collectSideProgress();
    expect(bag.phoneticsLedger.elements.d.passedAt).toBe(10);
    expect(bag.belts.recall).toBe(12);
    expect(bag.pathDone['2026-08-01']).toEqual(['study', 'tone']);
    expect(bag.pathProgress['2026-08-01'].study).toBe(5);
    expect(bag.wordsStudied).toBe('42');
    expect(sideProgressHasData(bag)).toBe(true);
  });

  it('merges phonetics with sticky pass and richer window', () => {
    const a = {
      phoneticsLedger: {
        version: 1,
        elements: { d: { window: [true] } },
        suggestions: [],
        syllables: {},
      },
    };
    const b = {
      phoneticsLedger: {
        version: 1,
        elements: { d: { window: [false, true, true], passedAt: 99 } },
        suggestions: [],
        syllables: {},
      },
    };
    const m = mergeSideProgress(a, b);
    expect(m.phoneticsLedger.elements.d.passedAt).toBe(99);
    expect(m.phoneticsLedger.elements.d.window.length).toBe(3);
  });

  it('preserves Tone Gym syllable windows when merging with legacy sound taps', () => {
    const m = mergeSideProgress(
      {
        phoneticsLedger: {
          version: 1,
          elements: {},
          suggestions: [],
          syllables: { ba: { window: [true], passedAt: null } },
        },
      },
      {
        phoneticsLedger: {
          version: 1,
          elements: {},
          suggestions: [],
          syllables: { ba: { plays: 8, heardAt: 123 } },
        },
      },
    );
    expect(m.phoneticsLedger.syllables.ba.window).toEqual([true]);
    expect(m.phoneticsLedger.syllables.ba.plays).toBeUndefined();
  });

  it('hydrateSideProgress does not reset fresh sound learning back to unseen', () => {
    localStorage.setItem('hanzi_phonetics_ledger', JSON.stringify({
      version: 1,
      elements: {},
      suggestions: [],
      syllables: { ba: { window: [true], passedAt: null } },
    }));

    hydrateSideProgress({
      phoneticsLedger: {
        version: 1,
        elements: {},
        suggestions: [],
        syllables: { ba: { plays: 1, heardAt: 1 } },
      },
    });

    expect(syllableStatus('ba')).toBe('learning');
  });

  it('merges belts by max and path done by union', () => {
    const m = mergeSideProgress(
      { belts: { recall: 5 }, pathDone: { '2026-08-01': ['study'] } },
      { belts: { recall: 20, bloom: 3 }, pathDone: { '2026-08-01': ['tone'], '2026-08-02': ['study'] } },
    );
    expect(m.belts.recall).toBe(20);
    expect(m.belts.bloom).toBe(3);
    expect(m.pathDone['2026-08-01'].sort()).toEqual(['study', 'tone']);
    expect(m.pathDone['2026-08-02']).toEqual(['study']);
  });

  it('hydrates cloud bag into device localStorage', () => {
    hydrateSideProgress({
      belts: { recall: 30 },
      wordsStudied: '100',
      pathDone: { '2026-08-03': ['bloom'] },
    });
    expect(JSON.parse(localStorage.getItem('hanzi_belt_wins')).recall).toBe(30);
    expect(localStorage.getItem('hanzi_words_studied')).toBe('100');
    expect(JSON.parse(localStorage.getItem('hanzi_path_done_2026-08-03'))).toEqual(['bloom']);
  });

  it('hydrate merges with existing local rather than clobbering', () => {
    localStorage.setItem('hanzi_belt_wins', JSON.stringify({ recall: 40 }));
    hydrateSideProgress({ belts: { recall: 10, tone: 5 } });
    const belts = JSON.parse(localStorage.getItem('hanzi_belt_wins'));
    expect(belts.recall).toBe(40);
    expect(belts.tone).toBe(5);
  });

  it('unions errorPairs by max count and hydrates the guest key', () => {
    const m = mergeSideProgress(
      { errorPairs: { '买|卖': 2 } },
      { errorPairs: { '买|卖': 5, '人|入': 2 } },
    );
    expect(m.errorPairs['买|卖']).toBe(5);
    expect(m.errorPairs['人|入']).toBe(2);

    hydrateSideProgress({ errorPairs: { '大|太': 3 } });
    expect(JSON.parse(localStorage.getItem('hanzi_samurai_error_pairs'))['大|太']).toBe(3);
  });
});

describe('pinned drills sync', () => {
  beforeEach(() => {
    globalThis.localStorage = createStorage();
    setActiveSaveScope({ uid: 'pin-user' });
  });
  const scopedKey = () => getScopedStorageKey(PINNED_DRILLS_KEY);

  it('embeds and hydrates pins round-trip under the account-scoped key', () => {
    writePinnedDrillsRecord(['recall', 'listening'], { now: 1000 });
    const bag = collectSideProgress();
    expect(bag.pinnedDrills).toEqual({ ids: ['recall', 'listening'], updatedAt: 1000 });

    globalThis.localStorage = createStorage(); // fresh device, same account
    hydrateSideProgress(bag);
    expect(JSON.parse(localStorage.getItem(scopedKey()))).toEqual({ ids: ['recall', 'listening'], updatedAt: 1000 });
    expect(readPinnedDrillsRecord()).toEqual({ ids: ['recall', 'listening'], updatedAt: 1000 });
    expect(localStorage.getItem(PINNED_DRILLS_KEY)).toBeNull();
  });

  it('newer updatedAt wins; an unpin is not resurrected by an older list', () => {
    const deviceA = { pinnedDrills: { ids: ['recall'], updatedAt: 2000 } }; // unpinned listening
    const deviceB = { pinnedDrills: { ids: ['recall', 'listening'], updatedAt: 1000 } };
    expect(mergeSideProgress(deviceA, deviceB).pinnedDrills).toEqual({ ids: ['recall'], updatedAt: 2000 });
    expect(mergeSideProgress(deviceB, deviceA).pinnedDrills).toEqual({ ids: ['recall'], updatedAt: 2000 });
    // Unpinning everything is a real state and still wins.
    const cleared = { pinnedDrills: { ids: [], updatedAt: 3000 } };
    expect(mergeSideProgress(deviceB, cleared).pinnedDrills).toEqual({ ids: [], updatedAt: 3000 });
  });

  it('hydrating an older cloud list keeps the newer local unpin', () => {
    writePinnedDrillsRecord(['recall'], { now: 5000 });
    hydrateSideProgress({ pinnedDrills: { ids: ['recall', 'listening'], updatedAt: 4000 } });
    expect(readPinnedDrillsRecord()).toEqual({ ids: ['recall'], updatedAt: 5000 });
  });

  it('reads the legacy bare array and lets any stamped list beat it', () => {
    localStorage.setItem(PINNED_DRILLS_KEY, JSON.stringify(['recall', 'recall', 7, 'tone-gym']));
    expect(readPinnedDrillsRecord()).toEqual({ ids: ['recall', 'tone-gym'], updatedAt: 0 });
    const bag = collectSideProgress();
    expect(bag.pinnedDrills).toEqual({ ids: ['recall', 'tone-gym'], updatedAt: 0 });
    expect(mergePinnedDrills(bag.pinnedDrills, { ids: ['writing'], updatedAt: 1 }))
      .toEqual({ ids: ['writing'], updatedAt: 1 });
    // Writing retires the bare legacy copy.
    writePinnedDrillsRecord(['writing'], { now: 10 });
    expect(localStorage.getItem(PINNED_DRILLS_KEY)).toBeNull();
  });

  it('tolerates junk and does not upload another account\'s pins', () => {
    localStorage.setItem(scopedKey(), '{not json');
    expect(normalizePinnedDrillsRecord({ nope: 1 })).toBeNull();
    expect(readPinnedDrillsRecord()).toBeNull();
    localStorage.setItem(getScopedStorageKey(PINNED_DRILLS_KEY, { key: 'hanziSamurai_save_user_other' }),
      JSON.stringify({ ids: ['recall'], updatedAt: 9 }));
    expect(collectSideProgress().pinnedDrills).toBeUndefined();
  });

  it('pins never drop other stores in a merge', () => {
    const merged = mergeSideProgress(
      { belts: { recall: 2 }, pinnedDrills: { ids: ['recall'], updatedAt: 2 } },
      { grammarSeen: ['g1'], pinnedDrills: ['listening'] },
    );
    expect(merged.belts).toEqual({ recall: 2 });
    expect(merged.grammarSeen).toEqual(['g1']);
    expect(merged.pinnedDrills).toEqual({ ids: ['recall'], updatedAt: 2 });
  });
});
