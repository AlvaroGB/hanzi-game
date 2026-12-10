import { describe, expect, it } from 'vitest';
import { ALL_VOCAB } from '../constants/vocabData.js';
import { MW_DEFS } from '../constants/measureWords.js';
import { measureWordKeys } from './Study.jsx';
import {
  measureWordAnswerKey, isGeAnswer, buildMeasureWordOptions, selectMeasureWordSession,
  measureWordMixAllowed, thinGeCandidates, MW_GE_SESSION_SHARE,
} from './measureWordPick.js';
import { generateExam, allItems } from './mockExam.js';

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const NOUNS = ALL_VOCAB.filter((w) => w.hsk >= 1 && w.hsk <= 3 && measureWordKeys(w).length);
// A realistic studied set: the first 120 countable nouns, HSK 1 first.
const STUDIED = [...NOUNS].sort((a, b) => a.hsk - b.hsk).slice(0, 120);

describe('measure-word answer', () => {
  it('asks the specific classifier when a noun also takes 个', () => {
    expect(measureWordAnswerKey(['ge', 'wei'])).toBe('wei');
    expect(measureWordAnswerKey(['ben', 'ge'])).toBe('ben');
    expect(measureWordAnswerKey(['ge'])).toBe('ge');
    expect(isGeAnswer(['ge', 'wei'])).toBe(false);
    expect(isGeAnswer(['ge'])).toBe(true);
  });

  it('never offers 个 to a noun that also takes a specific classifier', () => {
    const rng = seeded(7);
    const dual = NOUNS.filter((w) => {
      const k = measureWordKeys(w);
      return k.includes('ge') && k.some((x) => x !== 'ge');
    });
    expect(dual.length).toBeGreaterThan(20);
    for (const w of dual) {
      const options = buildMeasureWordOptions(measureWordKeys(w), { rng });
      expect(options.some((o) => o.key === 'ge')).toBe(false);
      expect(options.find((o) => o.correct).key).not.toBe('ge');
    }
  });

  it('every option list has exactly one correct answer and no repeated hanzi', () => {
    const rng = seeded(11);
    for (const w of NOUNS) {
      const keys = measureWordKeys(w);
      const accepted = new Set(keys.map((k) => MW_DEFS[k].hz));
      for (let n = 0; n < 3; n += 1) {
        const options = buildMeasureWordOptions(keys, { rng });
        expect(options).toHaveLength(4);
        expect(options.filter((o) => o.correct)).toHaveLength(1);
        expect(options.filter((o) => accepted.has(o.def.hz))).toHaveLength(1);
        expect(new Set(options.map((o) => o.def.hz)).size).toBe(4);
      }
    }
  });

  it('prefers neighbour classifiers as foils for a specific answer', () => {
    const rng = seeded(3);
    const shapes = new Set(['tiao', 'zhi1', 'kuai', 'pian4', 'ke4', 'li', 'ba', 'mian']);
    let geFoils = 0;
    for (let n = 0; n < 50; n += 1) {
      const foils = buildMeasureWordOptions(['zhang'], { rng }).filter((o) => !o.correct).map((o) => o.key);
      if (foils.includes('ge')) geFoils += 1;
      expect(foils.filter((k) => k !== 'ge').every((k) => shapes.has(k)), foils.join(',')).toBe(true);
    }
    expect(geFoils).toBeGreaterThan(0); // 个 shows up as a foil sometimes…
    expect(geFoils).toBeLessThan(30); // …not every time
  });
});

describe('measure-word selection', () => {
  it('caps 个 answers in a focused session over a realistic studied set', () => {
    const rng = seeded(42);
    let ge = 0;
    let total = 0;
    for (let s = 0; s < 300; s += 1) {
      const session = selectMeasureWordSession(shuffled(STUDIED, rng), 12, measureWordKeys);
      expect(session).toHaveLength(12);
      const geHere = session.filter((w) => isGeAnswer(measureWordKeys(w))).length;
      expect(geHere).toBeLessThanOrEqual(Math.floor(12 * MW_GE_SESSION_SHARE));
      ge += geHere;
      total += session.length;
    }
    expect(ge / total).toBeLessThanOrEqual(0.25);
    expect(ge).toBeGreaterThan(0); // still an occasional "it's just 个" check
  });

  it('keeps SRS priority within each class and fills with 个 only when needed', () => {
    const keysOf = (w) => w.keys;
    const ranked = [
      { id: 'a', keys: ['ge'] }, { id: 'b', keys: ['ben'] }, { id: 'c', keys: ['ge'] },
      { id: 'd', keys: ['zhang', 'ge'] }, { id: 'e', keys: ['ge'] }, { id: 'f', keys: ['ge'] },
    ];
    expect(selectMeasureWordSession(ranked, 4, keysOf).map((w) => w.id)).toEqual(['b', 'd', 'a', 'c']);
    expect(selectMeasureWordSession(ranked, 3, keysOf).map((w) => w.id)).toEqual(['b', 'd', 'a']);
  });

  it('Smart Mix keeps 个 nouns to a minority of measure-word cards', () => {
    const rng = seeded(5);
    let cards = 0;
    let ge = 0;
    for (let n = 0; n < 5000; n += 1) {
      const w = NOUNS[Math.floor(rng() * NOUNS.length)];
      if (!measureWordMixAllowed(measureWordKeys(w), rng)) continue;
      cards += 1;
      if (isGeAnswer(measureWordKeys(w))) ge += 1;
    }
    expect(ge / cards).toBeLessThanOrEqual(0.25);
    expect(ge).toBeGreaterThan(0);
    expect(measureWordMixAllowed(['ben'], () => 0.99)).toBe(true);
  });

  it('endless thinning leaves specific nouns alone', () => {
    const keysOf = (w) => w.keys;
    const words = [
      { keys: ['ben'] }, { keys: ['zhang'] }, { keys: ['tiao'] }, { keys: ['bei'] }, { keys: ['ge'] },
    ];
    expect(thinGeCandidates(words, keysOf, () => 0.99)).toHaveLength(4);
    expect(thinGeCandidates(words.slice(3), keysOf, () => 0.99)).toHaveLength(2);
  });
});

describe('mock exam measure-word items', () => {
  it('ask specific classifiers with one correct option', () => {
    let items = 0;
    let ge = 0;
    for (const level of [1, 2, 3]) {
      for (let seed = 1; seed <= 20; seed += 1) {
        for (const item of allItems(generateExam(level, seed))) {
          if (item.type !== 'measure-word') continue;
          items += 1;
          expect(item.options.filter((o) => o.correct)).toHaveLength(1);
          if (item.options.find((o) => o.correct).text === '个') ge += 1;
        }
      }
    }
    expect(items).toBeGreaterThan(0);
    expect(ge / items).toBeLessThanOrEqual(0.3);
  });
});

describe('buildMeasureWordOptions alsoOk', () => {
  it('never offers an also-acceptable classifier as a wrong option', () => {
    // 学生: drilled answer 个, but 位 is polite and fine, so 位 must not be a foil.
    for (let seed = 1; seed <= 200; seed++) {
      let x = seed;
      const rng = () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
      const opts = buildMeasureWordOptions(['ge'], { rng, alsoOk: ['wei'] });
      if (!opts) continue;
      expect(opts.some((o) => !o.correct && o.key === 'wei')).toBe(false);
    }
  });
});
