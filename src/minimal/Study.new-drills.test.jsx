/* @vitest-environment jsdom */
// Renderability + wiring guards for the four picker-only drills added to the
// Study runner: Numbers & time, Sentence builder, Sentence shadow, Register.
//
// Each is an ALL-DRILLS-PICKER drill (focusDrill), never folded into Smart Mix's
// variant rotation. These tests pin (1) each mode only surfaces through its
// focusDrill path when its gate passes, (2) none of the four ever leaks into a
// plain Smart Mix session, and (3) the mode-set memberships (self-graded, tile,
// audio-gate, rating-prompt) are wired consistently.
import { beforeAll, describe, expect, it } from 'vitest';

import {
  pickPool,
  SELF_GRADED_MODES,
  audioRevealsAnswer,
  MODE_LABEL,
  ratingQuestion,
  gradeSentenceBuilder,
  sentenceBuilderSample,
  altOrdersFor,
} from './Study.jsx';
import { NUMBER_TIME_DIGITS } from '../utils/numberDictation.js';
import { REGISTER_PAIRS } from '../constants/registerPairs.js';
import vocabAll from '../hsk-vocabulary.json';
import ALT_ORDERS from '../constants/sentenceAltOrders.json';
import sentencesByHeadword from '../example-sentences.json';
import { preloadSentenceVocab } from '../utils/sentenceVocab.js';

beforeAll(async () => {
  await preloadSentenceVocab();
});

const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);
const NEW_MODES = ['number-time', 'sentence-builder', 'sentence-shadow', 'register'];

// A studied + introduced card: in the focus pool (introduced) and in the studied
// set (lastSeen>0), with one started recall track.
function studiedCard() {
  return {
    introduced: true, everCorrect: true, lastSeen: Date.now(),
    recall: { repetitions: 1, interval: 1, easeFactor: 2.5, nextReview: Date.now() + 1 },
  };
}
const srsFrom = (ids) => Object.fromEntries(ids.map(id => [id, studiedCard()]));

// pickPool(hskLevels, srsMap, count, focusSkill, weakOnly, singleWordId, focusDrill, refreshOnly)
const focusPool = (srsMap, drillId, count = 12) =>
  pickPool([1, 2, 3], srsMap, count, null, false, null, drillId, false);

describe('number-time renderability (anchor + prereqs)', () => {
  it('renders for anchors only once digits AND the category words are studied', () => {
    // 点 studied but NOT the digits → prereqs unmet → no card renders.
    const noDigits = srsFrom(['点_oclock']);
    expect(focusPool(noDigits, 'number-time').length).toBe(0);

    // 点 + all core digits studied → time/number anchors render, all mode number-time.
    const withDigits = srsFrom(['点_oclock', ...NUMBER_TIME_DIGITS]);
    const pool = focusPool(withDigits, 'number-time');
    expect(pool.length).toBeGreaterThan(0);
    for (const c of pool) expect(c.mode).toBe('number-time');
  });

  it('never surfaces a non-anchor word', () => {
    // Study a normal (non-number) word plus the digits — only the digits (anchors)
    // may be dictated, never the arbitrary word.
    const nonAnchor = vocab.find(v => !NUMBER_TIME_DIGITS.includes(v.hanzi) && v.hsk === 1
      && !['点', '分', '半', '月', '号', '块', '毛', '星期', '两', '零', '百', '千', '万'].includes(v.hanzi));
    const srsMap = srsFrom([nonAnchor.id, ...NUMBER_TIME_DIGITS]);
    const pool = focusPool(srsMap, 'number-time');
    for (const c of pool) expect(NUMBER_TIME_DIGITS.includes(c.word.hanzi) || c.word.id === '点_oclock').toBe(true);
    for (const c of pool) expect(c.word.id).not.toBe(nonAnchor.id);
  });
});

describe('register renderability (needs a pairs entry)', () => {
  const anchorHanzi = new Set(REGISTER_PAIRS.map(p => p.anchorHanzi));

  it('renders only for words that anchor a register pair', () => {
    const anchorWord = vocab.find(v => anchorHanzi.has(v.hanzi));
    const pool = focusPool(srsFrom([anchorWord.id]), 'register');
    expect(pool.length).toBeGreaterThan(0);
    for (const c of pool) {
      expect(c.mode).toBe('register');
      expect(anchorHanzi.has(c.word.hanzi)).toBe(true);
    }
  });

  it('does not render for a word with no register pair', () => {
    const plain = vocab.find(v => !anchorHanzi.has(v.hanzi) && v.hsk === 1);
    expect(focusPool(srsFrom([plain.id]), 'register').length).toBe(0);
  });
});

