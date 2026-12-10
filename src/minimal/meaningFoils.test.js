import { describe, expect, it } from 'vitest';
import { ALL_VOCAB, VOCAB_BY_ID } from '../constants/vocabData.js';
import {
  isAmbiguousMeaningFoil, clashesWithAny, glossFamilyId, sharedContentWord, glossProfile, areOppositeWords,
} from './meaningFoils.js';
import { fillMeaningDistractors } from './Study.jsx';
import { generateExam, allItems } from './mockExam.js';

const clash = (a, b) => isAmbiguousMeaningFoil(a, b);

describe('meaning-option clash rule', () => {
  it('blocks the reported long time / long ago / long since set', () => {
    const set = ['a long time', 'long ago', 'long since', 'long (time)', 'a long while'];
    for (const a of set) {
      for (const b of set) {
        if (a !== b) expect(clash(a, b), `${a} vs ${b}`).toBe(true);
      }
    }
  });

  it('blocks short glosses that share a content word', () => {
    expect(clash('older brother', 'older sister')).toBe(true);
    expect(clash('older sister', 'older brother')).toBe(true);
    expect(clash('to go out', 'to go back')).toBe(true);
    expect(clash('older brothers', 'older brother')).toBe(true); // plural fold
    expect(sharedContentWord(glossProfile('long ago'), glossProfile('a long time'))).toBe('long');
  });

  it('blocks time-word near-equivalents that share no word', () => {
    expect(clash('already', 'long since')).toBe(true);
    expect(clash('already', 'long ago')).toBe(true);
    expect(clash('a while', 'a long time')).toBe(true);
    expect(clash('right away', 'immediately')).toBe(true);
    expect(clash('just now', 'recently')).toBe(true);
    expect(clash('always', 'forever')).toBe(true);
    expect(clash('often', 'usually')).toBe(true);
  });

  it('blocks degree words even with a parenthetical qualifier', () => {
    expect(clash('a bit', 'a little (amount)')).toBe(true);
    expect(clash('a little', 'a bit')).toBe(true);
    expect(clash('slightly', 'a tiny bit')).toBe(true);
    expect(clash('quite', 'relatively')).toBe(true);
    expect(clash('very', 'really')).toBe(true);
    expect(clash('a little', 'a lot')).toBe(false);
    expect(clash('a little', 'small')).toBe(true); // little keeps its old family too
  });

  it('keeps the existing subset and near-synonym blocks', () => {
    expect(clash('to eat', 'to eat a meal')).toBe(true);
    expect(clash('glad', 'happy')).toBe(true);
    expect(clash("don't", 'not')).toBe(true);
  });

  it('still allows clearly different meanings', () => {
    expect(clash('red', 'read')).toBe(false);
    expect(clash('to eat', 'to drink')).toBe(false);
    expect(clash('big', 'small')).toBe(false);
    expect(clash('a moment', 'a long time')).toBe(false);
    expect(clash('red (color)', 'yellow (color)')).toBe(false); // parenthetical is not content
    expect(clash('how much', 'how old')).toBe(false); // question words are light
    expect(clash('to get up', 'to get married')).toBe(false); // light verb
    expect(clash('measure word for books', 'measure word for flat things')).toBe(false);
    expect(clash('thank you', 'see you')).toBe(false);
  });

  it('allows pairs that differ by opposites (clear, good discrimination)', () => {
    // Explicit list: sides, comparatives / ranks, before / after.
    expect(clash('east side', 'west side')).toBe(false);
    expect(clash('gold medal', 'silver medal')).toBe(false);
    expect(clash('older sister', 'younger sister')).toBe(false);
    expect(clash('last time', 'next time')).toBe(false);
    expect(clash('older brother', 'younger brother')).toBe(false);
    // Derived from the repo's antonym data (ANTONYM_MAP): 来 come / 去 go.
    expect(areOppositeWords('come', 'go')).toBe(true);
    expect(clash('to come back', 'to go back')).toBe(false);
    // Real vocab glosses, end to end.
    const g = (id) => VOCAB_BY_ID[id].english;
    expect(clash(g('东边'), g('西边'))).toBe(false);
    expect(clash(g('姐姐'), g('妹妹'))).toBe(false);
    expect(clash(g('上次'), g('下次'))).toBe(false);
  });

  it('opposites never unblock near-equivalents or same-idea pairs', () => {
    expect(clash('a long time', 'long ago')).toBe(true);
    expect(clash('a bit', 'a little')).toBe(true);
    expect(clash('often', 'usually')).toBe(true);
    expect(clash('older brother', 'older sister')).toBe(true); // brother / sister are not opposites
    expect(clash('east side', 'side')).toBe(true); // subset rule still applies
    expect(areOppositeWords('long', 'ago')).toBe(false);
  });

  it('only counts a shared word when the glosses are short', () => {
    expect(clash('a bright red flower in spring', 'a red car parked outside home')).toBe(false);
    expect(clash('red flower', 'red car')).toBe(true);
  });

  it('adds families without moving existing glosses to a new one', () => {
    expect(glossFamilyId('to learn')).toBe(glossFamilyId('to study'));
    expect(glossFamilyId('long ago')).toBe(glossFamilyId('already'));
    expect(glossFamilyId('long')).toBe(-1);
    expect(glossFamilyId('a moment')).toBe(-1);
  });

  it('clashesWithAny checks every gloss already on the card', () => {
    expect(clashesWithAny(['to eat', 'long ago'], 'a long time')).toBe(true);
    expect(clashesWithAny(['to eat', 'red'], 'a long time')).toBe(false);
  });
});

