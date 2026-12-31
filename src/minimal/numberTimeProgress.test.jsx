/* @vitest-environment jsdom */
// Guard: "Drills ramp difficulty; new learners start at the easiest tier" (AGENTS.md).
// Numbers & time: a fresh learner only hears 0–10; the tier rises only after CORRECT
// answers; and the stored ramp state is additive (never reset / overwritten / thinned).
import './__testReactGlobal.js';
import React, { act } from 'react';
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { generateNumberTimeItem, NUMBER_TIME_DIGITS, NUMBER_TIME_CATEGORY } from '../utils/numberDictation.js';
import {
  NUMBER_TIME_PROGRESS_KEY, PASS_MIN_CORRECT, numberTimeTier, foldAnswer,
  currentNumberTimeTier, recordNumberTimeAnswer, readNumberTimeProgress,
} from './numberTimeProgress.js';
import { mergeSideProgress, collectSideProgress, hydrateSideProgress } from '../utils/progressSideStores.js';
import { getScopedStorageKey } from '../utils/saveLoad.js';

vi.mock('./audio.js', () => ({
  speak: vi.fn(), speakSentence: vi.fn(), speakPhoneticsFoil: vi.fn(), hasPhoneticsFoil: () => false,
}));

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// A veteran vocabulary: every place-value word and every rich anchor studied, so a
// tier-0 learner COULD be served 4-digit numbers / times / years if the ramp leaked.
const ALL_STUDIED = new Set([...NUMBER_TIME_DIGITS, '零', '百', '千', '万', '两', '半', '日', '零下',
  ...Object.keys(NUMBER_TIME_CATEGORY)]);
const ANCHORS = Object.keys(NUMBER_TIME_CATEGORY);
const valueOf = (item) => Number(item.expected);

beforeEach(() => { localStorage.clear(); });

