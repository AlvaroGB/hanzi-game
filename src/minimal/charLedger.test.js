import { describe, it, expect, beforeEach } from 'vitest';
import {
  charStatus,
  charStatusInfo,
  setCharStatus,
  cycleCharStatus,
  charProgressCounts,
  buildStatusMap,
  buildKnownPartsHintSet,
  isKnownPartsHint,
  mapComponentsOf,
  detailComponentsOf,
  clearCharLedgerForTests,
  seedCharLedgerFromSrs,
  creditCharsFromGrade,
  shouldCreditCharsFromGrade,
  mergeCharLedgers,
  hydrateCharLedgerFromSave,
  readLedger,
  charExposureStats,
} from './charLedger.js';
import { CHAR_LIST } from '../constants/charFrequency.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { mergeSaves } from '../utils/saveLoad.js';

// In-memory localStorage (vitest node env has none).
beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  clearCharLedgerForTests();
});

describe('mergeCharLedgers / cloud sync', () => {
  it('migrates legacy manual green to learning across devices', () => {
    const a = { version: 1, chars: { 中: { status: 'learning', source: 'drill', updatedAt: 1 } }, prefs: {} };
    const b = { version: 1, chars: { 中: { status: 'learned', source: 'manual', updatedAt: 2 } }, prefs: {} };
    const m = mergeCharLedgers(a, b);
    expect(m.chars['中'].status).toBe('learning');
    expect(m.chars['中'].source).toBe('manual');
  });

  it('keeps glyphs present on only one side', () => {
    const a = { version: 1, chars: { 中: { status: 'learned', source: 'manual', updatedAt: 1 } }, prefs: {} };
    const b = { version: 1, chars: { 学: { status: 'learning', source: 'drill', updatedAt: 1 } }, prefs: {} };
    const m = mergeCharLedgers(a, b);
    expect(m.chars['中'].status).toBe('learning');
    expect(m.chars['学'].status).toBe('learning');
  });

  it('hydrates localStorage from a save blob without wiping richer local marks', () => {
    const ch = CHAR_LIST[0].char;
    setCharStatus(ch, 'learned', { source: 'manual' });
    hydrateCharLedgerFromSave({
      charLedger: {
        version: 1,
        chars: {
          [ch]: { status: 'learning', source: 'drill', updatedAt: 1 },
          [CHAR_LIST[1].char]: { status: 'learning', source: 'manual', updatedAt: 9 },
        },
        prefs: {},
      },
    });
    const led = readLedger();
    expect(led.chars[ch].status).toBe('learning'); // legacy manual green becomes blue
    expect(led.chars[CHAR_LIST[1].char].status).toBe('learning'); // cloud-only kept
  });

  it('mergeSaves carries charLedger on the cloud blob', () => {
    const merged = mergeSaves(
      { srsMap: {}, charLedger: { version: 1, chars: { 中: { status: 'learned', source: 'manual', updatedAt: 1 } }, prefs: {} } },
      { srsMap: {}, charLedger: { version: 1, chars: { 国: { status: 'learning', source: 'drill', updatedAt: 2 } }, prefs: {} } },
    );
    expect(merged.charLedger.chars['中'].status).toBe('learning');
    expect(merged.charLedger.chars['国'].status).toBe('learning');
  });
});

