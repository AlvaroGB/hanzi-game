import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cardinalToHanzi, numberToSpoken, yearToHanzi, timeToHanzi, dateToHanzi, priceToHanzi,
  ageToHanzi, temperatureToHanzi, weekdayToHanzi, piecesForText,
} from './numberAudio.js';
import { NUMBER_PIECES, NUMBER_PIECE_IDS } from '../constants/numberPieces.js';

const ids = (hanzi) => piecesForText(hanzi);

describe('一 sandhi (piecesForText)', () => {
  it('yī in numerals, dates, clock, final position', () => {
    expect(ids('十一')).toEqual(['十', '一']);
    expect(ids('二十一')).toEqual(['二', '十', '一']);
    expect(ids('一百')).toEqual(['一', '百']);
    expect(ids('一九四九年')).toEqual(['一', '九', '四', '九', '年']);
    expect(ids('二零一九年')).toEqual(['二', '零', '一', '九', '年']);
    expect(ids('一月一号')).toEqual(['一', '月', '一', '号']);
    expect(ids('一点')).toEqual(['一', '点']);
    expect(ids('三点一分')).toEqual(['三', '点', '一', '分']);
    expect(ids('一')).toEqual(['一']);
  });
  it('yí before a 4th-tone measure', () => {
    expect(ids('一块')).toEqual(['yi2', '块']);
    expect(ids('一岁')).toEqual(['yi2', '岁']);
    expect(ids('一度')).toEqual(['yi2', '度']);
    expect(ids('三点一刻')).toEqual(['三', '点', 'yi2', '刻']);
    expect(ids('五块一毛')).toEqual(['五', '块', 'yi4', '毛']);
  });
  it('yì before 1st/2nd/3rd tone', () => {
    expect(ids('一年')).toEqual(['yi4', '年']);
    expect(ids('一毛')).toEqual(['yi4', '毛']);
    expect(ids('十块一毛')).toEqual(['十', '块', 'yi4', '毛']);
    expect(ids('零下一度')).toEqual(['零下', 'yi2', '度']);
  });
  it('uses the whole-clip weekday for 星期一', () => {
    expect(ids('星期一')).toEqual(['星期一']);
  });
});

describe('二/两 selection', () => {
  it('二 for plain counting, two-digit, ones place', () => {
    expect(cardinalToHanzi(2)).toBe('二');
    expect(cardinalToHanzi(12)).toBe('十二');
    expect(cardinalToHanzi(22)).toBe('二十二');
    expect(cardinalToHanzi(102)).toBe('一百零二');
    expect(cardinalToHanzi(120000)).toBe('十二万');
  });
  it('两 before 百/千/万 groups', () => {
    expect(cardinalToHanzi(200)).toBe('两百');
    expect(cardinalToHanzi(2000)).toBe('两千');
    expect(cardinalToHanzi(20000)).toBe('两万');
    expect(cardinalToHanzi(12000)).toBe('一万两千');
    expect(cardinalToHanzi(3200)).toBe('三千两百');
    expect(cardinalToHanzi(2200000)).toBe('两百二十万');
  });
  it('两 for a quantity of 2 before a measure', () => {
    expect(cardinalToHanzi(2, { quantity: true })).toBe('两');
    expect(cardinalToHanzi(12, { quantity: true })).toBe('十二');
  });
  it('text keeps the written 二/两 faithfully', () => {
    expect(ids('两点')).toEqual(['两', '点']);
    expect(ids('二十')).toEqual(['二', '十']);
  });
});