describe('fresh learner starts on the easiest tier', () => {
  it('no stored progress → tier 0', () => {
    expect(readNumberTimeProgress()).toEqual({});
    expect(currentNumberTimeTier(ALL_STUDIED)).toBe(0);
    expect(numberTimeTier(undefined)).toBe(0);
    expect(numberTimeTier(null)).toBe(0);
  });

  it('every item for every anchor is a plain number 0–10 (even with all words studied)', () => {
    for (const id of ANCHORS) {
      for (let seed = 1; seed <= 120; seed++) {
        const item = generateNumberTimeItem({ id }, ALL_STUDIED, mulberry32(seed), { tier: currentNumberTimeTier(ALL_STUDIED) });
        expect(item.category, `${id} seed ${seed}`).toBe('number');
        expect(item.tier).toBe(0);
        expect(valueOf(item)).toBeGreaterThanOrEqual(0);
        expect(valueOf(item)).toBeLessThanOrEqual(10);
        expect(item.expected).toMatch(/^\d+$/); // no separators: no times/dates/prices
      }
    }
  });

  it('0 is only voiced once 零 is studied', () => {
    const noZero = new Set(ALL_STUDIED); noZero.delete('零');
    for (let seed = 1; seed <= 200; seed++) {
      expect(valueOf(generateNumberTimeItem({ id: '三' }, noZero, mulberry32(seed), { tier: 0 }))).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('difficulty only rises after correct answers', () => {
  it('wrong answers never advance the tier, however many', () => {
    let p = {};
    for (let i = 0; i < 100; i++) p = foldAnswer(p, 0, false);
    expect(numberTimeTier(p)).toBe(0);
  });

  it('needs PASS_MIN_CORRECT correct at the current tier, then steps up exactly one tier', () => {
    let p = {};
    for (let i = 0; i < PASS_MIN_CORRECT - 1; i++) { p = foldAnswer(p, 0, true); expect(numberTimeTier(p)).toBe(0); }
    p = foldAnswer(p, 0, true);
    expect(numberTimeTier(p)).toBe(1);
  });

  it('accuracy matters: lots of misses delay the step-up', () => {
    let p = {};
    for (let i = 0; i < 5; i++) p = foldAnswer(p, 0, false);
    for (let i = 0; i < 5; i++) p = foldAnswer(p, 0, true); // 5 correct of 10 = 50%
    expect(numberTimeTier(p)).toBe(0);
    for (let i = 0; i < 30; i++) p = foldAnswer(p, 0, true); // accuracy recovers via correct answers
    expect(numberTimeTier(p)).toBe(1);
  });

  it('a pass is sticky: later misses never demote; only current-tier answers pass a tier', () => {
    let p = {};
    for (let i = 0; i < 5; i++) p = foldAnswer(p, 0, true);
    expect(numberTimeTier(p)).toBe(1);
    for (let i = 0; i < 50; i++) p = foldAnswer(p, 1, false);
    expect(numberTimeTier(p)).toBe(1); // misses never demote
    // easier review items answered correctly don't skip the current tier
    for (let i = 0; i < 50; i++) p = foldAnswer(p, 0, true);
    expect(numberTimeTier(p)).toBe(1);
    // only correct answers at the current tier (with accuracy recovering) pass it
    let q = {};
    for (let i = 0; i < 5; i++) q = foldAnswer(q, 0, true);
    for (let i = 0; i < 5; i++) q = foldAnswer(q, 1, true);
    expect(numberTimeTier(q)).toBe(2);
  });

  it('tier 2 (hundreds) is skipped until 百 is studied, so nobody is stuck', () => {
    const noHundred = new Set(NUMBER_TIME_DIGITS);
    let p = {};
    for (const t of [0, 1]) for (let i = 0; i < 5; i++) p = foldAnswer(p, t, true, (id) => noHundred.has(id));
    expect(numberTimeTier(p, (id) => noHundred.has(id))).toBe(3);
    expect(numberTimeTier(p, (id) => ALL_STUDIED.has(id))).toBe(2);
  });

  it('each tier only serves what it should (never above the tier)', () => {
    const seen = { 1: new Set(), 2: new Set(), 3: new Set() };
    let max1 = 0; let max2 = 0; let hasRich3 = false;
    for (const id of ANCHORS) for (let seed = 1; seed <= 150; seed++) {
      for (const tier of [1, 2, 3]) {
        const it = generateNumberTimeItem({ id }, ALL_STUDIED, mulberry32(seed), { tier });
        seen[tier].add(it.category);
        expect(it.tier).toBeLessThanOrEqual(tier);
        if (tier === 1 && it.category === 'number') max1 = Math.max(max1, valueOf(it));
        if (tier === 2 && it.category === 'number') max2 = Math.max(max2, valueOf(it));
        if (tier === 3 && ['time', 'date', 'year'].includes(it.category)) hasRich3 = true;
      }
    }
    expect([...seen[1]].every((c) => ['number', 'weekday', 'age', 'price'].includes(c))).toBe(true);
    expect(max1).toBeLessThanOrEqual(99);
    expect([...seen[2]].every((c) => ['number', 'weekday', 'age', 'price'].includes(c))).toBe(true);
    expect(max2).toBeGreaterThanOrEqual(100);
    expect(max2).toBeLessThanOrEqual(999);
    expect(hasRich3).toBe(true); // the top tier really does unlock times/dates/years
  });
});

describe('existing progress is preserved', () => {
  const key = () => getScopedStorageKey(NUMBER_TIME_PROGRESS_KEY);

  it('recording reads current data first and only raises it (richer record survives)', () => {
    const rich = { n0: 40, c0: 38, p0: 1, n1: 9, c1: 7, extra: 3 };
    localStorage.setItem(key(), JSON.stringify(rich));
    expect(recordNumberTimeAnswer(1, false, ALL_STUDIED)).toBe(true);
    const after = JSON.parse(localStorage.getItem(key()));
    expect(after).toMatchObject({ n0: 40, c0: 38, p0: 1, c1: 7, extra: 3, n1: 10 });
    for (const [k, v] of Object.entries(rich)) expect(after[k]).toBeGreaterThanOrEqual(v);
  });

  it('never overwrites a value it cannot parse', () => {
    localStorage.setItem(key(), '{not json');
    expect(recordNumberTimeAnswer(0, true, ALL_STUDIED)).toBe(false);
    expect(localStorage.getItem(key())).toBe('{not json');
  });

  it('does not touch the SRS save or any other stored key', () => {
    const save = JSON.stringify({ srsMap: { 一: { reps: 9 } }, stats: { xp: 5 } });
    localStorage.setItem('hanziSamurai_save_guest', save);
    localStorage.setItem('hanziSamurai_daily_words', '{"date":"2026-01-01","count":4}');
    const before = { ...localStorage };
    recordNumberTimeAnswer(0, true, ALL_STUDIED);
    for (const [k, v] of Object.entries(before)) expect(localStorage.getItem(k), k).toBe(v);
  });

  it('merges by per-key max across devices (a thinner record never wins) and round-trips collect/hydrate', () => {
    const local = { numberTime: { n0: 12, c0: 10, p0: 1 } };
    const cloud = { numberTime: { n0: 30, c0: 20, n1: 3 } };
    expect(mergeSideProgress(local, cloud).numberTime).toEqual({ n0: 30, c0: 20, p0: 1, n1: 3 });
    expect(mergeSideProgress({}, cloud).numberTime).toEqual(cloud.numberTime);

    localStorage.setItem(key(), JSON.stringify({ n0: 12, c0: 10, p0: 1 }));
    expect(collectSideProgress().numberTime).toEqual({ n0: 12, c0: 10, p0: 1 });
    hydrateSideProgress({ numberTime: { n0: 30, c0: 20, n1: 3 } }); // merges with local, never replaces
    expect(JSON.parse(localStorage.getItem(key()))).toEqual({ n0: 30, c0: 20, p0: 1, n1: 3 });
    hydrateSideProgress({ numberTime: { n0: 1 } }); // a thinner cloud copy cannot shrink local
    expect(JSON.parse(localStorage.getItem(key())).n0).toBe(30);
  });
});

describe('NumberTimeCard (the single entry point for Focus, Smart Mix and endless)', () => {
  it('Study renders the card from one place and nothing else generates items', () => {
    const study = fs.readFileSync('src/minimal/Study.jsx', 'utf8');
    expect(study.match(/<NumberTimeCard/g)).toHaveLength(1);
    expect(study).not.toMatch(/generateNumberTimeItem/);
    const cards = fs.readFileSync('src/minimal/drillCards.jsx', 'utf8');
    expect(cards.match(/generateNumberTimeItem\(/g)).toHaveLength(1);
    expect(cards).toMatch(/tier: currentNumberTimeTier\(studiedIds\)/);
  });

  let container; let root;
  beforeEach(() => { container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container); });
  afterEach(() => { act(() => root.unmount()); container.remove(); vi.restoreAllMocks(); });

  it('a fresh learner is shown a 0–10 answer mask, and answering writes the ramp counters', async () => {
    const { NumberTimeCard } = await import('./drillCards.jsx');
    const onDone = vi.fn();
    for (const id of ['点_oclock', '月', '年', '块_mw', '百']) {
      act(() => root.render(<NumberTimeCard key={id} word={{ id, hanzi: id }} studiedIds={ALL_STUDIED} onDone={onDone} />));
      const mask = container.querySelector('.mn-mono')?.textContent || '';
      expect(mask, `${id} mask`).toMatch(/^＿{1,2}$/); // 1–2 digits, no ":" "/" "." separators
    }
    expect(localStorage.getItem(getScopedStorageKey(NUMBER_TIME_PROGRESS_KEY))).toBeNull(); // nothing written until an answer
    // Answer (wrongly) via the keypad: a counter appears, the tier does not move.
    act(() => root.render(<NumberTimeCard key="x" word={{ id: '三', hanzi: '三' }} studiedIds={ALL_STUDIED} onDone={onDone} />));
    const keys = [...container.querySelectorAll('[data-numtime-keypad] button')];
    const digit = keys.find((b) => b.textContent === '9');
    act(() => digit.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    // A 1-digit mask auto-grades on the digit; longer masks need Check.
    const check = [...container.querySelectorAll('button')].find((b) => /^Check$/.test(b.textContent.trim()));
    if (check) act(() => check.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    const stored = JSON.parse(localStorage.getItem(getScopedStorageKey(NUMBER_TIME_PROGRESS_KEY)));
    expect(stored.n0 + (stored.n1 || 0)).toBe(1);
    expect(currentNumberTimeTier(ALL_STUDIED)).toBe(0);
  });
});
