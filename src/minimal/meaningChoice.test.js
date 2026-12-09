import { describe, expect, it } from 'vitest';
import { ALL_VOCAB } from '../constants/vocabData.js';
import { listeningMeaningOptions, meaningChoiceBlocks } from './Study.jsx';
import { isAmbiguousMeaningFoil } from './drillCards.jsx';

function norm(text) {
  return String(text || '').toLowerCase().split(/[,;(]/)[0].trim();
}

describe('meaning-choice distractors', () => {
  it('blocks another meaning of the same hanzi and homophone glosses', () => {
    const byHanzi = new Map();
    for (const word of ALL_VOCAB) {
      if (!word?.english || !word.hanzi) continue;
      const list = byHanzi.get(word.hanzi) || [];
      list.push(word);
      byHanzi.set(word.hanzi, list);
    }
    const sameHanzi = [...byHanzi.values()].find((list) => (
      list.length >= 2 && norm(list[0].english) !== norm(list[1].english)
    ));
    expect(sameHanzi).toBeTruthy();
    const blocks = meaningChoiceBlocks(sameHanzi[0]);
    expect(blocks.some((word) => word.id === sameHanzi[1].id)).toBe(true);

    const toneless = (pinyin) => String(pinyin || '')
      .normalize('NFC')
      .toLowerCase()
      .replace(/[\s'’·-]/g, '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f0-9]/g, '');
    const bySound = new Map();
    for (const word of ALL_VOCAB) {
      const key = toneless(word.pinyin);
      if (!key || !word.english) continue;
      const list = bySound.get(key) || [];
      list.push(word);
      bySound.set(key, list);
    }
    const homophones = [...bySound.values()].find((list) => (
      list.some((a) => list.some((b) => a.id !== b.id && a.hanzi !== b.hanzi))
    ));
    expect(homophones).toBeTruthy();
    const target = homophones[0];
    const other = homophones.find((word) => word.id !== target.id && word.hanzi !== target.hanzi);
    expect(meaningChoiceBlocks(target).some((word) => word.id === other.id)).toBe(true);
  });

  it('never offers a second valid meaning as a wrong option', () => {
    const samples = ALL_VOCAB.filter((word) => word.english && word.hsk >= 1 && word.hsk <= 3).slice(0, 40);
    for (const word of samples) {
      for (let n = 0; n < 4; n += 1) {
        const options = listeningMeaningOptions(word);
        if (!options) continue;
        const correct = options.filter((opt) => opt.correct);
        expect(correct.map((opt) => opt.text)).toEqual([word.english]);
        const blocked = meaningChoiceBlocks(word);
        const blockedNorm = new Set(blocked.map((item) => norm(item.english)));
        const blockedText = blocked.map((item) => item.english);
        for (const opt of options) {
          if (opt.correct) continue;
          expect(blockedNorm.has(norm(opt.text))).toBe(false);
          expect(blockedText.some((seen) => isAmbiguousMeaningFoil(seen, opt.text))).toBe(false);
          expect(opt.text === word.english).toBe(false);
        }
      }
    }
  });
});
