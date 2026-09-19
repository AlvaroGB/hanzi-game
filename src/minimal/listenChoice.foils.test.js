// Regression tests for the "Which word" listening-discrimination drill's foil
// selection (soundAlikeFoils in Study.jsx).
//
// The bug these guard against: foils were selected by toneless-base edit
// distance <= 2, which admitted distance 0 — words whose toneless pinyin is
// IDENTICAL to the answer and differ ONLY by tone (马 mǎ vs 吗 ma, 门 mén vs
// 们 men, 那些 nàxiē vs 哪些 nǎxiē). The drill plays one isolated word with no
// reference to judge tone against, so a tone-only foil makes the item literally
// unsolvable. Foils must now differ SEGMENTALLY (base edit distance 1–2), and
// the final alternatives must be unique by displayed hanzi.

import { describe, it, expect } from 'vitest';
import vocabAll from '../hsk-vocabulary.json';
import { stripTones } from './pinyinTone.js';
import { soundAlikeFoils } from './Study.jsx';

// Mirror how Study.jsx scopes its vocab and how it computes the toneless base.
const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);
const base = w => stripTones(w.pinyin || '').replace(/[^a-zü]/g, '');
const byId = id => vocab.find(v => v.id === id);

describe('soundAlikeFoils — tone-only twins are excluded', () => {
  // Confirm the real tone-only pairs the bug report cited actually exist here,
  // so the assertions below are meaningful and not vacuously passing.
  it('the cited tone-only pairs exist in the vocab and share a toneless base', () => {
    const pairs = [['马', '吗'], ['门', '们']];
    for (const [a, b] of pairs) {
      const wa = byId(a), wb = byId(b);
      expect(wa, `missing vocab entry ${a}`).toBeTruthy();
      expect(wb, `missing vocab entry ${b}`).toBeTruthy();
      expect(base(wa)).toBe(base(wb)); // tone-only twins
    }
  });

  it('never offers a tone-only twin as a foil (马 must not surface 吗)', () => {
    const foils = soundAlikeFoils(byId('马'));
    expect(foils.some(f => f.id === '吗')).toBe(false);
  });

  it('never offers a tone-only twin as a foil (门 must not surface 们)', () => {
    const foils = soundAlikeFoils(byId('门'));
    expect(foils.some(f => f.id === '们')).toBe(false);
  });

  it('every returned foil differs segmentally from the target (broad sample)', () => {
    // soundAlikeFoils scans the whole vocab, so an exhaustive n^2 sweep is slow;
    // a spread sample plus the two explicit pairs above covers the invariant.
    // The two tone-only twins are near-guaranteed to appear as foils for their
    // partners if the predicate ever admits d === 0, so the sample is a safety
    // net over the general case rather than the primary guard.
    const sample = vocab.filter((_, i) => i % 11 === 0); // ~230 words, spread out
    for (const w of sample) {
      const target = base(w);
      for (const f of soundAlikeFoils(w)) {
        expect(
          base(f),
          `foil ${f.id} (${f.pinyin}) is a tone-only twin of ${w.id} (${w.pinyin})`,
        ).not.toBe(target);
      }
    }
  });
});

describe('soundAlikeFoils — displayed hanzi are unique', () => {
  it('never returns a foil with the same hanzi as the target', () => {
    const word = byId('想_think');
    const twin = byId('想_miss');
    expect(word, 'missing 想_think fixture').toBeTruthy();
    expect(twin, 'missing 想_miss fixture').toBeTruthy();
    expect(word.hanzi).toBe(twin.hanzi);

    const foils = soundAlikeFoils(word);
    expect(foils.some(f => f.id === twin.id)).toBe(false);
    expect(foils.some(f => f.hanzi === word.hanzi)).toBe(false);
  });

  it('never repeats a hanzi form among returned foils', () => {
    for (const w of vocab) {
      const seen = new Set([w.hanzi]);
      for (const f of soundAlikeFoils(w)) {
        expect(seen.has(f.hanzi), `${w.id} received duplicate option ${f.hanzi}`).toBe(false);
        seen.add(f.hanzi);
      }
    }
  }, 30_000);
});

describe('soundAlikeFoils — the drill still has material to work with', () => {
  it('at least one representative word still yields >= 2 foils', () => {
    // Otherwise the fix would have starved the drill out of existence. The card
    // (ListenChoiceCard) needs >= 2 foils to render, so at least some words must
    // still clear that bar. Early-exit on the first qualifying word.
    let found = false;
    for (const w of vocab) {
      if (soundAlikeFoils(w).length >= 2) { found = true; break; }
    }
    expect(found).toBe(true);
  });
});
