import { describe, it, expect, beforeEach } from 'vitest';
import {
  recordTrialResult, unitForTrial, elementForTrial, unitProgress, allMastered,
  masterySummary, elementStatus, recordSuggestion, takeSuggestions, consumeSuggestion,
  soundMapModel, TONE_GYM_UNITS, WINDOW_EL, PASS_EL, SUGGEST_CAP,
  recordSyllableTrial, recordSyllablesFromTrial, basesForTrial, syllableStatus, syllableProgress,
  recordSyllableHeard,
} from './phoneticsLedger.js';

// In-memory localStorage (vitest runs in node; no localStorage of its own).
beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
});

const LEDGER_KEY = 'hanzi_phonetics_ledger';
const rawLedger = () => JSON.parse(localStorage.getItem(LEDGER_KEY) || 'null');
const unit = (id) => TONE_GYM_UNITS.find(u => u.id === id);
// Drive an element to a sticky pass (PASS_EL corrects in a row).
const passElement = (key) => { for (let i = 0; i < PASS_EL; i++) recordTrialResult(key, true); };
const passUnit = (id) => unit(id).elements.forEach(passElement);

describe('recordTrialResult — window & pass rules', () => {
  it('trims the rolling window to WINDOW_EL', () => {
    for (let i = 0; i < WINDOW_EL + 3; i++) recordTrialResult('tone:1', true);
    expect(rawLedger().elements['tone:1'].window.length).toBe(WINDOW_EL);
  });

  it('passes an element at 5-of-6, not 4-of-6', () => {
    // 4 correct + 2 wrong = 4/6 → not passed.
    recordTrialResult('tone:2', true);
    recordTrialResult('tone:2', true);
    recordTrialResult('tone:2', true);
    recordTrialResult('tone:2', true);
    recordTrialResult('tone:2', false);
    recordTrialResult('tone:2', false);
    expect(rawLedger().elements['tone:2'].passedAt).toBeFalsy();
    expect(elementStatus('tone:2')).not.toBe('passed');

    // A fresh element reaching 5 corrects passes.
    for (let i = 0; i < 5; i++) recordTrialResult('tone:3', true);
    expect(rawLedger().elements['tone:3'].passedAt).toBeTruthy();
    expect(elementStatus('tone:3')).toBe('passed');
  });

  it('keeps a pass sticky — free practice cannot un-master it', () => {
    passElement('tone:4');
    expect(elementStatus('tone:4')).toBe('passed');
    for (let i = 0; i < 6; i++) recordTrialResult('tone:4', false); // all wrong afterwards
    expect(elementStatus('tone:4')).toBe('passed');
    expect(rawLedger().elements['tone:4'].passedAt).toBeTruthy();
  });

  it('reports justPassedUnit only when the LAST element of a unit passes', () => {
    const els = unit('tones').elements; // ['tone:1'..'tone:4']
    let events = [];
    for (const k of els) {
      let last;
      for (let i = 0; i < PASS_EL; i++) last = recordTrialResult(k, true);
      events.push(last.justPassedUnit);
    }
    // Only the final element's pass flips the whole unit.
    expect(events.slice(0, -1).every(e => e === null)).toBe(true);
    expect(events[events.length - 1]).toBe('tones');
  });
});

describe('unit passing requires every element', () => {
  it('a unit is not passed until all its elements pass', () => {
    const els = unit('tones').elements;
    for (const k of els.slice(0, -1)) passElement(k);
    expect(unitProgress('tones').passed).toBe(false);
    expect(unitProgress('tones').passedElements).toBe(els.length - 1);
    passElement(els[els.length - 1]);
    expect(unitProgress('tones').passed).toBe(true);
    expect(unitProgress('tones').passedElements).toBe(els.length);
  });
});

describe('masterySummary element progress', () => {
  it('tracks Sound Map elements (not units, not legal syllables)', () => {
    const before = masterySummary();
    expect(before.elementsPassed).toBe(0);
    expect(before.elementsTotal).toBeGreaterThan(4); // finer than unit count
    expect(before.elementsTotal).toBe(
      TONE_GYM_UNITS.reduce((n, u) => n + u.elements.length, 0),
    );

    passElement('tone:1');
    const after = masterySummary();
    expect(after.elementsPassed).toBe(1);
    expect(after.passed).toBe(0); // unit not complete
  });
});