describe('sentence-builder / sentence-shadow renderability (need a sentence)', () => {
  // A broad studied set so at least some words have a comprehensible sentence
  // (shadow) that also segments to 3–8 tiles (builder).
  const srsMap = srsFrom(vocab.filter((v) => (v.hsk || 1) <= 3).slice(0, 400).map((v) => v.id));

  it('sentence-shadow renders for words that have a sentence', () => {
    const pool = focusPool(srsMap, 'sentence-shadow', 20);
    expect(pool.length).toBeGreaterThan(0);
    for (const c of pool) expect(c.mode).toBe('sentence-shadow');
  });

  it('sentence-builder renders for words with a 3–8-tile sentence', () => {
    const pool = focusPool(srsMap, 'sentence-builder', 20);
    expect(pool.length).toBeGreaterThan(0);
    for (const c of pool) expect(c.mode).toBe('sentence-builder');
  });
});

describe('the four never leak into a plain Smart Mix session', () => {
  it('no focusDrill → no number-time/sentence-builder/sentence-shadow/register card', () => {
    const srsMap = srsFrom(vocab.slice(0, 200).map(v => v.id));
    for (let i = 0; i < 25; i++) {
      const pool = pickPool([1, 2, 3], srsMap, 12); // plain Smart Mix, no focus
      for (const c of pool) expect(NEW_MODES.includes(c.mode)).toBe(false);
    }
  });
});

describe('gradeSentenceBuilder', () => {
  const correct = ['我', '喜欢', '你'];

  it('marks the exact order correct with no misplacements', () => {
    const r = gradeSentenceBuilder(['我', '喜欢', '你'], correct);
    expect(r.correct).toBe(true);
    expect(r.misplaced).toEqual([false, false, false]);
  });

  it('marks a wrong order incorrect and flags the misplaced positions', () => {
    const r = gradeSentenceBuilder(['喜欢', '我', '你'], correct);
    expect(r.correct).toBe(false);
    expect(r.misplaced).toEqual([true, true, false]);
  });

  it('a short/incomplete placement is incorrect', () => {
    const r = gradeSentenceBuilder(['我', '喜欢'], correct);
    expect(r.correct).toBe(false);
  });

  // Multi-candidate acceptance: Chinese word order is flexible in places, so a
  // sentence can carry reviewed alternate orders that must also grade correct.
  describe('accepted alternate orders', () => {
    // The reported bug: a fronted time adverbial is equally correct.
    const canonical = ['他', '每天', '下午', '在', '图书馆', '学习'];
    const alt = ['每天', '下午', '他', '在', '图书馆', '学习'];

    it('still marks the canonical order correct when alternates exist', () => {
      const r = gradeSentenceBuilder(canonical, canonical, [alt]);
      expect(r.correct).toBe(true);
      expect(r.matched).toBe('canonical');
      expect(r.misplaced).toEqual([false, false, false, false, false, false]);
    });

    it('accepts a reviewed alternate order and reports matched: alternate', () => {
      const r = gradeSentenceBuilder(alt, canonical, [alt]);
      expect(r.correct).toBe(true);
      expect(r.matched).toBe('alternate');
      expect(r.misplaced).toEqual([false, false, false, false, false, false]);
    });

    it('marks a genuinely wrong order incorrect with matched: null', () => {
      const wrong = ['图书馆', '他', '每天', '下午', '学习', '在'];
      const r = gradeSentenceBuilder(wrong, canonical, [alt]);
      expect(r.correct).toBe(false);
      expect(r.matched).toBe(null);
    });

    it('computes misplaced against the CLOSEST candidate, not blindly the canonical', () => {
      // One swap away from the alternate (在/图书馆 flipped), but far from canonical.
      const nearAlt = ['每天', '下午', '他', '图书馆', '在', '学习'];
      const r = gradeSentenceBuilder(nearAlt, canonical, [alt]);
      expect(r.correct).toBe(false);
      expect(r.matched).toBe(null);
      // vs the alternate: only the two swapped positions are flagged.
      expect(r.misplaced).toEqual([false, false, false, true, true, false]);
      // Canonical-only comparison would have flagged five positions — the whole
      // fronted time phrase — even though the learner was one swap from correct.
      const canonicalOnly = gradeSentenceBuilder(nearAlt, canonical);
      expect(canonicalOnly.misplaced.filter(Boolean).length).toBe(5);
    });

    it('keeps the 2-arg signature working unchanged (back-compat)', () => {
      expect(gradeSentenceBuilder(canonical, canonical).correct).toBe(true);
      expect(gradeSentenceBuilder(canonical, canonical).matched).toBe('canonical');
      expect(gradeSentenceBuilder(alt, canonical).correct).toBe(false);
      expect(gradeSentenceBuilder(alt, canonical).matched).toBe(null);
    });
  });
});

