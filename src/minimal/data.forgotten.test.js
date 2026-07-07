// Regression: the Home "to refresh" CTA count must equal the refresh session's
// pool membership. forgottenIdsInLevels(srsMap, levels) is the shared predicate —
// forgotten words intersected with the levels the learner may study — so a
// forgotten word in a locked/unselected HSK level can't inflate the count into a
// session that then reports "nothing to refresh".
import { describe, it, expect } from 'vitest';
import { forgottenIds, forgottenIdsInLevels } from './data.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

// A card that isWordForgotten: ever learned (everCorrect), not mastered, and no
// track currently live (reps 0). The lightest shape the predicates accept.
const forgottenCard = () => ({ everCorrect: true, skills: {} });

// Pick one real vocab id per HSK level so the level filter is exercised against
// the same VOCAB_BY_ID the module keys on.
function idForHsk(level) {
  const entry = Object.entries(VOCAB_BY_ID).find(([, v]) => v.hsk === level);
  return entry && entry[0];
}

describe('forgottenIdsInLevels — count/session agreement', () => {
  const h1 = idForHsk(1), h2 = idForHsk(2), h3 = idForHsk(3);

  it('drops forgotten words outside the allowed levels', () => {
    const srsMap = { [h1]: forgottenCard(), [h2]: forgottenCard(), [h3]: forgottenCard() };
    // All three are forgotten in the HSK 1–3 sense…
    expect(forgottenIds(srsMap).sort()).toEqual([h1, h2, h3].sort());
    // …but a free/HSK-1-only learner can only refresh the HSK 1 one.
    expect(forgottenIdsInLevels(srsMap, [1])).toEqual([h1]);
    expect(forgottenIdsInLevels(srsMap, [1, 2])).toEqual(expect.arrayContaining([h1, h2]));
    expect(forgottenIdsInLevels(srsMap, [1, 2])).toHaveLength(2);
  });

  it('returns empty (not a phantom count) when every forgotten word is locked', () => {
    const srsMap = { [h2]: forgottenCard(), [h3]: forgottenCard() };
    expect(forgottenIds(srsMap)).toHaveLength(2);       // count-across-all would show 2
    expect(forgottenIdsInLevels(srsMap, [1])).toEqual([]); // the session would be empty → CTA shows 0
  });

  it('ignores unknown ids and empty maps safely', () => {
    expect(forgottenIdsInLevels(null, [1])).toEqual([]);
    expect(forgottenIdsInLevels({ 'not-a-real-id': forgottenCard() }, [1, 2, 3])).toEqual([]);
  });
});