describe('masterySummary.nextUnits progression', () => {
  it('biases [tones, initials] first, then [finals], then [pairs], then null', () => {
    expect(masterySummary().nextUnits).toEqual(['tones', 'initials']);

    passUnit('tones');
    // still biased while initials unpassed
    expect(masterySummary().nextUnits).toEqual(['tones', 'initials']);

    passUnit('initials');
    expect(masterySummary().nextUnits).toEqual(['finals']);

    passUnit('finals');
    // pairs next; if pairs has no content yet it stays the active bias (can't pass an empty unit)
    if (unit('pairs').elements.length > 0) {
      expect(masterySummary().nextUnits).toEqual(['pairs']);
      passUnit('pairs');
      expect(masterySummary().nextUnits).toBeNull();
      expect(allMastered()).toBe(true);
      expect(masterySummary().mastered).toBe(true);
    } else {
      expect(masterySummary().nextUnits).toEqual(['pairs']);
      expect(allMastered()).toBe(false);
    }
  });
});

describe('elementStatus classification', () => {
  it('is unseen before any trial', () => {
    expect(elementStatus('tone:1')).toBe('unseen');
  });

  it('is weak at ≥3 trials with <60% accuracy, but Heard before any correct discrimination', () => {
    recordTrialResult('tone:1', false);
    recordTrialResult('tone:1', false);
    expect(elementStatus('tone:1')).toBe('heard'); // heard, but no correct discrimination
    recordTrialResult('tone:1', true); // 1/3 = 33%
    expect(elementStatus('tone:1')).toBe('weak');
  });

  it('is learning when trialled but neither weak nor passed', () => {
    recordTrialResult('tone:2', true);
    recordTrialResult('tone:2', true);
    recordTrialResult('tone:2', false); // 2/3 = 67% ≥ 60%
    expect(elementStatus('tone:2')).toBe('learning');
  });
});

describe('reinforce suggestions — dedupe & cap', () => {
  it('dedupes by element key, keeping the newest', () => {
    recordSuggestion('c:zh-z', 'word-a');
    recordSuggestion('c:zh-z', 'word-b');
    const s = takeSuggestions();
    expect(s.length).toBe(1);
    expect(s[0].key).toBe('c:zh-z');
    expect(s[0].wordId).toBe('word-b');
  });

  it('caps at SUGGEST_CAP, keeping the most recent', () => {
    for (let i = 0; i < SUGGEST_CAP + 3; i++) recordSuggestion(`c:key-${i}`, `w${i}`);
    const s = takeSuggestions();
    expect(s.length).toBe(SUGGEST_CAP);
    expect(s.map(x => x.key)).toEqual(
      Array.from({ length: SUGGEST_CAP }, (_, i) => `c:key-${i + 3}`),
    );
  });

  it('takeSuggestions reads without mutating; consumeSuggestion removes one', () => {
    recordSuggestion('c:s-sh', 'w1');
    recordSuggestion('c:n-l', 'w2');
    expect(takeSuggestions().length).toBe(2);
    expect(takeSuggestions().length).toBe(2); // reading again did not consume
    consumeSuggestion('c:s-sh');
    const s = takeSuggestions();
    expect(s.length).toBe(1);
    expect(s[0].key).toBe('c:n-l');
  });
});

describe('unitForTrial / elementForTrial', () => {
  it('maps a tone trial to its tone element', () => {
    expect(unitForTrial({ kind: 'tone', tone: 3 })).toEqual({ unitId: 'tones', elementKey: 'tone:3' });
  });

  it('derives the tone from the target syllable when not given', () => {
    // ma3 is a tone-3 syllable in SYLLABLES.
    expect(unitForTrial({ kind: 'tone', target: 'ma3' })).toEqual({ unitId: 'tones', elementKey: 'tone:3' });
  });

  it('maps a sound trial to its contrast unit + element', () => {
    expect(unitForTrial({ kind: 'sound', contrast: 'initial', setId: 's-sh' }))
      .toEqual({ unitId: 'initials', elementKey: 'c:s-sh' });
    expect(unitForTrial({ kind: 'sound', contrast: 'final', setId: 'an-ang' }))
      .toEqual({ unitId: 'finals', elementKey: 'c:an-ang' });
  });

  it('maps a pair trial to its pattern element', () => {
    expect(unitForTrial({ kind: 'pair', target: '3-4' })).toEqual({ unitId: 'pairs', elementKey: 'pair:3-4' });
  });

  it('elementForTrial returns just the key', () => {
    expect(elementForTrial({ kind: 'sound', contrast: 'initial', setId: 'b-p' })).toBe('c:b-p');
  });
});

