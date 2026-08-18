import { ALL_VOCAB as vocabAll } from '../constants/vocabData.js';

const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);

export function buildCollocationOptions(word, pair) {
  const fromSession = Array.isArray(word?._options)
    ? word._options.filter(opt => opt?.hanzi === pair.correctHanzi || opt?.hanzi === pair.foilHanzi)
    : [];
  if (fromSession.length >= 2) {
    return fromSession.map(opt => ({
      hanzi: opt.hanzi,
      py: opt.pinyin || '',
      correct: opt.hanzi === pair.correctHanzi,
    }));
  }

  const pyOf = (hz) => vocab.find(v => v.hanzi === hz)?.pinyin || '';
  return [
    { hanzi: pair.correctHanzi, py: word.pinyin, correct: true },
    { hanzi: pair.foilHanzi, py: pyOf(pair.foilHanzi), correct: false },
  ].sort(() => Math.random() - 0.5);
}