describe('spoken-form builders', () => {
  it('numbers', () => {
    expect(numberToSpoken(0)).toBe('零');
    expect(numberToSpoken(15)).toBe('十五');
    expect(numberToSpoken(305)).toBe('三百零五');
    expect(numberToSpoken(10050)).toBe('一万零五十');
    expect(numberToSpoken(-7)).toBe('负七');
    expect(numberToSpoken('3.14')).toBe('三点一四');
    expect(numberToSpoken('abc')).toBe('');
  });
  it('times', () => {
    expect(timeToHanzi(3, 0)).toBe('三点');
    expect(timeToHanzi(2, 0)).toBe('两点');
    expect(timeToHanzi(12, 0)).toBe('十二点');
    expect(timeToHanzi(3, 30)).toBe('三点半');
    expect(timeToHanzi(12, 5)).toBe('十二点零五分');
    expect(timeToHanzi(2, 20)).toBe('两点二十分');
    expect(timeToHanzi(3, 15, { quarters: true })).toBe('三点一刻');
    expect(timeToHanzi(3, 45, { quarters: true })).toBe('三点三刻');
    expect(timeToHanzi(3, 0, { sharp: true })).toBe('三点整');
  });
  it('dates', () => {
    expect(dateToHanzi({ month: 6, day: 9 })).toBe('六月九号');
    expect(dateToHanzi({ month: 2, day: 2 })).toBe('二月二号');
    expect(dateToHanzi({ year: 2024, month: 12, day: 25 })).toBe('二零二四年十二月二十五号');
  });
  it('prices', () => {
    expect(priceToHanzi(12.5)).toBe('十二块五毛');
    expect(priceToHanzi(2)).toBe('两块');
    expect(priceToHanzi(200)).toBe('两百块');
    expect(priceToHanzi(0.5)).toBe('五毛');
    expect(priceToHanzi(2.2)).toBe('两块两毛');
    expect(priceToHanzi(5.05)).toBe('五块零五分');
    expect(priceToHanzi(0)).toBe('零块');
    expect(priceToHanzi(-1)).toBe('');
  });
  it('ages', () => {
    expect(ageToHanzi(2)).toBe('两岁');
    expect(ageToHanzi(22)).toBe('二十二岁');
    expect(ageToHanzi(1)).toBe('一岁');
  });
  it('temperatures', () => {
    expect(temperatureToHanzi(25)).toBe('二十五度');
    expect(temperatureToHanzi(2)).toBe('两度');
    expect(temperatureToHanzi(-5)).toBe('零下五度');
    expect(temperatureToHanzi(36.5)).toBe('三十六点五度');
  });
  it('years read digit by digit, never 两', () => {
    expect(yearToHanzi(2024)).toBe('二零二四年');
    expect(yearToHanzi(1999)).toBe('一九九九年');
  });
  it('weekdays', () => {
    expect(weekdayToHanzi(1)).toBe('星期一');
    expect(weekdayToHanzi(2)).toBe('星期二');
    expect(weekdayToHanzi(7)).toBe('星期日');
    expect(weekdayToHanzi(7, { tian: true })).toBe('星期天');
    expect(weekdayToHanzi(9)).toBe('');
  });
});

describe('builders → pieces end to end', () => {
  it('every built form resolves to known clips', () => {
    const forms = [
      numberToSpoken(98765432), timeToHanzi(2, 5), dateToHanzi({ year: 2025, month: 1, day: 1 }),
      priceToHanzi(1.1), ageToHanzi(1), temperatureToHanzi(-1), yearToHanzi(2001), weekdayToHanzi(7, { tian: true }),
    ];
    for (const f of forms) {
      const p = piecesForText(f);
      expect(p, f).not.toBeNull();
      p.forEach((id) => expect(NUMBER_PIECE_IDS).toContain(id));
    }
  });
  it('一块一毛 → yí kuài yì máo; 一月一号 stays yī', () => {
    expect(piecesForText(priceToHanzi(1.1))).toEqual(['yi2', '块', 'yi4', '毛']);
    expect(piecesForText(dateToHanzi({ month: 1, day: 1 }))).toEqual(['一', '月', '一', '号']);
  });
  it('rejects non-number text and empty input', () => {
    expect(piecesForText('我有三个')).toBeNull();
    expect(piecesForText('')).toBeNull();
    expect(piecesForText('，。')).toBeNull();
  });
  it('ignores punctuation', () => {
    expect(piecesForText('三点半。')).toEqual(['三', '点', '半']);
  });
  it('inventory covers the required pieces', () => {
    for (const c of '零一二三四五六七八九十百千万两点分半月号块毛岁度年') expect(NUMBER_PIECES[c]).toBe(c);
    expect(NUMBER_PIECES.yi2).toBe('yí');
    expect(NUMBER_PIECES.yi4).toBe('yì');
    expect(NUMBER_PIECES['零下']).toBe('零下');
    expect(NUMBER_PIECES['星期日']).toBe('星期日');
    expect(NUMBER_PIECES['星期天']).toBe('星期天');
    expect(NUMBER_PIECE_IDS.length).toBeGreaterThanOrEqual(40);
  });
});

