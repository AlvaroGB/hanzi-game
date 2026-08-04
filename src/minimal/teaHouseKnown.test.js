import { describe, it, expect, beforeEach } from 'vitest';
import { buildHighlightKnownSet } from './teaHouseKnown.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

const idOf = (hanzi) => Object.keys(VOCAB_BY_ID).find((id) => VOCAB_BY_ID[id]?.hanzi === hanzi);

const now = Date.now();
const skill = () => ({
  interval: 3, repetitions: 2, easeFactor: 2.5, nextReview: now + 86400000, lastSeen: now,
});
const studiedCard = () => ({
  recall: skill(), reading: skill(), listening: skill(),
  production: skill(), phonetics: skill(), writing: skill(),
  lastSeen: now, everCorrect: true,
});

beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
});

describe('buildHighlightKnownSet', () => {
  it('includes full meanings the learner has studied', () => {
    const nihao = idOf('你好');
    const srs = nihao ? { [nihao]: studiedCard() } : {};
    const known = buildHighlightKnownSet(srs, { ledger: { version: 1, chars: {} } });
    if (nihao) expect(known.has('你好')).toBe(true);
  });

  it('includes single characters marked learned on the Characters map', () => {
    const ledger = {
      version: 1,
      chars: {
        馆: { status: 'learned', source: 'manual', at: now },
      },
    };
    const known = buildHighlightKnownSet({}, { ledger });
    expect(known.has('馆')).toBe(true);
  });

  it('does not treat exposed-only glyphs as known for highlight', () => {
    const ledger = {
      version: 1,
      chars: {
        馆: { status: 'exposed', source: 'drill', at: now },
      },
    };
    const known = buildHighlightKnownSet({}, { ledger });
    expect(known.has('馆')).toBe(false);
  });

  it('does not invent multi-char meanings from known glyphs alone', () => {
    const ledger = {
      version: 1,
      chars: {
        学: { status: 'learned', source: 'manual', at: now },
        生: { status: 'learned', source: 'manual', at: now },
      },
    };
    const known = buildHighlightKnownSet({}, { ledger });
    expect(known.has('学')).toBe(true);
    expect(known.has('生')).toBe(true);
    expect(known.has('学生')).toBe(false);
  });

  it('includes single-char meanings seen in SRS', () => {
    const mao = idOf('猫');
    if (!mao) return;
    const known = buildHighlightKnownSet({ [mao]: studiedCard() }, { ledger: { version: 1, chars: {} } });
    expect(known.has('猫')).toBe(true);
  });
});