describe('charLedger', () => {
  it('defaults to unknown', () => {
    const ch = CHAR_LIST[0].char;
    expect(charStatus(ch, {})).toBe('unknown');
  });

  it('cycles review status between learning (blue) and exposed (yellow)', () => {
    const ch = CHAR_LIST[0].char;
    expect(cycleCharStatus(ch, {})).toBe('learning');
    expect(charStatus(ch, {})).toBe('learning');
    expect(cycleCharStatus(ch, {})).toBe('exposed');
    expect(cycleCharStatus(ch, {})).toBe('learning');
  });

  it('derives exposed from lastSeen without successful reps', () => {
    const withSingle = CHAR_LIST.find((c) => c.singleIds?.length);
    const id = withSingle.singleIds[0];
    const srsMap = {
      [id]: {
        recall: { repetitions: 0, lastSeen: Date.now() },
      },
    };
    expect(charStatus(withSingle.char, srsMap)).toBe('exposed');
  });

  it('summarizes personal character exposure from saved study words', () => {
    const word = Object.values(VOCAB_BY_ID)
      .find((v) => v?.hsk >= 1 && v.hsk <= 3 && [...(v.hanzi || '')].length > 1);
    expect(word).toBeTruthy();
    const ch = [...word.hanzi][0];
    const srsMap = {
      [word.id]: {
        lastSeen: 20,
        recall: { repetitions: 2, lastSeen: 20 },
        reading: { repetitions: 0, lastSeen: 10 },
      },
    };

    expect(charExposureStats(ch, srsMap)).toMatchObject({
      seenCount: 3,
      reviewReps: 2,
      seenOnlyTracks: 1,
      wordCount: 1,
      words: [expect.objectContaining({ id: word.id, hanzi: word.hanzi, reviewReps: 2 })],
    });
  });

  it('coerces a manual learned request to learning', () => {
    const ch = CHAR_LIST[1].char;
    expect(setCharStatus(ch, 'learned', { source: 'manual' })).toBe('learning');
    expect(charStatus(ch, {})).toBe('learning');
  });

  it('manual override beats empty SRS', () => {
    const ch = CHAR_LIST[2].char;
    setCharStatus(ch, 'learned', { source: 'manual' });
    expect(charStatus(ch, {})).toBe('learning');
  });

  it('derives learning from SRS single-char studied card', () => {
    const withSingle = CHAR_LIST.find((c) => c.singleIds?.length);
    expect(withSingle).toBeTruthy();
    const id = withSingle.singleIds[0];
    const srsMap = {
      [id]: {
        recall: { repetitions: 2, lastSeen: Date.now() },
      },
    };
    // No manual mark
    expect(charStatus(withSingle.char, srsMap)).toBe('learning');
  });

  it('derives learned from mastered single-char card', () => {
    const withSingle = CHAR_LIST.find((c) => c.singleIds?.length);
    const id = withSingle.singleIds[0];
    const srsMap = {
      [id]: {
        recall: { repetitions: 8, lastSeen: Date.now() },
        reading: { repetitions: 7, lastSeen: Date.now() },
        listening: { repetitions: 7, lastSeen: Date.now() },
      },
    };
    expect(charStatus(withSingle.char, srsMap)).toBe('learned');
  });

  it('manual unknown clears override so SRS can re-assert', () => {
    const withSingle = CHAR_LIST.find((c) => c.singleIds?.length);
    const id = withSingle.singleIds[0];
    const srsMap = {
      [id]: { recall: { repetitions: 2, lastSeen: 1 } },
    };
    setCharStatus(withSingle.char, 'learned', { source: 'manual' });
    expect(charStatus(withSingle.char, srsMap)).toBe('learning');
    setCharStatus(withSingle.char, 'unknown');
    expect(charStatus(withSingle.char, srsMap)).toBe('learning');
  });

  it('progress counts sum to total', () => {
    setCharStatus(CHAR_LIST[0].char, 'learning');
    setCharStatus(CHAR_LIST[1].char, 'learned');
    const c = charProgressCounts({});
    expect(c.learning + c.learned + c.unknown).toBe(c.total);
    expect(c.learning).toBeGreaterThanOrEqual(1);
    expect(c.learned).toBe(0);
  });

  it('buildStatusMap covers every list entry', () => {
    const map = buildStatusMap({});
    expect(map.size).toBe(CHAR_LIST.length);
  });

  it('seedCharLedgerFromSrs writes soft srs entries', () => {
    const withSingle = CHAR_LIST.find((c) => c.singleIds?.length);
    const id = withSingle.singleIds[0];
    const srsMap = {
      [id]: { recall: { repetitions: 3, lastSeen: 1 } },
    };
    const n = seedCharLedgerFromSrs(srsMap);
    expect(n).toBeGreaterThan(0);
    expect(charStatus(withSingle.char, srsMap)).toBe('learning');
  });

  it('charStatusInfo reports provenance', () => {
    const ch = CHAR_LIST[0].char;
    expect(charStatusInfo(ch, {}).source).toBe('none');
    setCharStatus(ch, 'learning', { source: 'manual' });
    expect(charStatusInfo(ch, {})).toMatchObject({ status: 'learning', source: 'manual' });
  });

  it('shouldCreditCharsFromGrade covers writing + char modes', () => {
    expect(shouldCreditCharsFromGrade('writing', 'writing')).toBe(true);
    expect(shouldCreditCharsFromGrade('writing', 'radical-quiz')).toBe(true);
    expect(shouldCreditCharsFromGrade('reading', 'char-disc')).toBe(true);
    expect(shouldCreditCharsFromGrade('recall', 'char-meaning')).toBe(true);
    // Skill may return true; multi-char cloze is gated inside creditCharsFromGrade
    expect(shouldCreditCharsFromGrade('reading', 'cloze')).toBe(true);
    expect(shouldCreditCharsFromGrade('recall', 'recall')).toBe(true);
  });

  it('single-char recall Good promotes to learning; mastery stays SRS-derived', () => {
    const ch = CHAR_LIST.find((c) => c.singleIds?.length)?.char || CHAR_LIST[0].char;
    expect(creditCharsFromGrade(ch, 4, { skill: 'recall', mode: 'recall' })).toBeGreaterThan(0);
    expect(charStatus(ch, {})).toBe('learning');
  });

  it('multi-char cloze does not auto-promote components', () => {
    const a = CHAR_LIST[10].char;
    const b = CHAR_LIST[11].char;
    expect(creditCharsFromGrade(a + b, 4, { skill: 'reading', mode: 'cloze' })).toBe(0);
  });

  it('writing grade promotes multi-char components to learning, not learned', () => {
    // Pick a multi-char headword made of in-list glyphs
    const multi = CHAR_LIST.find((c) => c.char === '学') || CHAR_LIST[10];
    const a = multi.char;
    // Use two known chars
    const b = CHAR_LIST.find((c) => c.char !== a)?.char;
    const hanzi = a + b;
    expect(creditCharsFromGrade(hanzi, 4, { skill: 'writing', mode: 'writing' })).toBeGreaterThan(0);
    expect(charStatus(a, {})).toBe('learning');
    expect(charStatus(b, {})).toBe('learning');
    expect(charStatusInfo(a, {}).source).toBe('drill');
  });

  it('Good/Easy on single-char writing promotes to learning', () => {
    const ch = CHAR_LIST.find((c) => c.singleIds?.length)?.char || CHAR_LIST[0].char;
    creditCharsFromGrade(ch, 4, { skill: 'writing', mode: 'writing' });
    expect(charStatus(ch, {})).toBe('learning');
  });

  it('drill credit does not override manual', () => {
    const ch = CHAR_LIST[5].char;
    setCharStatus(ch, 'learning', { source: 'manual' });
    creditCharsFromGrade(ch, 5, { skill: 'writing' });
    expect(charStatusInfo(ch, {})).toMatchObject({ status: 'learning', source: 'manual' });
  });

  it('Again (quality < 3) does not credit', () => {
    const ch = CHAR_LIST[6].char;
    expect(creditCharsFromGrade(ch, 1, { skill: 'writing' })).toBe(0);
    expect(charStatus(ch, {})).toBe('unknown');
  });

  it('isKnownPartsHint when target is not trained but components are learning or learned', () => {
    // 好 = 女 + 子; components in progress make 好 a good next target.
    const parts = mapComponentsOf('好');
    expect(parts.length).toBeGreaterThan(0);
    expect(parts).toEqual(expect.arrayContaining(['女', '子']));
    const map2 = new Map([
      ['好', 'unknown'],
      ...parts.map((part, i) => [part, i === 0 ? 'learning' : 'learned']),
    ]);
    expect(isKnownPartsHint('好', map2)).toBe(true);
    const hints = buildKnownPartsHintSet(map2);
    expect(hints.has('好')).toBe(true);
    map2.set('好', 'exposed');
    expect(isKnownPartsHint('好', map2)).toBe(true);
    map2.set('好', 'learning');
    expect(isKnownPartsHint('好', map2)).toBe(false);
  });

  it('mapComponentsOf / detailComponentsOf stay short and drop stroke noise', () => {
    const parts = mapComponentsOf('好');
    expect(parts).toEqual(expect.arrayContaining(['女', '子']));
    expect(parts.length).toBeLessThanOrEqual(4);
    // detail is IDS-only (no radical-family dump)
    const detail = detailComponentsOf('好');
    expect(detail).toEqual(expect.arrayContaining(['女', '子']));
    expect(detail.length).toBeLessThanOrEqual(4);
    // When real parts exist, pure strokes (一/二) are filtered out
    // 前 IDS raw is 一,月,刀 → after noise filter should be 月,刀 only
    expect(detailComponentsOf('前')).toEqual(expect.arrayContaining(['月', '刀']));
    expect(detailComponentsOf('前')).not.toContain('一');
    expect(detailComponentsOf('前').length).toBeLessThanOrEqual(4);
  });
});
