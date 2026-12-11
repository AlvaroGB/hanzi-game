// Quick checks after teaching (task: the first session used to never test).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { insertMeetChecks, meetCheckChunks, meetCheckOptions, gradeWritesSrs, withMeetChecks, MEET_CHECK_MODE } from './meetCheck.js';
import { pickPool, canRenderStudyMode, modeToSkill } from './Study.jsx';
import { isAmbiguousMeaningFoil } from './meaningFoils.js';
import { preloadSentenceVocab } from '../utils/sentenceVocab.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

const w = (id) => ({ id, hanzi: id, english: `gloss ${id}` });
const card = (id, mode = 'recall') => ({ word: w(id), mode });

beforeAll(async () => { await preloadSentenceVocab(); });
beforeEach(() => { try { localStorage.clear(); } catch { /* */ } });

describe('meetCheckChunks', () => {
  it('splits new words into chunks of 2–3', () => {
    expect(meetCheckChunks(0)).toEqual([]);
    expect(meetCheckChunks(1)).toEqual([]);
    expect(meetCheckChunks(2)).toEqual([2]);
    expect(meetCheckChunks(3)).toEqual([3]);
    expect(meetCheckChunks(4)).toEqual([2, 2]);
    expect(meetCheckChunks(5)).toEqual([3, 2]);
    expect(meetCheckChunks(6)).toEqual([3, 3]);
    expect(meetCheckChunks(7)).toEqual([3, 2, 2]);
    for (let n = 2; n < 40; n++) {
      const sizes = meetCheckChunks(n);
      expect(sizes.reduce((a, b) => a + b, 0)).toBe(n);
      sizes.forEach((k) => expect(k === 2 || k === 3).toBe(true));
    }
  });
});

describe('insertMeetChecks', () => {
  const allNew = { isNewWord: () => true, canCheck: () => true };

  it('checks after every 2–3 new words, on a word from that chunk (not the last taught)', () => {
    const cards = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => card(id));
    const out = insertMeetChecks(cards, allNew);
    expect(out.map((c) => (c.mode === MEET_CHECK_MODE ? `?${c.word.id}` : c.word.id)))
      .toEqual(['a', 'b', 'c', '?a', 'd', 'e', 'f', '?d']);
  });

  it('ignores review cards, repeats of the same word, bloom and char-discover', () => {
    const cards = [card('a'), card('r1'), card('a', 'listening'), card('b'), card('z', 'bloom-taste'), card('k', 'char-discover')];
    const out = insertMeetChecks(cards, { isNewWord: (x) => x.id !== 'r1', canCheck: () => true });
    expect(out.map((c) => (c.mode === MEET_CHECK_MODE ? `?${c.word.id}` : c.word.id)))
      .toEqual(['a', 'r1', 'a', 'b', '?a', 'z', 'k']);
  });

  it('skips a word that cannot host the check, falling back to another in the chunk', () => {
    const out = insertMeetChecks(['a', 'b', 'c'].map((id) => card(id)), { isNewWord: () => true, canCheck: (x) => x.id === 'c' });
    expect(out.filter((c) => c.mode === MEET_CHECK_MODE).map((c) => c.word.id)).toEqual(['c']);
  });

  it('one new word gets no check; the input array is not mutated', () => {
    const cards = [card('a'), card('r', 'recall')];
    const out = insertMeetChecks(cards, { isNewWord: (x) => x.id === 'a', canCheck: () => true });
    expect(out).toEqual(cards);
    expect(out).not.toBe(cards);
  });
});

describe('gradeWritesSrs (SRS-gentle miss)', () => {
  it('a missed quick check writes nothing; everything else writes', () => {
    expect(gradeWritesSrs(MEET_CHECK_MODE, 'again')).toBe(false);
    expect(gradeWritesSrs(MEET_CHECK_MODE, 'good')).toBe(false);
    expect(gradeWritesSrs('recall', 'again')).toBe(true);
  });
});

describe('meet-check mode wiring', () => {
  it('is a recall card that renders where 3 clear options exist', () => {
    expect(modeToSkill(MEET_CHECK_MODE)).toBe('recall');
    const word = VOCAB_BY_ID['朋友'] || Object.values(VOCAB_BY_ID).find((v) => v.hsk === 1 && v.english);
    expect(canRenderStudyMode(word, MEET_CHECK_MODE, new Set())).toBe(true);
    const opts = meetCheckOptions(word);
    expect(opts).toHaveLength(3);
    expect(opts.filter((o) => o.correct)).toHaveLength(1);
    const foils = opts.filter((o) => !o.correct);
    foils.forEach((f) => {
      expect(f.word?.english).toBe(f.text); // a wrong pick can say what it means
      expect(isAmbiguousMeaningFoil(word.english, f.text)).toBe(false);
    });
  });
});

describe('first session now retrieves', () => {
  it('a zero account gets quick checks between its teach cards', () => {
    for (let t = 0; t < 10; t++) {
      const pool = withMeetChecks(pickPool([1], {}, 12), {});
      const teach = pool.filter((c) => c.mode !== MEET_CHECK_MODE && c.mode !== 'bloom-taste');
      const checks = pool.map((c, i) => ({ c, i })).filter(({ c }) => c.mode === MEET_CHECK_MODE);
      expect(teach.length).toBeGreaterThanOrEqual(2);
      expect(checks.length).toBe(Math.ceil(teach.length / 3));
      for (const { c, i } of checks) {
        // the checked word was taught EARLIER in the session
        expect(pool.slice(0, i).some((p) => p.word.id === c.word.id && p.mode !== MEET_CHECK_MODE)).toBe(true);
      }
    }
  });

  it('only words new this session are checked; reviews are not', () => {
    const now = Date.now();
    const srsMap = {};
    for (const v of Object.values(VOCAB_BY_ID).filter((v) => v.hsk === 1).slice(0, 30)) {
      srsMap[v.id] = { introduced: true, lastSeen: now - 86400000, recall: { repetitions: 2, interval: 3, easeFactor: 2.5, nextReview: now - 1000, lastSeen: now - 86400000 } };
    }
    for (let t = 0; t < 10; t++) {
      const pool = withMeetChecks(pickPool([1], srsMap, 12), srsMap);
      const checks = pool.filter((c) => c.mode === MEET_CHECK_MODE);
      checks.forEach((c) => expect(srsMap[c.word.id]).toBeUndefined());
      const fresh = new Set(pool.filter((c) => c.mode !== MEET_CHECK_MODE && !srsMap[c.word.id]).map((c) => c.word.id));
      if (fresh.size < 2) expect(checks).toHaveLength(0);
    }
  });
});
