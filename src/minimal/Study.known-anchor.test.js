/* @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { VOCAB_BY_ID, ALL_VOCAB as vocab } from '../constants/vocabData.js';
import { newMultiSrsEntry } from '../utils/srs.js';
import {
  metInStudy,
  priorMeaningOf,
  knownWordAnchor,
} from './Study.jsx';

function cardWith({ introduced, everCorrect, lastSeen, reps = 0, writingLastSeen = 0 } = {}) {
  const e = newMultiSrsEntry();
  if (lastSeen) {
    e.recall = { ...e.recall, lastSeen };
    e.lastSeen = lastSeen;
  }
  if (writingLastSeen) {
    e.writing = { ...e.writing, lastSeen: writingLastSeen };
    e.lastSeen = Math.max(e.lastSeen || 0, writingLastSeen);
  }
  if (reps > 0) {
    e.recall = { ...e.recall, repetitions: reps, lastSeen: lastSeen || Date.now() };
    e.lastSeen = e.recall.lastSeen;
  }
  if (introduced) e.introduced = true;
  if (everCorrect) e.everCorrect = true;
  return e;
}

/** Pick a multi-sense hanzi with ≥2 meaning ids, if present in the bank. */
function polyPair() {
  for (const v of vocab) {
    if ((v.hsk || 99) > 3) continue;
    const ids = (VOCAB_BY_ID && Object.keys(VOCAB_BY_ID)) || [];
    // Prefer known polysemes from the bank: 会, 长, 行, 还…
    void ids;
  }
  const candidates = ['会', '长', '行', '还', '得', '好'];
  for (const hz of candidates) {
    const senses = vocab.filter((v) => v.hanzi === hz && (v.hsk || 99) <= 3);
    if (senses.length >= 2) return [senses[0], senses[1]];
  }
  return null;
}

/** New single-char + a multi-char compound that contains it, both in HSK 1–3. */
function charAndCompound() {
  for (const v of vocab) {
    if ((v.hsk || 99) > 3) continue;
    if ([...v.hanzi].length !== 1) continue;
    const compound = vocab.find(
      (c) => (c.hsk || 99) <= 3
        && c.hanzi.length > 1
        && c.hanzi.includes(v.hanzi)
        && c.id !== v.id,
    );
    if (compound) return { mono: v, compound };
  }
  return null;
}

describe('metInStudy', () => {
  it('rejects empty / tale-only soft lastSeen / writing-only stamps', () => {
    expect(metInStudy(null)).toBe(false);
    expect(metInStudy(cardWith({ lastSeen: Date.now() }))).toBe(false);
    expect(metInStudy(cardWith({ writingLastSeen: Date.now() }))).toBe(false);
  });

  it('accepts introduced, graded, or everCorrect cards', () => {
    expect(metInStudy(cardWith({ introduced: true, lastSeen: Date.now() }))).toBe(true);
    expect(metInStudy(cardWith({ reps: 1 }))).toBe(true);
    expect(metInStudy(cardWith({ everCorrect: true }))).toBe(true);
  });
});

describe('priorMeaningOf — new meaning framing', () => {
  const pair = polyPair();
  const itOrSkip = pair ? it : it.skip;

  itOrSkip('does not claim a prior sense from tale soft-seen alone', () => {
    const [a, b] = pair;
    const srsMap = {
      [a.id]: cardWith({ lastSeen: Date.now() }), // soft tale stamp only
    };
    expect(priorMeaningOf(b, srsMap)).toBeNull();
  });

  itOrSkip('does claim a prior sense after a real study encounter', () => {
    const [a, b] = pair;
    const srsMap = {
      [a.id]: cardWith({ introduced: true, lastSeen: Date.now() }),
    };
    const prior = priorMeaningOf(b, srsMap);
    expect(prior?.id).toBe(a.id);
  });
});

describe('knownWordAnchor — "you already know X from Y"', () => {
  const pair = charAndCompound();
  const itOrSkip = pair ? it : it.skip;

  itOrSkip('never anchors on a compound the learner only soft-saw in a tale', () => {
    const { mono, compound } = pair;
    // Studying the single char; compound has tale lastSeen only.
    const srsMap = {
      [compound.id]: cardWith({ lastSeen: Date.now() }),
    };
    expect(knownWordAnchor(mono, srsMap)).toBeNull();
  });

  itOrSkip('never anchors on writing-only top-level lastSeen (char-map leak shape)', () => {
    const { mono, compound } = pair;
    const srsMap = {
      [compound.id]: cardWith({ writingLastSeen: Date.now() }),
    };
    expect(knownWordAnchor(mono, srsMap)).toBeNull();
  });

  itOrSkip('anchors when the compound was introduced or graded in study', () => {
    const { mono, compound } = pair;
    const srsMap = {
      [compound.id]: cardWith({ introduced: true, lastSeen: Date.now(), reps: 2 }),
    };
    const anchor = knownWordAnchor(mono, srsMap);
    expect(anchor).toBeTruthy();
    expect(anchor.char).toBe(mono.hanzi);
    expect(anchor.word.id).toBe(compound.id);
  });
});