describe('corrupt / versioned storage recovery', () => {
  it('recovers from unparseable JSON', () => {
    localStorage.setItem(LEDGER_KEY, 'not-json{{{');
    expect(() => masterySummary()).not.toThrow();
    expect(masterySummary().passed).toBe(0);
    // and writing still works afterwards
    passElement('tone:1');
    expect(elementStatus('tone:1')).toBe('passed');
  });

  it('discards a blob from a different version', () => {
    localStorage.setItem(LEDGER_KEY, JSON.stringify({ version: 999, elements: { 'tone:1': { window: [1, 1, 1, 1, 1], passedAt: 1 } } }));
    expect(elementStatus('tone:1')).toBe('unseen'); // old-version data ignored
  });
});

describe('soundMapModel', () => {
  it('returns the grouped inventory with statuses', () => {
    const m = soundMapModel();
    expect(m.tones.length).toBe(4);
    expect(m.tones.every(t => t.status === 'unseen')).toBe(true);
    // 21 initials laid out across the six series groups.
    const initialCount = m.initials.reduce((n, g) => n + g.tiles.length, 0);
    expect(initialCount).toBe(21);
    expect(Array.isArray(m.finals)).toBe(true);
    expect(Array.isArray(m.pairs)).toBe(true);
  });

  it('shows every initial tile as unseen on a fresh ledger', () => {
    const tiles = soundMapModel().initials.flatMap(g => g.tiles);
    expect(tiles.length).toBe(21);
    expect(tiles.every(t => t.status === 'unseen')).toBe(true);
  });

  it('reflects a passed contrast in the aggregated initial tile', () => {
    // Content-agnostic: find an initial that appears in exactly one contrast
    // (so passing that contrast flips its tile to passed with nothing holding
    // it back), pass every contrast that tile aggregates, assert passed.
    const tiles0 = soundMapModel().initials.flatMap(g => g.tiles);
    const single = tiles0.find(t => t.contrasts.length === 1);
    expect(single).toBeTruthy();
    passElement(single.contrasts[0]);
    const tile = soundMapModel().initials.flatMap(g => g.tiles).find(t => t.initial === single.initial);
    expect(tile.status).toBe('passed');
  });

  it('shows an initial as learning when only some of its contrasts have passed', () => {
    // Find an initial spanning ≥2 contrasts; passing just one leaves it partial.
    const tiles0 = soundMapModel().initials.flatMap(g => g.tiles);
    const multi = tiles0.find(t => t.contrasts.length >= 2);
    if (multi) {
      passElement(multi.contrasts[0]);
      const tile = soundMapModel().initials.flatMap(g => g.tiles).find(t => t.initial === multi.initial);
      expect(tile.status).toBe('learning');
    }
  });
});

describe('legal syllable progress from drills (not chart taps)', () => {
  it('ignores chart-tap helper — no credit without trials', () => {
    expect(recordSyllableHeard('ma')).toBe(false);
    expect(syllableStatus('ma')).toBe('unseen');
    expect(syllableProgress().passed).toBe(0);
  });

  it('moves unseen → learning after a trial, pass after PASS_EL corrects', () => {
    expect(syllableStatus('ma')).toBe('unseen');
    recordSyllableTrial('ma', true);
    expect(syllableStatus('ma')).toBe('learning');
    for (let i = 0; i < PASS_EL - 1; i++) recordSyllableTrial('ma', true);
    expect(syllableStatus('ma')).toBe('passed');
    expect(syllableProgress().passed).toBe(1);
    expect(masterySummary().syllablesPassed).toBe(1);
  });

  it('attributes tone/sound targets and pair pinyin bases', () => {
    expect(basesForTrial({ kind: 'tone', target: 'ma3' })).toEqual(['ma']);
    expect(basesForTrial({
      kind: 'pair', pinyin: 'nǐ hǎo', target: '3-3',
    })).toEqual(['ni', 'hao']);
    recordSyllablesFromTrial({ kind: 'sound', target: 'ba1' }, true);
    expect(syllableStatus('ba')).toBe('learning');
  });

  it('discards legacy tap-count blobs', () => {
    localStorage.setItem(LEDGER_KEY, JSON.stringify({
      version: 1,
      elements: {},
      suggestions: [],
      syllables: { ma: { heardAt: 1, plays: 9 } },
    }));
    expect(syllableStatus('ma')).toBe('unseen');
  });
});
