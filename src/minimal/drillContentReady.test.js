import { describe, expect, it, beforeAll } from 'vitest';
import { ensureHskLevels } from '../constants/vocabData.js';
import { DRILLS, getDrill, drillUnlockAt } from './drills.js';
import {
  isDrillContentReady, drillPickerState, DEFAULT_READY_HINT, drillReadyHint,
  warmDrillContentGates,
} from './drillContentReady.js';
import { studyDrillHasContent, confusableFoilFor } from './Study.jsx';
import vocabAll from '../hsk-vocabulary.json';

await ensureHskLevels([1, 2, 3]);
await warmDrillContentGates();

const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);

function gradedCard() {
  return {
    introduced: true, everCorrect: true, lastSeen: Date.now(),
    recall: { repetitions: 1, interval: 1, easeFactor: 2.5, nextReview: Date.now() + 1 },
  };
}

describe('drill content readiness (never launch empty)', () => {
  it('study drills with an empty srsMap are not content-ready', () => {
    const recall = getDrill('recall');
    expect(studyDrillHasContent(recall, {}, [1, 2, 3])).toBe(false);
    expect(isDrillContentReady(recall, new Set(), {}, [1, 2, 3])).toBe(false);
    expect(drillPickerState(recall, 0, new Set(), {}, [1, 2, 3])).toBe('locked');
  });

  it('recall unlocks once any word is focus-eligible', () => {
    const recall = getDrill('recall');
    const w = vocab.find(v => v.hsk === 1);
    const srsMap = { [w.id]: gradedCard() };
    const studiedSet = new Set([w.id]);
    expect(isDrillContentReady(recall, studiedSet, srsMap, [1, 2, 3])).toBe(true);
    expect(drillPickerState(recall, 0, studiedSet, srsMap, [1, 2, 3])).toBe('unlocked');
  });

  it('opposites stays locked when no studied word has an antonym', () => {
    const op = getDrill('opposites');
    // Graded cards for ids that aren't in the vocab bank → nothing renderable
    const srsMap = { not_a_real_word: gradedCard() };
    expect(studyDrillHasContent(op, srsMap, [1, 2, 3])).toBe(false);
    expect(drillPickerState(op, drillUnlockAt(op), new Set(), srsMap, [1, 2, 3])).toBe('locked');
  });

  it('look-alikes is ready only when a confusable single is studied', () => {
    const la = getDrill('look-alikes');
    const w = vocab.find(v => !!confusableFoilFor(v));
    const empty = {};
    expect(isDrillContentReady(la, new Set(), empty, [1, 2, 3])).toBe(false);
    const srsMap = { [w.id]: gradedCard() };
    expect(isDrillContentReady(la, new Set([w.id]), srsMap, [1, 2, 3])).toBe(true);
  });

  it('standalone bloom needs a small studied bank; tone-gym stays vocab-free', () => {
    expect(isDrillContentReady(getDrill('sentence-bloom'), new Set(), {}, [1, 2, 3])).toBe(false);
    expect(isDrillContentReady(getDrill('sentence-bloom'), new Set(['我', '你', '一', '好', '是']), {}, [1, 2, 3])).toBe(true);
    expect(studyDrillHasContent(getDrill('tone-gym'), {}, [1, 2, 3])).toBe(true);
    expect(isDrillContentReady(getDrill('tone-gym'), new Set(), {}, [1, 2, 3])).toBe(true);
  });

  it('char-discover is ready even with an empty srsMap (frontier words)', () => {
    const d = getDrill('char-discover');
    expect(studyDrillHasContent(d, {}, [1, 2, 3])).toBe(true);
  });

  it('every live study drill has a ready hint (explicit or default)', () => {
    for (const d of DRILLS.filter(x => x.status === 'live' && x.launch === 'study')) {
      expect(drillReadyHint(d).length).toBeGreaterThan(0);
    }
    expect(DEFAULT_READY_HINT.length).toBeGreaterThan(0);
  });
});
