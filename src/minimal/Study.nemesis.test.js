/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from 'vitest';
import { pickPool, confusableFoilFor, soundAlikeFoils, injectNemesisCard } from './Study.jsx';
import { recordErrorPair, _resetErrorPairsForTests } from '../systems/ErrorPatternEngine.js';
import vocabAll from '../hsk-vocabulary.json';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

const hsk1 = vocabAll.filter((v) => v.hsk === 1);
const NOW = Date.now();
const DAY = 86400000;

function dueReading(lastSeen = NOW - 5 * DAY) {
  return {
    introduced: true,
    everCorrect: true,
    lastSeen,
    recall: { repetitions: 3, interval: 5, easeFactor: 2.5, nextReview: NOW - 1000, lastSeen },
    reading: { repetitions: 3, interval: 5, easeFactor: 2.5, nextReview: NOW - 2 * DAY, lastSeen },
  };
}

function dueRecall(lastSeen = NOW - DAY) {
  return {
    introduced: true,
    everCorrect: true,
    lastSeen,
    recall: { repetitions: 3, interval: 5, easeFactor: 2.5, nextReview: NOW - 1000, lastSeen },
  };
}

beforeEach(() => {
  try { localStorage.clear(); } catch { /* */ }
  _resetErrorPairsForTests();
});

describe('nemesis foil boost', () => {
  it('confusableFoilFor prefers a learned look-alike partner', () => {
    const mai = VOCAB_BY_ID['买'];
    const maiSell = VOCAB_BY_ID['卖'];
    expect(mai && maiSell).toBeTruthy();
    recordErrorPair('买', '卖');
    recordErrorPair('买', '卖');
    const foil = confusableFoilFor(mai);
    expect(foil?.id).toBe('卖');
  });

  it('soundAlikeFoils ranks a learned partner first among eligible foils', () => {
    const target = VOCAB_BY_ID['马'] || hsk1.find((w) => w.hanzi === '马');
    expect(target).toBeTruthy();
    const foils = soundAlikeFoils(target);
    expect(foils.length).toBeGreaterThan(0);
    const partner = foils[foils.length - 1];
    recordErrorPair(target.id, partner.id);
    recordErrorPair(target.id, partner.id);
    expect(soundAlikeFoils(target)[0].id).toBe(partner.id);
  });
});

describe('injectNemesisCard / Smart Mix', () => {
  it('reskins a due look-alike pair as char-disc when the drill is unlocked', () => {
    const mai = VOCAB_BY_ID['买'];
    const sell = VOCAB_BY_ID['卖'];
    expect(mai && sell).toBeTruthy();
    recordErrorPair('买', '卖');
    recordErrorPair('买', '卖');
    const cards = [
      { word: mai, mode: 'recall' },
      { word: hsk1.find((w) => w.id !== '买' && w.id !== '卖'), mode: 'listening' },
    ];
    const srsMap = {
      买: dueReading(),
      卖: dueReading(),
    };
    const out = injectNemesisCard(cards, {
      srsMap,
      itemsStudied: 700,
      now: NOW,
      studiedSet: new Set(['买', '卖']),
    });
    const nemesis = out.find((c) => c.word.id === '买' || c.word.id === '卖');
    expect(nemesis).toBeTruthy();
    expect(['char-disc', 'lookalike-match']).toContain(nemesis.mode);
    expect(out.filter((c) => ['char-disc', 'lookalike-match', 'listen-choice'].includes(c.mode))).toHaveLength(1);
  });

  it('pickPool injects one nemesis look-alikes card for a learned overdue pair', () => {
    localStorage.setItem('hanzi_words_studied', '700');
    const srsMap = {};
    const fillers = hsk1.filter((w) => w.id !== '买' && w.id !== '卖').slice(0, 20);
    for (const w of fillers) srsMap[w.id] = dueRecall();
    srsMap['买'] = dueReading(NOW - 8 * DAY);
    srsMap['卖'] = dueReading(NOW - 8 * DAY);
    recordErrorPair('买', '卖');
    recordErrorPair('买', '卖');

    let hits = 0;
    for (let t = 0; t < 12; t += 1) {
      const pool = pickPool([1], srsMap, 12);
      const pairDisc = pool.filter((c) => (
        (c.word.id === '买' || c.word.id === '卖')
        && (c.mode === 'char-disc' || c.mode === 'lookalike-match')
      ));
      if (pairDisc.length >= 1) hits += 1;
    }
    expect(hits).toBe(12);
  });

  it('does not steal a due writing card', () => {
    const mai = VOCAB_BY_ID['买'];
    recordErrorPair('买', '卖');
    recordErrorPair('买', '卖');
    const srsMap = {
      买: {
        ...dueReading(),
        writing: { repetitions: 2, interval: 3, easeFactor: 2.1, nextReview: NOW - DAY, lastSeen: NOW - DAY },
      },
    };
    const out = injectNemesisCard([{ word: mai, mode: 'writing' }], {
      srsMap,
      itemsStudied: 700,
      now: NOW,
      studiedSet: new Set(['买', '卖']),
    });
    expect(out[0].mode).toBe('writing');
  });
});