describe('composeNumberSentence (Web Audio)', () => {
  let starts; let ctx;
  beforeEach(() => {
    starts = [];
    const manifest = { pieces: Object.fromEntries(NUMBER_PIECE_IDS.map((i) => [i, `numbers/${i}.mp3`])) };
    globalThis.fetch = vi.fn(async (url) => {
      if (url === '/audio/numbers-manifest.json') return { ok: true, json: async () => manifest };
      return { ok: true, arrayBuffer: async () => ({ url }) };
    });
    ctx = {
      state: 'running', currentTime: 10, destination: {},
      resume: vi.fn(async () => { ctx.state = 'running'; }),
      createGain: () => ({ gain: { value: 1 }, connect: vi.fn() }),
      decodeAudioData: vi.fn(async () => ({ duration: 0.4 })),
      createBufferSource: () => {
        const s = { playbackRate: { value: 1 }, connect: vi.fn(), stop: vi.fn(), onended: null };
        s.start = vi.fn((t) => { starts.push({ t, rate: s.playbackRate.value, buf: s.buffer }); });
        return s;
      },
    };
    globalThis.AudioContext = function AC() { return ctx; };
    vi.resetModules();
  });
  afterEach(() => { delete globalThis.AudioContext; delete globalThis.fetch; });

  const fresh = async () => (await import('./numberAudio.js')).composeNumberSentence;

  it('declines non-number text without touching the network', async () => {
    const compose = await fresh();
    expect(await compose('你好')).toBe(false);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('schedules pieces back-to-back with no gaps', async () => {
    const compose = await fresh();
    expect(await compose('三点半')).toBe(true);
    expect(starts).toHaveLength(3);
    expect(starts[0].t).toBeCloseTo(10.03, 5);
    expect(starts[1].t - starts[0].t).toBeCloseTo(0.4, 5);
    expect(starts[2].t - starts[1].t).toBeCloseTo(0.4, 5);
  });

  it('slow playback: rate 0.75 stretches spacing and sets playbackRate', async () => {
    const compose = await fresh();
    await compose('三点半', { rate: 0.75 });
    expect(starts.every((s) => s.rate === 0.75)).toBe(true);
    expect(starts[1].t - starts[0].t).toBeCloseTo(0.4 / 0.75, 5);
  });

  it('decodes each distinct piece once and applies sandhi clips', async () => {
    const compose = await fresh();
    await compose('一块一毛');
    const urls = globalThis.fetch.mock.calls.map((c) => c[0]);
    expect(urls).toContain('/audio/numbers/yi2.mp3');
    expect(urls).toContain('/audio/numbers/yi4.mp3');
    expect(ctx.decodeAudioData).toHaveBeenCalledTimes(4);
    // second call reuses the buffer cache
    await compose('一块一毛');
    expect(ctx.decodeAudioData).toHaveBeenCalledTimes(4);
  });

  it('encodes Chinese filenames in URLs', async () => {
    const compose = await fresh();
    await compose('星期三');
    const url = globalThis.fetch.mock.calls.map((c) => c[0]).find((u) => u.includes('numbers/%'));
    expect(url).toBe(`/audio/${encodeURI('numbers/星期三.mp3')}`);
  });

  it('wait resolves after the last piece ends', async () => {
    const compose = await fresh();
    let created;
    const orig = ctx.createBufferSource;
    const all = [];
    ctx.createBufferSource = () => { created = orig(); all.push(created); return created; };
    let done = false;
    const p = compose('三点', { wait: true }).then((r) => { done = true; return r; });
    await new Promise((r) => setTimeout(r, 10));
    expect(done).toBe(false);
    all[all.length - 1].onended();
    expect(await p).toBe(true);
  });

  it('returns false (chain continues) when a clip is missing or decoding fails', async () => {
    const compose = await fresh();
    ctx.decodeAudioData = vi.fn(async () => { throw new Error('bad'); });
    expect(await compose('三点半')).toBe(false);
    expect(starts).toHaveLength(0);
  });

  it('returns false when the context cannot run or no Web Audio exists', async () => {
    let compose = await fresh();
    ctx.state = 'suspended';
    ctx.resume = vi.fn(async () => {});
    expect(await compose('三点')).toBe(false);
    delete globalThis.AudioContext;
    vi.resetModules();
    compose = await fresh();
    expect(await compose('三点')).toBe(false);
  });

  it('reports handled but silent when superseded mid-load', async () => {
    const compose = await fresh();
    expect(await compose('三点', { isStale: () => true })).toBe(true);
    expect(starts).toHaveLength(0);
  });

  it('exposes an audio-like handle (pause stops sources, fires pause)', async () => {
    const compose = await fresh();
    let handle;
    await compose('三点', { onHandle: (h) => { handle = h; } });
    const fn = vi.fn();
    handle.addEventListener('pause', fn);
    handle.volume = 0.5;
    expect(handle.volume).toBe(0.5);
    handle.pause();
    expect(handle.paused).toBe(true);
    expect(fn).toHaveBeenCalled();
  });
});
