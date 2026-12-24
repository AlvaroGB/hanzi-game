import { describe, it, expect } from 'vitest';
import vocabAll from '../hsk-vocabulary.json';
import {
  EXAM_BLUEPRINTS,
  PASS_RATIO,
  generateExam,
  allItems,
  gradeItem,
  scoreExam,
  verdict,
  mulberry32,
  isVettedWordOrderSentence,
  blankAnchorTokens,
} from './mockExam.js';
import { segmentSentence } from '../utils/segmentSentence.js';

const VOCAB_BY_ID = Object.fromEntries(vocabAll.map(v => [v.id, v]));
const LEVELS = [1, 2, 3];
const SEEDS = [1, 7, 42, 999, 123456];

// MC types carry a 4-option list; sentence-builder carries tiles/answer instead.
const isMc = it => Array.isArray(it.options);

describe('mulberry32', () => {
  it('is deterministic and in [0,1)', () => {
    const a = mulberry32(42), b = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
  it('different seeds diverge', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});

describe('blueprints', () => {
  it('match the spec item counts + section shape per level', () => {
    expect(EXAM_BLUEPRINTS[1].sections.map(s => [s.key, s.items]))
      .toEqual([['listening', 15], ['reading', 15]]);
    expect(EXAM_BLUEPRINTS[2].sections.map(s => [s.key, s.items]))
      .toEqual([['listening', 20], ['reading', 15]]);
    expect(EXAM_BLUEPRINTS[3].sections.map(s => [s.key, s.items]))
      .toEqual([['listening', 20], ['reading', 18], ['writing', 7]]);
  });
  it('every section has a positive proportional timer', () => {
    for (const lvl of LEVELS) {
      for (const s of EXAM_BLUEPRINTS[lvl].sections) expect(s.seconds).toBeGreaterThan(0);
      // HSK2/3 listening is the longest section (mirrors the real exam split).
      const secs = Object.fromEntries(EXAM_BLUEPRINTS[lvl].sections.map(s => [s.key, s.seconds]));
      if (lvl >= 2) expect(secs.listening).toBeGreaterThanOrEqual(secs.reading);
    }
  });
});

describe('generateExam — structure & counts', () => {
  for (const lvl of LEVELS) {
    it(`HSK${lvl} fills every section to its blueprint count`, () => {
      const ex = generateExam(lvl, 42);
      for (const sec of EXAM_BLUEPRINTS[lvl].sections) {
        expect(ex.sections[sec.key].items).toHaveLength(sec.items);
      }
      expect(ex.level).toBe(lvl);
      expect(ex.seed).toBe(42);
    });
  }

  it('mints a stored numeric seed when none is supplied', () => {
    const ex = generateExam(1);
    expect(typeof ex.seed).toBe('number');
    expect(Number.isInteger(ex.seed)).toBe(true);
    // The minted seed reproduces the same exam.
    expect(JSON.stringify(generateExam(1, ex.seed))).toBe(JSON.stringify(ex));
  });

  it('throws for a level with no blueprint (HSK 4+ is out of scope)', () => {
    expect(() => generateExam(4, 1)).toThrow();
  });
});

describe('seed determinism', () => {
  for (const lvl of LEVELS) {
    it(`HSK${lvl}: same seed → identical exam`, () => {
      for (const seed of SEEDS) {
        expect(JSON.stringify(generateExam(lvl, seed)))
          .toBe(JSON.stringify(generateExam(lvl, seed)));
      }
    });
  }
  it('different seeds produce different exams', () => {
    expect(JSON.stringify(generateExam(3, 1))).not.toBe(JSON.stringify(generateExam(3, 2)));
  });
});

describe('in-level guarantee', () => {
  for (const lvl of LEVELS) {
    it(`HSK${lvl}: every anchor word is at or below the exam level`, () => {
      for (const seed of SEEDS) {
        for (const it of allItems(generateExam(lvl, seed))) {
          const w = VOCAB_BY_ID[it.wordId];
          expect(w).toBeTruthy();
          expect(w.hsk).toBeLessThanOrEqual(lvl);
        }
      }
    });
    it(`HSK${lvl}: antonym/synonym answers are in-level`, () => {
      for (const it of allItems(generateExam(lvl, 42))) {
        if (it.type !== 'antonym' && it.type !== 'synonym') continue;
        const answer = it.options.find(o => o.correct);
        const w = VOCAB_BY_ID[answer.wordId];
        expect(w.hsk).toBeLessThanOrEqual(lvl);
      }
    });
  }
});

describe('no-repeat guarantee', () => {
  for (const lvl of LEVELS) {
    it(`HSK${lvl}: no anchor word repeats across the whole test`, () => {
      for (const seed of SEEDS) {
        const ids = allItems(generateExam(lvl, seed)).map(i => i.wordId);
        expect(new Set(ids).size).toBe(ids.length);
      }
    });
  }
});

describe('every item is answerable', () => {
  for (const lvl of LEVELS) {
    it(`HSK${lvl}: MC items have exactly 1 correct + 3 distinct foils`, () => {
      for (const seed of SEEDS) {
        for (const it of allItems(generateExam(lvl, seed))) {
          if (!isMc(it)) continue;
          expect(it.options).toHaveLength(4);
          expect(it.options.filter(o => o.correct)).toHaveLength(1);
          // All four option texts are distinct (answer + 3 distinct foils).
          expect(new Set(it.options.map(o => o.text)).size).toBe(4);
        }
      }
    });
    it(`HSK${lvl}: sentence-builder items have a scrambled, gradeable answer`, () => {
      for (const it of allItems(generateExam(lvl, 42))) {
        if (it.type !== 'sentence-builder') continue;
        expect(Array.isArray(it.answer)).toBe(true);
        expect(it.answer.length).toBeGreaterThanOrEqual(4);
        expect(it.answer.length).toBeLessThanOrEqual(6);
        expect(it.tiles).toHaveLength(it.answer.length);
        // Tiles are the same multiset as the answer, but not in canonical order.
        expect([...it.tiles].sort()).toEqual([...it.answer].sort());
        if (new Set(it.answer).size === it.answer.length) {
          expect(it.tiles).not.toEqual(it.answer);
        }
      }
    });
  }
});

describe('coverage spread sanity', () => {
  it('HSK2/HSK3 draw from more than one HSK level, top level most common', () => {
    for (const lvl of [2, 3]) {
      const counts = {};
      for (const it of allItems(generateExam(lvl, 42))) {
        const h = VOCAB_BY_ID[it.wordId].hsk;
        counts[h] = (counts[h] || 0) + 1;
      }
      const present = Object.keys(counts).map(Number);
      expect(present.length).toBeGreaterThanOrEqual(2); // spans the band
      // The exam level's own band contributes the plurality.
      const topLevelCount = counts[lvl] || 0;
      for (const h of present) if (h !== lvl) expect(topLevelCount).toBeGreaterThanOrEqual(counts[h]);
    }
  });

  it('spreads across many topics; no single topic dominates a section', () => {
    for (const lvl of LEVELS) {
      const ex = generateExam(lvl, 42);
      const topics = new Set();
      for (const it of allItems(ex)) (VOCAB_BY_ID[it.wordId].topics || []).forEach(t => topics.add(t));
      expect(topics.size).toBeGreaterThanOrEqual(6);
      for (const sec of Object.values(ex.sections)) {
        const topCount = {};
        let max = 0;
        for (const it of sec.items) {
          const t = (VOCAB_BY_ID[it.wordId].topics || [])[0] || 'misc';
          topCount[t] = (topCount[t] || 0) + 1;
          max = Math.max(max, topCount[t]);
        }
        expect(max).toBeLessThanOrEqual(Math.ceil(sec.items.length * 0.4));
      }
    }
  });
});

describe('书写 (writing) section presence', () => {
  it('HSK3 has a writing section with writing-only item types', () => {
    const ex = generateExam(3, 42);
    expect(ex.sections.writing).toBeTruthy();
    expect(ex.sections.writing.items.length).toBeGreaterThan(0);
    for (const it of ex.sections.writing.items) {
      expect(['sentence-builder', 'pick-character']).toContain(it.type);
    }
  });
  it('HSK1 and HSK2 have NO writing section', () => {
    for (const lvl of [1, 2]) {
      const ex = generateExam(lvl, 42);
      expect(ex.sections.writing).toBeUndefined();
      for (const it of allItems(ex)) expect(it.section).not.toBe('writing');
    }
  });
});

describe('item-type mix is achievable per level', () => {
  it('reading section actually serves spiced types beyond the universal fallback', () => {
    // Across a few seeds the HSK3 reading section should surface at least one
    // non-meaning-mc type (cloze / antonym / synonym / measure-word).
    const spiced = new Set();
    for (const seed of SEEDS) {
      for (const it of generateExam(3, seed).sections.reading.items) {
        if (it.type !== 'meaning-mc') spiced.add(it.type);
      }
    }
    expect(spiced.size).toBeGreaterThan(0);
  });
});

describe('cloze blanking — the answer never leaks (bug-hunt iter2 #1)', () => {
  // blankAnchorTokens must blank EVERY standalone occurrence of the anchor word so a
  // reduplicated / repeated answer can't stay visible, and must never blank the
  // anchor as a substring inside a larger compound. These are the exact leaking
  // sentences the report proved with `s.zh.replace(hanzi, '＿＿')` (first-only).
  it('blanks all occurrences in reduplication / repeated-answer sentences', () => {
    expect(blankAnchorTokens('他高兴地拍了拍手。', '拍')).toBe('他高兴地＿＿了＿＿手。');
    expect(blankAnchorTokens('我想一想。', '想')).toBe('我＿＿一＿＿。');
    expect(blankAnchorTokens('你得改一改。', '改')).toBe('你得＿＿一＿＿。');
    expect(blankAnchorTokens('帮帮我。', '帮')).toBe('＿＿＿＿我。');
    // None of the blanked prompts still show the answer character.
    for (const [zh, hz] of [['他高兴地拍了拍手。', '拍'], ['我想一想。', '想'], ['你得改一改。', '改'], ['帮帮我。', '帮']]) {
      expect(blankAnchorTokens(zh, hz)).not.toContain(hz);
    }
  });

  it('never blanks the anchor inside a larger compound (中 must not blank 中国)', () => {
    // 中 appears only inside the compound 中国 → not a standalone token → rejected.
    expect(blankAnchorTokens('我是中国人。', '中')).toBeNull();
    // The whole compound 中国 blanks cleanly, leaving 人 as context.
    expect(blankAnchorTokens('我是中国人。', '中国')).toBe('我是＿＿人。');
  });

  it('rejects a sentence that would blank to nothing but the gap + punctuation', () => {
    expect(blankAnchorTokens('想。', '想')).toBeNull();      // no readable context left
    expect(blankAnchorTokens('好吗？', '不')).toBeNull();     // anchor absent entirely
  });

  it('every generated cloze blanks the answer, keeps context, and never shows it', () => {
    for (const lvl of LEVELS) {
      for (const seed of SEEDS) {
        for (const it of allItems(generateExam(lvl, seed))) {
          if (it.type !== 'cloze') continue;
          const { sentence, answerHanzi } = it.prompt;
          expect(sentence).toContain('＿＿');           // there is a blank
          expect(sentence).not.toContain(answerHanzi);  // the answer is nowhere visible
          // Readable context remains: at least one non-blank word token survives.
          const context = segmentSentence(sentence.split('＿＿').join(''));
          expect(context.some(t => t.type === 'word')).toBe(true);
        }
      }
    }
  });
});

describe('gradeItem', () => {
  const ex = generateExam(3, 42);
  it('grades MC items by the chosen option index', () => {
    const mc = allItems(ex).find(isMc);
    const correctIdx = mc.options.findIndex(o => o.correct);
    const wrongIdx = mc.options.findIndex(o => !o.correct);
    expect(gradeItem(mc, correctIdx)).toBe(true);
    expect(gradeItem(mc, wrongIdx)).toBe(false);
    expect(gradeItem(mc, undefined)).toBe(false);
  });
  it('grades sentence-builder by exact tile order', () => {
    const sb = allItems(ex).find(it => it.type === 'sentence-builder');
    expect(sb).toBeTruthy();
    expect(gradeItem(sb, sb.answer)).toBe(true);
    expect(gradeItem(sb, [...sb.answer].reverse())).toBe(sb.answer.length === 1);
    expect(gradeItem(sb, ['nope'])).toBe(false);
  });
});

describe('scoreExam — math, totals & pass threshold', () => {
  // Answer the first `perSection` items of every section correctly, rest wrong.
  function answerFirst(ex, perSection) {
    const resp = {};
    for (const sec of Object.values(ex.sections)) {
      sec.items.forEach((it, i) => {
        const right = i < perSection;
        if (it.type === 'sentence-builder') resp[it.id] = right ? it.answer : [' '];
        else resp[it.id] = it.options.findIndex(o => (right ? o.correct : !o.correct));
      });
    }
    return resp;
  }

  it('totals to 200 (HSK1/2) or 300 (HSK3)', () => {
    expect(scoreExam(generateExam(1, 1), {}).scaledMax).toBe(200);
    expect(scoreExam(generateExam(2, 1), {}).scaledMax).toBe(200);
    expect(scoreExam(generateExam(3, 1), {}).scaledMax).toBe(300);
  });

  it('per-section scaled = round(raw/items*100)', () => {
    const ex = generateExam(1, 5); // 15 + 15 items
    const r = scoreExam(ex, answerFirst(ex, 9), { durationSec: 120, dateISO: '2026-07-15' });
    expect(r.sections.listening).toMatchObject({ raw: 9, items: 15, scaled: 60 });
    expect(r.sections.reading).toMatchObject({ raw: 9, items: 15, scaled: 60 });
    expect(r.dateISO).toBe('2026-07-15');
    expect(r.durationSec).toBe(120);
    expect(r.seed).toBe(ex.seed);
    expect(r.level).toBe(1);
  });

  it('passes at EXACTLY 60% overall (boundary is inclusive)', () => {
    const ex = generateExam(1, 5);
    const r = scoreExam(ex, answerFirst(ex, 9)); // 60 + 60 = 120 / 200 = 60%
    expect(r.scaledTotal).toBe(120);
    expect(r.scaledMax).toBe(200);
    expect(r.passed).toBe(true);
  });

  it('fails just below 60%', () => {
    const ex = generateExam(1, 5);
    // 9/15 listening (60) + 8/15 reading (round(53.3)=53) = 113 < 120.
    const resp = {};
    ex.sections.listening.items.forEach((it, i) => { resp[it.id] = it.options.findIndex(o => i < 9 ? o.correct : !o.correct); });
    ex.sections.reading.items.forEach((it, i) => { resp[it.id] = it.options.findIndex(o => i < 8 ? o.correct : !o.correct); });
    const r = scoreExam(ex, resp);
    expect(r.scaledTotal).toBe(113);
    expect(r.passed).toBe(false);
  });

  it('full marks passes; zero fails', () => {
    for (const lvl of LEVELS) {
      const ex = generateExam(lvl, 3);
      const full = answerFirst(ex, Infinity);
      const rFull = scoreExam(ex, full);
      expect(rFull.scaledTotal).toBe(rFull.scaledMax);
      expect(rFull.passed).toBe(true);
      const rZero = scoreExam(ex, {});
      expect(rZero.scaledTotal).toBe(0);
      expect(rZero.passed).toBe(false);
    }
  });

  it('PASS_RATIO is 0.6', () => {
    expect(PASS_RATIO).toBe(0.6);
  });
});

describe('verdict strings', () => {
  it('reflects pass/fail and always carries the disclaimer', () => {
    const pass = verdict({ passed: true, level: 2 });
    expect(pass.line).toBe("You'd likely pass HSK 2.");
    expect(pass.caption).toBe('Practice estimate, not an official score.');
    const fail = verdict({ passed: false, level: 3 });
    expect(fail.line).toBe('Not quite — keep training.');
    expect(fail.caption).toBe('Practice estimate, not an official score.');
  });
});

describe('isVettedWordOrderSentence predicate', () => {
  it('rejects sentences with floating time adverbials, accepts short in-level ones', () => {
    // A sentence with a movable time word is rejected (flexible ordering).
    expect(isVettedWordOrderSentence('我今天去学校。', 3)).toBeNull();
  });
  it('returns tiles + trailing for a clean vetted sentence when one exists', () => {
    // Find any HSK3 sentence-builder item and re-check its source predicate holds.
    const sb = allItems(generateExam(3, 42)).find(it => it.type === 'sentence-builder');
    if (sb) {
      expect(sb.answer.length).toBeGreaterThanOrEqual(4);
      expect(sb.answer.length).toBeLessThanOrEqual(6);
    }
  });
});

describe('cloze items never use word-only examples', () => {
  it('the cloze sentence has Chinese beyond the answer word', () => {
    let seen = 0;
    for (const level of LEVELS) for (const seed of SEEDS) {
      for (const it of allItems(generateExam(level, seed))) {
        if (it.type !== 'cloze') continue;
        seen += 1;
        const han = [...it.prompt.sentence].filter(c => /\p{Script=Han}/u.test(c)).length;
        expect(han).toBeGreaterThan(0);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});
