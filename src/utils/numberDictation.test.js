import { describe, it, expect } from 'vitest';
import {
  numberToHanzi,
  yearToHanzi,
  generateNumberTimeItem,
  numberTimeReady,
  NUMBER_TIME_DIGITS,
} from './numberDictation.js';

// A tiny seedable PRNG so item generation is deterministic in tests.
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const digitsStudied = new Set([...NUMBER_TIME_DIGITS, '零', '百', '千', '万']);

describe('numberToHanzi', () => {
  it('renders the basic 0–10 range', () => {
    expect(numberToHanzi(0)).toBe('零');
    expect(numberToHanzi(2)).toBe('二');   // pure counting uses 二, never 两
    expect(numberToHanzi(5)).toBe('五');
    expect(numberToHanzi(10)).toBe('十');
  });

  it('elides the leading 一 in the teens (十 elision)', () => {
    expect(numberToHanzi(11)).toBe('十一');
    expect(numberToHanzi(15)).toBe('十五');
    expect(numberToHanzi(19)).toBe('十九');
    // …but keeps 一 when 十 is not the leading unit.
    expect(numberToHanzi(110)).toBe('一百一十');
    expect(numberToHanzi(118)).toBe('一百一十八');
  });

  it('renders round and compound tens', () => {
    expect(numberToHanzi(20)).toBe('二十');
    expect(numberToHanzi(25)).toBe('二十五');
    expect(numberToHanzi(99)).toBe('九十九');
  });

  it('inserts a 零 for internal gaps in the hundreds/thousands', () => {
    expect(numberToHanzi(100)).toBe('一百');
    expect(numberToHanzi(200)).toBe('二百');   // 二, not 两
    expect(numberToHanzi(305)).toBe('三百零五');
    expect(numberToHanzi(350)).toBe('三百五十');
    expect(numberToHanzi(1000)).toBe('一千');
    expect(numberToHanzi(1005)).toBe('一千零五');
    expect(numberToHanzi(1020)).toBe('一千零二十');
    expect(numberToHanzi(1200)).toBe('一千二百');
  });

  it('supports simple 万 forms', () => {
    expect(numberToHanzi(10000)).toBe('一万');
    expect(numberToHanzi(20000)).toBe('二万');
  });

  it('never emits 两 (that form is reserved for measure-word quantities)', () => {
    for (let n = 0; n <= 2000; n++) {
      expect(numberToHanzi(n).includes('两')).toBe(false);
    }
  });
});

// display is always the expected string with digits masked — same length, same
// separators. Asserted for every generated item.
function assertMaskInvariant(item) {
  expect(item.display).toBe(item.expected.replace(/[0-9]/g, '＿'));
  expect(item.display.length).toBe(item.expected.length);
}