describe('meaning-choice builders use the rule', () => {
  const LONG_SET = new Set(['a long time', 'a long while', 'long ago', 'long since', 'long (time)', 'long-term', 'long']);

  it('never puts two long-time glosses on one card', () => {
    const ids = ALL_VOCAB.filter((w) => ['好久', '早就', '早已', '半天', '久'].includes(w.hanzi)).map((w) => w.id);
    expect(ids.length).toBeGreaterThanOrEqual(4);
    for (const id of ids) {
      const word = VOCAB_BY_ID[id];
      for (let n = 0; n < 40; n += 1) {
        const options = [word.english, ...fillMeaningDistractors(word, { count: 3, excludeComponents: true })];
        expect(options.filter((o) => LONG_SET.has(o)).length, options.join(' | ')).toBe(1);
        for (let i = 0; i < options.length; i += 1) {
          for (let j = i + 1; j < options.length; j += 1) {
            expect(clash(options[i], options[j]), `${options[i]} vs ${options[j]}`).toBe(false);
          }
        }
      }
    }
  });

  // A stride sample keeps this cheap in CI; the full sweep (every word x 20 runs,
  // three configs) was run offline when the rule landed: zero shortfalls.
  it('HSK 1–3 words still fill their meaning foils', () => {
    const words = ALL_VOCAB.filter((w, i) => i % 6 === 0 && w.english && w.hsk >= 1 && w.hsk <= 3);
    const short = [];
    for (const word of words) {
      if (fillMeaningDistractors(word, { count: 3, excludeComponents: true }).length < 3) short.push(word.id);
    }
    expect(short).toEqual([]);
  }, 20000);

  it('mock-exam pick-meaning options are mutually distinguishable', () => {
    for (const level of [1, 2, 3]) {
      for (let seed = 1; seed <= 15; seed += 1) {
        for (const item of allItems(generateExam(level, seed))) {
          if (!/meaning/.test(item.type)) continue;
          const texts = item.options.map((o) => o.text);
          for (let i = 0; i < texts.length; i += 1) {
            for (let j = i + 1; j < texts.length; j += 1) {
              expect(clash(texts[i], texts[j]), `${texts[i]} vs ${texts[j]}`).toBe(false);
            }
          }
        }
      }
    }
  }, 20000);
});