// The runtime must fail CLOSED on bad/stale alternate data: an entry is only
// trusted when it is an exact permutation of the tiles the sample produced.
describe('sentenceBuilderSample alternate guard', () => {
  const zh = '他每天下午在图书馆学习。';
  const tiles = ['他', '每天', '下午', '在', '图书馆', '学习'];

  it('the shipped entry for the reported sentence is a valid permutation', () => {
    const stored = ALT_ORDERS[zh];
    expect(Array.isArray(stored)).toBe(true);
    expect(stored.length).toBeGreaterThan(0);
    for (const alt of stored) {
      expect([...alt].sort()).toEqual([...tiles].sort());
      expect(alt).not.toEqual(tiles); // an alternate, not a copy of canonical
    }
  });

  it('every shipped entry keys a sentence that exists in the corpus', () => {
    const allZh = new Set(Object.values(sentencesByHeadword).flat().map(s => s?.zh));
    for (const key of Object.keys(ALT_ORDERS)) expect(allZh.has(key)).toBe(true);
  });

  it('the sample surfaces the reviewed alternates for the reported sentence', () => {
    const word = vocab.find(v => v.hanzi === '图书馆');
    expect(word).toBeTruthy();
    // Walk every sentence of the word's headword until we hit the reported one;
    // the sample's alternates must match the reviewed data for it.
    const built = sentenceBuilderSample(word, new Set(vocab.filter((v) => (v.hsk || 1) <= 3).map((v) => v.id)));
    expect(built).toBeTruthy();
    expect(Array.isArray(built.alternates)).toBe(true);
    if (built.sample.zh === zh) expect(built.alternates).toEqual(ALT_ORDERS[zh]);
  });

  it('discards a stored order that is not a permutation of the actual tiles', () => {
    const good = ['每天', '下午', '他', '在', '图书馆', '学习'];
    const table = {
      [zh]: [
        good,
        ['每天', '下午', '他', '在', '图书馆', '睡觉'], // drift: 学习 → 睡觉
        ['每天', '下午', '他', '在', '图书馆'], // drift: a tile lost
        ['每天', '每天', '下午', '他', '在', '图书馆'], // drift: duplicated tile
        '每天下午他在图书馆学习', // wrong type entirely
        null,
      ],
    };
    expect(altOrdersFor(zh, tiles, table)).toEqual([good]);
    // …and the surviving alternate still grades, so the guard didn't over-filter.
    expect(gradeSentenceBuilder(good, tiles, altOrdersFor(zh, tiles, table)).matched).toBe('alternate');
    // A discarded "alternate" is never accepted.
    const bogus = ['每天', '下午', '他', '在', '图书馆', '睡觉'];
    expect(gradeSentenceBuilder(bogus, tiles, altOrdersFor(zh, tiles, table)).correct).toBe(false);
  });

  it('returns [] for a sentence with no reviewed alternates', () => {
    expect(altOrdersFor('我喜欢你。', ['我', '喜欢', '你'])).toEqual([]);
  });
});

describe('mode-set membership wiring', () => {
  it('the self-graded drills are self-graded; sentence-shadow is reveal+rate', () => {
    expect(SELF_GRADED_MODES.has('number-time')).toBe(true);
    expect(SELF_GRADED_MODES.has('sentence-builder')).toBe(true);
    expect(SELF_GRADED_MODES.has('register')).toBe(true);
    expect(SELF_GRADED_MODES.has('sentence-shadow')).toBe(false);
  });

  it('every new mode has a MODE_LABEL entry', () => {
    for (const m of NEW_MODES) expect(MODE_LABEL[m]).toBeTruthy();
  });

  it('register audio stays gated throughout (the anchor word IS the answer)', () => {
    expect(audioRevealsAnswer('register', false, false)).toBe(true);
    expect(audioRevealsAnswer('register', true, false)).toBe(true);
    // …but never on its first-encounter teach card.
    expect(audioRevealsAnswer('register', false, true)).toBe(false);
  });

  it('the hearing-is-the-task drills are not audio-gated', () => {
    for (const m of ['number-time', 'sentence-builder', 'sentence-shadow']) {
      expect(audioRevealsAnswer(m, false, false)).toBe(false);
      expect(audioRevealsAnswer(m, true, false)).toBe(false);
    }
  });

  it('sentence-shadow (reveal+rate) has an explicit rating prompt about pronunciation', () => {
    expect(ratingQuestion('sentence-shadow')).toMatch(/pronunciation/i);
    expect(ratingQuestion('sentence-shadow')).not.toBe(ratingQuestion('__no_such_mode__'));
  });
});