describe('generateNumberTimeItem', () => {
  it('is deterministic for a fixed seed', () => {
    const a = generateNumberTimeItem({ id: '三' }, digitsStudied, mulberry32(42));
    const b = generateNumberTimeItem({ id: '三' }, digitsStudied, mulberry32(42));
    expect(a).toEqual(b);
  });

  it('caps magnitude at the studied place-value words (beginner never gets >99)', () => {
    const digitsOnly = new Set(NUMBER_TIME_DIGITS); // 一–十, no 百/千/万
    for (let seed = 0; seed < 60; seed++) {
      const item = generateNumberTimeItem({ id: '五' }, digitsOnly, mulberry32(seed));
      expect(Number(item.expected)).toBeLessThanOrEqual(99);
      // Every character voiced must be a studied word (no 百/千/万/零 leaking in).
      for (const ch of item.chineseText) expect(digitsOnly.has(ch)).toBe(true);
    }
  });

  it('unlocks hundreds once 百 is studied', () => {
    const withHundreds = new Set([...NUMBER_TIME_DIGITS, '零', '百']);
    const anyHundreds = Array.from({ length: 80 }, (_, s) =>
      generateNumberTimeItem({ id: '百' }, withHundreds, mulberry32(s)))
      .some(i => Number(i.expected) >= 100);
    expect(anyHundreds).toBe(true);
    // …but never thousands, since 千 isn't studied.
    const anyThousands = Array.from({ length: 80 }, (_, s) =>
      generateNumberTimeItem({ id: '百' }, withHundreds, mulberry32(s)))
      .some(i => Number(i.expected) >= 1000);
    expect(anyThousands).toBe(false);
  });

  it('a number anchor round-trips: numberToHanzi(expected) === chineseText', () => {
    for (let seed = 0; seed < 40; seed++) {
      const item = generateNumberTimeItem({ id: '五' }, digitsStudied, mulberry32(seed));
      expect(item.category).toBe('number');
      expect(item.expected).toMatch(/^\d+$/);
      expect(numberToHanzi(Number(item.expected))).toBe(item.chineseText);
      assertMaskInvariant(item);
    }
  });

  it('generates a time when 点 is studied, and normalizes to H:MM', () => {
    for (let seed = 0; seed < 40; seed++) {
      const item = generateNumberTimeItem({ id: '点_oclock' }, new Set([...digitsStudied, '点_oclock']), mulberry32(seed));
      expect(item.category).toBe('time');
      expect(item.expected).toMatch(/^([1-9]|1[0-2]):[0-5]\d$/);
      assertMaskInvariant(item);
    }
  });

  it('half-hours and minutes only appear once 半 / 分 are studied', () => {
    // No enrichment → every time is a whole o'clock (":00").
    for (let seed = 0; seed < 30; seed++) {
      const item = generateNumberTimeItem({ id: '点_oclock' }, new Set([...digitsStudied, '点_oclock']), mulberry32(seed));
      expect(item.expected.endsWith(':00')).toBe(true);
    }
    // With 半 studied, at least one :30 shows up.
    const withHalf = new Set([...digitsStudied, '点_oclock', '半']);
    const anyHalf = Array.from({ length: 40 }, (_, s) =>
      generateNumberTimeItem({ id: '点_oclock' }, withHalf, mulberry32(s))).some(i => i.expected.endsWith(':30'));
    expect(anyHalf).toBe(true);
  });

  it('generates a date when 月 + 号 are studied, and normalizes to M/D', () => {
    const studied = new Set([...digitsStudied, '月', '号_date']);
    for (let seed = 0; seed < 40; seed++) {
      const item = generateNumberTimeItem({ id: '月' }, studied, mulberry32(seed));
      expect(item.category).toBe('date');
      expect(item.expected).toMatch(/^\d{1,2}\/\d{1,2}$/);
      assertMaskInvariant(item);
    }
  });

  it('generates a price; jiao (X.Y) only when 毛 is studied', () => {
    // 块 only → whole yuan, no decimal.
    for (let seed = 0; seed < 30; seed++) {
      const item = generateNumberTimeItem({ id: '块_mw' }, new Set([...digitsStudied, '块_mw']), mulberry32(seed));
      expect(item.category).toBe('price');
      expect(item.expected).toMatch(/^\d+$/);
    }
    // 块 + 毛 → yuan.jiao.
    const withMao = new Set([...digitsStudied, '块_mw', '毛_mw']);
    for (let seed = 0; seed < 30; seed++) {
      const item = generateNumberTimeItem({ id: '块_mw' }, withMao, mulberry32(seed));
      expect(item.expected).toMatch(/^\d+\.\d$/);
      assertMaskInvariant(item);
    }
  });

  it('generates a weekday digit 1–7 when 星期 is studied', () => {
    const studied = new Set([...digitsStudied, '星期']);
    for (let seed = 0; seed < 40; seed++) {
      const item = generateNumberTimeItem({ id: '星期' }, studied, mulberry32(seed));
      expect(item.category).toBe('weekday');
      expect(item.expected).toMatch(/^[1-7]$/);
      assertMaskInvariant(item);
    }
  });

  it('numberTimeReady is false until every core digit 一–十 is studied', () => {
    expect(numberTimeReady(null)).toBe(false);
    expect(numberTimeReady(new Set())).toBe(false);
    // One digit short is still not ready — the generator needs the full set.
    expect(numberTimeReady(new Set(NUMBER_TIME_DIGITS.slice(1)))).toBe(false);
  });

  it('numberTimeReady is true once all ten digits are studied (extras are harmless)', () => {
    expect(numberTimeReady(new Set(NUMBER_TIME_DIGITS))).toBe(true);
    expect(numberTimeReady(new Set([...NUMBER_TIME_DIGITS, '点_oclock', '月']))).toBe(true);
  });

  it('falls back to a plain number when the rich category is not fully studied', () => {
    // Anchor is a time/date/price/weekday word, but the category words are NOT
    // studied (only digits) → safe fallback to a cardinal number.
    for (const id of ['点_oclock', '月', '号_date', '块_mw', '星期']) {
      const item = generateNumberTimeItem({ id }, digitsStudied, mulberry32(7));
      expect(item.category).toBe('number');
      expect(item.expected).toMatch(/^\d+$/);
    }
  });

  // The drill only ever voices characters the learner can read. 两 (2 before a
  // measure word), 零 (leading zero in minutes) and 日 (星期日) are studiable words,
  // but they're NOT category gate-words — so the item builders must avoid them
  // until they're studied, then use them once they are.
  describe('never voices 两 / 零 / 日 before they are studied', () => {
    it('time: no 两 (2 o\'clock) or 零 (leading-zero minutes) until studied', () => {
      // Gate word 点 + enrichments 半/分 studied, but NOT 两 and NOT 零.
      const without = new Set([...NUMBER_TIME_DIGITS, '点_oclock', '半', '分_minute']);
      for (let seed = 0; seed < 250; seed++) {
        const { chineseText } = generateNumberTimeItem({ id: '点_oclock' }, without, mulberry32(seed));
        expect(chineseText.includes('两')).toBe(false);
        expect(chineseText.includes('零')).toBe(false);
      }
      // With 两 + 零 studied, both forms (两点… and …点零X分) reappear.
      const withSpecials = new Set([...without, '两', '零']);
      const texts = Array.from({ length: 250 }, (_, s) =>
        generateNumberTimeItem({ id: '点_oclock' }, withSpecials, mulberry32(s)).chineseText);
      expect(texts.some((t) => t.includes('两'))).toBe(true); // e.g. 两点
      expect(texts.some((t) => t.includes('零'))).toBe(true); // e.g. 十二点零五分
    });

    it('price: no 两 (两块 / 两毛) until studied', () => {
      // Gate 块 + enrichment 毛 studied (零 present, harmless), but NOT 两.
      const without = new Set([...NUMBER_TIME_DIGITS, '零', '块_mw', '毛_mw']);
      for (let seed = 0; seed < 250; seed++) {
        const { chineseText } = generateNumberTimeItem({ id: '块_mw' }, without, mulberry32(seed));
        expect(chineseText.includes('两')).toBe(false);
      }
      const withLiang = new Set([...without, '两']);
      const texts = Array.from({ length: 250 }, (_, s) =>
        generateNumberTimeItem({ id: '块_mw' }, withLiang, mulberry32(s)).chineseText);
      expect(texts.some((t) => t.includes('两'))).toBe(true); // 两块 or 两毛
    });

    it('weekday: no 日 (星期日, day 7) until studied', () => {
      const without = new Set([...NUMBER_TIME_DIGITS, '星期']);
      for (let seed = 0; seed < 250; seed++) {
        const item = generateNumberTimeItem({ id: '星期' }, without, mulberry32(seed));
        expect(item.chineseText.includes('日')).toBe(false);
        expect(item.expected).not.toBe('7');
      }
      const withRi = new Set([...without, '日']);
      const items = Array.from({ length: 250 }, (_, s) =>
        generateNumberTimeItem({ id: '星期' }, withRi, mulberry32(s)));
      expect(items.some((i) => i.chineseText.includes('日'))).toBe(true);
      expect(items.some((i) => i.expected === '7')).toBe(true);
    });
  });

  // ── YEAR / TEMPERATURE / AGE ────────────────────────────────────────────────
  const withYear = new Set([...NUMBER_TIME_DIGITS, '年']); // 一–十 + 年, deliberately NO 零
  const withTemp = new Set([...digitsStudied, '度_degree']);
  const withAge = new Set([...digitsStudied, '岁']);

  describe('year', () => {
    it('reads a 4-digit year digit-by-digit + 年', () => {
      for (let seed = 0; seed < 60; seed++) {
        const item = generateNumberTimeItem({ id: '年' }, withYear, mulberry32(seed));
        expect(item.category).toBe('year');
        expect(item.expected).toMatch(/^\d{4}$/);
        // chineseText is exactly the per-digit reading followed by 年.
        expect(item.chineseText).toBe(`${yearToHanzi(Number(item.expected))}年`);
        expect(item.display).toBe('＿＿＿＿'); // no separator, all four digits masked
        assertMaskInvariant(item);
        // realistic band
        expect(Number(item.expected)).toBeGreaterThanOrEqual(1949);
        expect(Number(item.expected)).toBeLessThanOrEqual(2035);
      }
    });

    it('renders a 零 (0-digit) year only once 零 is studied', () => {
      expect(yearToHanzi(2008)).toBe('二零零八'); // digit-by-digit, 0 → 零
      expect(yearToHanzi(2024)).toBe('二零二四');
      expect(yearToHanzi(1949)).toBe('一九四九');
      // Without 零: no year may contain a 0 digit (so no unread 零 is voiced).
      for (let seed = 0; seed < 250; seed++) {
        const item = generateNumberTimeItem({ id: '年' }, withYear, mulberry32(seed));
        expect(item.expected.includes('0')).toBe(false);
        expect(item.chineseText.includes('零')).toBe(false);
      }
      // With 零 studied, 0-digit years (and thus 零) reappear.
      const withZero = new Set([...withYear, '零']);
      const items = Array.from({ length: 250 }, (_, s) =>
        generateNumberTimeItem({ id: '年' }, withZero, mulberry32(s)));
      expect(items.some((i) => i.expected.includes('0'))).toBe(true);
      expect(items.some((i) => i.chineseText.includes('零'))).toBe(true);
    });
  });

  describe('temperature', () => {
    it('reads a positive temperature as N度', () => {
      for (let seed = 0; seed < 60; seed++) {
        const item = generateNumberTimeItem({ id: '度_degree' }, withTemp, mulberry32(seed));
        expect(item.category).toBe('temperature');
        expect(item.expected).toMatch(/^\d+$/);
        const t = Number(item.expected);
        expect(item.chineseText).toBe(`${t === 2 ? '两' : numberToHanzi(t)}度`);
        expect(item.chineseText.endsWith('度')).toBe(true);
        expect(t).toBeGreaterThanOrEqual(1);
        expect(t).toBeLessThanOrEqual(45);
        assertMaskInvariant(item);
      }
    });

    it('no negatives (零下) until 零下 is studied; then 零下N度 → -N appears', () => {
      // No 零下 → strictly positive, never a leading "-" nor a 零下 utterance.
      for (let seed = 0; seed < 250; seed++) {
        const item = generateNumberTimeItem({ id: '度_degree' }, withTemp, mulberry32(seed));
        expect(item.expected.startsWith('-')).toBe(false);
        expect(item.chineseText.includes('零下')).toBe(false);
      }
      // With 零下 studied, negatives (零下N度 → "-N") show up, and expected never
      // goes negative without a matching 零下 in the utterance.
      const withBelow = new Set([...withTemp, '零下', '两']);
      const items = Array.from({ length: 250 }, (_, s) =>
        generateNumberTimeItem({ id: '度_degree' }, withBelow, mulberry32(s)));
      const negatives = items.filter((i) => i.expected.startsWith('-'));
      expect(negatives.length).toBeGreaterThan(0);
      for (const item of negatives) {
        expect(item.chineseText.startsWith('零下')).toBe(true);
        expect(item.chineseText.endsWith('度')).toBe(true);
        const abs = Number(item.expected.slice(1));
        expect(item.chineseText).toBe(`零下${abs === 2 ? '两' : numberToHanzi(abs)}度`);
        expect(abs).toBeGreaterThanOrEqual(1);
        expect(abs).toBeLessThanOrEqual(20);
        expect(item.display).toBe(item.expected.replace(/[0-9]/g, '＿')); // leading "-" preserved
      }
    });

    it('never voices 两 (两度) until 两 is studied', () => {
      const withBelow = new Set([...withTemp, '零下']); // 零下 present, 两 NOT
      for (let seed = 0; seed < 250; seed++) {
        const item = generateNumberTimeItem({ id: '度_degree' }, withBelow, mulberry32(seed));
        expect(item.chineseText.includes('两')).toBe(false);
        expect(Number(item.expected.replace('-', ''))).not.toBe(2);
      }
      const withLiang = new Set([...withBelow, '两']);
      const texts = Array.from({ length: 250 }, (_, s) =>
        generateNumberTimeItem({ id: '度_degree' }, withLiang, mulberry32(s)).chineseText);
      expect(texts.some((t) => t.includes('两度'))).toBe(true);
    });
  });

  describe('age', () => {
    it('reads an age as N岁', () => {
      for (let seed = 0; seed < 60; seed++) {
        const item = generateNumberTimeItem({ id: '岁' }, withAge, mulberry32(seed));
        expect(item.category).toBe('age');
        expect(item.expected).toMatch(/^\d+$/);
        const a = Number(item.expected);
        expect(item.chineseText).toBe(`${a === 2 ? '两' : numberToHanzi(a)}岁`);
        expect(a).toBeGreaterThanOrEqual(1);
        expect(a).toBeLessThanOrEqual(80);
        assertMaskInvariant(item);
      }
    });

    it('never voices 两 (两岁) until 两 is studied', () => {
      for (let seed = 0; seed < 250; seed++) {
        const item = generateNumberTimeItem({ id: '岁' }, withAge, mulberry32(seed)); // 两 NOT studied
        expect(item.chineseText.includes('两')).toBe(false);
        expect(Number(item.expected)).not.toBe(2);
      }
      const withLiang = new Set([...withAge, '两']);
      const texts = Array.from({ length: 250 }, (_, s) =>
        generateNumberTimeItem({ id: '岁' }, withLiang, mulberry32(s)).chineseText);
      expect(texts.some((t) => t.includes('两岁'))).toBe(true);
    });
  });
});
